import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { buildEvidence, caseEvidence, evidence, evidenceRaw, providerCalls, rawResponses } from "../db/schema.js";
import type { CallRecord, Meter } from "../providers/meter.js";
import { bodyHashOf, canonical, type RawEntry, type RawRef, type RawStore } from "../providers/raw-store.js";

/** Raw answers in Postgres: the evidence store and the provider cache (raw_responses). */
export class DbRawStore implements RawStore {
  constructor(private readonly db: Db) {}

  async fresh(queryHash: string, since: Date): Promise<{ ref: RawRef; body: unknown } | undefined> {
    const [row] = await this.db
      .select({ id: rawResponses.id, hash: rawResponses.bodyHash, at: rawResponses.lastFetchedAt, body: rawResponses.body })
      .from(rawResponses)
      .where(and(eq(rawResponses.queryHash, queryHash), gte(rawResponses.lastFetchedAt, since)))
      .orderBy(desc(rawResponses.lastFetchedAt))
      .limit(1);
    return row === undefined ? undefined : { ref: { id: row.id, hash: row.hash, fetchedAt: row.at }, body: row.body };
  }

  async save(entry: RawEntry, fetchedAt: Date): Promise<RawRef> {
    const bodyHash = bodyHashOf(entry.body);
    const [row] = await this.db
      .insert(rawResponses)
      .values({
        provider: entry.provider,
        endpoint: entry.endpoint,
        query: entry.query,
        queryHash: entry.queryHash,
        body: entry.body,
        bodyHash,
        bytes: canonical(entry.body).length,
        firstFetchedAt: fetchedAt,
        lastFetchedAt: fetchedAt,
      })
      .onConflictDoUpdate({ target: [rawResponses.queryHash, rawResponses.bodyHash], set: { lastFetchedAt: fetchedAt } })
      .returning({ id: rawResponses.id });
    if (row === undefined) throw new Error("could not store a raw answer");
    return { id: row.id, hash: bodyHash, fetchedAt };
  }
}

/** Provider calls in Postgres. Writes are not awaited by the caller; a failed write is logged. */
export class DbMeter implements Meter {
  private pending: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly db: Db,
    private readonly log: (message: string) => void,
  ) {}

  record(call: CallRecord): void {
    const write = this.db
      .insert(providerCalls)
      .values({
        at: call.at,
        provider: call.provider,
        endpoint: call.endpoint,
        caseId: call.caseId ?? null,
        buildId: call.buildId ?? null,
        module: call.module ?? null,
        credits: call.credits,
        ...(call.costUsd === undefined ? {} : { costUsd: call.costUsd }),
        ms: call.ms,
        outcome: call.outcome,
        cached: call.cached,
        attempts: call.attempts,
        rawId: call.rawId ?? null,
        job: call.job ?? null,
      })
      .catch((error: unknown) => this.log(`meter: could not record a ${call.provider} call: ${error instanceof Error ? error.message : String(error)}`));
    this.pending = Promise.all([this.pending, write]);
  }

  /** Waits for the writes sent so far (tests and the report read the table right after). */
  async flush(): Promise<void> {
    await this.pending;
  }
}

export type ContractEvidenceRow = import("../presenters/evidence.js").ContractEvidence;

/** Lock key per case for alias assignment. */
const lockKey = (caseId: string): number => {
  let hash = 0;
  for (const char of `aliases:${caseId}`) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return hash;
};

/**
 * The evidence of live cases: the alias of each evidence key (stable across builds, ADR 0013), the
 * rows the contract shows, and which raw answers support each alias.
 */
export class EvidenceStore {
  constructor(private readonly db: Db) {}

  async aliases(caseId: string): Promise<{ alias: string; key: string }[]> {
    return this.db.select({ alias: caseEvidence.alias, key: caseEvidence.key }).from(caseEvidence).where(eq(caseEvidence.caseId, caseId));
  }

  /**
   * Gives aliases to keys the case does not have yet, in the order given (time order of their last
   * moment, as the engine sorts them), after the highest alias of each series. Serialised per case,
   * so two modules building at once never give one alias to two keys. Returns the whole map.
   */
  async reserve(caseId: string, fresh: { key: string; series: "E" | "S" }[]): Promise<{ alias: string; key: string }[]> {
    return this.db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(${lockKey(caseId)})`);
      const existing = await tx.select({ alias: caseEvidence.alias, key: caseEvidence.key }).from(caseEvidence).where(eq(caseEvidence.caseId, caseId));
      const known = new Set(existing.map(e => e.key));
      const next = {
        E: Math.max(0, ...existing.filter(e => e.alias.startsWith("E-")).map(e => Number(e.alias.slice(2)))),
        S: Math.max(0, ...existing.filter(e => e.alias.startsWith("S-")).map(e => Number(e.alias.slice(2)))),
      };
      const added: { caseId: string; alias: string; key: string }[] = [];
      for (const item of fresh) {
        if (known.has(item.key)) continue;
        known.add(item.key);
        next[item.series] += 1;
        added.push({ caseId, alias: `${item.series}-${String(next[item.series]).padStart(2, "0")}`, key: item.key });
      }
      if (added.length > 0) await tx.insert(caseEvidence).values(added);
      return [...existing, ...added.map(({ alias, key }) => ({ alias, key }))];
    });
  }

  /** Stores the contract rows of the evidence a module cites, and the raw answers behind each. */
  async save(
    caseId: string,
    rows: Record<string, ContractEvidenceRow>,
    raws: { alias: string; rawId: string }[],
    signatures: Record<string, readonly string[]> = {},
    buildId?: string,
  ): Promise<void> {
    const values = Object.entries(rows).map(([alias, row]) => ({ caseId, alias, ...row, signatures: [...(signatures[alias] ?? [])] }));
    /* A row saved before signatures were kept gets them on the next read of the case; nothing else changes. */
    if (values.length > 0) {
      await this.db
        .insert(evidence)
        .values(values)
        .onConflictDoUpdate({ target: [evidence.caseId, evidence.alias], set: { signatures: sql`excluded.signatures` }, where: sql`jsonb_array_length(${evidence.signatures}) = 0` });
    }
    if (buildId !== undefined && values.length > 0) {
      await this.db.transaction(async tx => {
        await tx.execute(sql`select pg_advisory_xact_lock(${lockKey(buildId)})`);
        for (const value of values) {
          const [prior] = await tx.select().from(buildEvidence).where(and(eq(buildEvidence.buildId, buildId), eq(buildEvidence.alias, value.alias)));
          const movements = value.movements ?? [];
          if (prior !== undefined && canonical(prior.movements) !== canonical(movements)) throw new Error(`Conflicting movements for ${value.alias} in build ${buildId}`);
          if (prior !== undefined && movements.length > 0 && canonical([prior.kind, prior.at, prior.text, prior.ref, prior.signatures]) !== canonical([value.kind, value.at, value.text, value.ref, value.signatures])) throw new Error(`Conflicting transaction description for ${value.alias} in build ${buildId}`);
          if (prior === undefined) await tx.insert(buildEvidence).values({ ...value, movements, buildId });
        }
      });
    }
    if (raws.length > 0) await this.db.insert(evidenceRaw).values(raws.map(r => ({ caseId, ...r }))).onConflictDoNothing();
  }

  /** The raw answers behind one alias: source, query, hash and dates (diagnostics). */
  async rawsOf(caseId: string, alias: string) {
    return this.db
      .select({
        id: rawResponses.id,
        provider: rawResponses.provider,
        endpoint: rawResponses.endpoint,
        query: rawResponses.query,
        hash: rawResponses.bodyHash,
        firstFetchedAt: rawResponses.firstFetchedAt,
        lastFetchedAt: rawResponses.lastFetchedAt,
      })
      .from(evidenceRaw)
      .innerJoin(rawResponses, eq(rawResponses.id, evidenceRaw.rawId))
      .where(and(eq(evidenceRaw.caseId, caseId), eq(evidenceRaw.alias, alias)));
  }

  /** Provider calls of some builds, oldest first (diagnostics and the report). */
  async calls(buildIds: string[]) {
    if (buildIds.length === 0) return [];
    return this.db.select().from(providerCalls).where(inArray(providerCalls.buildId, buildIds)).orderBy(asc(providerCalls.id));
  }
}
