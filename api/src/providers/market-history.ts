import type { Fetched } from "./http.js";
import type { CallContext } from "./meter.js";

/**
 * The port for market history (ADR 0045): what a case needs to say what happened to a token's market
 * after launch. A case never depends on one vendor: any provider that can list a token's pools and
 * return their candles can sit behind it, and without one the module says that history was not read.
 *
 * To add a provider: an adapter that implements this, its entry in `domain/market-history-sources.ts`
 * and its name in `format/index.ts`. Its terms go to ADR 0020 first.
 */
export type MarketPool = {
  address: string;
  /** The mint the pool prices. */
  mint: string;
  /** Decimals as the provider wrote them; null when it gave none. */
  priceUsd: string | number | null;
  reserveUsd: string | number | null;
};

/** A pool to look for, and the mint it was derived from. */
export type PoolRef = { address: string; mint: string };

/** `[timestamp (s), open, high, low, close, volume]`, in USD. Order does not matter. */
export type Candle = [number, number, number, number, number, number];

export interface MarketHistorySource {
  /** The source id stored with every figure it gives, and the name prose uses for it. */
  readonly id: string;
  readonly name: string;
  /** Pools per `pools` call. */
  readonly poolsPerCall: number;
  /** Candles per answer: a full page may be cut short of the launch, so it proves no lifetime peak. Null: always the whole history. */
  readonly candlesPerAnswer: number | null;
  /** The pools it knows among these: one that does not exist is simply missing. */
  pools(wanted: readonly PoolRef[], ctx: CallContext, signal?: AbortSignal): Promise<Fetched<MarketPool[]>>;
  /** A token's pools, for a token whose pools are not derived. */
  tokenPools(mint: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<MarketPool[]>>;
  dailyCandles(pool: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<Candle[]>>;
  /** Hourly candles up to `before` (unix seconds; the latest when not given). */
  hourlyCandles(pool: string, before: number | undefined, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<Candle[]>>;
}
