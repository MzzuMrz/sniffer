import type { Explain, Group, Hop, SocialAnalysis } from "../domain/analysis.js";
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
 * `high_activity` is a wallet without a third-party label whose transaction rate only a service has
 * (phase 1: the plan's Wallet API, which labels exchanges, is not available).
 */
const SERVICE_CATEGORIES = new Set(["exchange", "bridge", "market_maker", "high_activity"]);
/** Accounts that hold supply on behalf of everyone: excluded from holder figures and groups. */
const KNOWN_CATEGORIES = new Set(["exchange", "bridge", "pool", "launchpad", "program", "market_maker", "high_activity"]);

export type Move = TransactionFact["moves"][number] & { tx: TransactionFact };

/**
 * What every rule reads: the facts, indexed, and the evidence registry. Rules write their output
 * into `out`. Built once per analysis; pure (no I/O, no clock).
 */
export class Context {
  readonly config: EngineConfig = ENGINE_CONFIG;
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
  private readonly labels = new Map<string, LabelFact[]>();
  private readonly holdings = new Map<string, bigint>();
  private gapSeq = 0;

  constructor(readonly facts: CaseFacts) {
    this.supply = BigInt(facts.token.supply_raw);
    this.mint = facts.token.mint;
    this.deployer = facts.token.creator;
    this.createdAt = facts.token.created_at;
    this.txs = [...facts.transactions].sort((a, b) => a.at.localeCompare(b.at) || a.slot - b.slot);
    for (const wallet of facts.wallets) this.labels.set(wallet.address, wallet.labels);
    for (const holding of facts.holdings) {
      this.holdings.set(holding.owner, (this.holdings.get(holding.owner) ?? 0n) + BigInt(holding.raw));
    }
    this.out = { links: [], groups: [], findings: [], gaps: [], checks: [], hops: [], social: null };
  }

  threshold(name: ThresholdName): number {
    return this.config[name].value;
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

  holding(address: string): bigint {
    return this.holdings.get(address) ?? 0n;
  }

  holdingsRead(): { owner: string; raw: bigint }[] {
    return [...this.holdings.entries()].map(([owner, raw]) => ({ owner, raw }));
  }

  /** Current holders of the case token that are not known accounts. */
  holders(): string[] {
    return [...this.holdings.entries()].filter(([owner, raw]) => raw > 0n && !this.isKnownAccount(owner)).map(([o]) => o);
  }

  firstSeen(address: string): string | undefined {
    return this.facts.wallets.find(w => w.address === address)?.first_seen_at;
  }

  /** Whether a wallet had no activity more than `freshWalletHours` before `at`. */
  isFreshAt(address: string, at: string): boolean {
    const first = this.firstSeen(address);
    if (first === undefined) return false;
    return Date.parse(at) - Date.parse(first) <= this.threshold("freshWalletHours") * 3_600_000;
  }

  moves(filter: (move: Move) => boolean = () => true): Move[] {
    return this.txs.flatMap(tx => tx.moves.map(move => ({ ...move, tx }))).filter(filter);
  }

  /** SOL transfers (not swaps, not programs) from one wallet to another. */
  solTransfers(filter: (move: Move) => boolean = () => true): Move[] {
    return this.moves(m => m.asset === "SOL" && m.tx.kind === "transfer" && filter(m));
  }

  /** Direct transfers of the case token between two wallets, without a swap. */
  tokenTransfers(filter: (move: Move) => boolean = () => true): Move[] {
    return this.moves(m => m.asset === this.mint && m.tx.kind === "transfer" && filter(m));
  }

  /** Buys of the case token: a swap that sends the token to the buyer (create included). */
  buys(filter: (move: Move) => boolean = () => true): Move[] {
    return this.moves(
      m => m.asset === this.mint && (m.tx.kind === "swap" || m.tx.kind === "create") && this.isKnownAccount(m.from) && filter(m),
    );
  }

  /** Sells of the case token: a swap that sends the token from the seller to a pool or curve. */
  sells(filter: (move: Move) => boolean = () => true): Move[] {
    return this.moves(m => m.asset === this.mint && m.tx.kind === "swap" && this.isKnownAccount(m.to) && filter(m));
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
