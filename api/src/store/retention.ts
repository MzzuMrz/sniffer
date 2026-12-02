import { sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { events, evidenceRaw, rawResponses, sessions, users } from "../db/schema.js";

/*
 * Retention (audit, Anexo B; hardening B16). Providers' raw answers are kept RAW_RETENTION_DAYS after
 * they were last fetched, unless a case cites them as evidence (evidence_raw): what a saved case
 * shows stays verifiable for as long as the case exists. Expired sessions are deleted with their
 * rows (anonymous notes, snapshots, watches, alerts; ADR 0011's "se puede revocar"); a user's data
 * session never expires and is never deleted here. Anonymous funnel events go after EVENTS_RETENTION_DAYS
 * (ADR 0030). A provider whose terms limit how long its answers are kept has its own hours: CoinGecko's
 * answers go 24 h after their last fetch (its terms, 6.1.1; ADR 0037). No case cites them as evidence
 * (a case cites transactions), so none is kept past that.
 */

export type RetentionConfig = { rawDays: number; eventDays: number; intervalMs: number; providerHours?: Record<string, number> };
export type Purged = { raw: number; sessions: number; events: number };

/** Arbitrary key of the advisory lock: one process purges at a time. */
const RETENTION_LOCK = 4_201_502;

export class Retention {
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly db: Db,
    readonly config: RetentionConfig,
    private readonly log: { info(message: string, fields?: Record<string, unknown>): void; error(message: string): void },
  ) {}

  /** One pass; another process purging at the same time makes this one skip. */
  async purge(now: Date): Promise<Purged> {
    return this.db.transaction(async tx => {
      const [lock] = await tx.execute<{ locked: boolean }>(sql`select pg_try_advisory_xact_lock(${RETENTION_LOCK}) as locked`).then(r => r.rows);
      if (lock?.locked !== true) return { raw: 0, sessions: 0, events: 0 };
      const before = new Date(now.getTime() - this.config.rawDays * 24 * 3600 * 1000);
      const raw = await tx.execute(sql`
        delete from ${rawResponses} r
        where r.last_fetched_at < ${before}
          and not exists (select 1 from ${evidenceRaw} e where e.raw_id = r.id)`);
      let short = 0;
      for (const [provider, hours] of Object.entries(this.config.providerHours ?? {})) {
        const cutoff = new Date(now.getTime() - hours * 3600 * 1000);
        const purged = await tx.execute(sql`
          delete from ${rawResponses} r
          where r.provider = ${provider} and r.last_fetched_at < ${cutoff}
            and not exists (select 1 from ${evidenceRaw} e where e.raw_id = r.id)`);
        short += purged.rowCount ?? 0;
      }
      const gone = await tx.execute(sql`
        delete from ${sessions} s
        where s.expires_at is not null and s.expires_at <= ${now}
          and not exists (select 1 from ${users} u where u.data_session_id = s.id)`);
      const eventsBefore = new Date(now.getTime() - this.config.eventDays * 24 * 3600 * 1000);
      const old = await tx.execute(sql`delete from ${events} where ${events.at} < ${eventsBefore}`);
      return { raw: (raw.rowCount ?? 0) + short, sessions: gone.rowCount ?? 0, events: old.rowCount ?? 0 };
    });
  }

  start(): void {
    this.timer = setInterval(() => void this.tick(), this.config.intervalMs);
    void this.tick();
  }

  private tick(): Promise<unknown> {
    this.running = this.running.then(() =>
      this.purge(new Date())
        .then(purged => {
          if (purged.raw > 0 || purged.sessions > 0 || purged.events > 0) {
            this.log.info("retention purge", { raw_responses: purged.raw, sessions: purged.sessions, events: purged.events });
          }
        })
        .catch((error: unknown) => this.log.error(`retention purge: ${error instanceof Error ? error.message : String(error)}`)),
    );
    return this.running;
  }

  async stop(): Promise<void> {
    if (this.timer !== undefined) clearInterval(this.timer);
    await this.running;
  }
}
