import { getAddressDecoder } from "@solana/kit";
import { z } from "zod";
import { CHAIN_MARKETS } from "../domain/market-history-sources.js";
import type { HeliusClient, RpcAccount } from "../providers/helius.js";
import type { Fetched } from "../providers/http.js";
import type { Candle, MarketHistorySource, MarketPool, PoolRef } from "../providers/market-history.js";
import type { CallContext } from "../providers/meter.js";
import { curveTrades, keepTrades, MemoryTradeStore, poolTrades, PUMP_UNIT, tradesPageSchema, type SavedTrades, type TradesPage, type TradeStore } from "./chain-trades.js";
import { base64Bytes, decodeBondingCurve, PUMP_AMM_PROGRAM, PUMP_PROGRAM, pumpAddresses, WSOL_MINT } from "./pump.js";
import type { SolPrices } from "./sol-price.js";

const DAY_S = 86_400;
const HOUR_S = 3600;
const PAGE = 100;
type Known = { mint: string; market: "curve" | "pool"; quote: string };

export type ChainMarketsOptions = {
  helius: HeliusClient;
  sol: SolPrices;
  now: () => Date;
  store?: TradeStore;
  /** Pages of 100 transactions read per pool and call (10 credits each); past it, the read stops and says so. */
  maxPages: number;
  /** A saved read younger than this is used as it is; an older one is brought up to date. */
  maxAgeMs: number;
  /** Throws when nothing more may be spent; called before each paid request. */
  guard?: () => void;
};

/**
 * Market history from the chain (ADR 0046): the trades of a pump.fun coin on its curve and its canonical
 * pool, read from their transactions with Helius, as candles in dollars. No market data vendor, so what
 * is read can be kept. Only for coins paired with SOL on those two markets.
 */
export class ChainMarkets implements MarketHistorySource {
  readonly id = CHAIN_MARKETS;
  readonly name = "Solana";
  readonly poolsPerCall = 50;
  /** Trades are read from the first one, so a day without a candle is a day without trades. */
  readonly candlesPerAnswer = null;
  private readonly known = new Map<string, Known>();
  private readonly running = new Map<string, Promise<SavedTrades>>();
  private readonly store: TradeStore;

  constructor(private readonly o: ChainMarketsOptions) {
    this.store = o.store ?? new MemoryTradeStore();
  }

  async pools(wanted: readonly PoolRef[], ctx: CallContext, signal?: AbortSignal): Promise<Fetched<MarketPool[]>> {
    this.o.guard?.();
    const answer = await this.o.helius.multipleAccounts(wanted.map(w => w.address), "base64", ctx, signal);
    const found: { ref: PoolRef; bytes: Uint8Array; market: "curve" | "pool" }[] = [];
    for (const [i, ref] of wanted.entries()) {
      const account = answer.data.value[i];
      const bytes = bytesOf(account);
      if (account === null || account === undefined || bytes === undefined) continue;
      const derived = await pumpAddresses(ref.mint);
      if (account.owner === PUMP_PROGRAM && ref.address === derived.bondingCurve && bytes.length >= 49) found.push({ ref, bytes, market: "curve" });
      else if (account.owner === PUMP_AMM_PROGRAM && ref.address === derived.pool && bytes.length >= 203) found.push({ ref, bytes, market: "pool" });
    }
    const vaults = found.flatMap(f => (f.market === "pool" ? [keyAt(f.bytes, 139), keyAt(f.bytes, 171)] : []));
    const amounts = new Map<string, bigint>();
    if (vaults.length > 0) {
      this.o.guard?.();
      const held = await this.o.helius.multipleAccounts(vaults, "base64", ctx, signal);
      held.data.value.forEach((account, i) => {
        const bytes = bytesOf(account), vault = vaults[i];
        if (bytes !== undefined && bytes.length >= 72 && vault !== undefined) amounts.set(vault, u64(bytes, 64));
      });
    }
    const usd = await this.o.sol.at(Math.floor(answer.raw.fetchedAt.getTime() / 1000), ctx, signal);
    const data = found.map(({ ref, bytes, market }): MarketPool => {
      const quote = market === "curve" ? decodeBondingCurve(bytes).quoteMint : keyAt(bytes, 75);
      this.known.set(ref.address, { mint: ref.mint, market, quote });
      const none: MarketPool = { ...ref, priceUsd: null, reserveUsd: null };
      if (quote !== WSOL_MINT) return none;
      if (market === "curve") {
        const tokens = Number(u64(bytes, 8)) / PUMP_UNIT, sol = Number(u64(bytes, 16)) / 1e9;
        /* A complete curve no longer trades: the pool has the price. */
        return bytes[48] === 1 || tokens === 0 ? { ...none, reserveUsd: 0 } : { ...ref, priceUsd: (sol / tokens) * usd, reserveUsd: 2 * (Number(u64(bytes, 32)) / 1e9) * usd };
      }
      const base = amounts.get(keyAt(bytes, 139)), held = amounts.get(keyAt(bytes, 171));
      if (base === undefined || held === undefined || base === 0n) return none;
      const sol = Number(held + (bytes.length >= 261 ? i128(bytes, 245) : 0n)) / 1e9;
      return { ...ref, priceUsd: (sol / (Number(base) / PUMP_UNIT)) * usd, reserveUsd: 2 * (Number(held) / 1e9) * usd };
    });
    return { ...answer, data };
  }

  /** Only pump.fun's two markets are read, and their addresses are derived: nothing to look up. */
  tokenPools(): Promise<Fetched<MarketPool[]>> {
    return Promise.reject(new Error("The market history of a token that is not pump.fun's is not read from the chain"));
  }

  dailyCandles(pool: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<Candle[]>> {
    return this.candles(pool, DAY_S, undefined, ctx, signal);
  }

  hourlyCandles(pool: string, before: number | undefined, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<Candle[]>> {
    return this.candles(pool, HOUR_S, before, ctx, signal);
  }

  private async candles(address: string, unit: number, before: number | undefined, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<Candle[]>> {
    const saved = await this.trades(address, ctx, signal);
    const buckets = new Map<number, Candle>();
    let last: number | undefined;
    for (const [at, price, volume] of [...saved.trades].sort((a, b) => a[0] - b[0])) {
      if (before !== undefined && at >= before) break;
      const start = Math.floor(at / unit) * unit;
      const usd = await this.o.sol.at(at, ctx, signal);
      const candle = buckets.get(start), p = price === null ? last : price * usd;
      last = p;
      if (candle !== undefined) {
        candle[5] += volume * usd;
        if (p !== undefined) { candle[2] = Math.max(candle[2], p); candle[3] = Math.min(candle[3], p); candle[4] = p; }
      } else if (p !== undefined) buckets.set(start, [start, p, p, p, p, volume * usd]);
    }
    const read = new Date(saved.until * 1000);
    return { data: [...buckets.values()], raw: { id: `${address}@${saved.until}`, hash: "", fetchedAt: read }, cached: true };
  }

  /** Every trade of a curve or pool. What was read is saved page by page, so a cut read goes on where it stopped. */
  trades(address: string, ctx: CallContext, signal?: AbortSignal): Promise<SavedTrades> {
    const running = this.running.get(address);
    if (running !== undefined) return running;
    const read = this.readTrades(address, ctx, signal).finally(() => this.running.delete(address));
    this.running.set(address, read);
    return read;
  }

  private async readTrades(address: string, ctx: CallContext, signal?: AbortSignal): Promise<SavedTrades> {
    const pool = this.known.get(address);
    if (pool === undefined) throw new Error("This pool was not found on chain before its trades were asked");
    if (pool.quote !== WSOL_MINT) throw new Error("This coin is not paired with SOL; its trades are not priced from the chain");
    const now = Math.floor(this.o.now().getTime() / 1000);
    let saved = await this.store.load(address);
    if (saved !== undefined && saved.mint !== pool.mint) throw new Error("The saved trades of this pool belong to another mint");
    if (saved === undefined) saved = { address, mint: pool.mint, since: 0, until: now, next: null, trades: [] };
    else if (saved.next === null) {
      if (now - saved.until <= this.o.maxAgeMs / 1000) return saved;
      saved = { ...saved, since: saved.until + 1, until: now };
    }
    const keep = keepTrades(tx => (pool.market === "curve" ? curveTrades(tx, pool.mint) : poolTrades(tx, address, pool.mint)));
    for (let pages = 0; ; pages++) {
      if (pages >= this.o.maxPages) throw new Error(`the market has more than the ${(this.o.maxPages * PAGE).toLocaleString("en-US")} transactions read at a time; its history is not complete`);
      this.o.guard?.();
      const { data: page }: { data: TradesPage } = await this.o.helius.transactionsKept(address, { since: saved.since, until: saved.until, limit: PAGE, ...(saved.next === null ? {} : { paginationToken: saved.next }) }, keep, tradesPageSchema, ctx, signal);
      if (page.unread > 0) throw new Error(`${page.unread} transactions of this market could not be read; its history is not complete`);
      const next: string | null = page.transactions === 0 ? null : page.paginationToken;
      saved = { ...saved, next, trades: [...saved.trades, ...page.trades] };
      if (next === null) {
        await this.store.save(saved);
        return saved;
      }
      await this.store.save(saved);
    }
  }
}

const accountData = z.tuple([z.string(), z.literal("base64")]);
const bytesOf = (account: RpcAccount | null | undefined): Uint8Array | undefined => {
  const parsed = accountData.safeParse(account?.data);
  return parsed.success ? base64Bytes(parsed.data[0]) : undefined;
};
const viewOf = (b: Uint8Array): DataView => new DataView(b.buffer, b.byteOffset, b.byteLength);
const u64 = (b: Uint8Array, offset: number): bigint => viewOf(b).getBigUint64(offset, true);
const i128 = (b: Uint8Array, offset: number): bigint => (viewOf(b).getBigInt64(offset + 8, true) << 64n) + u64(b, offset);
const keyAt = (b: Uint8Array, offset: number): string => getAddressDecoder().decode(b.subarray(offset, offset + 32));
