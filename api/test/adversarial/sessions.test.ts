import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";

/*
 * Sessions (audit, Anexo B; hardening B11): a write without its session's CSRF token is refused, the
 * cookie is SameSite=Lax, a cookieless read stores nothing, a session expires, and the client IP is
 * not whatever X-Forwarded-For says.
 */

const code = (body: unknown): unknown => (body as { error?: { code?: unknown } } | undefined)?.error?.code;
const noteCount = async (api: TestApi): Promise<number> => (await api.runtime.database.pool.query<{ n: number }>("select count(*)::int as n from notes")).rows[0]?.n ?? 0;
const sessionCount = async (api: TestApi): Promise<number> => (await api.runtime.database.pool.query<{ n: number }>("select count(*)::int as n from sessions")).rows[0]?.n ?? 0;

describe("CSRF and cookies", () => {
  let db: TestDatabase;
  let api: TestApi;
  beforeAll(async () => {
    db = await createTestDatabase();
    api = await startTestApi({ databaseUrl: db.url, workers: false });
  }, 30_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("refuses a POST without the token with 403 csrf_invalid, and stores nothing", async () => {
    const session = new HttpSession(api.url);
    await session.call("GET", "/watches");
    const before = await noteCount(api);
    session.sendCsrf = false;
    const forged = await session.call("POST", "/cases/0142/notes", { text: "written by another site" });
    expect(forged.status).toBe(403);
    expect(code(forged.body)).toBe("csrf_invalid");
    expect(await noteCount(api)).toBe(before);
  });

  it("refuses a DELETE with a wrong token, and a POST with another session's token", async () => {
    const victim = new HttpSession(api.url);
    const attacker = new HttpSession(api.url);
    await victim.call("GET", "/watches");
    await attacker.call("GET", "/watches");
    expect(victim.csrf).toMatch(/^[0-9a-f]{32}$/);
    expect(attacker.csrf).not.toBe(victim.csrf);
    const wrong = await victim.call("DELETE", "/watches/w1", undefined, { "x-csrf-token": "0".repeat(32) });
    expect(wrong.status).toBe(403);
    expect(code(wrong.body)).toBe("csrf_invalid");
    const crossed = await victim.call("POST", "/cases/0142/notes", { text: "x" }, { "x-csrf-token": attacker.csrf ?? "" });
    expect(crossed.status).toBe(403);
    /* With its own token, the same write goes through. */
    expect((await victim.call("POST", "/cases/0142/notes", { text: "mine" })).status).toBe(201);
  });

  it("a POST without a cookie opens a session but is refused: its token could not be known yet", async () => {
    const response = await fetch(`${api.url}/cases/0142/notes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "blind" }) });
    expect(response.status).toBe(403);
    expect(response.headers.get("x-csrf-token")).toMatch(/^[0-9a-f]{32}$/);
  });

  it("sets the cookie HttpOnly and SameSite=Lax", async () => {
    const response = await fetch(`${api.url}/auth/me`);
    const cookie = response.headers.getSetCookie().find(c => c.startsWith("tl_sid="));
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it("cookieless reads of a case open no session and set no cookie", async () => {
    const before = await sessionCount(api);
    for (let i = 0; i < 30; i++) {
      for (const path of ["/cases/0142", "/cases/0142/modules/overview", "/queue"]) {
        const response = await fetch(`${api.url}${path}`);
        expect(response.status, path).toBe(200);
        expect(response.headers.getSetCookie(), path).toEqual([]);
      }
    }
    expect(await sessionCount(api)).toBe(before);
  });

  it("an expired session names nothing: its cookie gets a new, empty session", async () => {
    const session = new HttpSession(api.url);
    await session.call("POST", "/cases/0142/notes", { text: "before it expired" });
    const old = session.cookie?.split("=")[1] ?? "";
    await api.runtime.database.pool.query("update sessions set expires_at = now() - interval '1 second' where id = $1", [old]);
    const notes = await session.call("GET", "/cases/0142/notes");
    expect(JSON.stringify(notes.body)).not.toContain("before it expired");
    expect(session.cookie?.split("=")[1]).not.toBe(old);
  });
});

describe("the client IP behind proxies", () => {
  const start = async (hops: string) => {
    const db = await createTestDatabase();
    const api = await startTestApi({ databaseUrl: db.url, workers: false, env: { RATE_LIMITS: "true", RATE_LIMIT_IP_PER_MIN: "5", RATE_LIMIT_USER_PER_MIN: "1000", TRUST_PROXY_HOPS: hops } });
    return { db, api };
  };

  it("with no proxy trusted, a forged X-Forwarded-For does not escape the per-IP limit", async () => {
    const { db, api } = await start("0");
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 10; i++) statuses.push((await fetch(`${api.url}/cases/0142`, { headers: { "x-forwarded-for": `203.0.113.${i}` } })).status);
      expect(statuses.filter(s => s === 429).length).toBeGreaterThan(0);
    } finally {
      await api.close();
      await db.drop();
    }
  });

  it("with one proxy trusted, only the address that proxy saw counts, not what the client prepended", async () => {
    const { db, api } = await start("1");
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 10; i++) statuses.push((await fetch(`${api.url}/cases/0142`, { headers: { "x-forwarded-for": `198.51.100.${i}, 192.0.2.7` } })).status);
      expect(statuses.filter(s => s === 429).length).toBeGreaterThan(0);
    } finally {
      await api.close();
      await db.drop();
    }
  });
});
