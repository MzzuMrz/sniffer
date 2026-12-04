import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { launchSurvivalSchema, studyTokensSchema } from "../contract/study.js";
import { studyLaunches, studyOutcomes } from "../db/schema.js";
import { StudyStore } from "../study/store.js";
import { summarize } from "../study/summarize.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { testWallet } from "../testing/wallet.js";

/*
 * GET /launch-survival and GET /launch-survival/tokens (contract-changes.md C34, ADR 0038): public
 * reads about no one. No session, no CSRF token and a public cache header; every other answer of the
 * API says no-store, so a caching proxy in front (Vercel, ADR 0039) never serves one visitor's answer
 * to another.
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
const get = async (path: string, headers: Record<string, string> = {}) => {
  const answer = await new HttpSession(api.url).call("GET", path, undefined, headers);
  return { status: answer.status, body: parseOrFail(envelope, answer.body, "envelope"), headers: answer.headers };
};

const DAY = 86_400_000;
const POOL = testWallet().address;

async function seedTokens(): Promise<string[]> {
  const { db: orm } = api.runtime.database;
  const creator = testWallet().address;
  const mints = Array.from({ length: 5 }, () => testWallet().address);
  await orm.insert(studyLaunches).values(
    mints.map((mint, i) => ({
      mint,
      launchpad: "pump.fun",
      cohort: "chain" as const,
      createdAt: new Date(Date.UTC(2026, 10, 10) + i * 3_600_000),
      creator,
      signature: null,
      pools: [POOL],
      name: i === 0 ? "Line\nbreak name that goes on and on past forty characters" : `Token ${i}`,
      symbol: `T${i}`,
      sampled: true,
      source: "helius-history",
      discoveredAt: new Date(),
    })),
  );
  await orm.insert(studyOutcomes).values(
    mints.map((mint, i) => ({
      mint,
      state: "history" as const,
      readAt: new Date("2026-12-12T00:00:00Z"),
      ageDays: 30,
      peakUsd: "4100",
      peakAt: new Date(Date.UTC(2026, 10, 10)),
      lastActiveAt: new Date(Date.UTC(2026, 10, 10) + (i === 4 ? 9 * DAY : 0)),
      activeDays: 1,
      tradingD1: i === 4,
      tradingD7: i === 4,
      tradingD30: false,
      graduated: false,
      path: [[0, 1000]] as [number, number][],
      pool: POOL,
      source: "coingecko",
      nextReadAt: null,
    })),
  );
  return mints;
}

describe("the survival study's picture", () => {
  it("says there is none yet, then serves the latest, or a day's", async () => {
    expect((await get("/launch-survival")).status).toBe(404);
    expect((await get("/launch-survival?at=12-12-2026")).status).toBe(400);
    const store = new StudyStore(api.runtime.database.db);
    const takenAt = new Date("2026-12-12T00:30:00Z");
    await store.saveSnapshot(summarize({ rows: [], hours: [], samplePermille: {}, activeVolumePct: 1, takenAt }), takenAt, "1");
    const latest = await get("/launch-survival");
    expect(latest.status).toBe(200);
    expect(parseOrFail(launchSurvivalSchema, latest.body.data, "picture").taken_at).toBe("2026-12-12T00:30:00Z");
    expect(latest.body.meta["read_at"]).toBe("2026-12-12T00:30:00.000Z");
    expect((await get("/launch-survival?at=2026-12-12")).status).toBe(200);
    expect((await get("/launch-survival?at=2026-12-11")).status).toBe(404);
  });

  it("opens no session and hands out no CSRF token, even to a caller with a cookie, and may be cached", async () => {
    const session = new HttpSession(api.url);
    await session.call("GET", "/auth/me");
    const answer = await session.call("GET", "/launch-survival");
    expect(answer.headers.get("set-cookie")).toBeNull();
    expect(answer.headers.get("x-csrf-token")).toBeNull();
    expect(answer.headers.get("cache-control")).toBe("public, max-age=60");
  });

  it("every other answer says no-store", async () => {
    const me = await new HttpSession(api.url).call("GET", "/auth/me");
    expect(me.headers.get("cache-control")).toBe("no-store");
    expect((await get("/recent-cases")).headers.get("cache-control")).toBe("no-store");
  });
});

describe("the tokens behind a figure", () => {
  it("lists followed tokens newest first with their pool on GeckoTerminal, in pages, filtered by outcome", async () => {
    const mints = await seedTokens();
    const first = await get("/launch-survival/tokens?limit=2");
    expect(first.headers.get("cache-control")).toBe("public, max-age=60");
    const page = parseOrFail(studyTokensSchema, first.body.data, "tokens");
    expect(page.items.map(t => t.mint)).toEqual([mints[4], mints[3]]);
    expect(page.items[0]?.pool_url).toBe(`https://www.geckoterminal.com/solana/pools/${POOL}`);
    /* Earlier launches by the same wallet in the 7 days before: none counted before the study's first week. */
    expect(page.items[0]?.earlier_launches_7d).toBe(4);
    const next = parseOrFail(studyTokensSchema, (await get(`/launch-survival/tokens?limit=2&cursor=${page.next_cursor ?? ""}`)).body.data, "next page");
    expect(next.items.map(t => t.mint)).toEqual([mints[2], mints[1]]);
    const last = parseOrFail(studyTokensSchema, (await get(`/launch-survival/tokens?limit=2&cursor=${next.next_cursor ?? ""}`)).body.data, "last page");
    expect(last.items.map(t => t.mint)).toEqual([mints[0]]);
    expect(last.next_cursor).toBeNull();
    /* Third-party names arrive on one line, cut to 40 characters. */
    expect(last.items[0]?.name).toMatch(/^Line break name/);
    expect(last.items[0]?.name?.length).toBeLessThanOrEqual(40);
    const still = parseOrFail(studyTokensSchema, (await get("/launch-survival/tokens?outcome=d7")).body.data, "d7");
    expect(still.items.map(t => t.mint)).toEqual([mints[4]]);
    const faded = parseOrFail(studyTokensSchema, (await get("/launch-survival/tokens?outcome=faded7&deployers=1-9")).body.data, "faded7");
    expect(faded.items.map(t => t.mint)).toEqual([mints[3], mints[2], mints[1]]);
  });

  it("refuses a filter it does not know", async () => {
    for (const query of ["outcome=d2", "deployers=5", "launchpad=Pump%20Fun", "cursor=abc", "limit=51"]) {
      expect((await get(`/launch-survival/tokens?${query}`)).status, query).toBe(400);
    }
  });
});

describe("behind a proxy that adds the origin secret (ADR 0039)", () => {
  const SECRET = "s".repeat(40);
  let guarded: TestApi;
  beforeAll(async () => {
    guarded = await startTestApi({ databaseUrl: db.url, workers: false, env: { ORIGIN_SECRET: SECRET } });
  }, 60_000);
  afterAll(async () => {
    await guarded?.close();
  });

  it("refuses a request that did not come through it, and answers health probes", async () => {
    expect((await fetch(`${guarded.url}/recent-cases`)).status).toBe(421);
    expect((await fetch(`${guarded.url}/recent-cases`, { headers: { "x-origin-secret": "x".repeat(40) } })).status).toBe(421);
    expect((await fetch(`${guarded.url}/recent-cases`, { headers: { "x-origin-secret": SECRET } })).status).toBe(200);
    expect((await fetch(`${guarded.url}/health`)).status).toBe(200);
  });
});
