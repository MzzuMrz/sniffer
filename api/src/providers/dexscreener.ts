import { z } from "zod";
import type { Fetched, ProviderHttp } from "./http.js";
import type { CallContext } from "./meter.js";

/*
 * DexScreener, without a key: one call per mint gives every pool with price, 24 h volume,
 * liquidity and market cap (research/sources.md, 01 Token overview). Free: 0 credits; the
 * published limit is 300 requests per minute.
 */

export const PROVIDER = "dexscreener";

const pairSchema = z
  .object({
    chainId: z.string(),
    dexId: z.string(),
    pairAddress: z.string(),
    baseToken: z.object({ address: z.string(), name: z.string().optional(), symbol: z.string().optional() }).loose(),
    quoteToken: z.object({ address: z.string(), symbol: z.string().optional() }).loose(),
    priceUsd: z.string().optional(),
    volume: z.object({ h24: z.number().optional() }).loose().optional(),
    liquidity: z.object({ usd: z.number().optional() }).loose().optional(),
    marketCap: z.number().optional(),
    fdv: z.number().optional(),
    pairCreatedAt: z.number().optional(),
  })
  .loose();
export type DexPair = z.infer<typeof pairSchema>;

const tokensSchema = z.array(pairSchema);

export class DexScreenerClient {
  constructor(
    private readonly http: ProviderHttp,
    private readonly baseUrl: string,
    private readonly ttlMs: number,
  ) {}

  /** Every pool of a Solana mint. An empty list means DexScreener has no pool for it. */
  pairs(mint: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<DexPair[]>> {
    const path = `tokens/v1/solana/${mint}`;
    return this.http.request(
      {
        provider: PROVIDER,
        endpoint: "tokens/v1",
        url: new URL(path, this.baseUrl.replace(/\/?$/, "/")).toString(),
        method: "GET",
        query: { path },
        ttlMs: this.ttlMs,
        schema: tokensSchema,
        credits: () => 0,
      },
      ctx,
      signal,
    );
  }
}
