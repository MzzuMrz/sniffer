import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestDatabase,
  HttpSession,
  startTestApi,
  type TestApi,
  type TestDatabase,
} from "../testing/api-harness.js";

/*
 * x-demo-fault forces the states the mock never produces. A failed or timed-out module ends
 * `failed` with a persisted gap and the other modules still finish (rule 4, ADR 0003).
 */

const OTHER_MINT = "So11111111111111111111111111111111111111112";
let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, timeScale: 10, moduleTimeoutMs: 1500 });
});

afterAll(async () => {
  await api?.close();
  await db?.drop();
});

describe("forced faults", () => {
  it("a failed module and a timed-out module end failed while the others reach ready", async () => {
    const session = new HttpSession(api.url);
    const started = Date.now();
    const created = await session.call("POST", "/cases", { mint: OTHER_MINT }, { "x-demo-fault": "security=failed, deployer:timeout" });
    expect(created.status).toBe(201);

    const events = await session.events("0142");
    const done = events.at(-1);
    expect(done?.event).toBe("done");
    expect(done?.data).toEqual({
      case_id: "0142",
      modules: {
        overview: "ready",
        holders: "ready",
        security: "failed",
        deployer: "failed",
        funding: "ready",
        social: "partial",
        summary: "ready",
        watchlists: "ready",
        cases: "ready",
      },
    });

    /* The slow module did not hold the others back: they were ready before the timeout fired. */
    const firstReady = events.findIndex(e => (e.data as { modules: Record<string, string> }).modules["summary"] === "ready");
    const deployerFailed = events.findIndex(e => (e.data as { modules: Record<string, string> }).modules["deployer"] === "failed");
    expect(firstReady).toBeGreaterThanOrEqual(0);
    expect(firstReady).toBeLessThan(deployerFailed);
    expect(Date.now() - started).toBeGreaterThanOrEqual(1500);

    const security = await session.call("GET", "/cases/0142/modules/security");
    expect(security.body).toMatchObject({ ok: false, error: { code: "module_building", message: "Module security is failed." } });
    const overview = await session.call("GET", "/cases/0142/modules/overview");
    expect(overview.body).toMatchObject({ ok: true, data: { module: "overview", status: "ready" } });

    const build = await api.runtime.builds.currentBuild("0142", await sessionIdOf(session));
    const gaps = await api.runtime.builds.gaps(build?.id ?? "");
    expect(gaps).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ module: "security", tag: "source_unavailable" }),
        expect.objectContaining({ module: "deployer", tag: "source_unavailable", text: expect.stringContaining("timed out") }),
      ]),
    );
  });

  it("a forced partial serves the payload as partial and records its gap", async () => {
    const session = new HttpSession(api.url);
    await session.call("POST", "/cases", { mint: OTHER_MINT }, { "x-demo-fault": "holders=partial" });
    const events = await session.events("0142");
    expect(finalModules(events)["holders"]).toBe("partial");
    const holders = await session.call("GET", "/cases/0142/modules/holders");
    expect(holders.body).toMatchObject({ ok: true, data: { module: "holders", status: "partial" } });
    const build = await api.runtime.builds.currentBuild("0142", await sessionIdOf(session));
    const gaps = await api.runtime.builds.gaps(build?.id ?? "");
    expect(gaps).toContainEqual(expect.objectContaining({ module: "holders", tag: "partial" }));
  });

  it("ignores fault entries it does not understand and logs them", async () => {
    const session = new HttpSession(api.url);
    await session.call("POST", "/cases", { mint: OTHER_MINT }, { "x-demo-fault": "galaxy=failed, overview=explode" });
    const events = await session.events("0142");
    const final = finalModules(events);
    expect(Object.values(final).every(s => s === "ready" || s === "partial")).toBe(true);
    expect(api.log.infos.some(line => line.includes("galaxy=failed") && line.includes("overview=explode"))).toBe(true);
  });
});

/** Module statuses of the last event of a stream. */
function finalModules(events: { data: unknown }[]): Record<string, string> {
  const last = events.at(-1)?.data;
  if (typeof last !== "object" || last === null || !("modules" in last)) throw new Error("the stream sent no status");
  return last.modules as Record<string, string>;
}

/** The session id behind a cookie (the cookie value is the id). */
async function sessionIdOf(session: HttpSession): Promise<string> {
  const value = session.cookie?.split("=")[1];
  if (value === undefined) throw new Error("the session has no cookie yet");
  return value;
}
