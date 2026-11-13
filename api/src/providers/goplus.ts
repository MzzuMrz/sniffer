import { z } from "zod";
import type { Fetched, ProviderHttp } from "./http.js";
import type { CallContext } from "./meter.js";

/*
 * GoPlus Security, Solana token security, without a key (ADR 0020). It reports which token
 * functions an authority can still use (mint, freeze, metadata, transfer fee…), the top holders
 * and the supply. It has no score and no verdict. It publishes no terms of use (checked
 * 2026-11-13: the docs link none and gopluslabs.io/terms answers 404): it is shown as a contrast,
 * with its name, what it reports and when it was read, never mixed with our reads.
 * Free plan: 150 CU per minute; the answer is free for us (0 credits).
 */

export const PROVIDER = "goplus";

const flagSchema = z.object({ status: z.string(), authority: z.array(z.unknown()).optional() }).loose();

export const goplusTokenSchema = z
  .object({
    mintable: flagSchema.optional(),
    freezable: flagSchema.optional(),
    closable: flagSchema.optional(),
    metadata_mutable: z.object({ status: z.string() }).loose().optional(),
    transfer_fee: z.unknown().optional(),
    transfer_fee_upgradable: flagSchema.optional(),
    transfer_hook: z.array(z.unknown()).optional(),
    non_transferable: z.string().optional(),
    total_supply: z.string().optional(),
    holder_count: z.string().optional(),
    trusted_token: z.union([z.number(), z.string()]).optional(),
  })
  .loose();
export type GoPlusToken = z.infer<typeof goplusTokenSchema>;

const answerSchema = z.object({
  code: z.number(),
  message: z.string(),
  result: z.record(z.string(), goplusTokenSchema).nullable().optional(),
});
export type GoPlusAnswer = z.infer<typeof answerSchema>;

export class GoPlusClient {
  constructor(
    private readonly http: ProviderHttp,
    private readonly baseUrl: string,
    private readonly ttlMs: number,
  ) {}

  /** Token security of one Solana mint. `code` 1 is an answer; other codes are GoPlus errors. */
  tokenSecurity(mint: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<GoPlusAnswer>> {
    const path = `api/v1/solana/token_security?contract_addresses=${mint}`;
    return this.http.request(
      {
        provider: PROVIDER,
        endpoint: "solana/token_security",
        url: new URL(path, this.baseUrl.replace(/\/?$/, "/")).toString(),
        method: "GET",
        query: { path },
        ttlMs: this.ttlMs,
        schema: answerSchema,
        credits: () => 0,
      },
      ctx,
      signal,
    );
  }

  /** The public page of this check, for the citation. */
  static pageOf(mint: string): string {
    return `https://gopluslabs.io/token-security/solana/${mint}`;
  }
}
