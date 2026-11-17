import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { events } from "../../src/db/schema.js";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";

/*
 * POST /events takes no session and no CSRF token (ADR 0030), so it must not become a cheap way to
 * write to the database: a body past 16 KB is refused before it is read, and the per-IP limit counts
 * these requests like any other.
 */

const IP_PER_MIN = 6;
let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, workers: false, env: { RATE_LIMITS: "true", RATE_LIMIT_IP_PER_MIN: String(IP_PER_MIN) } });
}, 60_000);
afterAll(async () => {
  await api?.close();
  await db?.drop();
});

const stored = async () => (await api.runtime.database.db.select().from(events)).length;
const send = (body: string, type = "application/json") => fetch(`${api.url}/events`, { method: "POST", headers: { "content-type": type }, body });

describe("a flood of events", () => {
  it("a body past 16 KB is refused and nothing is stored, JSON or the text/plain of a beacon", async () => {
    const huge = JSON.stringify({ visit: "abcdefghijklmnop", mode: "demo", events: [{ name: "gate_viewed", props: { pad: "x".repeat(60) } }], pad: "y".repeat(20_000) });
    for (const type of ["application/json", "text/plain"]) {
      const answer = await send(huge, type);
      expect(answer.status, type).toBe(400);
      expect(((await answer.json()) as { error: { code: string } }).error.code).toBe("bad_request");
    }
    expect(await stored()).toBe(0);
  });

  it("the per-IP limit counts event requests: past it, 429 with Retry-After, and nothing more is stored", async () => {
    /* The limit counts per minute of the clock: start well inside one, so the count is not split across two. */
    const left = 60_000 - (Date.now() % 60_000);
    if (left < 5_000) await new Promise(resolve => setTimeout(resolve, left + 100));
    const body = JSON.stringify({ visit: "floodfloodflood1", mode: "demo", events: Array.from({ length: 20 }, () => ({ name: "gate_viewed" })) });
    const statuses: number[] = [];
    let retryAfter: string | null = null;
    for (let i = 0; i < IP_PER_MIN + 4; i++) {
      const answer = await send(body);
      statuses.push(answer.status);
      if (answer.status === 429) retryAfter = answer.headers.get("retry-after");
    }
    expect(statuses).toContain(429);
    expect(Number(retryAfter)).toBeGreaterThan(0);
    /* At most IP_PER_MIN requests in the minute got through (the first test's refusals may count too). */
    expect(statuses.filter(s => s === 202).length).toBeLessThanOrEqual(IP_PER_MIN);
    expect(await stored()).toBeLessThanOrEqual(IP_PER_MIN * 20);
  });
});
