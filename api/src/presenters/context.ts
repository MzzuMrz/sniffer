import type { CaseAnalysis, Evidence, Finding, Gap } from "../domain/analysis.js";
import type { CaseFacts } from "../domain/facts.js";
import type { CaseView } from "../domain/view.js";
import { count, percent, shareValue, short } from "../format/index.js";

/** The user's saved cases, as the case store keeps them (shown by the `cases` module). */
export type SavedCase = {
  number: string;
  symbol: string;
  opened_at: string;
  last_read_at: string;
  status: "open" | "closed" | "archived";
  evidence_items: number | null;
  notes: number;
};

export type PresentInput = {
  facts: CaseFacts;
  analysis: CaseAnalysis;
  view: CaseView | null;
  /** The cases of the user, the current one included. */
  saved: SavedCase[];
};

/** Kinds of evidence the contract can show today. `account` waits for contract-changes.md C15. */
const VISIBLE = new Set(["tx", "social"]);

/** Order in which `meta.sources` lists source ids. */
const SOURCE_ORDER = [
  "indexer",
  "helius-rpc",
  "solana-rpc",
  "metaplex",
  "service-labels",
  "helius-wallet-identity",
  "insightx-labels",
  "market-aggregator",
  "helius-das",
  "demo-score-provider",
  "x-account",
  "x-api",
  "wayback",
  "archive-today",
];
/** Labels derived from the chain itself are not an outside source. */
const DERIVED = new Set(["pump-program-pda", "pump-migrate-instruction", "pump-amm-pool-account", "none"]);

/**
 * What every presenter reads: the facts, the analysis, the saved view, and helpers that turn
 * domain values into screen values. Presenters are the only code that knows the contract's shape.
 */
export class Presenting {
  readonly evidence: Map<string, Evidence>;
  readonly supply: bigint;

  constructor(readonly input: PresentInput) {
    this.evidence = new Map(input.analysis.evidence.map(e => [e.alias, e]));
    this.supply = BigInt(input.facts.token.supply_raw);
  }

  get facts(): CaseFacts {
    return this.input.facts;
  }

  get analysis(): CaseAnalysis {
    return this.input.analysis;
  }

  /** The aliases the contract can show, in order. */
  ev(aliases: readonly string[]): string[] {
    return aliases.filter(alias => VISIBLE.has(this.evidence.get(alias)?.kind ?? ""));
  }

  /** `{ ev }` when there is evidence to show, nothing otherwise (data.js omits empty `ev`). */
  evField(aliases: readonly string[], name = "ev"): Record<string, string[]> {
    const shown = this.ev(aliases);
    return shown.length === 0 ? {} : { [name]: shown };
  }

  /** The share of supply a wallet holds now, as data.js writes it (one decimal). */
  pct(address: string): number {
    return shareValue(this.holding(address), this.supply);
  }

  holding(address: string): bigint {
    return this.facts.holdings.filter(h => h.owner === address).reduce((sum, h) => sum + BigInt(h.raw), 0n);
  }

  pctText(address: string): string {
    const value = this.pct(address);
    return value === 0 ? "0%" : `${percent(value)}%`;
  }

  labelOf(address: string): string | undefined {
    return this.facts.wallets.find(w => w.address === address)?.labels[0]?.label;
  }

  categoryOf(address: string): string | undefined {
    return this.facts.wallets.find(w => w.address === address)?.labels[0]?.category;
  }

  isService(address: string): boolean {
    return ["exchange", "bridge", "market_maker"].includes(this.categoryOf(address) ?? "");
  }

  isKnown(address: string): boolean {
    return ["exchange", "bridge", "pool", "launchpad", "program", "market_maker"].includes(this.categoryOf(address) ?? "");
  }

  /** A wallet as hops and evidence name it: its label when it is a service, its short address otherwise. */
  display(address: string): string {
    return this.isKnown(address) ? (this.labelOf(address) ?? short(address)) : short(address);
  }

  sources(ids: readonly string[]): string[] {
    const set = new Set(ids.filter(id => !DERIVED.has(id)));
    const ordered = SOURCE_ORDER.filter(id => set.has(id));
    return [...ordered, ...[...set].filter(id => !SOURCE_ORDER.includes(id)).sort()];
  }

  findings(rule: string): Finding[] {
    return this.analysis.findings.filter(f => f.rule === rule);
  }

  gaps(filter: (gap: Gap) => boolean): Gap[] {
    return this.analysis.gaps.filter(filter);
  }

  market(field: string): CaseFacts["market"][number] | undefined {
    return this.facts.market.filter(m => m.field === field).sort((a, b) => b.read_at.localeCompare(a.read_at))[0];
  }

  holderCount(): string {
    const reading = this.market("holder_count");
    return reading === undefined ? "unknown" : count(reading.value);
  }

  symbol(): string {
    return this.facts.token.symbol;
  }
}
