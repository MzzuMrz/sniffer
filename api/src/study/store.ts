import { and, asc, desc, eq, gte, isNotNull, isNull, lt, lte, max, or, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { builds, cases, moduleRuns, providerCalls, studyHours, studyLaunches, studyOutcomes, studySnapshots } from "../db/schema.js";
import type { StudyRow } from "./summarize.js";

/** The survival study's tables (ADR 0038): what was counted, what was read, and the dated pictures. */

export type NewLaunch = typeof studyLaunches.$inferInsert;
export type Outcome = typeof studyOutcomes.$inferInsert;
export type DueLaunch = { mint: string; launchpad: string; cohort: "chain" | "listed"; createdAt: Date; pools: string[]; name: string | null; read: boolean };

const DAY_MS = 86_400_000;

export class StudyStore {
  constructor(private readonly db: Db) {}

  /** Launches not seen before; a launch already counted keeps its row (a re-count changes nothing). */
  async saveLaunches(rows: readonly NewLaunch[]): Promise<number> {
    let saved = 0;
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500);
      if (chunk.length === 0) continue;
      const inserted = await this.db.insert(studyLaunches).values(chunk).onConflictDoNothing().returning({ mint: studyLaunches.mint });
      saved += inserted.length;
    }
    return saved;
  }

  async saveHour(launchpad: string, hour: Date, launched: number, source: string, readAt: Date): Promise<void> {
    await this.db
      .insert(studyHours)
      .values({ launchpad, hour, launched, source, readAt })
      .onConflictDoUpdate({ target: [studyHours.launchpad, studyHours.hour], set: { launched, source, readAt } });
  }

  /** The last hour counted for a launchpad, if any. */
  async lastHour(launchpad: string): Promise<Date | undefined> {
    const [row] = await this.db.select({ hour: max(studyHours.hour) }).from(studyHours).where(eq(studyHours.launchpad, launchpad));
    return row?.hour ?? undefined;
  }

  async hours(): Promise<{ launchpad: string; hour: Date; launched: number }[]> {
    return this.db.select({ launchpad: studyHours.launchpad, hour: studyHours.hour, launched: studyHours.launched }).from(studyHours);
  }

  /**
   * Followed launches due a read, oldest first: never read and at least a day old (its first read
   * waits for the day after its first full day), or past their `next_read_at`.
   */
  async due(now: Date, limit: number): Promise<DueLaunch[]> {
    const rows = await this.db
      .select({
        mint: studyLaunches.mint,
        launchpad: studyLaunches.launchpad,
        cohort: studyLaunches.cohort,
        createdAt: studyLaunches.createdAt,
        pools: studyLaunches.pools,
        name: studyLaunches.name,
        read: studyOutcomes.mint,
      })
      .from(studyLaunches)
      .leftJoin(studyOutcomes, eq(studyOutcomes.mint, studyLaunches.mint))
      .where(
        and(
          eq(studyLaunches.sampled, true),
          or(
            and(isNull(studyOutcomes.mint), lte(sql`date_trunc('day', ${studyLaunches.createdAt} + interval '1 day') + interval '30 hours'`, now)),
            and(isNotNull(studyOutcomes.nextReadAt), lte(studyOutcomes.nextReadAt, now)),
          ),
        ),
      )
      .orderBy(asc(studyLaunches.createdAt))
      .limit(limit);
    return rows.map(r => ({ ...r, read: r.read !== null }));
  }

  async saveOutcome(outcome: Outcome): Promise<void> {
    const { mint: _mint, ...set } = outcome;
    await this.db
      .insert(studyOutcomes)
      .values(outcome)
      .onConflictDoUpdate({ target: studyOutcomes.mint, set: { ...set, reads: sql`${studyOutcomes.reads} + 1` } });
  }

  /** A failed read: tried again later, never over a good outcome. */
  async retryLater(mint: string, at: Date): Promise<void> {
    await this.db.update(studyOutcomes).set({ nextReadAt: at }).where(eq(studyOutcomes.mint, mint));
  }

  async setNames(names: readonly { mint: string; name: string | null; symbol: string | null }[]): Promise<void> {
    for (const n of names) await this.db.update(studyLaunches).set({ name: n.name, symbol: n.symbol }).where(eq(studyLaunches.mint, n.mint));
  }

  /** What the study's calls cost today (UTC): Helius credits and CoinGecko calls not served from cache. */
  async spentToday(job: string, now: Date): Promise<{ heliusCredits: number; coingeckoCalls: number }> {
    const day = new Date(Math.floor(now.getTime() / DAY_MS) * DAY_MS);
    const [row] = await this.db
      .select({
        helius: sql<string>`coalesce(sum(${providerCalls.credits}) filter (where ${providerCalls.provider} = 'helius'), 0)`,
        coingecko: sql<string>`count(*) filter (where ${providerCalls.provider} = 'coingecko' and not ${providerCalls.cached})`,
      })
      .from(providerCalls)
      .where(and(eq(providerCalls.job, job), gte(providerCalls.at, day)));
    return { heliusCredits: Number(row?.helius ?? 0), coingeckoCalls: Number(row?.coingecko ?? 0) };
  }

  /**
   * Every followed launch with a read outcome (not a failed read), as the picture counts them. A
   * pump.fun launch counted at least 7 days after the study's first day also says how many tokens its
   * creator launched in the 7 days before.
   */
  async rows(from: Date): Promise<StudyRow[]> {
    const lookbackFrom = new Date(from.getTime() + 7 * DAY_MS);
    const earlier = sql<number | null>`case when ${studyLaunches.cohort} = 'chain' and ${studyLaunches.creator} is not null and ${studyLaunches.createdAt} >= ${lookbackFrom}
      then (select count(*) from study_launches e where e.creator = ${studyLaunches.creator} and e.created_at >= ${studyLaunches.createdAt} - interval '7 days' and e.created_at < ${studyLaunches.createdAt})
      else null end`;
    const rows = await this.db
      .select({
        mint: studyLaunches.mint,
        launchpad: studyLaunches.launchpad,
        cohort: studyLaunches.cohort,
        createdAt: studyLaunches.createdAt,
        state: studyOutcomes.state,
        readAt: studyOutcomes.readAt,
        peakUsd: studyOutcomes.peakUsd,
        lastActiveAt: studyOutcomes.lastActiveAt,
        activeDays: studyOutcomes.activeDays,
        d1: studyOutcomes.tradingD1,
        d7: studyOutcomes.tradingD7,
        d30: studyOutcomes.tradingD30,
        graduated: studyOutcomes.graduated,
        earlier,
      })
      .from(studyLaunches)
      .innerJoin(studyOutcomes, eq(studyOutcomes.mint, studyLaunches.mint))
      .where(and(eq(studyLaunches.sampled, true), sql`${studyOutcomes.state} <> 'failed'`));
    return rows.map(r => ({
      mint: r.mint,
      launchpad: r.launchpad,
      cohort: r.cohort,
      createdAt: r.createdAt,
      state: r.state === "unlisted" ? "unlisted" : "history",
      readAt: r.readAt,
      peakUsd: r.peakUsd,
      lastActiveAt: r.lastActiveAt,
      activeDays: r.activeDays ?? 0,
      trading: { d1: r.d1, d7: r.d7, d30: r.d30 },
      graduated: r.graduated,
      earlier7d: r.earlier === null ? null : Number(r.earlier),
    }));
  }

  async saveSnapshot(payload: Record<string, unknown>, takenAt: Date, methodVersion: string): Promise<void> {
    await this.db.insert(studySnapshots).values({ takenAt, day: takenAt.toISOString().slice(0, 10), methodVersion, payload });
  }

  /** The latest picture, or the latest of a UTC day. */
  async snapshot(day?: string): Promise<{ takenAt: Date; payload: Record<string, unknown> } | undefined> {
    const [row] = await this.db
      .select({ takenAt: studySnapshots.takenAt, payload: studySnapshots.payload })
      .from(studySnapshots)
      .where(day === undefined ? undefined : eq(studySnapshots.day, day))
      .orderBy(desc(studySnapshots.takenAt))
      .limit(1);
    return row;
  }

  /**
   * Followed tokens for the drill-down, newest first, after a cursor (`<created_at ms>:<mint>`), with
   * the public case of the mint when there is one.
   */
  async tokens(filter: { launchpad?: string; outcome?: "d1" | "d7" | "d30" | "faded7"; deployers?: "0" | "1-9" | "10+"; cursor?: { at: Date; mint: string }; limit: number; from: Date }) {
    const lookbackFrom = new Date(filter.from.getTime() + 7 * DAY_MS);
    const earlier = sql<number | null>`case when ${studyLaunches.cohort} = 'chain' and ${studyLaunches.creator} is not null and ${studyLaunches.createdAt} >= ${lookbackFrom}
      then (select count(*) from study_launches e where e.creator = ${studyLaunches.creator} and e.created_at >= ${studyLaunches.createdAt} - interval '7 days' and e.created_at < ${studyLaunches.createdAt})
      else null end`;
    const outcome =
      filter.outcome === "d1"
        ? eq(studyOutcomes.tradingD1, true)
        : filter.outcome === "d7"
          ? eq(studyOutcomes.tradingD7, true)
          : filter.outcome === "d30"
            ? eq(studyOutcomes.tradingD30, true)
            : filter.outcome === "faded7"
              ? eq(studyOutcomes.tradingD7, false)
              : undefined;
    const bucket =
      filter.deployers === undefined
        ? undefined
        : filter.deployers === "0"
          ? sql`${earlier} = 0`
          : filter.deployers === "1-9"
            ? sql`${earlier} between 1 and 9`
            : sql`${earlier} >= 10`;
    /* A public case of the mint (a live analysis anyone can open, C31), finished. */
    const caseId = sql<string | null>`(select c.id from ${cases} c join ${builds} b on b.case_id = c.id where c.mint = ${studyLaunches.mint} and b.session_id is null
      and exists (select 1 from ${moduleRuns} r where r.build_id = b.id) and not exists (select 1 from ${moduleRuns} r where r.build_id = b.id and r.status in ('queued', 'building'))
      order by b.created_at desc limit 1)`;
    const rows = await this.db
      .select({
        mint: studyLaunches.mint,
        name: studyLaunches.name,
        symbol: studyLaunches.symbol,
        launchpad: studyLaunches.launchpad,
        createdAt: studyLaunches.createdAt,
        creator: studyLaunches.creator,
        earlier,
        state: studyOutcomes.state,
        peakUsd: studyOutcomes.peakUsd,
        peakAt: studyOutcomes.peakAt,
        lastActiveAt: studyOutcomes.lastActiveAt,
        d1: studyOutcomes.tradingD1,
        d7: studyOutcomes.tradingD7,
        d30: studyOutcomes.tradingD30,
        graduated: studyOutcomes.graduated,
        path: studyOutcomes.path,
        pool: studyOutcomes.pool,
        readAt: studyOutcomes.readAt,
        caseId,
      })
      .from(studyLaunches)
      .innerJoin(studyOutcomes, eq(studyOutcomes.mint, studyLaunches.mint))
      .where(
        and(
          eq(studyLaunches.sampled, true),
          sql`${studyOutcomes.state} <> 'failed'`,
          filter.launchpad === undefined ? undefined : eq(studyLaunches.launchpad, filter.launchpad),
          outcome,
          bucket,
          filter.cursor === undefined
            ? undefined
            : or(lt(studyLaunches.createdAt, filter.cursor.at), and(eq(studyLaunches.createdAt, filter.cursor.at), lt(studyLaunches.mint, filter.cursor.mint))),
        ),
      )
      .orderBy(desc(studyLaunches.createdAt), desc(studyLaunches.mint))
      .limit(filter.limit + 1);
    return rows;
  }
}
