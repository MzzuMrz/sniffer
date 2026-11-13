import { z } from "zod";
import type { Fetched, ProviderHttp } from "./http.js";
import type { CallContext } from "./meter.js";

/*
 * The token's off-chain metadata: the JSON its onchain metadata points to (`uri`), as the creator
 * published it. pump.fun writes the links the creator gave there (`twitter`, `website`,
 * `telegram`); that is the evidence that ties an account to the token. Public IPFS gateways
 * (ipfs.io, dweb.link) no longer serve automated clients (HTTP 429, seen 2026-11-13), so an IPFS
 * URI is read through `gateway` (pump.fun's own by default): the content is the same, the CID says
 * so. Free; 0 credits.
 */

export const PROVIDER = "token-metadata";

export const offchainMetadataSchema = z
  .object({
    name: z.string().optional(),
    symbol: z.string().optional(),
    twitter: z.string().optional(),
    website: z.string().optional(),
    telegram: z.string().optional(),
  })
  .loose();
export type OffchainMetadata = z.infer<typeof offchainMetadataSchema>;

/** The CID of an IPFS URI (`ipfs://<cid>`, `https://<gateway>/ipfs/<cid>`), if it is one. */
export function ipfsCid(uri: string): string | null {
  const m = /^ipfs:\/\/(?:ipfs\/)?([A-Za-z0-9]+)/.exec(uri) ?? /^https?:\/\/[^/]+\/ipfs\/([A-Za-z0-9]+)/.exec(uri);
  return m?.[1] ?? null;
}

export class TokenMetadataClient {
  constructor(
    private readonly http: ProviderHttp,
    private readonly gateway: string,
    private readonly ttlMs: number,
  ) {}

  /** The URL actually read: the gateway for IPFS content, the URI itself otherwise (http(s) only). */
  urlOf(uri: string): string | null {
    const cid = ipfsCid(uri);
    if (cid !== null) return `${this.gateway.replace(/\/?$/, "/")}${cid}`;
    return /^https?:\/\//.test(uri) ? uri : null;
  }

  read(uri: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<OffchainMetadata>> {
    const url = this.urlOf(uri);
    if (url === null) return Promise.reject(new Error(`metadata URI is not http(s) or IPFS: ${uri.slice(0, 80)}`));
    return this.http.request(
      {
        provider: PROVIDER,
        endpoint: ipfsCid(uri) === null ? "uri" : "ipfs",
        url,
        method: "GET",
        query: { uri },
        ttlMs: this.ttlMs,
        schema: offchainMetadataSchema,
        credits: () => 0,
      },
      ctx,
      signal,
    );
  }
}
