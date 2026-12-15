import type { HistoryRead, LabelFact, TransactionFact, WalletFact } from "../domain/facts.js";
import { bridgeLabel } from "./bridges.js";
import { SOURCE, type ReadContext } from "./read-context.js";
import { toTransactionFact } from "./transactions.js";
import { ProviderError } from "../providers/errors.js";
import type { GtfaOptions } from "../providers/helius.js";

/**
 * One page of a wallet's history (getTransactionsForAddress, full transactions), with the stretch it
 * covers. A page with fewer transactions than asked for reaches the end of the history in its
 * direction (Helius returns a pagination token even then, seen live, so the token says nothing);
 * a full page covers only from its first to its last transaction. The engine concludes only over
 * these stretches (`history_reads`).
 */

export type HistoryQuery = { order: "desc"; until: string; limit: number } | { order: "asc"; since?: string; limit: number };

export type HistoryPage = {
  /** Transactions that move SOL to or from the wallet, or move the case token. */
  transactions: TransactionFact[];
  read: HistoryRead;
  /** Bridge programs met, and the wallet itself when its rate is a service's. */
  wallets: WalletFact[];
  /** Time of the oldest transaction of the page, whatever it moved. */
  oldest?: string;
};

const iso = (seconds: number): string => new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
const unix = (instant: string): number => Math.floor(Date.parse(instant) / 1000);

export async function readHistory(
  r: ReadContext,
  wallet: string,
  query: HistoryQuery,
  options: { mint: string; isKnownAccount: (address: string) => boolean; highActivityPerHour?: number },
): Promise<HistoryPage> {
  const optionsOfQuery: GtfaOptions = query.order === "desc"
      ? { sortOrder: "desc", limit: query.limit, until: unix(query.until) }
      : { sortOrder: "asc", limit: query.limit, ...(query.since === undefined ? {} : { since: unix(query.since) }) };
  let includesFailed = true;
  let feeCoverageGap: string | undefined;
  const page = await r.helius.transactions(wallet, optionsOfQuery, r.ctx, r.signal).catch(async (error: unknown) => {
    // A legacy offline recording may only contain succeeded transactions. Retain it with explicit fee coverage limits.
    if (!(error instanceof ProviderError) || !(error.failure === "network" || (error.failure === "http" && error.status === 404))) throw error;
    const legacy = await r.helius.transactions(wallet, { ...optionsOfQuery, succeededOnly: true }, r.ctx, r.signal);
    includesFailed = false;
    feeCoverageGap = `The unfiltered history read failed (${error.message}); only succeeded transactions were available. Failed-transaction fees are not covered.`;
    return legacy;
  });
  const readAt = new Date(page.raw.fetchedAt).toISOString().replace(/\.\d{3}Z$/, "Z");
  const rows = page.data.data;
  const times = rows.map(tx => tx.blockTime).filter((t): t is number => t !== null);
  const full = rows.length >= query.limit;
  const oldest = times.length === 0 ? undefined : Math.min(...times);
  const newest = times.length === 0 ? undefined : Math.max(...times);
  const read: HistoryRead =
    query.order === "desc"
      ? { wallet, from: full && oldest !== undefined ? iso(oldest) : null, to: query.until, source: SOURCE.history, read_at: readAt }
      : { wallet, from: query.since ?? null, to: full && newest !== undefined ? iso(newest) : null, source: SOURCE.history, read_at: readAt };

  const transactions: TransactionFact[] = [];
  read.includes_failed = includesFailed;
  if (feeCoverageGap !== undefined) read.fee_coverage_gap = feeCoverageGap;
  read.gaps = [];
  read.excluded_transactions = [];
  const wallets = new Map<string, WalletFact>();
  for (const tx of rows) {
    const fact = toTransactionFact(tx, { mint: options.mint, subject: wallet, isKnownAccount: options.isKnownAccount, source: SOURCE.history, readAt });
    if (fact === null) {
      const signature = tx.transaction.signatures[0] ?? "unknown";
      const detail = "Execution metadata, account keys, timestamp or exact fee is unavailable.";
      if (tx.blockTime === null) read.gaps.push(`Transaction ${signature} could not be decoded: ${detail}`);
      else {
        const at = iso(tx.blockTime);
        read.excluded_transactions.push({ signature, at, detail });
        // The remaining history interval may still be fully covered. Never bridge the omitted instant.
        if (query.order === "asc") {
          const after = iso(tx.blockTime + 1);
          if (read.from === null || read.from < after) read.from = after;
        } else {
          const before = iso(tx.blockTime - 1);
          if (read.to === null || read.to > before) read.to = before;
        }
      }
      continue;
    }
    const touches = tx.transaction.message.accountKeys.some(k => k.pubkey === wallet) || fact.moves.some(m => m.asset === options.mint);
    if (!touches) continue;
    transactions.push(fact);
    r.raws.set(`tx:${fact.signature}`, page.raw);
    for (const program of fact.programs ?? []) {
      const label = bridgeLabel(program, readAt);
      if (label !== null) wallets.set(program, { address: program, labels: [label] });
    }
    for (const m of fact.moves) {
      for (const side of [m.from, m.to]) {
        const label = bridgeLabel(side, readAt);
        if (label !== null) wallets.set(side, { address: side, labels: [label] });
      }
    }
  }

  /* A full page that spans less than an hour's worth at a service's rate: the wallet is a service. */
  const perHour = options.highActivityPerHour;
  if (perHour !== undefined && full && oldest !== undefined && newest !== undefined) {
    const minutes = Math.max(1, Math.round((newest - oldest) / 60));
    if ((rows.length * 60) / minutes >= perHour) {
      const label: LabelFact = {
        label: `high-activity wallet (${rows.length} transactions in ${minutes} minute${minutes === 1 ? "" : "s"}), no third-party label`,
        category: "high_activity",
        label_source: "helius-activity",
        read_at: readAt,
      };
      wallets.set(wallet, { address: wallet, labels: [label] });
    }
  }
  return { transactions, read, wallets: [...wallets.values()], ...(oldest === undefined ? {} : { oldest: iso(oldest) }) };
}
