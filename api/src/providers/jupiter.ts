import { z } from "zod";
import type { Fetched, ProviderHttp } from "./http.js";
import type { CallContext } from "./meter.js";

/*
 * Jupiter Tokens API v2, without a key (research/sources.md, 01 Token overview): one call gives the
 * holder count Jupiter computes for a mint. Used by the overview, which cannot wait for a full holder
 * scan (phase 1: 31 s on an 80,000-holder coin). Keyless limit 0.5 requests per second; free.
 */

export const PROVIDER = "jupiter";

const tokenSchema = z.object({ id: z.string(), holderCount: z.number().nullable().optional(), updatedAt: z.string().optional() }).loose();
const searchSchema = z.array(tokenSchema);
export type JupiterToken = z.infer<typeof tokenSchema>;

export class JupiterClient {
  constructor(
    private readonly http: ProviderHttp,
    private readonly baseUrl: string,
    private readonly ttlMs: number,
  ) {}

  search(mint: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<JupiterToken[]>> {
    const url = new URL("tokens/v2/search", this.baseUrl.replace(/\/?$/, "/"));
    url.searchParams.set("query", mint);
    return this.http.request(
      { provider: PROVIDER, endpoint: "tokens/v2/search", url: url.toString(), method: "GET", query: { path: "tokens/v2/search", mint }, ttlMs: this.ttlMs, schema: searchSchema, credits: () => 0 },
      ctx,
      signal,
    );
  }
}
