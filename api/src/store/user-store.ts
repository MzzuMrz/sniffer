import { and, asc, count, desc, eq } from "drizzle-orm";
import { watchKindSchema, type Alert, type Note, type Snapshot, type Watch, type WatchKind } from "../contract/index.js";
import type { Db } from "../db/client.js";
import { alerts, notes, sessions, snapshots, watches } from "../db/schema.js";
import type { WebFixture } from "../demo/web-fixture.js";
import { resolveRules, type WatchRule } from "../watch/catalog.js";
import type { TargetRef, TargetResolver } from "../watch/targets.js";
import { fromScreenDateTime, fromShortDateTime, screenDateTime, shortDateTime } from "./time.js";

/** Why a demo alert of the fixture has no evidence (R0). */
export const DEMO_ALERT_GAP = "An alert of the demo fixture: no evidence behind it.";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Everything a session owns: notes, snapshots, watches and alerts. A new session starts with a
 * copy of SEED, as a fresh mock does; from then on its rows are its own.
 */
export class UserStore {
  constructor(
    private readonly db: Db,
    private readonly web: WebFixture,
    private readonly targets?: TargetResolver,
    /** Copy SEED (GRAIN's notes, snapshots, watches and alerts) into new sessions: demo mode only. */
    private readonly seedSessions = true,
  ) {}

  /** What a watch's target is, complete; null when it cannot be resolved (or no resolver is set). */
  resolveTarget(kind: WatchKind, target: string): Promise<TargetRef | null> {
    return this.targets === undefined ? Promise.resolve(null) : this.targets.resolve(kind, target);
  }

  async sessionExists(id: string): Promise<boolean> {
    if (!UUID.test(id)) return false;
    const [row] = await this.db.select({ id: sessions.id }).from(sessions).where(eq(sessions.id, id));
    return row !== undefined;
  }

  /** Creates a session and copies the seed into it. */
  async createSession(): Promise<string> {
    const { caseId } = this.web;
    /* Live sessions start empty: GRAIN's notes, watches and alerts are demo content (hardening A6). */
    const seed = this.seedSessions ? this.web.seed : { notes: [], snapshots: [], watches: [], alerts: [] };
    const alertYear = new Date(this.web.cachedReadAt).getUTCFullYear();
    /*
     * Targets are resolved before the transaction: resolving reads the database, and doing it inside
     * would hold one connection while waiting for another. Twenty new visitors at once took the
     * whole pool that way (seen in the load test, live mode).
     */
    const seedWatches = await Promise.all(
      seed.watches.map(async w => ({ ...w, rules: resolveRules(w.kind, w.rule), targetRef: await this.resolveTarget(w.kind, w.target) })),
    );
    return this.db.transaction(async tx => {
      const [session] = await tx.insert(sessions).values({}).returning({ id: sessions.id });
      if (session === undefined) throw new Error("could not create a session");
      const sessionId = session.id;
      if (seed.notes.length > 0) {
        await tx
          .insert(notes)
          .values(seed.notes.map(n => ({ sessionId, caseId, at: fromScreenDateTime(n.at), text: n.text, ev: n.ev })));
      }
      if (seed.snapshots.length > 0) {
        await tx.insert(snapshots).values(
          seed.snapshots.map(s => ({
            sessionId,
            caseId,
            publicId: s.id,
            takenAt: fromScreenDateTime(s.at),
            by: s.by,
            values: s.values,
          })),
        );
      }
      if (seedWatches.length > 0) {
        /* The seed's free-text rules, resolved against the catalog (C06), and their targets made complete. */
        await tx.insert(watches).values(
          seedWatches.map(w => ({ sessionId, publicId: w.id, kind: w.kind, target: w.target, rule: w.rule, rules: w.rules, targetRef: w.targetRef })),
        );
      }
      if (seed.alerts.length > 0) {
        await tx.insert(alerts).values(
          seed.alerts.map(a => ({
            sessionId,
            publicId: a.id,
            firedAt: fromShortDateTime(a.at, alertYear),
            text: a.text,
            ev: a.ev ?? null,
            /* The golden rule (R0): a seeded alert without evidence says why. */
            ...(a.ev === undefined || a.ev.length === 0 ? { gap: DEMO_ALERT_GAP } : {}),
            seen: a.seen,
          })),
        );
      }
      return sessionId;
    });
  }

  /** How many notes, snapshots of a case, or watches a session has (the caps of hardening B12). */
  async counts(sessionId: string, caseId: string): Promise<{ notes: number; snapshots: number; watches: number }> {
    const [n] = await this.db.select({ n: count() }).from(notes).where(eq(notes.sessionId, sessionId));
    const [s] = await this.db.select({ n: count() }).from(snapshots).where(and(eq(snapshots.sessionId, sessionId), eq(snapshots.caseId, caseId)));
    const [w] = await this.db.select({ n: count() }).from(watches).where(eq(watches.sessionId, sessionId));
    return { notes: n?.n ?? 0, snapshots: s?.n ?? 0, watches: w?.n ?? 0 };
  }

  /* ---- notes ---------------------------------------------------------------------------------- */

  async listNotes(sessionId: string, caseId: string): Promise<Note[]> {
    const rows = await this.db
      .select()
      .from(notes)
      .where(and(eq(notes.sessionId, sessionId), eq(notes.caseId, caseId)))
      .orderBy(asc(notes.seq));
    return rows.map(row => ({ at: screenDateTime(row.at), text: row.text, ev: row.ev }));
  }

  async addNote(sessionId: string, caseId: string, text: string): Promise<Note> {
    const [row] = await this.db.insert(notes).values({ sessionId, caseId, at: new Date(), text, ev: [] }).returning();
    if (row === undefined) throw new Error("could not save the note");
    return { at: screenDateTime(row.at), text: row.text, ev: row.ev };
  }

  /* ---- snapshots ------------------------------------------------------------------------------ */

  async listSnapshots(sessionId: string, caseId: string): Promise<Snapshot[]> {
    const rows = await this.db
      .select()
      .from(snapshots)
      .where(and(eq(snapshots.sessionId, sessionId), eq(snapshots.caseId, caseId)))
      .orderBy(asc(snapshots.seq));
    return rows.map(toSnapshot);
  }

  /** Freezes `values` as `snap-N`, N being the session's count for the case plus one, as the mock does. */
  async takeSnapshot(sessionId: string, caseId: string, values: Record<string, string>): Promise<Snapshot> {
    return this.db.transaction(async tx => {
      const [taken] = await tx
        .select({ n: count() })
        .from(snapshots)
        .where(and(eq(snapshots.sessionId, sessionId), eq(snapshots.caseId, caseId)));
      const publicId = `snap-${(taken?.n ?? 0) + 1}`;
      const [row] = await tx
        .insert(snapshots)
        .values({ sessionId, caseId, publicId, takenAt: new Date(), by: "you", values })
        .returning();
      if (row === undefined) throw new Error("could not save the snapshot");
      return toSnapshot(row);
    });
  }

  /* ---- watches -------------------------------------------------------------------------------- */

  async listWatches(sessionId: string): Promise<Watch[]> {
    const rows = await this.db.select().from(watches).where(eq(watches.sessionId, sessionId)).orderBy(asc(watches.seq));
    return rows.map(toWatch);
  }

  /** Stores a watch; its id has the mock's form, `w<epoch ms>-<n>`. */
  async createWatch(sessionId: string, input: { kind: WatchKind; target: string; rule: string; rules: WatchRule[]; targetRef: TargetRef | null }): Promise<Watch> {
    return this.db.transaction(async tx => {
      const [row] = await tx
        .insert(watches)
        .values({ sessionId, publicId: `pending-${crypto.randomUUID()}`, ...input })
        .returning();
      if (row === undefined) throw new Error("could not save the watch");
      const [named] = await tx
        .update(watches)
        .set({ publicId: `w${row.createdAt.getTime()}-${row.seq}` })
        .where(eq(watches.seq, row.seq))
        .returning();
      if (named === undefined) throw new Error("could not name the watch");
      return toWatch(named);
    });
  }

  /** Deletes a watch of the session; false when it was not there. */
  async deleteWatch(sessionId: string, publicId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(watches)
      .where(and(eq(watches.sessionId, sessionId), eq(watches.publicId, publicId)))
      .returning({ seq: watches.seq });
    return deleted.length > 0;
  }

  /* ---- alerts --------------------------------------------------------------------------------- */

  /** Newest first. */
  async listAlerts(sessionId: string): Promise<Alert[]> {
    const rows = await this.db
      .select()
      .from(alerts)
      .where(eq(alerts.sessionId, sessionId))
      .orderBy(desc(alerts.firedAt), desc(alerts.seq));
    return rows.map(row => ({
      id: row.publicId,
      at: shortDateTime(row.firedAt),
      text: row.text,
      ...(row.ev === null ? {} : { ev: row.ev }),
      seen: row.seen,
      /* Written by the watch service (C10): its watch, rule, time and what proves it. */
      ...(row.watchPublicId === null ? {} : { watch_id: row.watchPublicId }),
      ...(row.ruleId === null ? {} : { rule_id: row.ruleId }),
      ...(row.ruleId === null ? {} : { at_iso: (row.eventAt ?? row.firedAt).toISOString().replace(/\.\d{3}Z$/, "Z") }),
      ...(row.evidence === null ? {} : { evidence: row.evidence }),
      ...(row.gap === null ? {} : { gap: row.gap }),
    }));
  }

  async markAlertsSeen(sessionId: string): Promise<void> {
    await this.db.update(alerts).set({ seen: true }).where(eq(alerts.sessionId, sessionId));
  }
}

const toSnapshot = (row: typeof snapshots.$inferSelect): Snapshot => ({
  id: row.publicId,
  at: screenDateTime(row.takenAt),
  by: row.by,
  values: row.values,
});

const toWatch = (row: typeof watches.$inferSelect): Watch => ({
  id: row.publicId,
  kind: watchKindSchema.parse(row.kind),
  target: row.target,
  rule: row.rule,
  target_ref: row.targetRef ?? null,
  rules: row.rules,
});
