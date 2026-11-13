import { z } from "zod";
import type { Fetched, ProviderHttp } from "./http.js";
import type { CallContext } from "./meter.js";

/*
 * The token's off-chain metadata: the JSON its onchain metadata points to (`uri`), as the creator
 * published it. pump.fun writes the links the creator gave there (`twitter`, `website`,
 * `telegram`); that is the evidence that ties an account to the token. Public IPFS gateways
 * (ipfs.io, dweb.link) no longer serve automated clients (HTTP 429, seen 2026-11-13), so an IPFS
 * URI is read through `gateways`, in order: the content is the same on any of them, the CID says
 * so. pump.fun's own (the default first) answers 403 for content its account did not pin (4 of 20
 * live tokens); Pinata's public gateway serves any CID, slower (3.5 to 7 s). Free; 0 credits.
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

/** Short timeouts: the URI is the creator's, and a slow host must not hold a module (hardening B8). */
const TIMEOUT_MS = 5_000;
/** The public fallback gateway is slower (3.5 to 7 s, seen live). */
const GATEWAY_TIMEOUT_MS = 8_000;

export class TokenMetadataClient {
  private readonly gateways: string[];

  constructor(
    private readonly http: ProviderHttp,
    gateways: string | readonly string[],
    private readonly ttlMs: number,
  ) {
    this.gateways = (typeof gateways === "string" ? [gateways] : [...gateways]).map(g => g.replace(/\/?$/, "/"));
  }

  /** The URLs that serve the URI, in order: each gateway for IPFS content, the URI itself otherwise (http(s) only). */
  urlsOf(uri: string): string[] {
    const cid = ipfsCid(uri);
    if (cid !== null) return this.gateways.map(g => `${g}${cid}`);
    /* Only https: an http URI is refused before any request (hardening B8). */
    return /^https:\/\//i.test(uri) ? [uri] : [];
  }

  /**
   * Reads the JSON: an IPFS URI through each gateway in turn until one serves it (a gateway that
   * refuses or fails is not the content missing); the last failure is the read's.
   */
  async read(uri: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<OffchainMetadata>> {
    const urls = this.urlsOf(uri);
    if (urls.length === 0) throw new Error(`metadata URI is not http(s) or IPFS: ${uri.slice(0, 80)}`);
    let last: unknown;
    for (const [i, url] of urls.entries()) {
      try {
        return await this.http.request(
          {
            provider: PROVIDER,
            endpoint: ipfsCid(uri) === null ? "uri" : "ipfs",
            url,
            method: "GET",
            /* The same query on every gateway: the content is the CID's, so an answer from any serves the next read. */
            query: { uri },
            ttlMs: this.ttlMs,
            schema: offchainMetadataSchema,
            credits: () => 0,
            untrustedUrl: true,
            timeoutMs: i === 0 ? TIMEOUT_MS : GATEWAY_TIMEOUT_MS,
          },
          ctx,
          signal,
        );
      } catch (error) {
        last = error;
        if (signal?.aborted === true) break;
      }
    }
    throw last;
  }
}
