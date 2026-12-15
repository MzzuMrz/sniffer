import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { createCaseDataSchema, caseDataSchema, queueStateSchema, queueSummarySchema } from "../contract/index.js";
import { analysisQueue } from "../db/schema.js";
import { FixedWalletHistory } from "../auth/wallet-history.js";
import { SourceUnavailableError, type ModuleSource, type ReadRequest } from "../demo/demo-source.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { withMintCheck } from "../testing/replay.js";
import { signIn, testWallet, type TestWallet } from "../testing/wallet.js";

/*
 * The free week's queue (ADR 0023, docs/tokenomics.md section 1), in live mode over HTTP: a new
 * mint needs a signed-in wallet with history, spends one of the free analyses, one per wallet, and
 * waits its turn (FIFO, at most BUILD_CONCURRENCY building, its place visible in GET /cases/{id}).
 * A mint already asked for answers the existing case and spends nothing. A full quota or a closed
 * week answers quota_exhausted. Modules read a controlled source: a build stays building until the
 * test lets its mint go (then every module ends, failed, which frees the slot).
 */

/** Holds every module of a mint until `release(mint)`. */
class GatedSource implements ModuleSource {
  private readonly gates = new Map<string, { promise: Promise<void>; open: () => void }>();
  readonly started = new Set<string>();

  private gate(mint: string) {
    let entry = this.gates.get(mint);
    if (entry === undefined) {
      let open = () => undefined as void;
      const promise = new Promise<void>(resolve => (open = resolve));
      entry = { promise, open };
      this.gates.set(mint, entry);
    }
    return entry;
  }

  private everything = false;

  async read(_module: string, request: ReadRequest): Promise<never> {
    const mint = request.build?.mint ?? "";
    this.started.add(mint);
    if (!this.everything) await this.gate(mint).promise;
    throw new SourceUnavailableError("released by the test");
  }

  release(mint: string): void {
    this.gate(mint).open();
  }

  /** Lets every read go, those in flight and those to come (before the API closes). */
  releaseAll(): void {
    this.everything = true;
    for (const gate of this.gates.values()) gate.open();
  }
}

type Setup = { api: TestApi; db: TestDatabase; source: GatedSource };
let current: Setup | undefined;

async function setup(env: Record<string, string> = {}, history = new FixedWalletHistory(new Map(), true)): Promise<Setup> {
  const db = await createTestDatabase();
  const source = new GatedSource();
  const api = await startTestApi({
    databaseUrl: db.url,
    source,
    walletHistory: history,
    /* No chain here: every mint exists (hardening B12's check), every other read is a 404. */
    fetch: withMintCheck(async () => new Response("{}", { status: 404 })),
    moduleTimeoutMs: 30_000,
    env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", LIVE_MODULE_TIMEOUT_MS: "30000", ...env },
  });
  current = { api, db, source };
  return current;
}

afterEach(async () => {
  current?.source.releaseAll();
  await current?.api.close();
  await current?.db.drop();
  current = undefined;
});

const envelope = z.object({ ok: z.boolean(), data: z.unknown(), error: z.object({ code: z.string(), message: z.string() }).nullable() }).loose();
const created = (body: unknown) => parseOrFail(createCaseDataSchema, parseOrFail(envelope, body, "envelope").data, "created");
const code = (body: unknown) => parseOrFail(envelope, body, "envelope").error?.code;
const queueOf = async (s: Setup) => parseOrFail(queueSummarySchema, parseOrFail(envelope, (await new HttpSession(s.api.url).call("GET", "/queue")).body, "q").data, "queue");
const mint = () => testWallet().address;
const freeUsedOf = async (session: HttpSession) =>
  parseOrFail(z.object({ free_analysis_used: z.boolean() }).loose(), parseOrFail(envelope, (await session.call("GET", "/auth/me")).body, "me").data, "me").free_analysis_used;

async function user(s: Setup, wallet: TestWallet = testWallet()): Promise<HttpSession> {
  const session = new HttpSession(s.api.url);
  expect((await signIn(session, wallet)).status).toBe(200);
  return session;
}

async function until<T>(read: () => Promise<T>, ok: (value: T) => boolean, ms = 10_000): Promise<T> {
  const started = Date.now();
  for (;;) {
    const value = await read();
    if (ok(value) || Date.now() - started > ms) return value;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

describe("free queue", () => {
  it("a new mint needs a signed-in wallet", async () => {
    const s = await setup();
    const answer = await new HttpSession(s.api.url).call("POST", "/cases", { mint: mint() });
    expect(answer.status).toBe(401);
    expect(code(answer.body)).toBe("unauthenticated");
    expect((await queueOf(s)).free_used).toBe(0);
  });

  it("a wallet without earlier transactions does not enter the queue", async () => {
    const empty = testWallet();
    const s = await setup({}, new FixedWalletHistory(new Map([[empty.address, false]]), true));
    const session = await user(s, empty);
    const answer = await session.call("POST", "/cases", { mint: mint() });
    expect(answer.status).toBe(403);
    expect(code(answer.body)).toBe("wallet_not_eligible");
    const q = await queueOf(s);
    expect([q.free_used, q.waiting, q.building]).toEqual([0, 0, 0]);
    expect(s.source.started.size).toBe(0);
  });

  it("a wallet whose history cannot be read is not let in on a guess", async () => {
    const unknown = testWallet();
    const s = await setup({}, new FixedWalletHistory(new Map([[unknown.address, null]]), true));
    const answer = await (await user(s, unknown)).call("POST", "/cases", { mint: mint() });
    expect(answer.status).toBe(503);
    expect(code(answer.body)).toBe("history_unavailable");
    expect((await queueOf(s)).free_used).toBe(0);
  });

  it("asking twice for the same mint, by the same wallet or another, answers the same case and spends one place", async () => {
    const s = await setup();
    const token = mint();
    const alice = await user(s);
    const first = created((await alice.call("POST", "/cases", { mint: token })).body);
    const again = created((await alice.call("POST", "/cases", { mint: token })).body);
    const bob = await user(s);
    const other = created((await bob.call("POST", "/cases", { mint: token })).body);
    /* Even without signing in: an analyzed (or queued) mint opens for anyone. */
    const anonymous = created((await new HttpSession(s.api.url).call("POST", "/cases", { mint: token })).body);
    expect(new Set([first.case_id, again.case_id, other.case_id, anonymous.case_id]).size).toBe(1);
    expect((await queueOf(s)).free_used).toBe(1);
    /* Bob did not spend his: he can still ask for a new mint. */
    expect((await bob.call("POST", "/cases", { mint: mint() })).status).toBe(201);
    expect((await queueOf(s)).free_used).toBe(2);
  });

  it("one free analysis per wallet", async () => {
    const s = await setup();
    const alice = await user(s);
    expect((await alice.call("POST", "/cases", { mint: mint() })).status).toBe(201);
    const second = await alice.call("POST", "/cases", { mint: mint() });
    expect(second.status).toBe(403);
    expect(code(second.body)).toBe("free_analysis_used");
  });

  it("FREE_PER_WALLET raises a wallet's share: that many, then free_analysis_used", async () => {
    const s = await setup({ FREE_PER_WALLET: "2" });
    const alice = await user(s);
    for (let i = 0; i < 2; i++) expect((await alice.call("POST", "/cases", { mint: mint() })).status).toBe(201);
    expect(await freeUsedOf(alice)).toBe(true);
    const third = await alice.call("POST", "/cases", { mint: mint() });
    expect(third.status).toBe(403);
    expect(code(third.body)).toBe("free_analysis_used");
    expect(parseOrFail(envelope, third.body, "envelope").error?.message).toContain("its 2 free analyses");
    /* Another wallet still has its own share. */
    expect((await (await user(s)).call("POST", "/cases", { mint: mint() })).status).toBe(201);
  });

  it("FREE_PER_WALLET=0 turns the cap per wallet off; the week's quota still ends it", async () => {
    const s = await setup({ FREE_PER_WALLET: "0", FREE_QUOTA_TOTAL: "3" });
    const alice = await user(s);
    for (let i = 0; i < 3; i++) expect((await alice.call("POST", "/cases", { mint: mint() })).status).toBe(201);
    expect(await freeUsedOf(alice)).toBe(false);
    const late = await alice.call("POST", "/cases", { mint: mint() });
    expect(late.status).toBe(403);
    expect(code(late.body)).toBe("quota_exhausted");
    expect(await queueOf(s)).toMatchObject({ free_total: 3, free_used: 3, free_left: 0, open: false });
  });

  it("by default a wallet that took its free analysis reads free_analysis_used", async () => {
    const s = await setup();
    const alice = await user(s);
    expect(await freeUsedOf(alice)).toBe(false);
    expect((await alice.call("POST", "/cases", { mint: mint() })).status).toBe(201);
    expect(await freeUsedOf(alice)).toBe(true);
  });

  it("when the quota is full, a new mint answers quota_exhausted; the queue says it is closed", async () => {
    const s = await setup({ FREE_QUOTA_TOTAL: "2" });
    for (let i = 0; i < 2; i++) expect((await (await user(s)).call("POST", "/cases", { mint: mint() })).status).toBe(201);
    const late = await (await user(s)).call("POST", "/cases", { mint: mint() });
    expect(late.status).toBe(403);
    expect(code(late.body)).toBe("quota_exhausted");
    expect(await queueOf(s)).toMatchObject({ free_total: 2, free_used: 2, free_left: 0, open: false });
  });

  it("when the week is over, a new mint answers quota_exhausted with that reason", async () => {
    const s = await setup({ FREE_WEEK_ENDS_AT: "2026-01-01T00:00:00Z" });
    const answer = await (await user(s)).call("POST", "/cases", { mint: mint() });
    expect(code(answer.body)).toBe("quota_exhausted");
    expect(parseOrFail(envelope, answer.body, "e").error?.message).toBe("The free week is over. Cases already analyzed still open for free.");
  });

  it("two wallets asking at once for the last place: exactly one gets it", async () => {
    const s = await setup({ FREE_QUOTA_TOTAL: "1" });
    const [a, b] = await Promise.all([user(s), user(s)]);
    const answers = await Promise.all([a.call("POST", "/cases", { mint: mint() }), b.call("POST", "/cases", { mint: mint() })]);
    expect(answers.map(x => x.status).sort()).toEqual([201, 403]);
    expect((await queueOf(s)).free_used).toBe(1);
  });

  it("the place in line is read in one snapshot: a build started meanwhile is `building`, never `waiting` at place 0", async () => {
    /* Seen in CI as a 500: the entry read as waiting, then counted after the dispatcher started it. */
    const s = await setup({ BUILD_CONCURRENCY: "1" }, undefined);
    const { queue, database } = s.api.runtime;
    const shape = queueStateSchema;
    for (let i = 0; i < 40; i++) {
      const userId = (await s.api.runtime.auth.signIn((await s.api.runtime.users.createSession()), testWallet().address, new Date())).user.id;
      const admitted = await queue.admitFree({ mint: mint(), userId }, new Date());
      if (!admitted.ok || "existing" in admitted) throw new Error("not admitted");
      const flip = database.db.update(analysisQueue).set({ state: "building" }).where(eq(analysisQueue.buildId, admitted.build.id));
      const [state] = await Promise.all([queue.state(admitted.build.id), flip]);
      expect(() => shape.parse(state)).not.toThrow();
    }
  }, 60_000);

  it("first come, first served: at most BUILD_CONCURRENCY build at once, the rest wait with their place in GET /cases/{id}", async () => {
    const s = await setup({ BUILD_CONCURRENCY: "2" });
    const mints = [mint(), mint(), mint(), mint()];
    const cases: { id: string; session: HttpSession }[] = [];
    for (const m of mints) {
      const session = await user(s);
      cases.push({ id: created((await session.call("POST", "/cases", { mint: m })).body).case_id, session });
    }
    const caseOf = async (i: number) => parseOrFail(caseDataSchema, parseOrFail(envelope, (await new HttpSession(s.api.url).call("GET", `/cases/${cases[i]?.id ?? ""}`)).body, "c").data, "case");
    await until(() => queueOf(s), q => q.building === 2);
    expect(await queueOf(s)).toMatchObject({ building: 2, waiting: 2 });
    expect((await caseOf(0)).queue).toEqual({ state: "building", position: null, free: true });
    expect((await caseOf(2)).queue).toEqual({ state: "waiting", position: 1, free: true });
    expect((await caseOf(3)).queue).toEqual({ state: "waiting", position: 2, free: true });
    expect((await caseOf(3)).modules.overview).toBe("queued");
    expect([...s.source.started].sort()).toEqual([mints[0], mints[1]].sort());

    /* The first build ends: the oldest waiting one takes its slot, and the last moves up. */
    s.source.release(mints[0] ?? "");
    await until(() => caseOf(2), c => c.queue?.state === "building");
    expect((await caseOf(2)).queue?.state).toBe("building");
    expect((await caseOf(3)).queue).toEqual({ state: "waiting", position: 1, free: true });
    expect((await caseOf(0)).queue).toBeUndefined();
    expect(s.source.started.has(mints[3] ?? "")).toBe(false);
  });
});

describe("a build that never finishes", () => {
  it("past the build's time limit: its slot is freed and its unfinished modules end failed, with the gap that says why", async () => {
    /* The module timeout is long and the build's limit short: only the queue's limit can end it. */
    const s = await setup({ QUEUE_BUILD_TIMEOUT_MS: "300", QUEUE_TICK_MS: "50" });
    const session = await user(s);
    const asked = await session.call("POST", "/cases", { mint: mint() });
    const caseId = created(asked.body).case_id;
    const ended = await until(
      async () => parseOrFail(caseDataSchema, parseOrFail(envelope, (await session.call("GET", `/cases/${caseId}`)).body, "e").data, "case").modules,
      modules => Object.values(modules).every(m => m === "failed" || m === "ready" || m === "partial"),
      10_000,
    );
    expect(Object.values(ended).every(m => m === "failed" || m === "ready" || m === "partial"), JSON.stringify(ended)).toBe(true);
    expect(Object.values(ended)).toContain("failed");
    expect((await queueOf(s)).building).toBe(0);
    const latest = await s.api.runtime.database.pool.query<{ id: string }>("select id from builds where case_id = $1 order by created_at desc limit 1", [caseId]);
    const gaps = await s.api.runtime.builds.gaps(latest.rows[0]?.id ?? "");
    expect(gaps.some(g => g.tag === "build_timeout")).toBe(true);
  });
});
