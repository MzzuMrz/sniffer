import { and, asc, count, desc, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "../db/client.js";
import { analysisQueue, builds, cases } from "../db/schema.js";
import { BuildStore, type BuildRow, type CaseRow, type StatusChange } from "../store/build-store.js";

/*
 * The analysis queue (ADR 0023, docs/tokenomics.md section 1): every live build waits here for one
 * of `concurrency` slots, first come first served. A free analysis spends one of `freeTotal` for
 * the free week, at most `perWallet` per user (one, unless FREE_PER_WALLET says otherwise); a mint that
 * already has a case never spends one (it answers the existing case). Reserving the quota, opening the case and creating its build happen in one
 * transaction under one lock, so two requests can never both take the last place. At most
 * `perIp` free analyses come from one connection (ADR 0035), counted under the same lock.
 */

export type QueueConfig = {
  /** Free analyses in total (100). */
  freeTotal: number;
  /** When the free week ends; null: it does not end by date (only by quota). */
  closesAt: Date | null;
  /** A free analysis needs a wallet whose first transaction came before this (ADR 0035); null: any earlier one. */
  walletFirstTxBefore: Date | null;
  /** Free analyses per wallet over the whole week (1); 0: no cap. */
  perWallet: number;
  /** Free analyses per connection (ADR 0035, `ip_key`); 0: no cap. */
  perIp: number;
  /** Builds running at once (5). */
  concurrency: number;
  /** A build still running this long after it started frees its slot (a worker that died). */
  buildTimeoutMs: number;
};

export type QueueState = { state: "waiting" | "building"; position: number | null; free: boolean };

export type FreeAdmission =
  | { ok: true; kase: CaseRow; build: BuildRow; change: StatusChange; queue: QueueState }
  | { ok: true; existing: CaseRow }
  | { ok: false; reason: "week_over" | "quota_exhausted" | "free_used" | "ip_used" };

/** Arbitrary keys of the advisory locks: one for admissions, one for the dispatcher. */
const ADMIT_LOCK = 4_201_500;
const DISPATCH_LOCK = 4_201_501;

export class AnalysisQueue {
  constructor(
    private readonly db: Db,
    readonly config: QueueConfig,
  ) {}

  /** A free analysis of a mint nobody asked for yet, for `userId`, from the connection `ipKey` (none: not counted). */
  async admitFree(input: { mint: string; userId: string; ipKey?: string | null }, now: Date): Promise<FreeAdmission> {
    return this.db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(${ADMIT_LOCK})`);
      /* Asked for in the meantime (two people, same new mint): the existing case, no quota spent. */
      const [existing] = await tx.select().from(cases).where(eq(cases.mint, input.mint)).limit(1);
      if (existing !== undefined) return { ok: true, existing };
      if (this.config.closesAt !== null && now.getTime() >= this.config.closesAt.getTime()) return { ok: false, reason: "week_over" };
      const [used] = await tx.select({ n: count() }).from(analysisQueue).where(eq(analysisQueue.free, true));
      if ((used?.n ?? 0) >= this.config.freeTotal) return { ok: false, reason: "quota_exhausted" };
      if (await AnalysisQueue.walletShareTakenIn(tx, this.config.perWallet, input.userId)) return { ok: false, reason: "free_used" };
      const ipKey = input.ipKey ?? null;
      if (ipKey !== null && this.config.perIp > 0) {
        const [fromHere] = await tx
          .select({ n: count() })
          .from(analysisQueue)
          .where(and(eq(analysisQueue.free, true), eq(analysisQueue.ipKey, ipKey)));
        if ((fromHere?.n ?? 0) >= this.config.perIp) return { ok: false, reason: "ip_used" };
      }
      const kase = await BuildStore.openLiveCaseIn(tx, input.mint);
      const { build, change } = await BuildStore.createBuildIn(tx, { caseId: kase.id, sessionId: null, mint: input.mint, faults: {} });
      await tx.insert(analysisQueue).values({ caseId: kase.id, buildId: build.id, userId: input.userId, free: true, ipKey, enqueuedAt: now });
      return { ok: true, kase, build, change, queue: await AnalysisQueue.stateIn(tx, build.id) ?? { state: "waiting", position: null, free: true } };
    });
  }

  /** Whether `userId` already took every free analysis a wallet may take (`perWallet`; 0: never). */
  async walletShareTaken(userId: string): Promise<boolean> {
    return AnalysisQueue.walletShareTakenIn(this.db, this.config.perWallet, userId);
  }

  private static async walletShareTakenIn(tx: Pick<Db, "select">, perWallet: number, userId: string): Promise<boolean> {
    if (perWallet <= 0) return false;
    const [mine] = await tx
      .select({ n: count() })
      .from(analysisQueue)
      .where(and(eq(analysisQueue.free, true), eq(analysisQueue.userId, userId)));
    return (mine?.n ?? 0) >= perWallet;
  }

  /**
   * A new mint asked for by an admin wallet (ADMIN_WALLETS): no free quota, no week, no one-per-wallet.
   * Under the same lock as admitFree, so a mint asked for twice still opens one case.
   */
  async admitAdmin(input: { mint: string; userId: string }, now: Date): Promise<{ kase: CaseRow; build: BuildRow; change: StatusChange; queue: QueueState } | { existing: CaseRow }> {
    return this.db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(${ADMIT_LOCK})`);
      const [existing] = await tx.select().from(cases).where(eq(cases.mint, input.mint)).limit(1);
      if (existing !== undefined) return { existing };
      const kase = await BuildStore.openLiveCaseIn(tx, input.mint);
      const { build, change } = await BuildStore.createBuildIn(tx, { caseId: kase.id, sessionId: null, mint: input.mint, faults: {} });
      await tx.insert(analysisQueue).values({ caseId: kase.id, buildId: build.id, userId: input.userId, free: false, enqueuedAt: now });
      return { kase, build, change, queue: (await AnalysisQueue.stateIn(tx, build.id)) ?? { state: "waiting", position: null, free: false } };
    });
  }

  /**
   * A rebuild of an existing case on demand: it waits for a slot like any build, and spends no quota.
   * Under the admission lock, so two requests at once never queue two rebuilds: a build still in the
   * queue, or one created less than `minIntervalMs` ago, is answered instead (`skipped`).
   */
  async admitRefresh(
    input: { kase: CaseRow; userId: string | null; minIntervalMs: number },
    now: Date,
  ): Promise<{ skipped: false; build: BuildRow; change: StatusChange; queue: QueueState } | { skipped: true; buildId: string; nextAt: Date | null }> {
    return this.db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(${ADMIT_LOCK})`);
      const [pending] = await tx
        .select({ buildId: analysisQueue.buildId })
        .from(analysisQueue)
        .where(and(eq(analysisQueue.caseId, input.kase.id), inArray(analysisQueue.state, ["waiting", "building"])))
        .orderBy(desc(analysisQueue.id))
        .limit(1);
      if (pending !== undefined) return { skipped: true, buildId: pending.buildId, nextAt: null };
      const [last] = await tx.select({ id: builds.id, createdAt: builds.createdAt }).from(builds).where(eq(builds.caseId, input.kase.id)).orderBy(desc(builds.createdAt)).limit(1);
      if (last !== undefined && now.getTime() - last.createdAt.getTime() < input.minIntervalMs) {
        return { skipped: true, buildId: last.id, nextAt: new Date(last.createdAt.getTime() + input.minIntervalMs) };
      }
      const { build, change } = await BuildStore.createBuildIn(tx, { caseId: input.kase.id, sessionId: null, mint: input.kase.mint, faults: {}, refresh: true });
      await tx.insert(analysisQueue).values({ caseId: input.kase.id, buildId: build.id, userId: input.userId, free: false, enqueuedAt: now });
      return { skipped: false, build, change, queue: (await AnalysisQueue.stateIn(tx, build.id)) ?? { state: "waiting", position: null, free: false } };
    });
  }

  /** Where a build stands in the queue; null once it ended (or for a build that never queued). */
  state(buildId: string): Promise<QueueState | null> {
    return AnalysisQueue.stateIn(this.db, buildId);
  }

  /**
   * The entry and its place in one statement, so both come from the same snapshot: read in two, the
   * dispatcher could start the build in between and the place would come out as 0 (a race seen in CI).
   */
  private static async stateIn(tx: Pick<Db, "execute">, buildId: string): Promise<QueueState | null> {
    const result = await tx.execute<{ state: string; free: boolean; ahead: string | number }>(sql`
      select e.state, e.free,
             (select count(*) from ${analysisQueue} w where w.state = 'waiting' and w.id <= e.id) as ahead
      from ${analysisQueue} e
      where e.build_id = ${buildId}`);
    const entry = result.rows[0];
    if (entry === undefined || entry.state === "done") return null;
    if (entry.state === "building") return { state: "building", position: null, free: entry.free };
    return { state: "waiting", position: Math.max(1, Number(entry.ahead)), free: entry.free };
  }

  /** The latest build of a case that is still in the queue (waiting or building). */
  async pendingBuild(caseId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ buildId: analysisQueue.buildId })
      .from(analysisQueue)
      .where(and(eq(analysisQueue.caseId, caseId), inArray(analysisQueue.state, ["waiting", "building"])))
      .orderBy(desc(analysisQueue.id))
      .limit(1);
    return row?.buildId ?? null;
  }

  /** The free week as numbers: quota, what is used, when it closes, what is waiting and running. */
  async summary(now: Date) {
    const rows = await this.db
      .select({ state: analysisQueue.state, free: analysisQueue.free, n: count() })
      .from(analysisQueue)
      .groupBy(analysisQueue.state, analysisQueue.free);
    const sum = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).reduce((total, r) => total + r.n, 0);
    const used = sum(r => r.free);
    const closed = this.config.closesAt !== null && now.getTime() >= this.config.closesAt.getTime();
    return {
      free_total: this.config.freeTotal,
      free_used: used,
      free_left: closed ? 0 : Math.max(0, this.config.freeTotal - used),
      closes_at: this.config.closesAt === null ? null : this.config.closesAt.toISOString().replace(/\.\d{3}Z$/, "Z"),
      open: !closed && used < this.config.freeTotal,
      waiting: sum(r => r.state === "waiting"),
      building: sum(r => r.state === "building"),
      concurrency: this.config.concurrency,
    };
  }

  /**
   * One dispatcher pass: builds that ended (or ran past the timeout) free their slot, and the
   * oldest waiting builds take the free ones. Only one process dispatches at a time (a try-lock:
   * the others skip the pass). `start` queues the build's module jobs; if it throws, the build
   * stays waiting and the next pass retries it.
   */
  async dispatch(
    hooks: { isDone(buildId: string): Promise<boolean>; start(build: { id: string; caseId: string }): Promise<void>; abandon?(buildId: string): Promise<void> },
    now: Date,
  ): Promise<{ finished: number; started: number }> {
    const abandoned: string[] = [];
    const result = await this.db.transaction(async tx => {
      const [lock] = await tx.execute<{ locked: boolean }>(sql`select pg_try_advisory_xact_lock(${DISPATCH_LOCK}) as locked`).then(r => r.rows);
      if (lock?.locked !== true) return { finished: 0, started: 0 };
      const running = await tx.select().from(analysisQueue).where(eq(analysisQueue.state, "building"));
      let finished = 0;
      for (const entry of running) {
        const stale = entry.startedAt !== null && now.getTime() - entry.startedAt.getTime() > this.config.buildTimeoutMs;
        const done = await hooks.isDone(entry.buildId);
        if (stale || done) {
          await tx.update(analysisQueue).set({ state: "done", finishedAt: now }).where(eq(analysisQueue.id, entry.id));
          if (!done) abandoned.push(entry.buildId);
          finished += 1;
        }
      }
      const free = this.config.concurrency - (running.length - finished);
      if (free <= 0) return { finished, started: 0 };
      const next = await tx.select().from(analysisQueue).where(eq(analysisQueue.state, "waiting")).orderBy(asc(analysisQueue.id)).limit(free);
      for (const entry of next) {
        await hooks.start({ id: entry.buildId, caseId: entry.caseId });
        await tx.update(analysisQueue).set({ state: "building", startedAt: now }).where(eq(analysisQueue.id, entry.id));
      }
      return { finished, started: next.length };
    });
    /*
     * A build past its time limit that never finished (a process stopped mid-build): its slot is freed
     * above, and its unfinished modules end failed with a gap that says why (rule 4), so the case never
     * shows "building" forever.
     */
    for (const buildId of abandoned) await hooks.abandon?.(buildId);
    return result;
  }
}

/**
 * Runs the dispatcher every `intervalMs` and on demand (`kick`, after an admission): a slot freed
 * by a finished build is taken within one interval.
 */
export class QueueDispatcher {
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly queue: AnalysisQueue,
    private readonly hooks: Parameters<AnalysisQueue["dispatch"]>[0],
    private readonly log: { error(message: string): void },
    private readonly intervalMs: number,
  ) {}

  start(): void {
    this.timer = setInterval(() => this.kick(), this.intervalMs);
    this.kick();
  }

  /** One pass after the one in flight. */
  kick(): Promise<unknown> {
    this.running = this.running.then(() =>
      this.queue.dispatch(this.hooks, new Date()).catch((error: unknown) => this.log.error(`queue dispatch: ${error instanceof Error ? error.message : String(error)}`)),
    );
    return this.running;
  }

  async stop(): Promise<void> {
    if (this.timer !== undefined) clearInterval(this.timer);
    await this.running;
  }
}
