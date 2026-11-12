import { accountKey, socialKey, txKey } from "../domain/evidence-key.js";
import type { Evidence } from "../domain/analysis.js";

type Pending =
  | { kind: "tx"; key: string; at: string; at_end?: string; signatures: string[]; subject: Record<string, unknown>; source: string; read_at: string }
  | { kind: "account"; key: string; at: string; account: string; slot: number; subject: Record<string, unknown>; source: string; read_at: string }
  | {
      kind: "social";
      key: string;
      at: string;
      capture_url: string;
      post_url: string;
      captured_at: string;
      subject: Record<string, unknown>;
      source: string;
      read_at: string;
    };

/**
 * The evidence a case cites, keyed by content hash (ADR 0013). Rules cite while they run and get
 * the key; aliases are given at the end: the case's earlier aliases first (they never change), then
 * new evidence in chronological order of its last moment, E-xx for transactions and account reads
 * and S-xx for social captures, after the highest alias the case already used.
 */
export class EvidenceRegistry {
  private readonly items = new Map<string, Pending>();

  tx(
    transactions: readonly { signature: string; at: string; source: string; read_at: string }[],
    subject: Record<string, unknown>,
  ): string {
    if (transactions.length === 0) throw new Error("evidence needs at least one transaction");
    const signatures = transactions.map(t => t.signature);
    const key = txKey(signatures);
    if (!this.items.has(key)) {
      const times = transactions.map(t => t.at).sort();
      const first = times[0] ?? "";
      const last = times.at(-1) ?? first;
      const source = transactions[0]?.source ?? "";
      const readAt = transactions.map(t => t.read_at).sort().at(-1) ?? "";
      this.items.set(key, {
        kind: "tx",
        key,
        at: first,
        ...(last !== first ? { at_end: last } : {}),
        signatures: [...signatures].sort(),
        subject,
        source,
        read_at: readAt,
      });
    }
    return key;
  }

  account(read: { account: string; slot: number; read_at: string; source: string }, subject: Record<string, unknown>): string {
    const key = accountKey(read.account, read.slot);
    if (!this.items.has(key)) {
      this.items.set(key, { kind: "account", key, at: read.read_at, account: read.account, slot: read.slot, subject, source: read.source, read_at: read.read_at });
    }
    return key;
  }

  social(
    capture: { capture_url: string; post_url: string; captured_at: string; at: string; source: string; read_at: string },
    subject: Record<string, unknown>,
  ): string {
    const key = socialKey(capture.capture_url);
    if (!this.items.has(key)) {
      this.items.set(key, {
        kind: "social",
        key,
        at: capture.at,
        capture_url: capture.capture_url,
        post_url: capture.post_url,
        captured_at: capture.captured_at,
        subject,
        source: capture.source,
        read_at: capture.read_at,
      });
    }
    return key;
  }

  has(key: string): boolean {
    return this.items.has(key);
  }

  kindOf(key: string): Pending["kind"] | undefined {
    return this.items.get(key)?.kind;
  }

  signaturesOf(key: string): string[] {
    const item = this.items.get(key);
    return item?.kind === "tx" ? item.signatures : [];
  }

  /** Gives every cited piece of evidence its alias and returns the evidence of the case. */
  finalize(prior: readonly { alias: string; key: string }[]): { aliasOf: (key: string) => string; evidence: Evidence[] } {
    const aliases = new Map(prior.map(p => [p.key, p.alias]));
    const highest = (series: "E" | "S") =>
      Math.max(0, ...prior.filter(p => p.alias.startsWith(`${series}-`)).map(p => Number(p.alias.slice(2))));
    const next = { E: highest("E"), S: highest("S") };
    const fresh = [...this.items.values()]
      .filter(item => !aliases.has(item.key))
      .sort((a, b) => lastMoment(a).localeCompare(lastMoment(b)) || a.key.localeCompare(b.key));
    for (const item of fresh) {
      const series = item.kind === "social" ? "S" : "E";
      next[series] += 1;
      aliases.set(item.key, `${series}-${String(next[series]).padStart(2, "0")}`);
    }
    const aliasOf = (key: string): string => {
      const alias = aliases.get(key);
      if (alias === undefined) throw new Error(`evidence ${key} was never cited`);
      return alias;
    };
    const evidence = [...this.items.values()]
      .map((item): Evidence => ({ ...item, alias: aliasOf(item.key) }))
      .sort((a, b) => aliasOrder(a.alias) - aliasOrder(b.alias));
    return { aliasOf, evidence };
  }
}

const lastMoment = (item: Pending): string => (item.kind === "tx" ? (item.at_end ?? item.at) : item.at);
const aliasOrder = (alias: string): number => (alias.startsWith("S-") ? 1_000_000 : 0) + Number(alias.slice(2));
