import { z } from "zod";
import type { Fetched, ProviderHttp } from "./http.js";
import type { CallContext } from "./meter.js";

/*
 * X API v2 (ADR 0019). Off unless both X_BEARER_TOKEN and X_API_APPROVED=true are set: the
 * Developer Agreement (XIV.B, updated 2026-04-27) forbids using X content for "investigating or
 * tracking X users" without X's written approval, and that is what a social history does. When
 * on, every request goes through the provider layer like any other: meter, cache, timeout, and
 * its price in US dollars (pay-per-use, https://docs.x.com/x-api/getting-started/pricing): 0.010
 * per user returned, 0.005 per post returned, 0.010 per full-archive count request. The bearer
 * token travels in a header and is a secret of the provider layer: never logged, never stored.
 */

export const PROVIDER = "x-api";

export const X_PRICES = { user: 0.01, post: 0.005, countAll: 0.01 } as const;

const userSchema = z
  .object({
    id: z.string(),
    username: z.string(),
    name: z.string().optional(),
    description: z.string().optional(),
    url: z.string().optional(),
    created_at: z.string().optional(),
    pinned_tweet_id: z.string().optional(),
    protected: z.boolean().optional(),
  })
  .loose();
export type XUser = z.infer<typeof userSchema>;

const postSchema = z.object({ id: z.string(), text: z.string(), created_at: z.string().optional(), author_id: z.string().optional() }).loose();
export type XPost = z.infer<typeof postSchema>;

const userAnswerSchema = z.object({ data: userSchema.optional(), errors: z.array(z.unknown()).optional() }).loose();
const searchAnswerSchema = z
  .object({
    data: z.array(postSchema).optional(),
    meta: z.object({ result_count: z.number().optional(), next_token: z.string().optional() }).loose().optional(),
  })
  .loose();
const countAnswerSchema = z.object({ meta: z.object({ total_tweet_count: z.number() }).loose() }).loose();

export type XAccess = { token: string; approved: boolean };

export class XClient {
  constructor(
    private readonly http: ProviderHttp,
    private readonly baseUrl: string,
    private readonly access: XAccess | null,
    private readonly ttlMs: number,
  ) {}

  /** Whether X can be read: a token and X's written approval (X_API_APPROVED). */
  get enabled(): boolean {
    return this.access !== null && this.access.approved && this.access.token !== "";
  }

  /** Why X is not read, as the coverage says it. */
  get offReason(): string {
    if (this.access === null || this.access.token === "") return "no X API key in this deployment";
    return "X's written approval for this use is not recorded (X_API_APPROVED)";
  }

  private get<T>(endpoint: string, path: string, schema: z.ZodType<T>, costUsd: (data: T) => number, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<T>> {
    if (!this.enabled || this.access === null) return Promise.reject(new Error(`X API is off: ${this.offReason}`));
    return this.http.request(
      {
        provider: PROVIDER,
        endpoint,
        url: new URL(path, this.baseUrl.replace(/\/?$/, "/")).toString(),
        method: "GET",
        headers: { authorization: `Bearer ${this.access.token}` },
        query: { path },
        ttlMs: this.ttlMs,
        schema,
        credits: () => 0,
        costUsd,
      },
      ctx,
      signal,
    );
  }

  /** The account a username names today, with its stable id and its pinned post. */
  userByUsername(username: string, ctx: CallContext, signal?: AbortSignal) {
    const fields = "user.fields=id,username,name,description,url,created_at,pinned_tweet_id,protected";
    return this.get("users/by/username", `2/users/by/username/${encodeURIComponent(username)}?${fields}`, userAnswerSchema, a => (a.data === undefined ? 0 : X_PRICES.user), ctx, signal);
  }

  /** Posts that name the mint, across the full archive (still published ones only). */
  searchMint(mint: string, from: string, ctx: CallContext, signal?: AbortSignal) {
    const query = new URLSearchParams({ query: mint, start_time: from, max_results: "100", "tweet.fields": "created_at,author_id" });
    return this.get("tweets/search/all", `2/tweets/search/all?${query.toString()}`, searchAnswerSchema, a => (a.data?.length ?? 0) * X_PRICES.post, ctx, signal);
  }

  /** How many published posts name the mint since `from`. */
  countMint(mint: string, from: string, ctx: CallContext, signal?: AbortSignal) {
    const query = new URLSearchParams({ query: mint, start_time: from, granularity: "day" });
    return this.get("tweets/counts/all", `2/tweets/counts/all?${query.toString()}`, countAnswerSchema, () => X_PRICES.countAll, ctx, signal);
  }
}
