import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { moduleIdSchema } from "../contract/index.js";
import { createTestDatabase, HttpSession, startTestApi, waitUntilBuilt, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { replayFetch, type Recording } from "../testing/replay.js";

/*
 * Live mode (DATA_MODE=live) over HTTP, with real mainnet answers recorded once
 * (live/fixtures/9XUC-spl-curve.json) and replayed: overview, security and holders read the coin,
 * the other six say they are not live yet, a case reopens from the database, a provider that is
 * down leaves its modules partial with a gap and nothing else falls, and the API key never shows up.
 */

const MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const KEY = "fake-helius-key-0123456789abcdef";
const recording = JSON.parse(readFileSync(new URL("../live/fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
const LIVE = ["overview", "security", "holders"];

const envelope = z.object({ ok: z.boolean(), data: z.unknown(), meta: z.unknown() }).loose();
const data = (body: unknown) => parseOrFail(envelope, body, "envelope").data as Record<string, unknown>;

type Started = { api: TestApi; db: TestDatabase };
async function start(fetch: typeof globalThis.fetch, env: Record<string, string> = {}): Promise<Started> {
  const db = await createTestDatabase();
  const api = await startTestApi({
    databaseUrl: db.url,
    fetch,
    moduleTimeoutMs: 20_000,
    env: { DATA_MODE: "live", HELIUS_API_KEY: KEY, INTERNAL_DIAGNOSTICS: "true", PROVIDER_TIMEOUT_MS: "300", PROVIDER_RETRIES: "1", ...env },
  });
  return { api, db };
}
const stop = async (s: Started | undefined) => {
  await s?.api.close();
  await s?.db.drop();
};

async function build(api: TestApi): Promise<{ session: HttpSession; caseId: string; modules: Record<string, string>; bodies: unknown[] }> {
  const session = new HttpSession(api.url);
  const created = await session.call("POST", "/cases", { mint: MINT });
  expect(created.status).toBe(201);
  const caseId = String(data(created.body)["case_id"]);
  const modules = await waitUntilBuilt(session, caseId, 20_000);
  const bodies: unknown[] = [created.body];
  for (const module of moduleIdSchema.options) bodies.push((await session.call("GET", `/cases/${caseId}/modules/${module}`)).body);
  return { session, caseId, modules, bodies };
}

describe("live mode, sources answering", () => {
  let s: Started;
  let built: Awaited<ReturnType<typeof build>>;
  beforeAll(async () => {
    s = await start(replayFetch(recording));
    built = await build(s.api);
  }, 60_000);
  afterAll(() => stop(s));

  it("opens a live case (not the demo's 0142) and builds overview, security and holders from the coin", async () => {
    expect(built.caseId).toBe("1001");
    for (const module of LIVE) expect(built.modules[module], module).toBe("ready");
    const overview = data((await built.session.call("GET", `/cases/${built.caseId}/modules/overview`)).body);
    expect(overview).toMatchObject({ module: "overview", name: "Barbone Core", symbol: "$BARCORE", chips: ["Solana", "pump.fun"] });
    const security = data((await built.session.call("GET", `/cases/${built.caseId}/modules/security`)).body);
    const checks = parseOrFail(z.array(z.object({ name: z.string(), state: z.string() }).loose()), security["checks"], "checks");
    expect(Object.fromEntries(checks.map(c => [c.name, c.state]))).toMatchObject({
      "Mint authority": "clear",
      "Freeze authority": "clear",
      Metadata: "clear",
      "Off-chain allocations": "unverified",
    });
  });

  it("treats the deployer's funder as a service when it signed 100+ transactions in the hour around the transfer", async () => {
    const holders = data((await built.session.call("GET", `/cases/${built.caseId}/modules/holders`)).body);
    /* 5tzF…uAi9 funded the deployer; at the time it signed 1,000+ transactions an hour. No funding link. */
    expect(JSON.stringify(holders["links"])).not.toContain("5tzF");
  });

  it("answers the six modules that are not live yet as partial, with that gap, and never GRAIN's data", async () => {
    for (const module of moduleIdSchema.options.filter(m => !LIVE.includes(m))) expect(built.modules[module], module).toBe("partial");
    const text = JSON.stringify(built.bodies);
    for (const grain of ["GRAIN", "5Lf1", "D3a9", "graincoinsol", "Cluster A"]) expect(text).not.toContain(grain);
    const summary = data((await built.session.call("GET", `/cases/${built.caseId}/modules/summary`)).body);
    expect(JSON.stringify(summary["gaps"])).toContain("module not live yet");
  });

  it("reopens a built case from the database in under a second, from another session, without asking a provider", async () => {
    const before = s.api.runtime.live?.memory.calls.length ?? 0;
    const other = new HttpSession(s.api.url);
    const started = performance.now();
    expect((await other.call("GET", `/cases/${built.caseId}`)).status).toBe(200);
    for (const module of moduleIdSchema.options) expect((await other.call("GET", `/cases/${built.caseId}/modules/${module}`)).status).toBe(200);
    expect(performance.now() - started).toBeLessThan(1000);
    /* Asking for the same mint within the price freshness reopens the same build. */
    const again = await other.call("POST", "/cases", { mint: MINT });
    expect(data(again.body)["case_id"]).toBe(built.caseId);
    expect(s.api.runtime.live?.memory.calls.length ?? 0).toBe(before);
  });

  it("meters every provider request with its endpoint, cost and case, and shows them in diagnostics", async () => {
    const answer = await built.session.call("GET", `/internal/cases/${built.caseId}/diagnostics`);
    expect(answer.status).toBe(200);
    const diagnostics = parseOrFail(
      z.object({
        totals: z.object({ calls: z.number(), credits: z.number() }),
        modules: z.record(z.string(), z.object({ status: z.string(), ended_ms: z.number().nullable(), calls: z.array(z.object({ provider: z.string(), endpoint: z.string(), cached: z.boolean(), credits: z.number() }).loose()) }).loose()),
        evidence: z.array(z.object({ alias: z.string(), provider: z.string(), hash: z.string().regex(/^[0-9a-f]{64}$/) }).loose()),
      }).loose(),
      answer.body,
      "diagnostics",
    );
    expect(diagnostics.totals.calls).toBeGreaterThan(5);
    expect(diagnostics.totals.credits).toBeGreaterThan(0);
    /* One holder scan per build, shared by security and holders: recorded under whichever ran it, once. */
    const scans = ["security", "holders"].flatMap(m => diagnostics.modules[m]?.calls.filter(c => c.endpoint === "getProgramAccountsV2" && !c.cached) ?? []);
    expect(scans).toHaveLength(1);
    expect(diagnostics.modules["overview"]?.calls.some(c => c.provider === "dexscreener")).toBe(true);
    expect(diagnostics.evidence.length).toBeGreaterThan(0);
    for (const call of s.api.runtime.live?.memory.calls ?? []) expect(call.caseId).toBe(built.caseId);
  });

  it("serves each cited piece of evidence as E-xx with the raw answer behind it", async () => {
    const evidence = await built.session.call("GET", `/cases/${built.caseId}/evidence/E-01`);
    expect(evidence.status).toBe(200);
    expect(data(evidence.body)).toMatchObject({ id: "E-01", kind: "tx" });
  });

  it("never shows the API key: not in answers, logs, stored raw answers or meter rows", async () => {
    const answers = JSON.stringify(built.bodies);
    const logs = [...s.api.log.infos, ...s.api.log.errors].join("\n");
    const { rawResponses, providerCalls } = await import("../db/schema.js");
    const raws = JSON.stringify(await s.api.runtime.database.db.select().from(rawResponses));
    const calls = JSON.stringify(await s.api.runtime.database.db.select().from(providerCalls));
    for (const text of [answers, logs, raws, calls]) expect(text).not.toContain(KEY);
  });
});

describe("live mode, a provider down", () => {
  it("Helius down: overview, security and holders end partial with the gap; no 500; the rest is unaffected", async () => {
    const helius = (key: string) => (key.startsWith("mainnet.helius-rpc.com") ? new Response("upstream unavailable", { status: 503 }) : undefined);
    const s = await start(replayFetch(recording, helius));
    try {
      const built = await build(s.api);
      for (const module of LIVE) expect(built.modules[module], module).toBe("partial");
      for (const module of moduleIdSchema.options.filter(m => !LIVE.includes(m))) expect(built.modules[module], module).toBe("partial");
      const overview = data((await built.session.call("GET", `/cases/${built.caseId}/modules/overview`)).body);
      expect(JSON.stringify(overview["gaps"])).toMatch(/The token could not be read \(helius getMultipleAccounts: http \(HTTP 503\)/);
      expect(JSON.stringify(overview["token"])).toContain(MINT);
      /* DexScreener still answered (it lists no pool for this coin, which is still on its curve). */
      const calls = s.api.runtime.live?.memory.calls ?? [];
      expect(calls.some(c => c.provider === "dexscreener" && c.outcome === "ok")).toBe(true);
      /* A 503 is transient: retried once (PROVIDER_RETRIES=1), then given up, with no credits. */
      const heliusCalls = calls.filter(c => c.provider === "helius" && !c.cached);
      expect(heliusCalls.length).toBeGreaterThan(0);
      expect(heliusCalls.every(c => c.outcome === "http" && c.attempts === 2 && c.credits === 0)).toBe(true);
      const statuses = new Set<number>();
      for (const body of built.bodies) statuses.add((body as { ok: boolean }).ok ? 200 : 0);
      expect(statuses.has(0)).toBe(false);
      expect(s.api.log.errors.join("\n")).not.toContain(KEY);
      const gaps = await s.api.runtime.builds.gaps((await s.api.runtime.builds.cachedBuild(built.caseId))?.id ?? "");
      expect(gaps.filter(g => LIVE.includes(g.module)).every(g => g.tag === "partial")).toBe(true);
    } finally {
      await stop(s);
    }
  }, 60_000);

  it("Helius timing out: same, after the bounded retries, within the module deadline", async () => {
    const hang = (key: string) => (key.startsWith("mainnet.helius-rpc.com") ? new Promise<Response>(() => undefined) : undefined);
    const s = await start(replayFetch(recording, hang));
    try {
      const started = performance.now();
      const built = await build(s.api);
      for (const module of LIVE) expect(built.modules[module], module).toBe("partial");
      expect(performance.now() - started).toBeLessThan(10_000);
      const overview = data((await built.session.call("GET", `/cases/${built.caseId}/modules/overview`)).body);
      expect(JSON.stringify(overview["gaps"])).toContain("timeout");
    } finally {
      await stop(s);
    }
  }, 60_000);

  it("Jupiter rate-limiting: overview partial with the holder count gap; security and holders still ready", async () => {
    const jupiter = (key: string) => (key.startsWith("api.jup.ag") ? new Response("", { status: 429, headers: { "retry-after": "0" } }) : undefined);
    const s = await start(replayFetch(recording, jupiter));
    try {
      const built = await build(s.api);
      expect(built.modules["overview"]).toBe("partial");
      expect(built.modules["security"]).toBe("ready");
      expect(built.modules["holders"]).toBe("ready");
      const overview = data((await built.session.call("GET", `/cases/${built.caseId}/modules/overview`)).body);
      expect(JSON.stringify(overview["gaps"])).toContain("The holder count could not be read (rate limited");
    } finally {
      await stop(s);
    }
  }, 60_000);

  it("DexScreener down: overview partial with the market gap; holders still ready", async () => {
    const dex = (key: string) => (key.startsWith("api.dexscreener.com") ? new Response("", { status: 500 }) : undefined);
    const s = await start(replayFetch(recording, dex));
    try {
      const built = await build(s.api);
      expect(built.modules["overview"]).toBe("partial");
      expect(built.modules["holders"]).toBe("ready");
      const overview = data((await built.session.call("GET", `/cases/${built.caseId}/modules/overview`)).body);
      expect(JSON.stringify(overview["gaps"])).toContain("Price, volume and liquidity could not be read");
    } finally {
      await stop(s);
    }
  }, 60_000);
});
