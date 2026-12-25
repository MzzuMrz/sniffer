import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getAddressEncoder, address } from "@solana/kit";
import { afterEach, describe, expect, it } from "vitest";
import { fullTransactionSchema, type FullTransaction, type HeliusClient } from "../providers/helius.js";
import { MarketsDataset, parseArgs } from "../tools/markets.js";
import type { Recording } from "../testing/replay.js";
import { ChainMarkets } from "./chain-markets.js";
import { curveTrades, FileTradeStore, MemoryTradeStore, poolTrades } from "./chain-trades.js";
import { readMarketHistories } from "./launch-market.js";
import { PUMP_AMM_PROGRAM, PUMP_PROGRAM, WSOL_MINT, pumpAddresses } from "./pump.js";
import { SOL_USDC_POOL, SolPrices } from "./sol-price.js";
import { isPumpMigration, pumpCreate } from "./transactions.js";

/*
 * Market history from the chain (ADR 0046), on BARCORE's real first transactions (fixtures/
 * 9XUC-spl-curve.json, not all of its trades) and real PumpSwap trades recorded with them. CoinGecko's
 * recorded daily candle of the same curve opens at 6.344e-6 USD: with this reader's first price that is
 * SOL at $219.7 on 2025-10-09.
 */

const MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const CURVE = "FW8NqQrx2sSG8aUGHnCyCNRpS5vFmVWKou7bVYGjiP8G";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL_VAULT = "DQyrAcCrDXQ7NeoqGgDCZwBvWDcYmFCjSb9JtteuvPpz", USDC_VAULT = "HLmqeL62xR1QoZ1HKKbXRrdN1p3phKpxRMb2VVopvBBz";
const recording = JSON.parse(readFileSync(new URL("./fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
const recorded = new Map<string, FullTransaction>();
for (const request of recording.requests) {
  const rows = (request.body as { result?: { data?: unknown } } | null)?.result?.data;
  for (const raw of Array.isArray(rows) ? rows : []) {
    const tx = fullTransactionSchema.safeParse(raw);
    if (tx.success) recorded.set(tx.data.transaction.signatures[0] ?? "", tx.data);
  }
}
const curveTxs = [...recorded.values()].filter(tx => curveTrades(tx, MINT).length > 0).sort((a, b) => (a.blockTime ?? 0) - (b.blockTime ?? 0));
const NOW = new Date("2025-10-20T12:00:00Z");
const SOL_USD = 220;

const bytes = (size: number, fields: Record<number, bigint | string | number>): string => {
  const out = Buffer.alloc(size);
  for (const [offset, value] of Object.entries(fields)) {
    if (typeof value === "bigint") out.writeBigUInt64LE(value, Number(offset));
    else if (typeof value === "string") out.set(getAddressEncoder().encode(address(value)), Number(offset));
    else out.writeUInt8(value, Number(offset));
  }
  return out.toString("base64");
};
const account = (owner: string, data: unknown) => ({ lamports: 1, owner, executable: false, data });

const solTrade = (at: number, usd: number) => ({
  slot: 1, blockTime: at,
  transaction: { signatures: ["s"], message: { accountKeys: [SOL_VAULT, USDC_VAULT].map(pubkey => ({ pubkey, signer: false, writable: true })), instructions: [] } },
  meta: {
    err: null, fee: 1,
    preTokenBalances: [{ accountIndex: 0, mint: WSOL_MINT, uiTokenAmount: { amount: "1000000000000", decimals: 9 } }, { accountIndex: 1, mint: USDC, uiTokenAmount: { amount: "500000000", decimals: 6 } }],
    postTokenBalances: [{ accountIndex: 0, mint: WSOL_MINT, uiTokenAmount: { amount: "1001000000000", decimals: 9 } }, { accountIndex: 1, mint: USDC, uiTokenAmount: { amount: String(500_000_000 - usd * 1e6), decimals: 6 } }],
  },
});

/** Helius as this reader sees it: accounts by address, and an address's transactions in pages. */
function chain(options: { page?: number; accounts?: Record<string, unknown>; txs?: Record<string, FullTransaction[]> } = {}) {
  const page = options.page ?? 100;
  const asked: { address: string; since: number; token?: string }[] = [];
  const accounts: Record<string, unknown> = {
    [CURVE]: account(PUMP_PROGRAM, [bytes(83, { 8: 900_000_000_000_000n, 16: 36_000_000_000n, 32: 6_000_000_000n, 48: 0 }), "base64"]),
    [SOL_USDC_POOL]: account("675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8", [bytes(752, { 336: SOL_VAULT, 368: USDC_VAULT, 400: WSOL_MINT, 432: USDC }), "base64"]),
    [MINT]: account("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", { program: "spl-token", parsed: { type: "mint", info: { decimals: 6, supply: "1000000000000000" } } }),
    ...options.accounts,
  };
  const raw = { id: "raw", hash: "h", fetchedAt: NOW };
  const txs: Record<string, FullTransaction[]> = { [CURVE]: curveTxs, ...options.txs };
  const helius = {
    multipleAccounts: (wanted: string[]) => Promise.resolve({ data: { context: { slot: 1 }, value: wanted.map(a => accounts[a] ?? null) }, raw, cached: false }),
    transactions: () => Promise.resolve({ data: { data: [...recorded.values()].filter(tx => tx.transaction.message.accountKeys.some(k => k.pubkey === CURVE)).sort((a, b) => a.slot - b.slot) }, raw, cached: false }),
    transactionsKept: (of: string, o: { since: number; until: number; paginationToken?: string }, keep: (r: unknown) => unknown) => {
      asked.push({ address: of, since: o.since, ...(o.paginationToken === undefined ? {} : { token: o.paginationToken }) });
      if (of === SOL_USDC_POOL) return Promise.resolve({ data: keep({ data: [solTrade(o.since + 1, SOL_USD)] }), raw, cached: false });
      const all = (txs[of] ?? []).filter(tx => (tx.blockTime ?? 0) >= o.since && (tx.blockTime ?? 0) <= o.until);
      const from = Number(o.paginationToken ?? 0);
      return Promise.resolve({ data: keep({ data: all.slice(from, from + page), paginationToken: from + page < all.length ? String(from + page) : null }), raw, cached: false });
    },
  } as unknown as HeliusClient;
  return { helius, asked };
}
const markets = (c: ReturnType<typeof chain>, o: Partial<ConstructorParameters<typeof ChainMarkets>[0]> = {}) =>
  new ChainMarkets({ helius: c.helius, sol: new SolPrices(c.helius, () => NOW), now: () => NOW, maxPages: 50, maxAgeMs: 60_000, ...o });
const target = async () => {
  const { bondingCurve, pool } = await pumpAddresses(MINT);
  return { mint: MINT, created_at: "2025-10-09T08:53:03Z", supply: { raw: 1_000_000_000_000_000n, decimals: 6 }, pools: [bondingCurve, pool] };
};
const OPTIONS = { activeVolumePct: 1, lookedUpPools: 1 };
const dirs: string[] = [];
const folder = async () => {
  const dir = await mkdtemp(join(tmpdir(), "markets-"));
  dirs.push(dir);
  return dir;
};
afterEach(async () => { for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true }); });

describe("trades from real transactions", () => {
  it("prices each curve buy by the program's event, agreeing with CoinGecko's recorded open", () => {
    const trades = curveTxs.flatMap(tx => curveTrades(tx, MINT));
    expect(trades).toHaveLength(12);
    const open = trades[0]?.[1] ?? 0;
    expect(6.3443933380638645e-6 / open).toBeGreaterThan(215);
    expect(6.3443933380638645e-6 / open).toBeLessThan(225);
    expect(curveTxs.flatMap(tx => curveTrades(tx, WSOL_MINT))).toEqual([]);
  });

  it("prices PumpSwap trades by the pool's balances", () => {
    const found = [...recorded.values()].flatMap(tx => {
      const swap = [...tx.transaction.message.instructions, ...(tx.meta?.innerInstructions ?? []).flatMap(g => g.instructions)].find(i => i.programId === PUMP_AMM_PROGRAM && (i.accounts?.length ?? 0) > 10 && i.accounts?.[4] === WSOL_MINT);
      return swap?.accounts === undefined ? [] : poolTrades(tx, swap.accounts[0] ?? "", swap.accounts[3] ?? "");
    });
    expect(found.length).toBeGreaterThan(5);
    expect(found.every(([, price, volume]) => price !== null && price > 0 && volume > 0)).toBe(true);
  });

  const moved = (sol: [number, number], tokens: [number, number]): FullTransaction => {
    const row = (mint: string, amount: number, decimals: number) => ({ accountIndex: 0, mint, owner: "POOL", uiTokenAmount: { amount: String(amount), decimals } });
    return { slot: 1, blockTime: 5, transaction: { signatures: ["x"], message: { accountKeys: [], instructions: [] } }, meta: { err: null, fee: 1, preTokenBalances: [row(WSOL_MINT, sol[0] * 1e9, 9), row("M", tokens[0] * 1e6, 6)], postTokenBalances: [row(WSOL_MINT, sol[1] * 1e9, 9), row("M", tokens[1] * 1e6, 6)] } };
  };
  it("liquidity is not a trade, and a round trip in one transaction gives volume but no price", () => {
    expect(poolTrades(moved([10, 20], [1000, 2000]), "POOL", "M")).toEqual([]);
    expect(poolTrades(moved([10, 11], [1000, 910]), "POOL", "M")).toEqual([[5, 1 / 90, 1]]);
    expect(poolTrades(moved([10, 11], [1000, 999.9]), "POOL", "M")).toEqual([[5, null, 1]]);
  });
});

describe("the chain behind the port", () => {
  it("fills the same history a case reads, with no pool link and its own source", async () => {
    const c = chain();
    const read = await readMarketHistories({ helius: c.helius, dex: undefined as never, ctx: {}, now: () => NOW, raws: new Map(), markets: markets(c) }, "deployer", [await target()], "BARCORE", OPTIONS);
    expect(read.sourceReads).toEqual([]);
    const h = read.histories.get(MINT);
    expect(h).toMatchObject({ source: "solana-trades", pool: CURVE, listed: [CURVE], last_active_at: "2025-10-09T00:00:00Z", active_days: 1, peak: { value: "8350.82", at: "2025-10-09T00:00:00Z" }, now: { value: "8800" }, path: [[0, 1000]] });
  });

  it("a cut read goes on where it stopped, and a saved one only asks for what is new", async () => {
    const store = new MemoryTradeStore();
    const c = chain({ page: 1 });
    const pages = curveTxs.length;
    const first = markets(c, { store, maxPages: 2 });
    await first.pools([{ address: CURVE, mint: MINT }], {});
    await expect(first.trades(CURVE, {})).rejects.toThrow("not complete");
    const rest = markets(c, { store });
    await rest.pools([{ address: CURVE, mint: MINT }], {});
    const saved = await rest.trades(CURVE, {});
    expect(saved.trades).toHaveLength(12);
    expect(c.asked.filter(a => a.address === CURVE)).toHaveLength(pages);
    await rest.trades(CURVE, {});
    expect(c.asked.filter(a => a.address === CURVE)).toHaveLength(pages);

    const later = new Date(NOW.getTime() + 3_600_000);
    const updated = markets(c, { store, now: () => later });
    await updated.pools([{ address: CURVE, mint: MINT }], {});
    expect((await updated.trades(CURVE, {})).trades).toHaveLength(12);
    expect(c.asked.filter(a => a.address === CURVE).at(-1)).toEqual({ address: CURVE, since: saved.until + 1 });
  });

  it("a coin not paired with SOL is said not to be priced, never priced wrong", async () => {
    const c = chain({ accounts: { [CURVE]: account(PUMP_PROGRAM, [bytes(115, { 8: 9n, 16: 3n, 83: USDC }), "base64"]) } });
    const read = await readMarketHistories({ helius: c.helius, dex: undefined as never, ctx: {}, now: () => NOW, raws: new Map(), markets: markets(c) }, "deployer", [await target()], "BARCORE", OPTIONS);
    expect(read.histories.size).toBe(0);
    expect(read.sourceReads[0]).toMatchObject({ outcome: "error", detail: expect.stringContaining("not paired with SOL") as unknown });
  });

  it("adds the pool's virtual reserves to its price", async () => {
    const { pool } = await pumpAddresses(MINT);
    const data = bytes(261, { 43: MINT, 75: WSOL_MINT, 139: SOL_VAULT, 171: USDC_VAULT, 245: 20_000_000_000n });
    const held = (amount: bigint) => account("T", [bytes(165, { 64: amount }), "base64"]);
    const c = chain({ accounts: { [pool]: account(PUMP_AMM_PROGRAM, [data, "base64"]), [SOL_VAULT]: held(200_000_000_000_000n), [USDC_VAULT]: held(80_000_000_000n) } });
    const { data: pools } = await markets(c).pools([{ address: pool, mint: MINT }], {});
    expect(pools[0]?.priceUsd).toBeCloseTo((100 / 200_000_000) * SOL_USD, 12);
    expect(pools[0]?.reserveUsd).toBeCloseTo(160 * SOL_USD, 6);
  });

  it("does not derive a dollar from an account that is not the SOL/USDC pool", async () => {
    const c = chain({ accounts: { [SOL_USDC_POOL]: account("x", [bytes(752, { 400: USDC, 432: WSOL_MINT }), "base64"]) } });
    await expect(new SolPrices(c.helius, () => NOW).at(1_760_000_000, {})).rejects.toThrow("expected layout");
  });
});

describe("pnpm markets:pull", () => {
  const dataset = (dir: string, c: ReturnType<typeof chain>, o: { spent?: () => number; maxCredits?: number } = {}) =>
    new MarketsDataset({ dir, helius: c.helius, dex: undefined as never, now: () => NOW, spent: o.spent ?? (() => 0), maxCredits: o.maxCredits ?? 1000, maxPages: 50, log: () => {} });

  it("saves each launch once, finding its creation when it is not given", async () => {
    const dir = await folder();
    await writeFile(join(dir, "tokens.json"), JSON.stringify([{ mint: MINT }]));
    const c = chain();
    expect(await dataset(dir, c).pull()).toEqual({ saved: 1, done: 1, failed: [], left: 0, stopped: null });
    expect(await dataset(dir, c).result(MINT)).toMatchObject({ created_at: "2025-10-09T08:53:03Z", kind: "chosen", migrated: false, peak_market_cap_usd: { value: "8350.82" } });
    expect((await new FileTradeStore(join(dir, "trades")).load(CURVE))?.trades).toHaveLength(12);
    expect((await readFile(join(dir, "summary.csv"), "utf8")).split("\n")[1]).toMatch(new RegExp(`^${MINT},chosen,`));
    const asked = c.asked.length;
    expect(await dataset(dir, c).pull()).toMatchObject({ saved: 0, done: 1 });
    expect(c.asked).toHaveLength(asked);
  });

  it("stops at its credits without calling the launch failed, and goes on in the next run", async () => {
    const dir = await folder();
    await writeFile(join(dir, "tokens.json"), JSON.stringify([{ mint: MINT }]));
    const c = chain({ page: 1 });
    const spent = () => c.asked.length * 10;
    expect(await dataset(dir, c, { spent, maxCredits: 40 }).pull()).toMatchObject({ saved: 0, failed: [], left: 1, stopped: expect.stringContaining("40 credits") as unknown });
    expect(await dataset(dir, c, { spent, maxCredits: 1000 }).pull()).toMatchObject({ saved: 1, left: 0 });
    expect(c.asked.filter(a => a.address === CURVE)).toHaveLength(curveTxs.length);
  });

  it("picks launches and migrations of several ages, and never picks over a list", async () => {
    const dir = await folder();
    const fud = JSON.parse(readFileSync(new URL("./fixtures/fud-case.json", import.meta.url), "utf8")) as { mint: string; transactions: unknown[] };
    const migration = fud.transactions.map(t => fullTransactionSchema.safeParse(t)).flatMap(t => (t.success && isPumpMigration(t.data) ? [t.data] : []))[0];
    const create = curveTxs.find(tx => pumpCreate(tx, MINT) !== null);
    if (migration === undefined || create === undefined) throw new Error("the fixtures lost their create or migration");
    const at = Math.floor(NOW.getTime() / 1000) - 9 * 86_400 + 60;
    const c = chain({ txs: { TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM: [{ ...create, blockTime: at }], "39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg": [{ ...migration, blockTime: at }] } });
    const picked = await dataset(dir, c).pick(10);
    expect(picked).toEqual([{ mint: fud.mint, kind: "migrated" }, { mint: MINT, created_at: new Date(at * 1000).toISOString().replace(".000Z", "Z"), kind: "launched" }]);
    expect(await dataset(dir, c).tokens()).toEqual(picked);
    await expect(dataset(dir, c).pick(10)).rejects.toThrow("already exists");
  });

  it("refuses a run with no step or a bad number", () => {
    expect(() => parseArgs([])).toThrow("name a step");
    expect(() => parseArgs(["--pick", "x"])).toThrow("whole number");
    expect(parseArgs(["--", "--pull", "--max-credits", "500"])).toMatchObject({ pull: true, maxCredits: 500, dir: "data/markets" });
  });
});
