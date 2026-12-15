import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { recentCasesDataSchema } from "../contract/index.js";
import { builds, cases, moduleResults, moduleRuns } from "../db/schema.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { isoInstant } from "../store/time.js";
import { testWallet } from "../testing/wallet.js";

/*
 * GET /recent-cases (contract-changes.md C31): the cases anyone can open, newest first. Only finished
 * public builds (a live analysis belongs to no session; the demo case is seeded without one), never a
 * visitor's own build, never one still building, and nothing about who asked for it.
 */

let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, workers: false });
}, 60_000);
afterAll(async () => {
  await api?.close();
  await db?.drop();
});

const envelope = z.object({ ok: z.boolean(), data: z.unknown(), error: z.object({ code: z.string() }).nullable(), meta: z.object({ route: z.string() }).loose() }).loose();
const recent = async (query = "") => {
  const answer = await new HttpSession(api.url).call("GET", `/recent-cases${query}`);
  return { status: answer.status, body: parseOrFail(envelope, answer.body, "envelope"), headers: answer.headers };
};
const listed = async (query = "") => parseOrFail(recentCasesDataSchema, (await recent(query)).body.data, "recent cases");

type Seed = { id: string; createdAt: Date; sessionId?: string | null; statuses?: Partial<Record<string, string>>; name?: string; symbol?: string };
const MODULES = ["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"];

/** A case with one build: its module statuses and, when given, an overview with the token's name. */
async function seed(s: Seed): Promise<string> {
  const { db: orm } = api.runtime.database;
  const mint = testWallet().address;
  await orm.insert(cases).values({ id: s.id, mint, openedAt: s.createdAt }).onConflictDoNothing();
  const [build] = await orm
    .insert(builds)
    .values({ caseId: s.id, sessionId: s.sessionId ?? null, input: mint, readAt: s.createdAt, createdAt: s.createdAt })
    .returning({ id: builds.id });
  if (build === undefined) throw new Error("no build");
  await orm.insert(moduleRuns).values(MODULES.map(module => ({ buildId: build.id, module, status: s.statuses?.[module] ?? "ready" })));
  if (s.name !== undefined) {
    await orm.insert(moduleResults).values({
      buildId: build.id,
      module: "overview",
      payload: { name: s.name, symbol: s.symbol ?? "$X" },
      sources: [],
      readAt: new Date(s.createdAt.getTime() + 60_000),
    });
  }
  return mint;
}

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);

describe("cases anyone can open", () => {
  it("lists finished public builds, newest first, with the token's own name and whether a module fell short", async () => {
    const createdA = minutesAgo(30);
    const mintA = await seed({ id: "rcaaaaaaaaaa", createdAt: createdA, name: "Alpha Coin", symbol: "$ALPHA" });
    await seed({ id: "rcbbbbbbbbbb", createdAt: minutesAgo(20), name: "Beta", symbol: "$BETA", statuses: { social: "partial", funding: "failed" } });
    /* A visitor's own build: not public. */
    const session = await api.runtime.users.createSession();
    const privateMint = await seed({ id: "rccccccccccc", createdAt: minutesAgo(10), sessionId: session, name: "Mine Only" });
    /* Still building: not listed until it ends. */
    const pendingMint = await seed({ id: "rcdddddddddd", createdAt: minutesAgo(5), name: "Building", statuses: { holders: "building" } });

    const list = await listed();
    const ids = list.map(c => c.case_id);
    expect(ids.indexOf("rcbbbbbbbbbb")).toBeLessThan(ids.indexOf("rcaaaaaaaaaa"));
    expect(ids).not.toContain("rccccccccccc");
    expect(ids).not.toContain("rcdddddddddd");
    expect(list.find(c => c.case_id === "rcaaaaaaaaaa")).toEqual({
      case_id: "rcaaaaaaaaaa",
      mint: mintA,
      name: "Alpha Coin",
      symbol: "$ALPHA",
      /* Its latest module read: the overview's, a minute after the build started. */
      read_at: isoInstant(new Date(createdA.getTime() + 60_000)),
      status: "complete",
    });
    expect(list.find(c => c.case_id === "rcbbbbbbbbbb")?.status).toBe("partial");
    expect(await listed(`?mint=${mintA}&limit=1`)).toEqual([
      expect.objectContaining({ case_id: "rcaaaaaaaaaa", build_id: expect.any(String), mint: mintA }),
    ]);
    for (const mint of [privateMint, pendingMint, testWallet().address]) expect(await listed(`?mint=${mint}`)).toEqual([]);
    expect((await recent("?mint=bad-mint")).status).toBe(400);
  });

  it("a case whose newest build is still running is listed with the build before it", async () => {
    const mint = await seed({ id: "rceeeeeeeeee", createdAt: minutesAgo(50), name: "Older Read" });
    const finished = await api.runtime.builds.cachedBuild("rceeeeeeeeee");
    await seed({ id: "rceeeeeeeeee", createdAt: minutesAgo(1), name: "Rebuilding", statuses: { overview: "queued" } });
    const entry = (await listed()).find(c => c.case_id === "rceeeeeeeeee");
    expect(entry?.name).toBe("Older Read");
    expect(await listed(`?mint=${mint}`)).toEqual([expect.objectContaining({ name: "Older Read", build_id: finished?.id })]);
  });

  it("the demo case is public: listed with its name, in demo mode", async () => {
    const demo = (await listed()).find(c => c.case_id === "0142");
    /* Its social module is partial in the fixture (data.js): the list says so. */
    expect(demo).toMatchObject({ name: "Grain", symbol: "$GRAIN", status: "partial" });
  });

  it("answers at most `limit`, and refuses a limit outside 1 to 50", async () => {
    expect(await listed("?limit=2")).toHaveLength(2);
    for (const bad of ["0", "51", "x", "2.5"]) {
      const answer = await recent(`?limit=${bad}`);
      expect(answer.status, bad).toBe(400);
      expect(answer.body.error?.code).toBe("bad_request");
    }
  });

  it("says nothing about who asked: exactly the listed fields, no cookie, read_at in meta", async () => {
    const answer = await recent();
    expect(answer.headers.get("set-cookie")).toBeNull();
    const meta = parseOrFail(z.object({ read_at: z.string(), route: z.literal("GET /recent-cases") }).loose(), answer.body.meta, "meta");
    expect(Date.parse(meta.read_at)).not.toBeNaN();
    for (const item of z.array(z.record(z.string(), z.unknown())).parse(answer.body.data)) {
      expect(Object.keys(item).sort()).toEqual(["case_id", "mint", "name", "read_at", "status", "symbol"]);
    }
  });

  it("an overview that could not read the token has no name to list", async () => {
    const mint = await seed({ id: "rcffffffffff", createdAt: minutesAgo(2) });
    await api.runtime.database.db.insert(moduleResults).values({
      buildId: (await api.runtime.builds.cachedBuild("rcffffffffff"))?.id ?? "",
      module: "overview",
      payload: { name: mint, symbol: "not read" },
      sources: [],
      readAt: new Date(),
    });
    expect((await listed()).find(c => c.case_id === "rcffffffffff")).toMatchObject({ name: null, symbol: null });
  });
});

describe("cases anyone can open, live mode", () => {
  it("never lists the fictional example case as a token someone analyzed (it has its own button)", async () => {
    const liveDb = await createTestDatabase();
    const live = await startTestApi({ databaseUrl: liveDb.url, workers: false, env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef" } });
    try {
      const { db: orm } = live.runtime.database;
      /* A database that once ran in demo mode keeps the seeded case 0142 as a public build. */
      for (const [id, minutes] of [["0142", 1], ["k3j9x2m1q8zt", 2]] as const) {
        const mint = testWallet().address;
        const at = minutesAgo(minutes);
        await orm.insert(cases).values({ id, mint, openedAt: at });
        const [build] = await orm.insert(builds).values({ caseId: id, sessionId: null, input: mint, readAt: at, createdAt: at }).returning({ id: builds.id });
        await orm.insert(moduleRuns).values(MODULES.map(module => ({ buildId: build?.id ?? "", module, status: "ready" })));
      }
      const answer = await new HttpSession(live.url).call("GET", "/recent-cases?limit=1");
      const list = parseOrFail(recentCasesDataSchema, parseOrFail(envelope, answer.body, "envelope").data, "recent cases");
      expect(list.map(c => c.case_id)).toEqual(["k3j9x2m1q8zt"]);
    } finally {
      await live.close();
      await liveDb.drop();
    }
  });
});
