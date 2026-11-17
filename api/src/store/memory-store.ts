import { and, desc, inArray, ne } from "drizzle-orm";
import type { CaseAnalysis } from "../domain/analysis.js";
import type { CaseFacts, PriorObservation, TransactionFact } from "../domain/facts.js";
import type { Db } from "../db/client.js";
import { addressObservations, type ObservationRole } from "../db/schema.js";
import { ENGINE_CONFIG } from "../engine/config.js";

const MIN_FUNDING = BigInt(ENGINE_CONFIG.minFundingLamports.value);

/** At most this many earlier observations are read for one case: the newest. */
const MAX_PRIOR = 60;

type Observation = { address: string; role: ObservationRole; signature: string; at: string; source: string; read_at: string };

/**
 * Cross-case memory (ADR 0032). `record` keeps, for a case Threadline analyzed, what its key addresses
 * were (creator, the creator's funder, members and funders of groups of linked wallets), each with the
 * transaction that shows it. `priorFor` gives a new case what earlier cases saw of its addresses. Facts
 * with signatures, never conclusions; a labeled account (a service, a pool, a program) is never kept.
 */
export class MemoryStore {
  constructor(private readonly db: Db) {}

  /** Records the case's observations; recording the same case again changes nothing. */
  async record(caseId: string, facts: CaseFacts, analysis: CaseAnalysis): Promise<number> {
    const rows = observationsOf(facts, analysis).map(o => ({
      address: o.address,
      caseId,
      role: o.role,
      mint: facts.token.mint,
      symbol: facts.token.symbol.slice(0, 20),
      signature: o.signature,
      at: new Date(o.at),
      source: o.source,
      readAt: new Date(o.read_at),
    }));
    if (rows.length === 0) return 0;
    const inserted = await this.db.insert(addressObservations).values(rows).onConflictDoNothing().returning({ address: addressObservations.address });
    return inserted.length;
  }

  /** What earlier cases (not this one) saw of these addresses, newest first. */
  async priorFor(addresses: readonly string[], caseId: string): Promise<PriorObservation[]> {
    const unique = [...new Set(addresses)].filter(a => a !== "");
    if (unique.length === 0) return [];
    const rows = await this.db
      .select()
      .from(addressObservations)
      .where(and(inArray(addressObservations.address, unique), ne(addressObservations.caseId, caseId)))
      .orderBy(desc(addressObservations.at))
      .limit(MAX_PRIOR);
    return rows.map(r => ({
      address: r.address,
      role: r.role,
      case_id: r.caseId,
      mint: r.mint,
      symbol: r.symbol,
      signature: r.signature,
      at: iso(r.at),
      source: r.source,
      read_at: iso(r.readAt),
    }));
  }
}

const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/** The addresses of a case worth asking the memory about: the creator, who sent it SOL before the create, the largest holders. */
export function addressesToRecall(facts: CaseFacts): string[] {
  const creator = facts.token.creator;
  const funders = facts.transactions
    .filter(tx => tx.at <= facts.token.created_at)
    .flatMap(tx => tx.moves.filter(m => m.asset === "SOL" && m.to === creator && BigInt(m.raw) >= MIN_FUNDING).map(m => m.from));
  return [...new Set([creator, ...funders, ...facts.holdings.slice(0, 25).map(h => h.owner)])];
}

/**
 * Who funded the creator, as the engine sees it: the other end of a funding or mixed link with the creator
 * (the engine has already left out services, dust and busy unlabeled wallets: in live mode exchanges carry no
 * label, and any SOL sent to the creator would otherwise relate every case an exchange touched), confirmed by
 * a transfer of SOL to the creator before the create, which is the transaction cited.
 */
export function creatorFunders(facts: CaseFacts, analysis: { links: readonly { from: string; to: string; type: string }[] }): { address: string; tx: TransactionFact }[] {
  const creator = facts.token.creator;
  const out: { address: string; tx: TransactionFact }[] = [];
  for (const link of analysis.links) {
    if (link.type !== "funding" && link.type !== "mixed") continue;
    if (link.from !== creator && link.to !== creator) continue;
    const other = link.from === creator ? link.to : link.from;
    const tx = facts.transactions.find(
      t => t.at <= facts.token.created_at && t.moves.some(m => m.asset === "SOL" && m.from === other && m.to === creator && BigInt(m.raw) >= MIN_FUNDING),
    );
    if (tx !== undefined && !out.some(f => f.address === other)) out.push({ address: other, tx });
  }
  return out;
}

/** What a case's analysis shows of its key addresses, each with a transaction, labeled accounts left out. */
export function observationsOf(facts: CaseFacts, analysis: CaseAnalysis): Observation[] {
  const labeled = new Set(facts.wallets.filter(w => w.labels.length > 0).map(w => w.address));
  const known = (address: string) => labeled.has(address) || address === facts.token.bonding_curve || address === facts.token.pool;
  const txOf = (aliases: readonly string[]) => {
    for (const alias of aliases) {
      const e = analysis.evidence.find(x => x.alias === alias && x.kind === "tx");
      const signature = e?.kind === "tx" ? e.signatures[0] : undefined;
      const tx = signature === undefined ? undefined : facts.transactions.find(t => t.signature === signature);
      if (tx !== undefined) return tx;
    }
    return undefined;
  };
  const out: Observation[] = [];
  const add = (address: string, role: ObservationRole, tx: { signature: string; at: string; source: string; read_at: string } | undefined) => {
    if (tx === undefined || known(address) || out.some(o => o.address === address && o.role === role)) return;
    out.push({ address, role, signature: tx.signature, at: tx.at, source: tx.source, read_at: tx.read_at });
  };
  const create = facts.transactions.find(t => t.signature === facts.token.create_signature);
  add(facts.token.creator, "creator", create);
  for (const funder of creatorFunders(facts, analysis)) add(funder.address, "creator_funder", funder.tx);
  for (const group of analysis.groups) {
    const links = analysis.links.filter(l => group.links.includes(l.id));
    for (const member of group.members) add(member, "group_member", txOf(links.filter(l => l.from === member || l.to === member).flatMap(l => l.evidence)));
    for (const hub of group.hubs) add(hub, "group_funder", txOf(links.filter(l => l.from === hub).flatMap(l => l.evidence)));
  }
  return out;
}
