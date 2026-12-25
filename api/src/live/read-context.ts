import type { ModuleId } from "../contract/index.js";
import type { SourceRead } from "../domain/facts.js";
import { isMarketHistorySource } from "../domain/market-history-sources.js";
import type { DexScreenerClient } from "../providers/dexscreener.js";
import { ProviderError } from "../providers/errors.js";
import type { GoPlusClient } from "../providers/goplus.js";
import type { HeliusClient } from "../providers/helius.js";
import type { JupiterClient } from "../providers/jupiter.js";
import type { MarketHistorySource } from "../providers/market-history.js";
import type { TokenMetadataClient } from "../providers/token-metadata.js";
import type { WaybackClient } from "../providers/wayback.js";
import type { XClient } from "../providers/x.js";
import type { CallContext } from "../providers/meter.js";
import type { RawRef } from "../providers/raw-store.js";

/** What every reader needs: the clients, who it reads for, the module deadline and the clock. */
export type ReadContext = {
  helius: HeliusClient;
  dex: DexScreenerClient;
  jupiter?: JupiterClient;
  /** Phase 3 sources; a reader that needs one and does not have it says so as coverage. */
  goplus?: GoPlusClient;
  wayback?: WaybackClient;
  metadata?: TokenMetadataClient;
  x?: XClient;
  /** Market history after launch (ADR 0037), from any provider behind the port (ADR 0045). Optional: without it, a gap. */
  markets?: MarketHistorySource;
  ctx: CallContext;
  signal?: AbortSignal;
  now: () => Date;
  /** Raw answers behind each evidence key: `tx:<signature>` and `account:<address>:<slot>`. */
  raws: Map<string, RawRef>;
};

export const SOURCE = {
  rpc: "helius-rpc",
  history: "helius-history",
  market: "dexscreener",
  jupiter: "jupiter",
  goplus: "goplus",
  wayback: "wayback",
  metadata: "token-metadata",
  x: "x-api",
} as const;

const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");
const at = (r: ReadContext): string => iso(r.now());

/** A provider failure as a source read of a module: the engine turns it into a gap (rule 4). */
export function failedRead(r: ReadContext, module: ModuleId, what: string, error: unknown): SourceRead {
  const outcome =
    error instanceof ProviderError
      ? error.failure === "timeout"
        ? "timeout"
        : error.failure === "rate_limited"
          ? "rate_limited"
          : error.failure === "budget"
            ? "budget"
            : "error"
      : "error";
  /* A spent budget is said as such: what was spent and what the request needed, not the endpoint. */
  const detail =
    error instanceof ProviderError ? (error.failure === "budget" ? error.detail : error.message) : error instanceof Error ? error.message : String(error);
  const source =
    error instanceof ProviderError
      ? (({ dexscreener: SOURCE.market, jupiter: SOURCE.jupiter, goplus: SOURCE.goplus, wayback: SOURCE.wayback, "token-metadata": SOURCE.metadata, "x-api": SOURCE.x }) as Record<string, string>)[error.provider] ?? (isMarketHistorySource(error.provider) ? error.provider : SOURCE.rpc)
      : SOURCE.rpc;
  return { module, what, outcome, detail, source, read_at: at(r) };
}
