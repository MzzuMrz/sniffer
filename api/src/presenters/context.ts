import type { CaseAnalysis, Evidence, Finding, Gap } from "../domain/analysis.js";
import type { CaseFacts } from "../domain/facts.js";
import { isMarketHistorySource } from "../domain/market-history-sources.js";
import type { CaseView } from "../domain/view.js";
import { count, list, percent, shareValue, short, sourceName } from "../format/index.js";
import { verbatim } from "../text/policy.js";
import { template } from "../text/templates.js";

const either = template("present.sources.either", (p: { values: string[] }) => p.values.join(" or "), [{ values: ["1,204", "1,177"] }]);
const differ = template(
  "present.sources.differ",
  (p: { readings: { source: string; value: string }[] }) =>
    `Sources differ: ${list(p.readings.map(r => `${r.source} reads ${r.value}`))}. Both are shown.`,
  [{ readings: [{ source: "Helius DAS", value: "1,204" }, { source: "market aggregator", value: "1,177" }] }],
);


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
  "coingecko",
  "solana-trades",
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

  /** Raw holding per owner, summed once (live cases have tens of thousands of holders). */
  private readonly holdingsByOwner = new Map<string, bigint>();
  private readonly walletsByAddress: Map<string, CaseFacts["wallets"][number]>;

  constructor(readonly input: PresentInput) {
    this.evidence = new Map(input.analysis.evidence.map(e => [e.alias, e]));
    this.supply = BigInt(input.facts.token.supply_raw);
    for (const h of input.facts.holdings) this.holdingsByOwner.set(h.owner, (this.holdingsByOwner.get(h.owner) ?? 0n) + BigInt(h.raw));
    this.walletsByAddress = new Map(input.facts.wallets.map(w => [w.address, w]));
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
    return this.holdingsByOwner.get(address) ?? 0n;
  }

  pctText(address: string): string {
    const value = this.pct(address);
    return this.holding(address) > 0n && value < 0.01 ? "<0.01%" : value === 0 ? "0%" : `${percent(value)}%`;
  }

  labelOf(address: string): string | undefined {
    return this.walletsByAddress.get(address)?.labels[0]?.label;
  }

  categoryOf(address: string): string | undefined {
    return this.walletsByAddress.get(address)?.labels[0]?.category;
  }

  isService(address: string): boolean {
    return ["exchange", "bridge", "market_maker", "high_activity"].includes(this.categoryOf(address) ?? "");
  }

  isKnown(address: string): boolean {
    return (this.walletsByAddress.get(address)?.labels ?? []).some(l => ["exchange", "bridge", "pool", "launchpad", "market_maker"].includes(l.category));
  }

  /** The venue a pool or a curve belongs to, from its label: `PumpSwap`, `pump.fun bonding curve`. */
  venue(address: string): string {
    const label = this.labelOf(address) ?? short(address);
    return this.categoryOf(address) === "pool" ? (label.split(" ")[0] ?? label) : label.replace(/\s*\([^)]*\)$/, "");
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
    const readings = this.readings(field);
    return (field === "market_cap_usd" ? readings.find(r => isMarketHistorySource(r.source)) : undefined) ?? readings[0];
  }

  /** The latest reading of a field per source, newest first. Two sources that disagree are both kept. */
  readings(field: string): CaseFacts["market"] {
    const latest = new Map<string, CaseFacts["market"][number]>();
    for (const m of this.facts.market.filter(r => r.field === field).sort((a, b) => b.read_at.localeCompare(a.read_at))) {
      if (!latest.has(m.source)) latest.set(m.source, m);
    }
    return [...latest.values()];
  }

  /** Whether the sources of a field disagree. */
  conflicting(field: string): boolean {
    return new Set(this.readings(field).map(r => r.value)).size > 1;
  }

  /** `2,317`, or `1,204 or 1,177` when sources disagree (never one picked in silence). */
  holderCount(): string {
    const readings = this.readings("holder_count");
    if (readings.length === 0) return "unknown";
    return this.conflicting("holder_count") ? either({ values: readings.map(r => count(r.value)) }) : count(readings[0]?.value ?? 0);
  }

  /** Scope of the onchain scan, with any third-party estimate attributed separately. */
  holderDisplay(): { label: string; note?: string } | undefined {
    const observed = this.market("observed_holder_count");
    const complete = this.readings("holder_count").find(r => r.source === "helius-rpc");
    const jupiter = this.readings("holder_count").find(r => r.source === "jupiter");
    const reading = complete ?? observed;
    if (reading === undefined) return jupiter === undefined ? undefined : { label: `${count(jupiter.value)} holders reported by Jupiter` };
    const estimate = jupiter === undefined ? "" : ` Jupiter separately reports ${count(jupiter.value)} holders.`;
    return complete !== undefined
      ? { label: `${count(complete.value)} unique token-account owners`, note: `Completed onchain scan of positive balances, including program-owned accounts. Read ${reading.read_at}.${estimate}` }
      : { label: `${count(reading.value)} observed token-account owners (partial)`, note: `Total unknown. Positive balances in pages read ${reading.read_at}, including program-owned accounts.${estimate}` };
  }

  /** The note that names each source when they disagree. */
  conflictNote(field: string): string | undefined {
    if (!this.conflicting(field)) return undefined;
    return differ({ readings: this.readings(field).map(r => ({ source: sourceName(r.source), value: count(r.value) })) });
  }

  /**
   * How a template names a wallet: a labeled account by its label (marked verbatim: a third party
   * wrote it), with each label and its source when labels disagree; any other wallet by its short
   * address. Only for template parameters: the marks are removed when the template renders.
   */
  named(address: string): string {
    const labels = this.facts.wallets.find(w => w.address === address)?.labels ?? [];
    if (!this.isKnown(address) || labels.length === 0) return short(address);
    if (new Set(labels.map(l => l.category)).size > 1) {
      return labels.map(l => `${verbatim(l.label)} (per ${sourceName(l.label_source)})`).join(" / ");
    }
    return verbatim(labels[0]?.label ?? short(address));
  }

  symbol(): string {
    return this.facts.token.symbol;
  }
}
