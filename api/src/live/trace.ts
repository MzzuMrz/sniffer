import type { HistoryNeed } from "../domain/analysis.js";
import type { CaseFacts, HistoryRead, SourceRead, TransactionFact, WalletFact } from "../domain/facts.js";
import { analyzeCase } from "../engine/analyze.js";
import type { EngineConfig } from "../engine/config.js";
import { ProviderError } from "../providers/errors.js";
import { readHistory } from "./history.js";
import { failedRead, SOURCE, type ReadContext } from "./read-context.js";
import { pool, readOwnerLabels } from "./readers.js";

/**
 * The funding trace in live mode (ADR 0018). The engine decides where the trace goes; this only
 * reads what it asks for. Each round runs the engine on the facts so far, takes the stretches of
 * history it needed and did not have (`needs`), reads them (one page of getTransactionsForAddress
 * each, after checking which wallets a program controls), and runs again, until the engine needs
 * nothing new or a limit is reached: reads per case, reads per wallet, the deadline or the budget.
 * Whatever is still missing stays a `not_read` gap of the engine, and the limit that stopped it is
 * a gap too: a cut trace never looks complete.
 */

export type TraceOptions = {
  engine: EngineConfig;
  /** Wallets of the case (deployer, holders): never labeled as a service by their rate. */
  caseWallets: ReadonlySet<string>;
  /** Transactions per page of history. */
  pageSize: number;
  /** Pages of history the trace reads per case, and per wallet. */
  maxReads: number;
  maxReadsPerWallet: number;
  concurrency: number;
  highActivityPerHour: number;
  /** Epoch ms after which no new round starts. */
  deadline: number;
};

export type TraceRead = { facts: CaseFacts; sourceReads: SourceRead[]; rounds: number; reads: number };

const key = (n: HistoryNeed) => `${n.wallet}|${n.direction}|${n.at}`;
const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/** The facts with more transactions, labels and history reads (labels merged, nothing duplicated). */
export function mergeFacts(facts: CaseFacts, more: { transactions?: TransactionFact[]; wallets?: WalletFact[]; history_reads?: HistoryRead[] }): CaseFacts {
  const transactions = new Map(facts.transactions.map(t => [t.signature, t]));
  for (const t of more.transactions ?? []) if (!transactions.has(t.signature)) transactions.set(t.signature, t);
  const wallets = new Map(facts.wallets.map(w => [w.address, w]));
  for (const w of more.wallets ?? []) {
    const known = wallets.get(w.address);
    if (known === undefined) wallets.set(w.address, w);
    else {
      const labels = [...known.labels];
      for (const l of w.labels) if (!labels.some(x => x.label === l.label && x.label_source === l.label_source)) labels.push(l);
      wallets.set(w.address, { ...known, labels, ...(w.custody === undefined ? {} : { custody: w.custody }), ...(known.first_seen_at === undefined && w.first_seen_at !== undefined ? { first_seen_at: w.first_seen_at } : {}) });
    }
  }
  return {
    ...facts,
    transactions: [...transactions.values()].sort((a, b) => a.slot - b.slot || (a.transaction_index ?? 0) - (b.transaction_index ?? 0) || a.at.localeCompare(b.at)),
    wallets: [...wallets.values()],
    history_reads: [...(facts.history_reads ?? []), ...(more.history_reads ?? [])],
  };
}

export async function readTrace(r: ReadContext, base: CaseFacts, options: TraceOptions): Promise<TraceRead> {
  let facts = base;
  const asked = new Set<string>();
  const perWallet = new Map<string, number>();
  const ownersChecked = new Set(facts.wallets.filter(w => w.labels.length > 0).map(w => w.address));
  const sourceReads: SourceRead[] = [];
  const failures: unknown[] = [];
  let budget: ProviderError | undefined;
  let capped = false;
  let late = false;
  let rounds = 0;
  let reads = 0;

  for (;;) {
    const needs = analyzeCase(facts, options.engine).needs.filter(n => !asked.has(key(n)));
    if (needs.length === 0 || budget !== undefined) break;
    if (r.now().getTime() > options.deadline) {
      late = true;
      break;
    }
    const todo: HistoryNeed[] = [];
    for (const need of needs) {
      asked.add(key(need));
      const done = perWallet.get(need.wallet) ?? 0;
      if (reads + todo.length >= options.maxReads || done >= options.maxReadsPerWallet) {
        capped = true;
        continue;
      }
      perWallet.set(need.wallet, done + 1);
      todo.push(need);
    }
    if (todo.length === 0) break;
    rounds += 1;

    /* Which of these wallets a program controls: those are not read, the engine ends the trace there. */
    const unknown = [...new Set(todo.map(n => n.wallet))].filter(w => !ownersChecked.has(w));
    if (unknown.length > 0) {
      const owners = await readOwnerLabels(r, unknown, iso(r.now()), "funding");
      for (const w of unknown) ownersChecked.add(w);
      facts = mergeFacts(facts, { wallets: owners.wallets });
      sourceReads.push(...owners.sourceReads);
    }
    const labeled = new Set(facts.wallets.filter(w => w.labels.length > 0).map(w => w.address));
    const added: { transactions: TransactionFact[]; wallets: WalletFact[]; history_reads: HistoryRead[] } = { transactions: [], wallets: [], history_reads: [] };
    const isKnownAccount = (address: string) => labeled.has(address);
    await pool(
      todo.filter(n => !labeled.has(n.wallet)),
      options.concurrency,
      async need => {
        if (budget !== undefined) return;
        try {
          const page = await readHistory(
            r,
            need.wallet,
            need.direction === "in" ? { order: "desc", until: need.at, limit: options.pageSize } : { order: "asc", since: need.at, limit: options.pageSize },
            {
              mint: facts.token.mint,
              isKnownAccount,
              ...(options.caseWallets.has(need.wallet) ? {} : { highActivityPerHour: options.highActivityPerHour }),
            },
          );
          reads += 1;
          added.transactions.push(...page.transactions);
          added.wallets.push(...page.wallets);
          added.history_reads.push(page.read);
        } catch (error) {
          if (error instanceof ProviderError && error.failure === "budget") budget = error;
          else failures.push(error);
        }
      },
    );
    facts = mergeFacts(facts, added);
  }

  if (budget !== undefined) sourceReads.push(failedRead(r, "funding", "the rest of the funding trace", budget));
  if (failures.length > 0) sourceReads.push(failedRead(r, "funding", `the history of ${failures.length} wallets the trace reached`, failures[0]));
  if (capped) {
    sourceReads.push({
      module: "funding",
      what: "more history of the wallets the trace reached",
      outcome: "truncated",
      detail: `the trace reads at most ${options.maxReads} pages of ${options.pageSize} transactions per case and ${options.maxReadsPerWallet} per wallet`,
      source: SOURCE.history,
      read_at: iso(r.now()),
    });
  }
  if (late) {
    sourceReads.push({
      module: "funding",
      what: "more history of the wallets the trace reached",
      outcome: "truncated",
      detail: "the trace stops reading when the module's time is almost up",
      source: SOURCE.history,
      read_at: iso(r.now()),
    });
  }
  return { facts, sourceReads, rounds, reads };
}
