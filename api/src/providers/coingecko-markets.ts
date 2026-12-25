import { mintOfTokenId, POOLS_PER_CALL, PROVIDER, type CoinGeckoClient, type CoinGeckoPool } from "./coingecko.js";
import type { Fetched } from "./http.js";
import type { Candle, MarketHistorySource, MarketPool, PoolRef } from "./market-history.js";
import type { CallContext } from "./meter.js";

const poolOf = (p: CoinGeckoPool): MarketPool => ({
  address: p.attributes.address,
  mint: mintOfTokenId(p.relationships.base_token.data.id),
  priceUsd: p.attributes.base_token_price_usd ?? null,
  reserveUsd: p.attributes.reserve_in_usd ?? null,
});
const poolsOf = (answer: Fetched<CoinGeckoPool[]>): Fetched<MarketPool[]> => ({ ...answer, data: answer.data.map(poolOf) });

/** CoinGecko behind the market history port (ADR 0045): the only place that knows the shape of its answers. */
export class CoinGeckoMarkets implements MarketHistorySource {
  readonly id = PROVIDER;
  readonly name = "CoinGecko";
  readonly poolsPerCall = POOLS_PER_CALL;
  readonly candlesPerAnswer = 1000;

  constructor(private readonly client: CoinGeckoClient) {}

  async pools(wanted: readonly PoolRef[], ctx: CallContext, signal?: AbortSignal): Promise<Fetched<MarketPool[]>> {
    return poolsOf(await this.client.pools(wanted.map(w => w.address), ctx, signal));
  }

  async tokenPools(mint: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<MarketPool[]>> {
    return poolsOf(await this.client.tokenPools(mint, ctx, signal));
  }

  dailyCandles(pool: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<Candle[]>> {
    return this.client.dailyCandles(pool, ctx, signal);
  }

  hourlyCandles(pool: string, before: number | undefined, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<Candle[]>> {
    return this.client.hourlyCandles(pool, before, ctx, signal);
  }
}
