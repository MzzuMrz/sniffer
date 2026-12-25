import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getAddressDecoder } from "@solana/kit";
import { z } from "zod";
import { loadConfig, loadDotEnv, type AppConfig } from "../config.js";
import { usdValueSchema } from "../domain/primitives.js";
import { ChainMarkets } from "../live/chain-markets.js";
import { FileTradeStore, readJson, writeJson } from "../live/chain-trades.js";
import { LIVE_DEFAULTS } from "../live/config.js";
import { readMarketHistories, targetsOfLaunches, type MarketHistory } from "../live/launch-market.js";
import { base58Bytes, DISCRIMINATORS, isEvent, PUMP_PROGRAM, pumpAddresses } from "../live/pump.js";
import type { ReadContext } from "../live/read-context.js";
import { SolPrices } from "../live/sol-price.js";
import { allInstructions, isPumpMigration, pumpCreate } from "../live/transactions.js";
import { CoinGeckoClient } from "../providers/coingecko.js";
import { CoinGeckoMarkets } from "../providers/coingecko-markets.js";
import { DexScreenerClient } from "../providers/dexscreener.js";
import { fullTransactionSchema, HeliusClient } from "../providers/helius.js";
import { ProviderHttp } from "../providers/http.js";
import { MemoryMeter } from "../providers/meter.js";
import type { RawStore } from "../providers/raw-store.js";
import { creationsPageSchema, keepCreations, PUMP_MINT_AUTHORITY } from "../study/creations.js";

/*
 * A dataset of launches and their markets, read from the chain (ADR 0046). Needs HELIUS_API_KEY in
 * api/.env; no database.
 *
 *   pnpm markets:pull --pick 100                 choose launches (tokens.json; edit it freely)
 *   pnpm markets:pull --pull --max-credits 20000 read their markets; run it again to go on
 *   pnpm markets:pull --compare 20               the same launches on CoinGecko, side by side, on screen only
 *
 * `--dir` changes the folder (data/markets). Each launch is saved when done, each market page by page.
 */

const DAY_S = 86_400;
/** pump.fun's migration authority: it takes part in every migration to PumpSwap. */
const MIGRATION_AUTHORITY = "39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg";
/** Ages, in days, launches are picked at: from still young to long settled. */
const AGES = [3, 9, 32, 90] as const;

const tokenSchema = z.strictObject({ mint: z.string(), created_at: z.iso.datetime().optional(), kind: z.string().default("chosen") });
const tokensSchema = z.array(tokenSchema);
export type DatasetToken = z.infer<typeof tokenSchema>;
const pricesSchema = z.array(z.tuple([z.number().int(), z.number().positive()]));
const figure = z.strictObject({ value: usdValueSchema });
const resultSchema = z.strictObject({
  mint: z.string(), kind: z.string(), created_at: z.string(), source: z.string(), read_at: z.string(),
  peak_market_cap_usd: figure.extend({ at: z.string() }).nullable(), market_cap_usd: figure.nullable(),
  last_active_at: z.string().nullable(), active_days: z.number().int(), migrated: z.boolean(), path: z.array(z.tuple([z.number(), z.number()])),
});
export type DatasetResult = z.infer<typeof resultSchema>;

export class CreditsSpent extends Error {}

export type Dataset = { dir: string; helius: HeliusClient; dex: DexScreenerClient; now: () => Date; spent: () => number; maxCredits: number; maxPages: number; log: (line: string) => void };

const iso = (seconds: number): string => new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
/** The same page always gives the same picks, whatever its order. */
const shuffled = <T>(rows: readonly T[], key: (row: T) => string): T[] => {
  const rank = (row: T) => createHash("sha256").update(key(row)).digest("hex");
  return [...rows].sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
};

const migratedPage = z.array(z.string());
const keepMigrated = (result: unknown): string[] =>
  z.object({ data: z.array(z.unknown()) }).loose().parse(result).data.flatMap(raw => {
    const tx = fullTransactionSchema.safeParse(raw);
    if (!tx.success || !isPumpMigration(tx.data)) return [];
    return allInstructions(tx.data).filter(i => i.programId === PUMP_PROGRAM && isEvent(i.data, DISCRIMINATORS.completeMigrationEvent)).map(i => getAddressDecoder().decode(base58Bytes(i.data ?? "").subarray(48, 80)));
  });

export class MarketsDataset {
  private readonly tokensFile: string;
  private readonly guard = (): void => {
    if (this.d.spent() >= this.d.maxCredits) throw new CreditsSpent(`the run's ${this.d.maxCredits.toLocaleString("en-US")} credits were spent`);
  };

  constructor(private readonly d: Dataset) {
    this.tokensFile = join(d.dir, "tokens.json");
  }

  private context(): ReadContext {
    return { helius: this.d.helius, dex: this.d.dex, ctx: {}, now: this.d.now, raws: new Map() };
  }

  async tokens(): Promise<DatasetToken[]> {
    const tokens = await readJson(this.tokensFile, tokensSchema);
    if (tokens === undefined) throw new Error(`there is no ${this.tokensFile}: run --pick, or write it as [{"mint":"..."}]`);
    return tokens;
  }

  /** Half as launched, a third that migrated, the rest by creators seen launching more than once. About 80 credits. */
  async pick(count: number): Promise<DatasetToken[]> {
    const nowS = Math.floor(this.d.now().getTime() / 1000);
    const perAge = (share: number): number => Math.ceil((count * share) / AGES.length);
    const picked = new Map<string, DatasetToken>();
    const take = (rows: readonly DatasetToken[], n: number): void => {
      let left = n;
      for (const row of shuffled(rows, r => r.mint)) {
        if (left === 0 || picked.size >= count) return;
        if (picked.has(row.mint)) continue;
        picked.set(row.mint, row);
        left--;
      }
    };
    const spare: DatasetToken[] = [];
    for (const age of AGES) {
      const since = nowS - age * DAY_S;
      this.guard();
      const { data: page } = await this.d.helius.transactionsKept(PUMP_MINT_AUTHORITY, { since, until: since + 3600, limit: 100 }, keepCreations, creationsPageSchema, {});
      const launches = new Map<string, number>();
      for (const c of page.creations) launches.set(c.user, (launches.get(c.user) ?? 0) + 1);
      const row = (kind: string) => (c: (typeof page.creations)[number]): DatasetToken => ({ mint: c.mint, created_at: iso(c.at), kind });
      this.guard();
      const { data: migrated } = await this.d.helius.transactionsKept(MIGRATION_AUTHORITY, { since, until: since + 6 * 3600, limit: 100 }, keepMigrated, migratedPage, {});
      take(migrated.map(mint => ({ mint, kind: "migrated" })), perAge(1 / 3));
      take(page.creations.filter(c => (launches.get(c.user) ?? 0) > 1).map(row("repeat-creator")), perAge(1 / 6));
      take(page.creations.map(row("launched")), perAge(1 / 2));
      spare.push(...page.creations.map(row("launched")));
    }
    take(spare, count - picked.size);
    const tokens = [...picked.values()];
    await mkdir(this.d.dir, { recursive: true });
    await writeFile(this.tokensFile, `${JSON.stringify(tokens, null, 1)}\n`, { flag: "wx" }).catch((error: unknown) => {
      if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error(`${this.tokensFile} already exists: delete it to pick again, or use another --dir`);
      throw error;
    });
    return tokens;
  }

  /** Reads every launch not yet saved, a few at a time, until the credits are spent. */
  async pull(): Promise<{ saved: number; done: number; failed: { mint: string; why: string }[]; left: number; stopped: string | null }> {
    const tokens = await this.tokens();
    await mkdir(join(this.d.dir, "tokens"), { recursive: true });
    const pricesFile = join(this.d.dir, "sol-usd.json");
    const prices = new Map(await readJson(pricesFile, pricesSchema) ?? []);
    const markets = new ChainMarkets({
      helius: this.d.helius, sol: new SolPrices(this.d.helius, this.d.now, prices, this.guard), now: this.d.now,
      store: new FileTradeStore(join(this.d.dir, "trades")), maxPages: this.d.maxPages, maxAgeMs: Number.POSITIVE_INFINITY, guard: this.guard,
    });
    const waiting: DatasetToken[] = [];
    let done = 0, saved = 0, stopped: string | null = null;
    for (const token of tokens) {
      if ((await this.result(token.mint)) === undefined) waiting.push(token);
      else done++;
    }
    const failed: { mint: string; why: string }[] = [];
    const next = async (): Promise<void> => {
      for (let token = waiting.shift(); token !== undefined; token = waiting.shift()) {
        const why = await this.pullOne(token, markets);
        if (why === null) {
          saved++;
          this.d.log(`${done + saved}/${tokens.length} ${token.mint} · ${this.d.spent().toLocaleString("en-US")} credits`);
        } else if (this.d.spent() >= this.d.maxCredits) {
          stopped = `the run's ${this.d.maxCredits.toLocaleString("en-US")} credits were spent`;
          waiting.unshift(token);
          return;
        } else {
          failed.push({ mint: token.mint, why });
          this.d.log(`failed ${token.mint}: ${why}`);
        }
      }
    };
    await Promise.all(Array.from({ length: 3 }, next));
    await writeJson(pricesFile, [...prices].sort((a, b) => a[0] - b[0]));
    await this.summary(tokens);
    return { saved, done: done + saved, failed, left: tokens.length - done - saved - failed.length, stopped };
  }

  private async pullOne(token: DatasetToken, markets: ChainMarkets): Promise<string | null> {
    try {
      const created_at = token.created_at ?? (await this.createdAt(token.mint));
      this.guard();
      const r: ReadContext = { ...this.context(), markets };
      const { targets, sourceReads } = await targetsOfLaunches(r, "deployer", [{ mint: token.mint, created_at }]);
      if ((targets[0]?.supply ?? null) === null) return sourceReads[0]?.detail ?? "its supply could not be read";
      const read = await readMarketHistories(r, "deployer", targets, token.mint, { activeVolumePct: LIVE_DEFAULTS.launchActiveVolumePct, lookedUpPools: 1 });
      const history = read.histories.get(token.mint);
      if (history === undefined) return read.sourceReads[0]?.detail ?? "no history was read";
      const { pool } = await pumpAddresses(token.mint);
      await writeJson(this.file(token.mint), resultOf(token, created_at, history, pool));
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }

  /** When a pump.fun coin was created: the first transaction of its curve, which has to be its create. */
  private async createdAt(mint: string): Promise<string> {
    this.guard();
    const { bondingCurve } = await pumpAddresses(mint);
    const page = await this.d.helius.transactions(bondingCurve, { sortOrder: "asc", limit: 10, succeededOnly: true }, {});
    const create = page.data.data.find(tx => pumpCreate(tx, mint) !== null);
    if (create === undefined || create.blockTime === null) throw new Error("it is not a pump.fun coin, or its creation was not found");
    return iso(create.blockTime);
  }

  private file(mint: string): string { return join(this.d.dir, "tokens", `${mint}.json`); }
  result(mint: string): Promise<DatasetResult | undefined> { return readJson(this.file(mint), resultSchema); }

  private async summary(tokens: readonly DatasetToken[]): Promise<void> {
    const rows = [["mint", "kind", "created_at", "peak_market_cap_usd", "peak_at", "market_cap_usd", "last_active_at", "active_days", "migrated", "read_at"]];
    for (const token of tokens) {
      const r = await this.result(token.mint);
      if (r !== undefined) rows.push([r.mint, r.kind.replace(/[^\w -]/g, ""), r.created_at, r.peak_market_cap_usd?.value ?? "", r.peak_market_cap_usd?.at ?? "", r.market_cap_usd?.value ?? "", r.last_active_at ?? "", String(r.active_days), String(r.migrated), r.read_at]);
    }
    await writeFile(join(this.d.dir, "summary.csv"), `${rows.map(row => row.join(",")).join("\n")}\n`);
  }

  /** The dataset's figures next to CoinGecko's, now. Nothing CoinGecko answers is written anywhere. */
  async compare(coingecko: CoinGeckoMarkets, limit: number): Promise<{ compared: number; same_peak_day: number; same_last_active_day: number; median_peak_gap_pct: number | null }> {
    const rows: { gap: number | null; peakDay: boolean; lastDay: boolean }[] = [];
    for (const token of await this.tokens()) {
      if (rows.length >= limit) break;
      const ours = await this.result(token.mint);
      if (ours === undefined || ours.peak_market_cap_usd === null) continue;
      const r: ReadContext = { ...this.context(), markets: coingecko };
      const { targets } = await targetsOfLaunches(r, "deployer", [{ mint: token.mint, created_at: ours.created_at }]);
      const read = await readMarketHistories(r, "deployer", targets, token.mint, { activeVolumePct: LIVE_DEFAULTS.launchActiveVolumePct, lookedUpPools: 1 });
      const theirs = read.histories.get(token.mint);
      if (theirs === undefined || theirs.peak === null) {
        this.d.log(`${token.mint}: not compared, ${read.sourceReads[0]?.detail ?? "CoinGecko gives no peak"}`);
        continue;
      }
      const theirPeak = Number(theirs.peak.value);
      const gap = theirPeak > 0 ? (Number(ours.peak_market_cap_usd.value) / theirPeak - 1) * 100 : null;
      const row = { gap, peakDay: theirs.peak.at.slice(0, 10) === ours.peak_market_cap_usd.at.slice(0, 10), lastDay: theirs.last_active_at?.slice(0, 10) === ours.last_active_at?.slice(0, 10) };
      rows.push(row);
      this.d.log(`${token.mint}: peak ${gap === null ? "n/a" : `${gap >= 0 ? "+" : ""}${gap.toFixed(1)}%`} · same peak day ${row.peakDay ? "yes" : "no"} · same last active day ${row.lastDay ? "yes" : "no"}`);
    }
    const gaps = rows.flatMap(r => (r.gap === null ? [] : [Math.abs(r.gap)])).sort((a, b) => a - b);
    return { compared: rows.length, same_peak_day: rows.filter(r => r.peakDay).length, same_last_active_day: rows.filter(r => r.lastDay).length, median_peak_gap_pct: gaps[Math.floor(gaps.length / 2)] ?? null };
  }
}

const resultOf = (token: DatasetToken, created_at: string, h: MarketHistory, pool: string): DatasetResult => ({
  mint: token.mint, kind: token.kind, created_at, source: h.source, read_at: h.read_at,
  peak_market_cap_usd: h.peak, market_cap_usd: h.now, last_active_at: h.last_active_at, active_days: h.active_days, migrated: h.listed.includes(pool), path: h.path,
});

type Args = { dir: string; pick?: number; pull: boolean; compare?: number; maxCredits: number; maxPages: number };

export function parseArgs(argv: readonly string[]): Args {
  const args: Args = { dir: "data/markets", pull: false, maxCredits: 20_000, maxPages: 200 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const number = (): number => {
      const n = Number(argv[++i]);
      if (!Number.isInteger(n) || n < 1) throw new Error(`${a ?? ""} needs a whole number from 1`);
      return n;
    };
    if (a === "--") continue;
    if (a === "--dir") {
      const dir = argv[++i];
      if (dir === undefined || dir.startsWith("--")) throw new Error("--dir needs a folder");
      args.dir = dir;
    } else if (a === "--pick") args.pick = number();
    else if (a === "--pull") args.pull = true;
    else if (a === "--compare") args.compare = number();
    else if (a === "--max-credits") args.maxCredits = number();
    else if (a === "--max-pages") args.maxPages = number();
    else throw new Error(`unknown argument ${a ?? ""}`);
  }
  if (args.pick === undefined && !args.pull && args.compare === undefined) throw new Error("name a step: --pick N, --pull or --compare N");
  return args;
}

/** Raw answers are not kept: the trades read from the chain are, and nothing from CoinGecko is. */
const nothingKept: RawStore = {
  fresh: () => Promise.resolve(undefined),
  save: (_entry, fetchedAt) => Promise.resolve({ id: "not-kept", hash: "", fetchedAt }),
};

function open(config: AppConfig, args: Args): { dataset: MarketsDataset; http: ProviderHttp; spent: () => number } {
  const key = config.live.heliusApiKey;
  if (key === undefined) throw new Error("HELIUS_API_KEY is not set in api/.env");
  let credits = 0;
  const meter = new MemoryMeter(1);
  const http = new ProviderHttp({
    fetch, store: nothingKept, secrets: [key, ...(config.live.coingecko === null ? [] : [config.live.coingecko.apiKey])],
    meter: { record: call => { credits += call.credits; meter.record(call); } },
    timeoutMs: 60_000, retries: 4, backoffMs: 500, maxBackoffMs: 10_000, rateLimits: { helius: config.live.heliusRps, coingecko: config.live.coingecko?.rps ?? 8 },
  });
  const helius = new HeliusClient(http, key, config.live.heliusRpcUrl, { chain: 0, history: 0 });
  const spent = () => credits;
  return {
    http, spent,
    dataset: new MarketsDataset({ dir: args.dir, helius, dex: new DexScreenerClient(http, config.live.dexscreenerUrl, 0), now: () => new Date(), spent, maxCredits: args.maxCredits, maxPages: args.maxPages, log: line => process.stdout.write(`${line}\n`) }),
  };
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  loadDotEnv();
  const config = loadConfig(process.env);
  const { dataset, http, spent } = open(config, args);
  const out = (value: unknown) => process.stdout.write(`${JSON.stringify(value, null, 1)}\n`);
  if (args.pick !== undefined) out({ picked: (await dataset.pick(args.pick)).length });
  if (args.pull) out(await dataset.pull());
  if (args.compare !== undefined) {
    const c = config.live.coingecko;
    if (c === null) throw new Error("--compare needs COINGECKO_ENABLED=true and its key in api/.env");
    out(await dataset.compare(new CoinGeckoMarkets(new CoinGeckoClient(http, c.url, c.apiKey, 0)), args.compare));
  }
  out({ credits_spent: spent() });
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
