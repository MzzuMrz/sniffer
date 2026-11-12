import { createHash } from "node:crypto";

/** A stored raw response: its id, the hash of its body and when it was first and last fetched. */
export type RawRef = { id: string; hash: string; fetchedAt: Date };

export type RawEntry = {
  provider: string;
  endpoint: string;
  /** What was asked, without secrets: the method and its parameters. */
  query: unknown;
  queryHash: string;
  body: unknown;
};

/**
 * The evidence store of raw responses (phase 1, point 4): every answer that supports a datum is kept
 * with its source, its query, its date and the hash of its body, once per (query, body). It doubles
 * as the cache: a query answered within its TTL is served from here.
 */
export interface RawStore {
  /** The latest answer to this query fetched at or after `since`, if any. */
  fresh(queryHash: string, since: Date): Promise<{ ref: RawRef; body: unknown } | undefined>;
  save(entry: RawEntry, fetchedAt: Date): Promise<RawRef>;
}

/** Canonical JSON: keys sorted, so the same query always hashes the same. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

export const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

export const queryHashOf = (provider: string, endpoint: string, query: unknown): string =>
  sha256(`${provider}|${endpoint}|${canonical(query)}`);

export const bodyHashOf = (body: unknown): string => sha256(canonical(body));

/** In-memory store for tests and for the report's dry runs. */
export class MemoryRawStore implements RawStore {
  private readonly rows: (RawEntry & { ref: RawRef; first: Date })[] = [];

  async fresh(queryHash: string, since: Date): Promise<{ ref: RawRef; body: unknown } | undefined> {
    const row = this.rows
      .filter(r => r.queryHash === queryHash && r.ref.fetchedAt >= since)
      .sort((a, b) => b.ref.fetchedAt.getTime() - a.ref.fetchedAt.getTime())[0];
    return row === undefined ? undefined : { ref: row.ref, body: row.body };
  }

  async save(entry: RawEntry, fetchedAt: Date): Promise<RawRef> {
    const hash = bodyHashOf(entry.body);
    const existing = this.rows.find(r => r.queryHash === entry.queryHash && r.ref.hash === hash);
    if (existing !== undefined) {
      existing.ref = { ...existing.ref, fetchedAt };
      return existing.ref;
    }
    const ref = { id: `raw-${this.rows.length + 1}`, hash, fetchedAt };
    this.rows.push({ ...entry, ref, first: fetchedAt });
    return ref;
  }

  get size(): number {
    return this.rows.length;
  }
}
