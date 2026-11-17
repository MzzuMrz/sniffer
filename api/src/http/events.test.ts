import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { EVENT_NAMES } from "../contract/index.js";
import { EVENT_NAMES_SQL, events, sessions } from "../db/schema.js";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";

/*
 * POST /events (contract-changes.md C32, ADR 0030): anonymous funnel events. No session is read or
 * opened, no cookie is set and no CSRF token is asked for; the per-IP limit and the origin guard still
 * apply. A row keeps the step, when, a random id of the page load, the mode and a few flat props:
 * nothing that names a person or a token. GET /internal/events/funnel reads them, admin only.
 */

const ADMIN = "test-admin-token-0123456789abcdef0123";
let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, workers: false, env: { INTERNAL_DIAGNOSTICS: "true", ADMIN_TOKEN: ADMIN } });
}, 60_000);
afterAll(async () => {
  await api?.close();
  await db?.drop();
});

const visit = () => crypto.randomUUID().replaceAll("-", "").slice(0, 24);
const post = (body: unknown, headers: Record<string, string> = {}, type = "application/json") =>
  fetch(`${api.url}/events`, { method: "POST", headers: { "content-type": type, ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const answerOf = async (response: Response) => ({ status: response.status, body: (await response.json()) as { ok: boolean; data: unknown; error: { code: string } | null } });
const sessionCount = async () => (await api.runtime.database.db.select().from(sessions)).length;
const rowsOf = async (v: string) => (await api.runtime.database.db.select().from(events)).filter(e => e.visit === v);

describe("anonymous funnel events", () => {
  it("are stored with 202, without a session, a cookie or a CSRF token", async () => {
    const before = await sessionCount();
    const v = visit();
    const answer = await post({ visit: v, mode: "demo", events: [{ name: "gate_viewed" }, { name: "module_opened", props: { module: "holders" } }] });
    expect(answer.headers.get("set-cookie")).toBeNull();
    expect(answer.headers.get("x-csrf-token")).toBeNull();
    expect(await answerOf(answer)).toEqual({ status: 202, body: expect.objectContaining({ ok: true, data: { accepted: 2 } }) });
    expect(await sessionCount()).toBe(before);
    expect((await rowsOf(v)).map(r => [r.name, r.mode, r.props])).toEqual([
      ["gate_viewed", "demo", {}],
      ["module_opened", "demo", { module: "holders" }],
    ]);
  });

  it("even with a session cookie, the event is not tied to it", async () => {
    const v = visit();
    const answer = await post({ visit: v, mode: "live", events: [{ name: "case_opened" }] }, { cookie: "tl_sid=00000000-0000-0000-0000-000000000001" });
    expect(answer.status).toBe(202);
    expect(answer.headers.get("set-cookie")).toBeNull();
    const [row] = await rowsOf(v);
    expect(Object.keys(row ?? {}).sort()).toEqual(["at", "id", "mode", "name", "props", "visit"]);
  });

  it("accepts the text/plain body navigator.sendBeacon sends", async () => {
    const v = visit();
    const answer = await post(JSON.stringify({ visit: v, mode: "live", events: [{ name: "pdf_exported" }] }), {}, "text/plain;charset=UTF-8");
    expect(answer.status).toBe(202);
    expect((await rowsOf(v)).map(r => r.name)).toEqual(["pdf_exported"]);
  });

  it("refuses what it does not know: a name off the list, big or many props, 21 events, a bad visit id, a text that is not JSON", async () => {
    const v = visit();
    const bad: unknown[] = [
      { visit: v, mode: "demo", events: [{ name: "wallet_address", props: {} }] },
      { visit: v, mode: "demo", events: [{ name: "module_opened", props: { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7 } }] },
      { visit: v, mode: "demo", events: [{ name: "module_opened", props: { module: "x".repeat(65) } }] },
      { visit: v, mode: "demo", events: [{ name: "module_opened", props: { Module: "holders" } }] },
      { visit: v, mode: "demo", events: [{ name: "module_opened", props: { nested: { wallet: "x" } } }] },
      { visit: v, mode: "demo", events: Array.from({ length: 21 }, () => ({ name: "gate_viewed" })) },
      { visit: v, mode: "demo", events: [] },
      { visit: "Not A Visit!", mode: "demo", events: [{ name: "gate_viewed" }] },
      { visit: v, mode: "staging", events: [{ name: "gate_viewed" }] },
      { visit: v, mode: "demo", events: [{ name: "gate_viewed" }], wallet: "FQbvcke7yA7NKitW4eUHBmNGR2RHiU7jVsEHJakq5Lzo" },
      "not json at all",
    ];
    for (const body of bad) {
      const answer = await answerOf(await post(body, {}, typeof body === "string" ? "text/plain" : "application/json"));
      expect(answer.status, JSON.stringify(body).slice(0, 80)).toBe(400);
      expect(answer.body.error?.code).toBe("bad_request");
    }
    expect(await rowsOf(v)).toEqual([]);
  });

  it("refuses a write from another site's page (the origin guard)", async () => {
    const v = visit();
    const answer = await post({ visit: v, mode: "demo", events: [{ name: "gate_viewed" }] }, { origin: "https://evil.example" });
    expect(answer.status).toBe(403);
    expect(await rowsOf(v)).toEqual([]);
  });

  it("stores nothing that names a person or a token, whatever the request carries", async () => {
    const v = visit();
    const agent = "Mozilla/5.0 (Threadline-test-agent)";
    await post({ visit: v, mode: "live", events: [{ name: "case_requested", props: { has_wallet: true } }] }, { "user-agent": agent, "x-forwarded-for": "203.0.113.7" });
    const stored = JSON.stringify(await rowsOf(v));
    for (const trace of [agent, "203.0.113.7", "127.0.0.1"]) expect(stored).not.toContain(trace);
  });

  it("the database names the same steps as the contract", () => {
    expect(EVENT_NAMES_SQL).toBe(EVENT_NAMES.map(n => `'${n}'`).join(","));
  });
});

describe("the funnel, for the admin", () => {
  const funnelSchema = z.object({ since: z.string(), days: z.number(), visits: z.record(z.string(), z.number()), events: z.record(z.string(), z.number()) });
  const funnel = (headers: Record<string, string> = {}, query = "") => fetch(`${api.url}/internal/events/funnel${query}`, { headers });

  it("is not there without the admin token", async () => {
    expect((await funnel()).status).toBe(404);
    expect((await funnel({ authorization: "Bearer wrong-token-0123456789abcdef0123456" })).status).toBe(404);
  });

  it("counts events and distinct visits per step", async () => {
    const before = funnelSchema.parse(await (await funnel({ authorization: `Bearer ${ADMIN}` })).json());
    const [a, b] = [visit(), visit()];
    await post({ visit: a, mode: "live", events: [{ name: "share_opened" }, { name: "share_opened" }] });
    await post({ visit: b, mode: "live", events: [{ name: "share_opened" }] });
    const after = funnelSchema.parse(await (await funnel({ authorization: `Bearer ${ADMIN}` }, "?days=1")).json());
    expect((after.events["share_opened"] ?? 0) - (before.events["share_opened"] ?? 0)).toBe(3);
    expect((after.visits["share_opened"] ?? 0) - (before.visits["share_opened"] ?? 0)).toBe(2);
    expect((await funnel({ authorization: `Bearer ${ADMIN}` }, "?days=91")).status).toBe(400);
  });
});
