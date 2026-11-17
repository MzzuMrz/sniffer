import { randomBytes } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { alerts, cases, watchState, watches, webhookEvents } from "../db/schema.js";
import { GoldenRuleError } from "../store/build-store.js";
import type { AlertDraft } from "./webhook.js";

export type WatchRow = typeof watches.$inferSelect;

/**
 * What the watch service reads and writes. It writes alerts (its only output to users) and its own
 * bookkeeping: the webhook events it received (once per signature) and what it remembers between
 * runs (the registered webhook, the last capture seen of an account, the last group shares).
 */
export class WatchStore {
  constructor(private readonly db: Db) {}

  /** Stores a webhook transaction; false when its signature was already received (a redelivery). */
  async recordEvent(signature: string, payload: unknown, receivedAt: Date): Promise<boolean> {
    const rows = await this.db.insert(webhookEvents).values({ signature, payload, receivedAt }).onConflictDoNothing({ target: webhookEvents.signature }).returning({ id: webhookEvents.id });
    return rows.length > 0;
  }

  async markProcessed(signature: string, at: Date): Promise<void> {
    await this.db.update(webhookEvents).set({ processedAt: at }).where(eq(webhookEvents.signature, signature));
  }

  /** Events received and not processed (the service stopped in between): processed at startup. */
  pendingEvents(): Promise<{ signature: string; payload: unknown; receivedAt: Date }[]> {
    return this.db.select({ signature: webhookEvents.signature, payload: webhookEvents.payload, receivedAt: webhookEvents.receivedAt }).from(webhookEvents).where(isNull(webhookEvents.processedAt));
  }

  /** Watches on a wallet or a token that the transaction names. */
  watchesTouching(addresses: readonly string[]): Promise<WatchRow[]> {
    if (addresses.length === 0) return Promise.resolve([]);
    return this.db
      .select()
      .from(watches)
      .where(sql`(${watches.targetRef}->>'address') in ${addresses} or (${watches.targetRef}->>'mint') in ${addresses}`);
  }

  /** Whether the mint has a case (built free or paid): the only mints the cluster job may read (ADR 0027). */
  async hasCase(mint: string): Promise<boolean> {
    const [row] = await this.db.select({ id: cases.id }).from(cases).where(eq(cases.mint, mint)).limit(1);
    return row !== undefined;
  }

  watchesOfKind(kind: "token" | "wallet" | "account"): Promise<WatchRow[]> {
    return this.db.select().from(watches).where(eq(watches.kind, kind));
  }

  /** Every address and mint a webhook must cover. */
  async watchedAddresses(): Promise<string[]> {
    const rows = await this.db.select({ ref: watches.targetRef }).from(watches).where(inArray(watches.kind, ["wallet", "token"]));
    return [...new Set(rows.flatMap(r => [r.ref?.address, r.ref?.mint].filter((a): a is string => a !== undefined)))].sort();
  }

  /**
   * Writes an alert for the watch's session, unless the same event already fired one there (unique
   * session and dedup key): the same event never fires two alerts.
   */
  async addAlert(watch: WatchRow, draft: AlertDraft, receivedAt: Date, firedAt: Date): Promise<boolean> {
    /* The golden rule (R0): an alert carries evidence or says why it has none. Postgres checks it again. */
    if (draft.evidence.length === 0 && (draft.gap === undefined || draft.gap.trim() === "")) {
      throw new GoldenRuleError(`alert ${draft.ruleId} for watch ${watch.publicId} has neither evidence nor gap`);
    }
    const rows = await this.db
      .insert(alerts)
      .values({
        sessionId: watch.sessionId,
        publicId: `a${firedAt.getTime()}-${randomBytes(3).toString("hex")}`,
        firedAt,
        text: draft.text,
        seen: false,
        watchPublicId: watch.publicId,
        ruleId: draft.ruleId,
        dedupKey: draft.dedupKey,
        eventAt: draft.eventAt,
        receivedAt,
        evidence: draft.evidence,
        ...(draft.gap === undefined ? {} : { gap: draft.gap }),
      })
      .onConflictDoNothing({ target: [alerts.sessionId, alerts.dedupKey] })
      .returning({ seq: alerts.seq });
    return rows.length > 0;
  }

  async state<T>(key: string): Promise<T | undefined> {
    const [row] = await this.db.select({ value: watchState.value }).from(watchState).where(eq(watchState.key, key));
    return row?.value as T | undefined;
  }

  async deleteState(key: string): Promise<void> {
    await this.db.delete(watchState).where(eq(watchState.key, key));
  }

  async setState(key: string, value: unknown, at: Date): Promise<void> {
    await this.db.insert(watchState).values({ key, value, updatedAt: at }).onConflictDoUpdate({ target: watchState.key, set: { value, updatedAt: at } });
  }

  /** How long alerts took, for the metric: from the event, and from its arrival, to the alert (last `hours`). */
  async latencies(hours: number, now: Date): Promise<{ fromEventMs: number[]; fromReceivedMs: number[] }> {
    const since = new Date(now.getTime() - hours * 3_600_000);
    const rows = await this.db
      .select({ firedAt: alerts.firedAt, eventAt: alerts.eventAt, receivedAt: alerts.receivedAt })
      .from(alerts)
      .where(and(sql`${alerts.ruleId} is not null`, sql`${alerts.firedAt} >= ${since}`));
    return {
      fromEventMs: rows.flatMap(r => (r.eventAt === null ? [] : [r.firedAt.getTime() - r.eventAt.getTime()])),
      fromReceivedMs: rows.flatMap(r => (r.receivedAt === null ? [] : [r.firedAt.getTime() - r.receivedAt.getTime()])),
    };
  }
}
