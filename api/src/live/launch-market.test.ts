import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CoinGeckoClient } from "../providers/coingecko.js";
import { CoinGeckoMarkets } from "../providers/coingecko-markets.js";
import { DexScreenerClient } from "../providers/dexscreener.js";
import { HeliusClient } from "../providers/helius.js";
import { ProviderHttp } from "../providers/http.js";
import type { Candle, MarketHistorySource, MarketPool } from "../providers/market-history.js";
import { MemoryMeter } from "../providers/meter.js";
import { MemoryRawStore } from "../providers/raw-store.js";
import { replayFetch, requestKey, type Recording } from "../testing/replay.js";
import { usdValueSchema } from "../domain/primitives.js";
import { historyOf, mergeDays, pathOf, pumpPools, readMarketHistories, targetsOfLaunches, usdText, type MarketTarget } from "./launch-market.js";
import type { ReadContext } from "./read-context.js";

/*
 * The market after launch (ADR 0037), on real mainnet answers recorded once
 * (fixtures/coingecko-launch-markets.json): four pump.fun launches, one Helius read of their mints and
 * CoinGecko's pools and daily candles. Peaks and last active days were checked against meme-autopsy's
 * reconstruction from the chain (Desk: peak and death on 2026-11-16; Pockyify: peak on 2026-11-12). Each
 * peak is a day with real volume ($6K to $144K), not one stray trade.
 */

const recording = JSON.parse(readFileSync(new URL("./fixtures/coingecko-launch-markets.json", import.meta.url), "utf8")) as Recording;
const LAUNCHES = [
  { mint: "GTPVxLWnE5Q8WD6CpcGq6Gvn3bYGn8SgmL4Z6Bk3pump", created_at: "2026-11-12T21:13:41Z" },
  { mint: "27TZHg6H1FScBfenSb2PLzHipC3VrFUGWQg12xmppump", created_at: "2026-11-12T22:31:27Z" },
  { mint: "96KRBho9BNtvQYX8dDcUtNe14RQafTGZqHtBBjUipump", created_at: "2026-07-24T10:51:36Z" },
  { mint: "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump", created_at: "2025-10-09T08:53:03Z" },
];
const OPTIONS = { activeVolumePct: 1, lookedUpPools: 3 };

function reader(options: { coingecko?: boolean; fail?: (key: string) => boolean; status?: (key: string) => number | undefined } = {}): { r: ReadContext; asked: string[] } {
  const asked: string[] = [];
  const replay = replayFetch(recording, key => {
    const status = options.status?.(key) ?? (options.fail?.(key) === true ? 500 : undefined);
    return status === undefined ? undefined : new Response("upstream error", { status });
  });
  const http = new ProviderHttp({
    fetch: async (input, init) => {
      asked.push(requestKey(input, init));
      return replay(input, init);
    },
    store: new MemoryRawStore(),
    meter: new MemoryMeter(),
    secrets: [],
    timeoutMs: 1000,
    retries: 0,
    backoffMs: 1,
    maxBackoffMs: 1,
    rateLimits: {},
    now: () => new Date("2026-12-02T18:00:00Z"),
  });
  return {
    asked,
    r: {
      helius: new HeliusClient(http, "key", "https://mainnet.helius-rpc.com/", { chain: 0, history: 0 }),
      dex: new DexScreenerClient(http, "https://api.dexscreener.com/", 0),
      ...(options.coingecko === false ? {} : { markets: new CoinGeckoMarkets(new CoinGeckoClient(http, "https://pro-api.coingecko.com/api/v3/", "cg-test-key", 0)) }),
      ctx: {},
      now: () => new Date("2026-12-02T18:00:00Z"),
      raws: new Map(),
    },
  };
}

async function read(options: Parameters<typeof reader>[0] = {}) {
  const { r, asked } = reader(options);
  const targets = await targetsOfLaunches(r, "deployer", LAUNCHES);
  const histories = await readMarketHistories(r, "deployer", targets.targets, "the earlier launches", OPTIONS);
  return { targets, histories, asked };
}

describe("market history of earlier launches (ADR 0037)", () => {
  it("derives each launch's pools and reads its supply from the chain", async () => {
    const { targets } = await read();
    expect(targets.sourceReads).toEqual([]);
    const desk = targets.targets.find(t => t.mint.startsWith("27TZ"));
    /* Desk's supply is not 1B: about 35.9M tokens were burned (meme-autopsy). */
    expect(desk?.supply).toEqual({ raw: 964_148_381_444_326n, decimals: 6 });
    expect(desk?.pools).toEqual(await pumpPools(desk?.mint ?? ""));
  });

  it("reads the peak, the market cap now and the last active day of each one", async () => {
    const { histories } = await read();
    expect(histories.sourceReads).toEqual([]);
    const by = (prefix: string) => [...histories.histories.values()].find(h => h.mint.startsWith(prefix));
    expect(by("27TZ")).toMatchObject({ peak: { value: "38988.78", at: "2026-11-16T00:00:00Z" }, now: { value: "1359.46" }, last_active_at: "2026-11-16T00:00:00Z", active_days: 3, source: "coingecko" });
    expect(by("GTPV")).toMatchObject({ peak: { value: "16497.92", at: "2026-11-12T00:00:00Z" }, last_active_at: "2026-11-26T00:00:00Z", active_days: 4 });
    expect(by("9XUC")).toMatchObject({ peak: { value: "9091.49", at: "2025-10-09T00:00:00Z" }, last_active_at: "2025-10-09T00:00:00Z", active_days: 1 });
    expect(by("96KR")?.active_days).toBe(21);
  });

  it("asks once which pools exist, and the candles only of the ones that do", async () => {
    const { asked } = await read();
    const coingecko = asked.filter(k => k.startsWith("pro-api.coingecko.com"));
    expect(coingecko.filter(k => k.includes("/pools/multi/"))).toHaveLength(1);
    /* The four curves, and the PumpSwap pools of the two that migrated (Desk; UTANG on 2026-11-28), never BARCORE's, which does not exist. */
    expect(coingecko.filter(k => k.includes("/ohlcv/day"))).toHaveLength(6);
    expect(coingecko.some(k => k.includes("2hWndb9Hzuyw7zdM9jwvzAa2moEnSi7QVV12Qxg6nnKg/ohlcv"))).toBe(false);
  });

  it("keeps no key in the recording", () => {
    const text = JSON.stringify(recording);
    expect(text).not.toMatch(/CG-[A-Za-z0-9]{10,}|api-key=|x-cg-pro-api-key/);
  });

  it("off: asks nobody and says so, naming no vendor, as a source read", async () => {
    const { r, asked } = reader({ coingecko: false });
    const read = await readMarketHistories(r, "deployer", LAUNCHES.map(l => ({ ...l, supply: null, pools: [] })), "the earlier launches", OPTIONS);
    expect(read.histories.size).toBe(0);
    expect(read.sourceReads).toEqual([
      { module: "deployer", what: "the peak market cap and last active day of the earlier launches", outcome: "not_queried", detail: "no market history source is on in this deployment", source: "market-history", read_at: "2026-12-02T18:00:00Z" },
    ]);
    expect(asked).toEqual([]);
  });

  it("a pool that fails leaves its launch without a history, never a partial peak", async () => {
    const { histories } = await read({ fail: key => key.includes("6dyCW5zwuHbPEJtEMuiqtScjrH4Tdg8E2QTc6cveoguW/ohlcv") });
    expect([...histories.histories.keys()].some(m => m.startsWith("27TZ"))).toBe(false);
    expect(histories.histories.size).toBe(3);
    expect([...histories.quotes?.values() ?? []]).toEqual([{ value: "1359.46", read_at: "2026-12-02T18:00:00Z", source: "coingecko" }]);
    expect(histories.sourceReads).toHaveLength(1);
    expect(histories.sourceReads[0]).toMatchObject({ module: "deployer", outcome: "error", source: "coingecko" });
    /* The survival study (ADR 0038) tells a failed read apart from a token CoinGecko does not list. */
    expect([...histories.failed].map(m => m.slice(0, 4))).toEqual(["27TZ"]);
    expect(histories.unlisted.size).toBe(0);
  });
});

describe("CoinGecko refusing the key, or not knowing a token", () => {
  const SUBJECT = "the peak market cap and last active day of the earlier launches";
  const coingeckoCalls = (asked: string[]) => asked.filter(key => key.includes("coingecko.com"));

  it("a refused key (its access ended) is one open gap, as when it is off, and nothing more is asked of it", async () => {
    const { histories, asked } = await read({ status: key => (key.includes("coingecko.com") ? 401 : undefined) });
    expect(histories.histories.size).toBe(0);
    expect(histories.sourceReads).toEqual([
      { module: "deployer", what: SUBJECT, outcome: "not_queried", detail: expect.stringContaining("refused this deployment's key (HTTP 401)") as unknown, source: "coingecko", read_at: "2026-12-02T18:00:00Z" },
    ]);
    expect(coingeckoCalls(asked)).toHaveLength(1);
  });

  it("refused while reading the candles: no history is kept from the reads before it", async () => {
    const { histories, asked } = await read({ status: key => (key.includes("/ohlcv/") ? 403 : undefined) });
    expect(histories.histories.size).toBe(0);
    expect(histories.sourceReads).toEqual([expect.objectContaining({ what: SUBJECT, outcome: "not_queried", detail: expect.stringContaining("HTTP 403") as unknown })]);
    expect(coingeckoCalls(asked).some(key => key.includes("/ohlcv/"))).toBe(true);
  });

  const looked = async (status: number) => {
    const { r } = reader({ status: key => (key.includes("/tokens/") ? status : undefined) });
    const target: MarketTarget = { mint: "4WSZkN6p4wfqGqQSwTnvpCTnjNMdazDebYQJu14nmeta", created_at: "2026-11-20T10:00:00Z", supply: { raw: 10n ** 15n, decimals: 6 }, pools: null };
    return readMarketHistories(r, "overview", [target], "FINAL", OPTIONS);
  };

  it("a token CoinGecko does not know (404) has no pool listed: an open gap, not a failure to retry", async () => {
    const { histories, sourceReads, unlisted, failed } = await looked(404);
    expect(histories.size).toBe(0);
    expect([...unlisted]).toEqual(["4WSZkN6p4wfqGqQSwTnvpCTnjNMdazDebYQJu14nmeta"]);
    expect(failed.size).toBe(0);
    expect(sourceReads).toEqual([expect.objectContaining({ module: "overview", what: "the peak market cap and last active day of FINAL", outcome: "not_found", detail: "CoinGecko lists no pool for this token" })]);
  });

  it("a server error looking its pools up is still a failure the next refresh retries", async () => {
    const { sourceReads, failed, unlisted } = await looked(500);
    expect(sourceReads).toEqual([expect.objectContaining({ module: "overview", what: "the pools of FINAL", outcome: "error" })]);
    expect([...failed]).toEqual(["4WSZkN6p4wfqGqQSwTnvpCTnjNMdazDebYQJu14nmeta"]);
    expect(unlisted.size).toBe(0);
  });
});

describe("another provider behind the port (ADR 0045)", () => {
  const SUBJECT = "the peak market cap and last active day of TOKEN";
  const at = new Date("2026-12-02T18:00:00Z");
  const answer = <T>(data: T) => Promise.resolve({ data, raw: { id: "raw", provider: "other", fetchedAt: at } as never, cached: false });
  const day = (iso: string) => Date.parse(iso) / 1000;
  const other = (pools: MarketPool[], calls: string[]): MarketHistorySource => ({
    id: "other",
    name: "Other Markets",
    poolsPerCall: 1,
    candlesPerAnswer: 3,
    pools: wanted => (calls.push(wanted.map(w => w.address).join(",")), answer(pools.filter(p => wanted.some(w => w.address === p.address)))),
    tokenPools: () => answer(pools),
    dailyCandles: () => answer<Candle[]>([[day("2026-12-01T00:00:00Z"), 1, 0.0002, 1, 1, 500], [day("2026-12-02T00:00:00Z"), 1, 0.0001, 1, 1, 400]]),
    hourlyCandles: () => answer<Candle[]>([]),
  });
  const target: MarketTarget = { mint: "MINT", created_at: "2026-12-01T10:00:00Z", supply: { raw: 1_000_000_000_000_000n, decimals: 6 }, pools: ["CURVE", "POOL"] };

  it("fills the same history, signed with its own id and read in its own batches", async () => {
    const { r, asked } = reader({ coingecko: false });
    const calls: string[] = [];
    const markets = other([{ address: "CURVE", mint: "MINT", priceUsd: "0.0001", reserveUsd: 10 }], calls);
    const read = await readMarketHistories({ ...r, markets }, "overview", [target], "TOKEN", OPTIONS);
    expect(read.histories.get("MINT")).toMatchObject({ source: "other", pool: "CURVE", peak: { value: "200000", at: "2026-12-01T00:00:00Z" }, now: { value: "100000" }, last_active_at: "2026-12-02T00:00:00Z" });
    expect(calls).toEqual(["CURVE", "POOL"]);
    expect(asked).toEqual([]);
  });

  it("a token it does not list is a gap in its own name", async () => {
    const { r } = reader({ coingecko: false });
    const read = await readMarketHistories({ ...r, markets: other([], []) }, "overview", [target], "TOKEN", OPTIONS);
    expect(read.sourceReads).toEqual([{ module: "overview", what: SUBJECT, outcome: "not_found", detail: "Other Markets lists no pool for this token", source: "other", read_at: "2026-12-02T18:00:00Z" }]);
  });
});

describe("history from candles", () => {
  const day = (iso: string) => Date.parse(iso) / 1000;
  const candle = (iso: string, high: number, volume: number): Candle => [day(iso), high, high, high, high, volume];
  const pool = (address: string, price: string, reserve: string): MarketPool => ({ address, mint: "MINT", priceUsd: price, reserveUsd: reserve });
  const target: MarketTarget = { mint: "MINT", created_at: "2026-03-01T10:00:00Z", supply: { raw: 1_000_000_000_000_000n, decimals: 6 }, pools: ["CURVE", "POOL"] };
  const read = { source: "coingecko", read_at: "2026-12-02T18:00:00Z" };

  it("merges the curve and the pool by day: the higher high, the summed volume", () => {
    const days = mergeDays([[candle("2026-03-02T00:00:00Z", 0.0002, 1000)], [candle("2026-03-02T00:00:00Z", 0.0003, 500), candle("2026-03-03T00:00:00Z", 0.0001, 10)]]);
    expect(days.map(d => [d.high, d.volume])).toEqual([[0.0003, 1500], [0.0001, 10]]);
  });

  it("a day under 1% of the busiest day's volume is not active: dust trades do not keep a launch alive", () => {
    const days = mergeDays([[candle("2026-03-01T00:00:00Z", 0.0003, 10_000), candle("2026-03-04T00:00:00Z", 0.0001, 100), candle("2026-03-20T00:00:00Z", 0.00001, 99.99)]]);
    const h = historyOf(target, days, [pool("CURVE", "0.000002", "10"), pool("POOL", "0.000004", "900")], 1, read);
    expect(h).toEqual({ mint: "MINT", peak: { value: "300000", at: "2026-03-01T00:00:00Z" }, now: { value: "4000" }, last_active_at: "2026-03-04T00:00:00Z", active_days: 2, path: [[0, 1000], [3, 333], [19, 33]], pool: "POOL", listed: ["CURVE", "POOL"], ...read });
  });

  it("without the supply, no market cap is said", () => {
    const h = historyOf({ ...target, supply: null }, mergeDays([[candle("2026-03-01T00:00:00Z", 1, 1)]]), [pool("CURVE", "1", "1")], 1, read);
    expect(h.peak).toBeNull();
    expect(h.now).toBeNull();
    expect(h.last_active_at).toBe("2026-03-01T00:00:00Z");
  });

  it("keeps the first 30 days' shape in thousandths of the peak, counted from the creation day (ADR 0038)", () => {
    /* Created 2026-03-01 10:00: that day is day 0 even though its candle starts before the creation. */
    const days = mergeDays([[candle("2026-03-01T00:00:00Z", 0.0001, 5), candle("2026-03-02T00:00:00Z", 0.0004, 50), candle("2026-03-31T00:00:00Z", 0.0002, 1), candle("2026-04-01T00:00:00Z", 0.0003, 1)]]);
    expect(historyOf(target, days, [], 1, read).path).toEqual([[0, 250], [1, 1000], [30, 500]]);
    expect(pathOf("2026-03-01T10:00:00Z", [], undefined)).toEqual([]);
    expect(pathOf("2026-03-01T10:00:00Z", [{ at: Date.parse("2026-03-01T00:00:00Z") / 1000, high: 0 }], 0)).toEqual([]);
  });

  it("writes USD amounts as the facts keep them", () => {
    expect([usdText(9091.4938), usdText(100), usdText(10.5), usdText(0.001)]).toEqual(["9091.49", "100", "10.5", "0"]);
  });

  it("a glitched price on a huge supply is still a figure the facts keep, never an exponent that fails the module", () => {
    expect(usdText(1.5e21)).toBe("1500000000000000000000");
    const huge = historyOf(target, mergeDays([[candle("2026-03-01T00:00:00Z", 1e13, 1)]]), [pool("CURVE", "1e13", "1")], 1, read);
    expect(huge.peak?.value).toBe("10000000000000000000000");
    expect(usdValueSchema.safeParse(huge.peak?.value).success).toBe(true);
    expect(usdValueSchema.safeParse(huge.now?.value).success).toBe(true);
    /* Past what a number holds: no figure, rather than a made-up one. */
    const beyond = historyOf(target, mergeDays([[candle("2026-03-01T00:00:00Z", Number.MAX_VALUE, 1)]]), [pool("CURVE", "1", "1")], 1, read);
    expect(beyond.peak).toBeNull();
    expect(beyond.now).toEqual({ value: "1000000000" });
  });
});
