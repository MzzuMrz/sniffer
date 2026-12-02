import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { and, isNotNull, sql } from "drizzle-orm";
import { loadConfig, loadDotEnv } from "../config.js";
import { moduleIdSchema, type ModuleStatusMap } from "../contract/index.js";
import { providerCalls } from "../db/schema.js";
import { ModuleRunner } from "../jobs/module-runner.js";
import type { CallRecord } from "../providers/meter.js";
import { createRuntime, type Log, type Runtime } from "../runtime.js";

/*
 * Rebuilds live cases OFFLINE, from the provider answers already stored in Postgres (`raw_responses`),
 * through the normal path: the live module source, the engine, the presenters, the module runner. The
 * new build is saved like any other (no session, `refresh: false`), so it becomes the case's current
 * build. Nothing leaves the machine:
 *
 * - every cache TTL is a century, so any query asked before is answered from its stored answer;
 * - the fetch, the DNS lookup and the guarded connection all refuse: a query never asked before ends as
 *   a provider failure, which the module turns into a gap, as for any source that does not answer;
 * - no retries, a budget no replay can reach, and a Redis prefix of its own, so a miss never touches
 *   the real per-build or per-day ledgers (a failed call is charged its estimate there);
 * - the Helius key is a placeholder: it is never needed (stored queries hold no secrets) and the real
 *   one is never loaded into this process.
 *
 * What it is for: seeing what a change to the engine or the presenters gives on cases already read,
 * without spending credits (labels:eval on the result), and filling stores that are derived from facts
 * (cross-case memory, stage 3.3 of the 2026-11-17 plan) from cases built before they existed.
 *
 *   pnpm cases:replay --case <id> [--case <id> …]    one or more cases
 *   pnpm cases:replay --all                          every live case with stored answers
 *   pnpm cases:replay --db <url> …                   another database (DATABASE_URL by default)
 */

/** A century: every answer ever stored for a query is fresh. */
const FOREVER_MS = String(100 * 365 * 24 * 3600 * 1000);
/** No replay can reach it: a miss is not sent anyway, but its estimate would still be reserved. */
const UNREACHABLE_CREDITS = "1000000000";
/** Never a real key: stored queries hold no secret, and nothing is sent. */
const PLACEHOLDER_KEY = "offline-replay-no-key-0000000000";

/** Answers no request: an offline replay never reaches the network. */
export class OfflineRequest extends Error {
  constructor() {
    super("offline replay: no stored answer for this request");
  }
}

/** A fetch that refuses every request (the provider layer turns it into a failure, then a gap). */
export const offlineFetch: typeof fetch = () => Promise.reject(new OfflineRequest());

export type ReplayOptions = {
  /** The database whose cases are rebuilt (and where the new builds are saved). */
  databaseUrl: string;
  /** Redis for the run's own queues, bus and ledgers (under a prefix of its own). */
  redisUrl?: string;
  /**
   * The environment the sources are configured from (GOPLUS_ENABLED, JUPITER_HOLDERS_ENABLED,
   * SOCIAL_ARCHIVE_ENABLED, X_*…), as when the cases were built: a source off now is not read, so its
   * stored answers are not used. Overrides for the replay itself (TTLs, budget, key, prefix) win.
   */
  env?: Record<string, string | undefined>;
  log?: Log;
};

export type ReplayResult = {
  caseId: string;
  /** The build the replay saved: the case's current build from now on. */
  buildId: string;
  modules: ModuleStatusMap;
  /** Provider calls answered from stored answers. */
  served: number;
  /** Provider calls with no stored answer, as `provider endpoint` (never a URL): each is a gap. */
  missed: string[];
  /** Calls that reached a provider and were charged: always 0 offline (anything else is a bug). */
  paid: number;
};

/** A log that keeps quiet: the replay reports through its results; errors go to stderr. */
const quietLog: Log = { info: () => undefined, error: message => process.stderr.write(`${message}\n`) };

/** Live cases that have stored provider answers (the demo case has none). */
export async function casesWithRaws(runtime: Runtime): Promise<string[]> {
  const rows = await runtime.database.db
    .selectDistinct({ caseId: providerCalls.caseId })
    .from(providerCalls)
    .where(and(isNotNull(providerCalls.caseId), isNotNull(providerCalls.rawId)))
    .orderBy(sql`${providerCalls.caseId}`);
  return rows.flatMap(r => (r.caseId === null ? [] : [r.caseId]));
}

/**
 * Opens an offline runtime over `databaseUrl`, runs `work` with it, and closes it. Every replay of the
 * run shares it (and its meter).
 */
async function withOfflineRuntime<T>(options: ReplayOptions, work: (runtime: Runtime) => Promise<T>): Promise<T> {
  const config = loadConfig({
    ...options.env,
    DATABASE_URL: options.databaseUrl,
    ...(options.redisUrl === undefined ? {} : { REDIS_URL: options.redisUrl }),
    DATA_MODE: "live",
    HELIUS_API_KEY: PLACEHOLDER_KEY,
    /* CoinGecko stays as configured (on or off); with it on, its key is a placeholder too: nothing is sent. */
    COINGECKO_API_KEY: PLACEHOLDER_KEY,
    CACHE_CHAIN_TTL_MS: FOREVER_MS,
    CACHE_MARKET_TTL_MS: FOREVER_MS,
    PROVIDER_RETRIES: "0",
    CASE_BUDGET_CREDITS: UNREACHABLE_CREDITS,
    DAILY_CREDIT_CAP: UNREACHABLE_CREDITS,
    QUEUE_PREFIX: `threadline-replay-${randomUUID()}`,
  });
  const runtime = await createRuntime(config, {
    log: options.log ?? quietLog,
    fetch: offlineFetch,
    /* Untrusted URLs (a token's metadata) go through the SSRF guard: no lookup, no connection either. */
    resolve: async () => ["93.184.216.34"],
    connect: () => offlineFetch,
    service: "replay",
  });
  try {
    return await work(runtime);
  } finally {
    await runtime.close();
  }
}

/** Rebuilds one case on an open offline runtime. */
async function replayOn(runtime: Runtime, caseId: string): Promise<ReplayResult> {
  const kase = await runtime.builds.findCase(caseId);
  if (kase === undefined) throw new Error(`no case ${caseId}`);
  const { build } = await runtime.builds.createBuild({ caseId: kase.id, sessionId: null, mint: kase.mint, faults: {}, refresh: false });
  const runner = new ModuleRunner({
    builds: runtime.builds,
    bus: runtime.bus,
    source: runtime.source,
    buildMs: Object.fromEntries(moduleIdSchema.options.map(m => [m, 0])) as Record<(typeof moduleIdSchema.options)[number], number>,
    timeScale: 1,
    simulateLatency: false,
    moduleTimeoutMs: runtime.config.live.moduleTimeoutMs,
    log: (message, fields) => runtime.log.info(message, fields),
  });
  const enqueuedAt = Date.now();
  /* Every module at once, as the workers would run them. */
  await Promise.all(moduleIdSchema.options.map(module => runner.run({ buildId: build.id, caseId: kase.id, module, enqueuedAt })));
  const { modules } = await runtime.builds.status(build.id);
  const calls: CallRecord[] = (runtime.live?.memory.calls ?? []).filter(c => c.buildId === build.id);
  return {
    caseId: kase.id,
    buildId: build.id,
    modules,
    served: calls.filter(c => c.cached).length,
    missed: calls.filter(c => !c.cached && c.outcome !== "ok").map(c => `${c.provider} ${c.endpoint}`),
    paid: calls.filter(c => !c.cached && c.outcome === "ok").length,
  };
}

/** Rebuilds the given cases (or every live case with stored answers) offline. */
export async function replayCases(options: ReplayOptions & { caseIds: readonly string[] | "all" }): Promise<ReplayResult[]> {
  return withOfflineRuntime(options, async runtime => {
    const ids = options.caseIds === "all" ? await casesWithRaws(runtime) : options.caseIds;
    const results: ReplayResult[] = [];
    for (const id of ids) results.push(await replayOn(runtime, id));
    return results;
  });
}

/** Rebuilds one case offline. */
export async function replayCase(options: ReplayOptions & { caseId: string }): Promise<ReplayResult> {
  const [result] = await replayCases({ ...options, caseIds: [options.caseId] });
  if (result === undefined) throw new Error(`case ${options.caseId} was not replayed`);
  return result;
}

/** `--db <url>`, `--case <id>` (repeatable), `--all`. */
export function parseArgs(argv: readonly string[]): { databaseUrl: string | undefined; caseIds: string[] | "all" } {
  let databaseUrl: string | undefined;
  const caseIds: string[] = [];
  let all = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--all") all = true;
    else if (arg === "--db" || arg === "--case") {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) throw new Error(`${arg} needs a value`);
      if (arg === "--db") databaseUrl = value;
      else caseIds.push(value);
      i++;
    } else throw new Error(`unknown argument ${arg ?? ""}`);
  }
  if (all === (caseIds.length > 0)) throw new Error("say which cases: --case <id> (one or more) or --all");
  return { databaseUrl, caseIds: all ? "all" : caseIds };
}

const summary = (r: ReplayResult): string => {
  const statuses = Object.entries(r.modules).map(([m, s]) => `${m} ${s}`).join(", ");
  const missed = r.missed.length === 0 ? "none" : [...new Set(r.missed)].join("; ");
  return `case ${r.caseId} · build ${r.buildId}\n  modules: ${statuses}\n  answered from stored answers: ${r.served} · not stored (each a gap): ${r.missed.length} (${missed}) · paid calls: ${r.paid}`;
};

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  /* The sources' switches as configured for this database's builds (api/.env); the key in it is never used. */
  loadDotEnv();
  const { HELIUS_API_KEY: _key, X_BEARER_TOKEN: _x, COINGECKO_API_KEY: _cg, ...env } = process.env;
  const databaseUrl = args.databaseUrl ?? env["DATABASE_URL"];
  if (databaseUrl === undefined) throw new Error("no database: --db <url> or DATABASE_URL");
  const results = await replayCases({ databaseUrl, caseIds: args.caseIds, env });
  for (const r of results) process.stdout.write(`${summary(r)}\n`);
  if (results.length === 0) process.stdout.write("no live case with stored answers in this database\n");
  /* Offline means offline: a paid call is a bug in the replay, never a result. */
  if (results.some(r => r.paid > 0)) {
    process.stderr.write("a replay reached a provider: this must not happen offline\n");
    process.exitCode = 1;
  }
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
