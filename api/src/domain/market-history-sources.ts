import { GECKOTERMINAL_POOL } from "../contract/modules/deployer.js";

/**
 * The providers that can fill the market history port (ADR 0045), by source id, with the public page
 * where a reader checks a pool. Stored cases keep the id of whoever gave each figure, so an entry stays
 * here after its provider is turned off.
 */
const SOURCES: Readonly<Record<string, { poolPage: string }>> = {
  coingecko: { poolPage: GECKOTERMINAL_POOL },
};

/** The id of the gap when no provider is on. */
export const NO_MARKET_HISTORY = "market-history";

export const isMarketHistorySource = (id: string): boolean => Object.hasOwn(SOURCES, id);

/** A pool's page at the provider that listed it; null without a pool or a page. */
export const poolPage = (source: string, pool: string | null | undefined): string | null => {
  const page = isMarketHistorySource(source) ? SOURCES[source]?.poolPage : undefined;
  return page === undefined || pool === null || pool === undefined ? null : `${page}${pool}`;
};
