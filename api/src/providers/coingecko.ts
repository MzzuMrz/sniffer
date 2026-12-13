import { z } from "zod";
import type { Fetched, ProviderHttp } from "./http.js";
import type { CallContext } from "./meter.js";

/*
 * CoinGecko's Pro API, onchain endpoints (ADR 0037): what happened to a token's market after launch.
 * Its pools and their daily candles, from the launch on. CoinGecko indexes a pump.fun bonding curve as
 * a pool (`pump-fun`) at the curve's own address, and the canonical PumpSwap pool (`pumpswap`) at the
 * PDA the case already derives.
 *
 * The key travels in a header, never in the query (the query is hashed and stored). Terms (5 Sept
 * 2025, ADR 0020): a product that incorporates the API may charge for itself, access is never resold,
 * stored answers are refreshed at least every 24 h, and the data is attributed next to where it is
 * shown. Calls are counted, not charged against Helius's credits: CoinGecko is a separate quota.
 */

export const PROVIDER = "coingecko";

/** Pools per `pools/multi` call, below the Analyst plan's documented cap of 50. */
export const POOLS_PER_CALL = 30;

const decimalText = z.union([z.string().regex(/^\d+(\.\d+)?([eE][+-]?\d+)?$/), z.number().nonnegative()]).nullish();

const poolSchema = z
  .object({
    id: z.string(),
    attributes: z
      .object({
        address: z.string(),
        base_token_price_usd: decimalText,
        reserve_in_usd: decimalText,
        pool_created_at: z.string().nullish(),
      })
      .loose(),
    relationships: z
      .object({
        base_token: z.object({ data: z.object({ id: z.string() }).loose() }).loose(),
        dex: z.object({ data: z.object({ id: z.string() }).loose() }).loose(),
      })
      .loose(),
  })
  .loose();
export type CoinGeckoPool = z.infer<typeof poolSchema>;

const poolsSchema = z.object({ data: z.array(poolSchema) }).loose();

/** `[timestamp (s), open, high, low, close, volume]`, newest first, in USD. */
export const candleSchema = z.tuple([z.number().int().nonnegative().safe(), z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative(), z.number().nonnegative()])
  .refine(([, open, high, low, close]) => high >= Math.max(open, close, low) && low <= Math.min(open, close), "OHLC high/low contradict open or close");
export type Candle = z.infer<typeof candleSchema>;

const ohlcvSchema = z
  .object({ data: z.object({ attributes: z.object({ ohlcv_list: z.array(candleSchema).refine(c => new Set(c.map(row => row[0])).size === c.length, "duplicate candle timestamps") }).loose() }).loose() })
  .loose();

/** Tokens per `tokens/multi` call (Analyst plan). */
export const TOKENS_PER_CALL = 50;

const tokenSchema = z
  .object({
    id: z.string(),
    attributes: z
      .object({
        address: z.string(),
        name: z.string().nullish(),
        symbol: z.string().nullish(),
        launchpad_details: z.object({ completed: z.boolean().nullish(), completed_at: z.string().nullish() }).loose().nullish(),
      })
      .loose(),
  })
  .loose();
export type CoinGeckoToken = z.infer<typeof tokenSchema>;
const tokensSchema = z.object({ data: z.array(tokenSchema) }).loose();

const megafilterSchema = z
  .object({
    data: z.array(poolSchema),
    included: z.array(z.object({ id: z.string(), type: z.string(), attributes: z.object({ name: z.string().nullish(), symbol: z.string().nullish() }).loose() }).loose()).optional(),
  })
  .loose();
export type MegafilterPage = z.infer<typeof megafilterSchema>;

/** The mint behind CoinGecko's token id (`solana_<mint>`). */
export const mintOfTokenId = (id: string): string => id.replace(/^solana_/, "");

export class CoinGeckoClient {
  constructor(
    private readonly http: ProviderHttp,
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly ttlMs: number,
  ) {}

  /** The pools CoinGecko knows among up to 30 addresses: one that does not exist is simply missing. */
  pools(addresses: readonly string[], ctx: CallContext, signal?: AbortSignal): Promise<Fetched<CoinGeckoPool[]>> {
    if (addresses.length === 0 || addresses.length > POOLS_PER_CALL) throw new Error(`CoinGecko pools/multi takes 1 to ${POOLS_PER_CALL} addresses`);
    const path = `onchain/networks/solana/pools/multi/${addresses.join(",")}`;
    return this.get(path, "pools/multi", {}, poolsSchema.transform(answer => answer.data), ctx, signal);
  }

  /** A token's pools, most liquid first (the first page): for a token whose pools are not derived. */
  tokenPools(mint: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<CoinGeckoPool[]>> {
    const path = `onchain/networks/solana/tokens/${mint}/pools`;
    return this.get(path, "tokens/pools", {}, poolsSchema.transform(answer => answer.data), ctx, signal);
  }

  /** A pool's daily candles in USD, newest first: one per day with trades, up to 1,000 days. */
  dailyCandles(pool: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<Candle[]>> {
    const path = `onchain/networks/solana/pools/${pool}/ohlcv/day`;
    return this.get(path, "pools/ohlcv/day", { currency: "usd", limit: "1000" }, ohlcvSchema.transform(answer => answer.data.attributes.ohlcv_list), ctx, signal);
  }

  /**
   * A pool's hourly candles in USD, newest first: up to 1,000 hours (41 days) up to `before` (unix
   * seconds; the latest when not given). The survival study reads a launch's first 30 days with them,
   * counted from its creation rather than by calendar day (ADR 0038).
   */
  hourlyCandles(pool: string, before: number | undefined, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<Candle[]>> {
    const path = `onchain/networks/solana/pools/${pool}/ohlcv/hour`;
    const params = { currency: "usd", limit: "1000", ...(before === undefined ? {} : { before_timestamp: String(before) }) };
    return this.get(path, "pools/ohlcv/hour", params, ohlcvSchema.transform(answer => answer.data.attributes.ohlcv_list), ctx, signal);
  }

  /**
   * Pools of one Solana dex created within an age window in hours, newest first, 20 per page
   * (megafilter, Analyst plan). Megafilter leaves out pools with no trade and, after a few days, most
   * old pools: the survival study asks it only while pools are young (ADR 0038).
   */
  megafilter(dex: string, ageHours: { min: number; max: number }, page: number, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<MegafilterPage>> {
    const params = {
      networks: "solana",
      dexes: dex,
      sort: "pool_created_at_desc",
      pool_created_hour_min: String(ageHours.min),
      pool_created_hour_max: String(ageHours.max),
      include: "base_token",
      page: String(page),
    };
    return this.get("onchain/pools/megafilter", "pools/megafilter", params, megafilterSchema, ctx, signal);
  }

  /** Up to 50 tokens: their names and, for a launchpad token, whether it graduated (`launchpad_details`). */
  tokensMulti(mints: readonly string[], ctx: CallContext, signal?: AbortSignal): Promise<Fetched<CoinGeckoToken[]>> {
    if (mints.length === 0 || mints.length > TOKENS_PER_CALL) throw new Error(`CoinGecko tokens/multi takes 1 to ${TOKENS_PER_CALL} addresses`);
    const path = `onchain/networks/solana/tokens/multi/${mints.join(",")}`;
    return this.get(path, "tokens/multi", {}, tokensSchema.transform(answer => answer.data), ctx, signal);
  }

  private get<T>(path: string, endpoint: string, params: Record<string, string>, schema: z.ZodType<T>, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<T>> {
    const url = new URL(path, this.baseUrl.replace(/\/?$/, "/"));
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
    return this.http.request(
      {
        provider: PROVIDER,
        endpoint,
        url: url.toString(),
        method: "GET",
        /* Deterministic (no "now"): a replay finds the same stored answer. */
        query: { path, ...params },
        ttlMs: this.ttlMs,
        schema,
        credits: () => 0,
        headers: { "x-cg-pro-api-key": this.apiKey, accept: "application/json" },
      },
      ctx,
      signal,
    );
  }
}
