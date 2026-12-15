import type { Explain, Group, HistoryNeed, Hop, SocialAnalysis } from "../domain/analysis.js";
import type { CaseFacts, LabelFact, TransactionFact } from "../domain/facts.js";
import { ENGINE_CONFIG, type EngineConfig, type ThresholdName } from "./config.js";
import { EvidenceRegistry } from "./evidence.js";
import type { CheckDraft, FindingDraft, GapDraft, LinkDraft } from "./invariants.js";

/** A wallet the trace reached: how deep, through which transfer, and how much it moved on. */
export type TraceNode = { wallet: string; depth: number; direction: "backward" | "forward"; via?: Move; gap?: string };

export type HopDraft = Omit<Hop, "evidence"> & { keys: string[] };
type SocialPostDraft = Omit<SocialAnalysis["posts"][number], "evidence"> & { keys: string[] };
type OnchainDraft = Omit<SocialAnalysis["onchain"][number], "evidence"> & { keys: string[] };
export type SocialDraft = Omit<SocialAnalysis, "linked_evidence" | "posts" | "onchain"> & {
  linked_keys: string[];
  posts: SocialPostDraft[];
  onchain: OnchainDraft[];
};

/**
 * Label categories that mark an address as a service: shared by many users, never a person.
 * `high_activity` is a conservative tracing boundary; rate alone does not identify a service.
 */
const SERVICE_CATEGORIES = new Set(["exchange", "bridge", "market_maker", "high_activity"]);
/** Accounts that hold supply on behalf of everyone: excluded from holder figures and groups. */
const KNOWN_CATEGORIES = new Set(["exchange", "bridge", "pool", "launchpad", "program", "vesting", "lock", "multisig", "market_maker", "high_activity"]);

export type Move = TransactionFact["moves"][number] & { tx: TransactionFact };

/**
 * What every rule reads: the facts, indexed, and the evidence registry. Rules write their output
 * into `out`. Built once per analysis; pure (no I/O, no clock).
 */
export class Context {
  readonly evidence = new EvidenceRegistry();
  readonly explain: Explain[] = [];
  readonly supply: bigint;
  readonly mint: string;
  readonly deployer: string;
  readonly createdAt: string;
  readonly txs: TransactionFact[];
  readonly out: {
    links: LinkDraft[];
    groups: Group[];
    findings: FindingDraft[];
    gaps: GapDraft[];
    checks: CheckDraft[];
    hops: HopDraft[];
    social: SocialDraft | null;
  };
  /** The links that tie each group together, by group id. */
  readonly groupLinks = new Map<string, LinkDraft[]>();
  /** The backward and forward trace, for the rules that read it after the trace rules ran. */
  readonly trace: TraceNode[] = [];
  /** History the trace needed and the facts did not cover (live mode reads it and runs again). */
  readonly needs: HistoryNeed[] = [];
  /** Fixture facts record no history reads: their transactions are all there is. */
  readonly closedWorld: boolean;
  private readonly reads = new Map<string, { from: number; to: number }[]>();
  private readonly labels = new Map<string, LabelFact[]>();
  private readonly holdings = new Map<string, bigint>();
  private gapSeq = 0;

  constructor(
    readonly facts: CaseFacts,
    readonly config: EngineConfig = ENGINE_CONFIG,
  ) {
    this.supply = BigInt(facts.token.supply_raw);
    this.mint = facts.token.mint;
    this.deployer = facts.token.creator;
    this.createdAt = facts.token.created_at;
    this.txs = [...facts.transactions].sort((a, b) => a.slot - b.slot || (a.transaction_index ?? 0) - (b.transaction_index ?? 0) || a.at.localeCompare(b.at));
    for (const wallet of facts.wallets) this.labels.set(wallet.address, wallet.labels);
    for (const holding of facts.holdings) {
      this.holdings.set(holding.owner, (this.holdings.get(holding.owner) ?? 0n) + BigInt(holding.raw));
    }
    this.out = { links: [], groups: [], findings: [], gaps: [], checks: [], hops: [], social: null };
    this.closedWorld = facts.history_reads === undefined;
    for (const read of facts.history_reads ?? []) {
      if ((read.gaps?.length ?? 0) > 0) continue;
      const spans = this.reads.get(read.wallet) ?? [];
      const readEnd = Math.min(Date.parse(read.read_at), read.to === null ? Infinity : Date.parse(read.to));
      spans.push({ from: read.from === null ? -Infinity : Date.parse(read.from), to: readEnd >= Date.parse(facts.cutoff) && read.to === null ? Infinity : readEnd });
      this.reads.set(read.wallet, spans);
    }
  }

  threshold(name: ThresholdName): number {
    return this.config[name].value;
  }

  /**
   * How far back the wallet's history is read without a hole, from `until`: `null` when it reaches
   * the wallet's first transaction (or the facts are a closed world), the instant where the read
   * stops otherwise, `undefined` when nothing at `until` was read.
   */
  readBack(wallet: string, until: string): string | null | undefined {
    if (this.closedWorld) return null;
    const span = this.span(wallet, Date.parse(until));
    if (span === undefined) return undefined;
    return span.from === -Infinity ? null : new Date(span.from).toISOString().replace(".000Z", "Z");
  }

  /** How far forward the wallet's history is read from `since`: `null` up to the read, an instant, or `undefined`. */
  readForward(wallet: string, since: string): string | null | undefined {
    if (this.closedWorld) return null;
    const span = this.span(wallet, Date.parse(since));
    if (span === undefined) return undefined;
    return span.to === Infinity ? null : new Date(span.to).toISOString().replace(".000Z", "Z");
  }

  /** The stretch of read history around `at`, merging reads that touch or overlap. */
  private span(wallet: string, at: number): { from: number; to: number } | undefined {
    const spans = [...(this.reads.get(wallet) ?? [])].sort((a, b) => a.from - b.from);
    const merged: { from: number; to: number }[] = [];
    for (const span of spans) {
      const last = merged.at(-1);
      if (last !== undefined && span.from <= last.to) last.to = Math.max(last.to, span.to);
      else merged.push({ ...span });
    }
    return merged.find(s => s.from <= at && at <= s.to);
  }

  /** Records a stretch of history the trace needed and did not have (once per wallet, direction and instant). */
  need(wallet: string, direction: HistoryNeed["direction"], at: string): void {
    if (this.needs.some(n => n.wallet === wallet && n.direction === direction && n.at === at)) return;
    this.needs.push({ wallet, direction, at });
  }

  /** Every label of an address, from every source (rule 7: none is chosen in silence). */
  labelsOf(address: string): LabelFact[] {
    return this.labels.get(address) ?? [];
  }

  /** The first label of an address, if any. */
  labelOf(address: string): LabelFact | undefined {
    return this.labelsOf(address)[0];
  }

  /** A labeled service (exchange, bridge…): many users share it, so it never stands for a person. */
  isService(address: string): boolean {
    return this.labelsOf(address).some(l => SERVICE_CATEGORIES.has(l.category));
  }

  serviceCategory(address: string): string | undefined {
    return this.labelsOf(address).find(l => SERVICE_CATEGORIES.has(l.category))?.category;
  }

  /** Pools, curves, programs and services: they hold supply for others. */
  isKnownAccount(address: string): boolean {
    return this.labelsOf(address).some(l => KNOWN_CATEGORIES.has(l.category));
  }

  /** Only identified shared infrastructure is excluded; a PDA is not proof of shared custody. */
  isExcludedFromConcentration(address: string): boolean {
    return this.labelsOf(address).some(l => ["exchange", "bridge", "pool", "launchpad", "market_maker"].includes(l.category));
  }

  /** A SOL amount under minFundingLamports: dust and memo spam, never funding (ADR 0008). */
  isDust(raw: string): boolean {
    return BigInt(raw) < BigInt(this.threshold("minFundingLamports"));
  }

  holding(address: string): bigint {
    return this.holdings.get(address) ?? 0n;
  }

  holdingsRead(): { owner: string; raw: bigint }[] {
    return [...this.holdings.entries()].map(([owner, raw]) => ({ owner, raw }));
  }

  /** Current holders of the case token that are not known accounts. */
  holders(): string[] {
    return [...this.holdings.entries()].filter(([owner, raw]) => raw > 0n && !this.isExcludedFromConcentration(owner)).map(([o]) => o);
  }

  firstSeen(address: string): string | undefined {
    return this.facts.wallets.find(w => w.address === address)?.first_seen_at;
  }

  /** Whether a wallet had no activity more than `freshWalletHours` before `at`. */
  isFreshAt(address: string, at: string): boolean {
    const first = this.firstSeen(address);
    if (first === undefined) return false;
    const age = Date.parse(at) - Date.parse(first);
    return age >= 0 && age <= this.threshold("freshWalletHours") * 3_600_000;
  }

  moves(filter: (move: Move) => boolean = () => true): Move[] {
    return this.txs.filter(tx => tx.execution_status !== "failed").flatMap(tx => tx.moves.map(move => ({ ...move, tx }))).filter(filter);
  }

  /** SOL transfers (not swaps, not programs) from one wallet to another. */
  solTransfers(filter: (move: Move) => boolean = () => true): Move[] {
    return this.moves(m => m.asset === "SOL" && !m.market_operation_unverified && (m.operation === undefined ? m.tx.kind === "transfer" : m.operation === "transfer" || m.operation === "custody") && filter(m));
  }

  /** Direct transfers of the case token between two wallets, without a swap. */
  tokenTransfers(filter: (move: Move) => boolean = () => true): Move[] {
    return this.moves(m => m.asset === this.mint && m.from !== m.to && !m.market_operation_unverified && (m.operation === undefined ? m.tx.kind === "transfer" : m.operation === "transfer" || m.operation === "custody") && filter(m));
  }

  /** Buys of the case token: a swap that sends the token to the buyer (create included). */
  buys(filter: (move: Move) => boolean = () => true): Move[] {
    return this.moves(
      m => m.asset === this.mint && (m.operation === undefined ? (m.tx.kind === "swap" || m.tx.kind === "create") && this.isKnownAccount(m.from) : m.operation === "buy") && filter(m),
    );
  }

  /** Sells of the case token: a swap that sends the token from the seller to a pool or curve. */
  sells(filter: (move: Move) => boolean = () => true): Move[] {
    return this.moves(m => m.asset === this.mint && (m.operation === undefined ? m.tx.kind === "swap" && this.isKnownAccount(m.to) : m.operation === "sell") && filter(m));
  }

  nextGapId(): string {
    this.gapSeq += 1;
    return `G-${String(this.gapSeq).padStart(2, "0")}`;
  }

  /** Records which rule produced an output, from which facts, with which thresholds. */
  note(output: string, rule: string, facts: string[], thresholds: ThresholdName[] = []): void {
    this.explain.push({
      output,
      rule,
      facts,
      thresholds: thresholds.map(name => ({ name, value: this.config[name].value, unit: this.config[name].unit })),
    });
  }
}
