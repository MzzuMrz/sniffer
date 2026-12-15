import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import {
  moduleIdSchema,
  moduleStatusMapSchema,
  moduleStatusSchema,
  type ModuleId,
  type ModuleStatus,
  type ModuleStatusMap,
} from "../contract/index.js";
import type { Db } from "../db/client.js";
import { buildEvidence, buildEvents, builds, cases, evidence, evidenceCitations, moduleGaps, moduleResults, moduleRuns } from "../db/schema.js";
import type { DemoFaults, ModuleGap, ModuleReading } from "../demo/demo-source.js";
import type { WebFixture } from "../demo/web-fixture.js";
import type { ContractEvidence } from "../presenters/index.js";

export type BuildRow = typeof builds.$inferSelect;
export type CaseRow = typeof cases.$inferSelect;
export type EvidenceRow = typeof evidence.$inferSelect;
export type ResultRow = typeof moduleResults.$inferSelect;

/** A status change as the stream publishes it: the full map, with the build's sequence number. */
/** The database or a transaction on it. */
export type Executor = Pick<Db, "insert" | "select" | "execute" | "update" | "delete">;

export type StatusChange = { buildId: string; caseId: string; seq: number; modules: ModuleStatusMap };

const MODULE_ORDER = moduleIdSchema.options;
const TERMINAL: readonly ModuleStatus[] = ["ready", "partial", "failed"];

export const isTerminal = (modules: ModuleStatusMap): boolean =>
  MODULE_ORDER.every(id => TERMINAL.includes(modules[id]));

/** A live case id: 12 random characters of [a-z0-9] (about 62 bits), never the demo's 0142. */
export const newCaseId = (): string => {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  return [...randomBytes(12)].map(b => alphabet[b % alphabet.length] ?? "a").join("");
};

/** A link, finding or alert about to be stored with neither evidence nor a gap (R0, backlog 3-05). */
export class GoldenRuleError extends Error {}

/** Arbitrary key for the advisory lock that serialises seeding of the demo case. */
const SEED_LOCK = 4_201_420;

/** Cases, builds, module runs, results and evidence. */
export class BuildStore {
  constructor(private readonly db: Db) {}

  async findCaseByMint(mint: string): Promise<CaseRow | undefined> {
    const [row] = await this.db.select().from(cases).where(eq(cases.mint, mint)).orderBy(desc(cases.openedAt)).limit(1);
    return row;
  }

  async findCase(id: string): Promise<CaseRow | undefined> {
    const [row] = await this.db.select().from(cases).where(eq(cases.id, id));
    return row;
  }

  /**
   * Creates the demo case once: the case, its evidence (as the engine cites it) and the cached build that is served before
   * anyone builds (as the mock does: "The demo case starts already built"). Idempotent.
   */
  async ensureDemoCase(web: WebFixture, demoEvidence: Record<string, ContractEvidence>, readings: Map<ModuleId, ModuleReading>): Promise<void> {
    await this.db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(${SEED_LOCK})`);
      const [existing] = await tx.select({ id: cases.id }).from(cases).where(eq(cases.id, web.caseId));
      if (existing !== undefined) return;

      await tx.insert(cases).values({ id: web.caseId, mint: web.mint, openedAt: new Date(web.openedAt) });
      await tx
        .insert(evidence)
        .values(Object.entries(demoEvidence).map(([alias, e]) => ({ caseId: web.caseId, alias, ...e })));
      const readAt = new Date(web.cachedReadAt);
      const [build] = await tx
        .insert(builds)
        .values({ caseId: web.caseId, sessionId: null, input: web.mint, readAt, createdAt: readAt })
        .returning();
      if (build === undefined) throw new Error("could not create the cached build");
      for (const module of MODULE_ORDER) {
        const reading = readings.get(module);
        if (reading === undefined) throw new Error(`no cached reading for ${module}`);
        await tx
          .insert(moduleRuns)
          .values({ buildId: build.id, module, status: reading.partial ? "partial" : "ready", updatedAt: readAt });
        await BuildStore.writeResult(tx, build.id, module, { ...reading, readAt });
      }
    });
  }

  /**
   * The live case of a mint, created the first time it is asked for, with a random id (hardening B12).
   */
  async openLiveCase(mint: string): Promise<CaseRow> {
    return this.db.transaction(tx => BuildStore.openLiveCaseIn(tx, mint));
  }

  /** `openLiveCase` inside a transaction the caller holds (the analysis queue reserves and opens at once). */
  static async openLiveCaseIn(tx: Executor, mint: string): Promise<CaseRow> {
    {
      await tx.execute(sql`select pg_advisory_xact_lock(${SEED_LOCK + 1})`);
      const [existing] = await tx.select().from(cases).where(eq(cases.mint, mint)).orderBy(desc(cases.openedAt)).limit(1);
      if (existing !== undefined) return existing;
      /* Not sequential (hardening B12): a counter told anyone which tokens were being investigated, and when. */
      const [created] = await tx.insert(cases).values({ id: newCaseId(), mint, openedAt: new Date() }).returning();
      if (created === undefined) throw new Error("could not open a live case");
      return created;
    }
  }

  /** Starts a build: every module `queued`, sequence 1. */
  async createBuild(input: {
    caseId: string;
    /** Null in live mode: a live build is shared by every session (a case reopens from the database). */
    sessionId: string | null;
    mint: string;
    faults: DemoFaults;
    refresh?: boolean;
  }): Promise<{ build: BuildRow; change: StatusChange }> {
    return this.db.transaction(tx => BuildStore.createBuildIn(tx, input));
  }

  /** `createBuild` inside a transaction the caller holds. */
  static async createBuildIn(
    tx: Executor,
    input: { caseId: string; sessionId: string | null; mint: string; faults: DemoFaults; refresh?: boolean },
  ): Promise<{ build: BuildRow; change: StatusChange }> {
    {
      const [build] = await tx
        .insert(builds)
        .values({
          caseId: input.caseId,
          sessionId: input.sessionId,
          input: input.mint,
          readAt: new Date(),
          faults: input.faults,
          seq: 1,
          refresh: input.refresh === true,
        })
        .returning();
      if (build === undefined) throw new Error("could not create a build");
      await tx.insert(moduleRuns).values(MODULE_ORDER.map(module => ({ buildId: build.id, module, status: "queued" })));
      const modules = Object.fromEntries(MODULE_ORDER.map(id => [id, "queued"])) as ModuleStatusMap;
      await tx.insert(buildEvents).values({ buildId: build.id, seq: 1, modules });
      return { build, change: { buildId: build.id, caseId: build.caseId, seq: 1, modules } };
    }
  }

  /** The build a session sees for a case: its latest one, or the cached build. */
  async currentBuild(caseId: string, sessionId: string): Promise<BuildRow | undefined> {
    const [own] = await this.db
      .select()
      .from(builds)
      .where(and(eq(builds.caseId, caseId), eq(builds.sessionId, sessionId)))
      .orderBy(desc(builds.createdAt))
      .limit(1);
    if (own !== undefined) return own;
    return this.cachedBuild(caseId);
  }

  /**
   * Cases anyone can open (contract-changes.md C31): for each case, its latest finished public build
   * (no session: a live analysis, or the seeded demo case), newest first. A build still queued or
   * building is skipped for the one before it. One query, no provider call. `name` and `symbol` are
   * the overview's, as stored (third-party text the caller cleans); `partial` when a module of that
   * build ended partial or failed; `readAt`, its latest module read (or the build's). The overview's
   * payload comes whole and is read here: Postgres refuses to extract a string holding a NUL character
   * as text, and one token named that way would fail the whole list.
   */
  async recentPublicCases(limit: number, mint?: string): Promise<{ caseId: string; buildId: string; mint: string; readAt: Date; name: unknown; symbol: unknown; partial: boolean }[]> {
    const result = await this.db.execute<{ case_id: string; build_id: string; mint: string; read_at: Date | string; overview: unknown; partial: boolean }>(sql`
      select l.case_id, l.id as build_id, c.mint,
        coalesce((select max(m.read_at) from ${moduleResults} m where m.build_id = l.id), l.read_at) as read_at,
        o.payload as overview,
        exists (select 1 from ${moduleRuns} r where r.build_id = l.id and r.status in ('partial', 'failed')) as partial
      from (
        select distinct on (b.case_id) b.id, b.case_id, b.read_at, b.created_at
        from ${builds} b
        where b.session_id is null
          ${mint === undefined ? sql`` : sql`and b.case_id in (select id from ${cases} where mint = ${mint})`}
          and exists (select 1 from ${moduleRuns} r where r.build_id = b.id)
          and not exists (select 1 from ${moduleRuns} r where r.build_id = b.id and r.status in ('queued', 'building'))
        order by b.case_id, b.created_at desc
      ) l
      join ${cases} c on c.id = l.case_id
      left join ${moduleResults} o on o.build_id = l.id and o.module = 'overview'
      order by l.created_at desc
      limit ${limit}`);
    return result.rows.map(row => ({
      caseId: row.case_id,
      buildId: row.build_id,
      mint: row.mint,
      readAt: row.read_at instanceof Date ? row.read_at : new Date(row.read_at),
      name: fieldOf(row.overview, "name"),
      symbol: fieldOf(row.overview, "symbol"),
      partial: row.partial,
    }));
  }

  /** The build served before a session builds its own (the mock's "reopened case served from cache"). */
  async cachedBuild(caseId: string): Promise<BuildRow | undefined> {
    const [cached] = await this.db
      .select()
      .from(builds)
      .where(and(eq(builds.caseId, caseId), isNull(builds.sessionId)))
      .orderBy(desc(builds.createdAt))
      .limit(1);
    return cached;
  }

  async findBuild(id: string): Promise<BuildRow | undefined> {
    const [row] = await this.db.select().from(builds).where(eq(builds.id, id));
    return row;
  }

  /** Current status of the nine modules and the build's sequence number. */
  async status(buildId: string): Promise<{ seq: number; modules: ModuleStatusMap }> {
    const [build] = await this.db.select({ seq: builds.seq }).from(builds).where(eq(builds.id, buildId));
    if (build === undefined) throw new Error(`no build ${buildId}`);
    const runs = await this.db.select().from(moduleRuns).where(eq(moduleRuns.buildId, buildId));
    return { seq: build.seq, modules: toStatusMap(runs) };
  }

  /**
   * Moves one module to `status`. The build row is locked first, so sequence numbers follow the
   * order in which changes commit and every map includes all changes with a lower number.
   *
   * A module that already ended (ready, partial, failed) stays as it ended: a job (attempts: 1) that
   * reaches it after the queue closed its build at the time limit must not move it back to building.
   * Then nothing is written, and the change is the current map at the current number, which a status
   * stream that already sent it ignores.
   */
  async setStatus(buildId: string, module: ModuleId, status: ModuleStatus): Promise<StatusChange> {
    return this.db.transaction(async tx => {
      const [locked] = await tx.select({ seq: builds.seq, caseId: builds.caseId }).from(builds).where(eq(builds.id, buildId)).for("update");
      if (locked === undefined) throw new Error(`no build ${buildId}`);
      const before = await tx.select().from(moduleRuns).where(eq(moduleRuns.buildId, buildId));
      const current = before.find(run => run.module === module);
      if (current !== undefined && TERMINAL.includes(moduleStatusSchema.parse(current.status))) {
        return { buildId, caseId: locked.caseId, seq: locked.seq, modules: toStatusMap(before) };
      }
      const [build] = await tx
        .update(builds)
        .set({ seq: sql`${builds.seq} + 1` })
        .where(eq(builds.id, buildId))
        .returning({ seq: builds.seq, caseId: builds.caseId });
      if (build === undefined) throw new Error(`no build ${buildId}`);
      await tx
        .update(moduleRuns)
        .set({ status, updatedAt: new Date() })
        .where(and(eq(moduleRuns.buildId, buildId), eq(moduleRuns.module, module)));
      const runs = await tx.select().from(moduleRuns).where(eq(moduleRuns.buildId, buildId));
      const modules = toStatusMap(runs);
      await tx.insert(buildEvents).values({ buildId, seq: build.seq, modules });
      return { buildId, caseId: build.caseId, seq: build.seq, modules };
    });
  }

  /** Status changes of a build after `afterSeq`, oldest first. */
  async eventsAfter(buildId: string, afterSeq: number): Promise<{ seq: number; modules: ModuleStatusMap }[]> {
    const rows = await this.db
      .select({ seq: buildEvents.seq, modules: buildEvents.modules })
      .from(buildEvents)
      .where(and(eq(buildEvents.buildId, buildId), gt(buildEvents.seq, afterSeq)))
      .orderBy(asc(buildEvents.seq));
    return rows.map(row => ({ seq: row.seq, modules: moduleStatusMapSchema.parse(row.modules) }));
  }

  /** Stores what a module read: payload, citations and the gaps it reported. */
  async recordResult(buildId: string, module: ModuleId, reading: ModuleReading): Promise<void> {
    await this.db.transaction(tx => BuildStore.writeResult(tx, buildId, module, reading));
  }

  async recordGap(buildId: string, module: ModuleId, gap: ModuleGap): Promise<void> {
    await this.db.insert(moduleGaps).values({ buildId, module, ...gap });
  }

  async gaps(buildId: string): Promise<{ module: string; tag: string; text: string }[]> {
    return this.db
      .select({ module: moduleGaps.module, tag: moduleGaps.tag, text: moduleGaps.text })
      .from(moduleGaps)
      .where(eq(moduleGaps.buildId, buildId))
      .orderBy(asc(moduleGaps.id));
  }

  async result(buildId: string, module: ModuleId): Promise<ResultRow | undefined> {
    const [row] = await this.db
      .select()
      .from(moduleResults)
      .where(and(eq(moduleResults.buildId, buildId), eq(moduleResults.module, module)));
    return row;
  }

  /** Every result of a build, in module order. */
  async results(buildId: string): Promise<ResultRow[]> {
    const rows = await this.db.select().from(moduleResults).where(eq(moduleResults.buildId, buildId));
    return rows.sort((a, b) => moduleIndex(a.module) - moduleIndex(b.module));
  }

  async findEvidence(caseId: string, alias: string, buildId?: string, requireBuildCitation = false): Promise<(EvidenceRow & { movements?: (import("../domain/facts.js").MoveFact & { signature: string })[] }) | undefined> {
    if (buildId !== undefined) {
      const [version] = await this.db.select().from(buildEvidence).where(and(eq(buildEvidence.buildId, buildId), eq(buildEvidence.caseId, caseId), eq(buildEvidence.alias, alias)));
      if (version !== undefined) return version;
      const [modern] = await this.db.select({ alias: buildEvidence.alias }).from(buildEvidence).where(eq(buildEvidence.buildId, buildId)).limit(1);
      if (modern !== undefined) return undefined;
      if (requireBuildCitation) {
        const [citation] = await this.db.select({ alias: evidenceCitations.alias }).from(evidenceCitations)
          .where(and(eq(evidenceCitations.buildId, buildId), eq(evidenceCitations.alias, alias))).limit(1);
        if (citation === undefined) return undefined;
      }
    }
    const [row] = await this.db
      .select()
      .from(evidence)
      .where(and(eq(evidence.caseId, caseId), eq(evidence.alias, alias)));
    return row;
  }

  /** Modules of a build that cite an alias, in module order. */
  async citingModules(buildId: string, alias: string): Promise<ModuleId[]> {
    const rows = await this.db
      .select({ module: evidenceCitations.module })
      .from(evidenceCitations)
      .where(and(eq(evidenceCitations.buildId, buildId), eq(evidenceCitations.alias, alias)));
    return MODULE_ORDER.filter(id => rows.some(row => row.module === id));
  }

  private static async writeResult(
    tx: Pick<Db, "insert">,
    buildId: string,
    module: ModuleId,
    reading: ModuleReading,
  ): Promise<void> {
    /* The golden rule (R0): nothing the module shows is stored without evidence or a gap. Postgres checks it again. */
    const bare = (reading.claims ?? []).filter(c => c.evidence.length === 0 && c.gaps.length === 0);
    if (bare.length > 0) throw new GoldenRuleError(`${module}: ${bare.map(c => `${c.kind} ${c.id}`).join(", ")} has neither evidence nor gap`);
    await tx
      .insert(moduleResults)
      .values({ buildId, module, payload: reading.payload, sources: reading.sources, readAt: reading.readAt, explain: reading.explain ?? [], claims: reading.claims ?? [], signals: reading.signals ?? [] });
    if (reading.cites.length > 0) {
      await tx.insert(evidenceCitations).values(reading.cites.map(alias => ({ buildId, module, alias })));
    }
    if (reading.gaps.length > 0) {
      await tx.insert(moduleGaps).values(reading.gaps.map(gap => ({ buildId, module, ...gap })));
    }
  }
}

const moduleIndex = (id: string): number => MODULE_ORDER.indexOf(moduleIdSchema.parse(id));

function toStatusMap(runs: { module: string; status: string }[]): ModuleStatusMap {
  const byModule = new Map(runs.map(run => [run.module, moduleStatusSchema.parse(run.status)]));
  return Object.fromEntries(
    MODULE_ORDER.map(id => {
      const status = byModule.get(id);
      if (status === undefined) throw new Error(`build has no run for ${id}`);
      return [id, status];
    }),
  ) as ModuleStatusMap;
}

/** A field of a stored JSON payload, as it was stored (no type assumed). */
function fieldOf(payload: unknown, key: string): unknown {
  return typeof payload === "object" && payload !== null && !Array.isArray(payload) ? (payload as Record<string, unknown>)[key] : undefined;
}
