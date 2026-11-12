import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createTestDatabase,
  HttpSession,
  startTestApi,
  waitUntilBuilt,
  type TestApi,
  type TestDatabase,
} from "../testing/api-harness.js";

let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, timeScale: 10 });
});

afterAll(async () => {
  await api?.close();
  await db?.drop();
});

describe("share view", () => {
  it("never contains the text of a note written before", async () => {
    const session = new HttpSession(api.url);
    const secret = `private note ${crypto.randomUUID()}`;
    await session.call("POST", "/cases/0142/notes", { text: secret });
    const notes = await session.call("GET", "/cases/0142/notes");
    expect(JSON.stringify(notes.body)).toContain(secret);

    const share = await session.call("GET", "/cases/0142/share");
    expect(share.status).toBe(200);
    expect(share.body).toMatchObject({ ok: true, data: { case_id: "0142" } });
    expect(JSON.stringify(share.body)).not.toContain(secret);
    for (const seedNote of ["Funder pays the subject again", "dev wallet locked\\\" post is gone"]) {
      expect(JSON.stringify(share.body)).not.toContain(seedNote);
    }
  });
});

describe("contract check on the way out", () => {
  it("answers 500 and logs instead of sending a payload outside the contract", async () => {
    const session = new HttpSession(api.url);
    await session.call("POST", "/cases", { mint: "So11111111111111111111111111111111111111112" });
    await waitUntilBuilt(session, "0142");
    const sessionId = session.cookie?.split("=")[1] ?? "";
    const build = await api.runtime.builds.currentBuild("0142", sessionId);
    await api.runtime.database.pool.query(
      `update module_results set payload = ((payload::jsonb - 'checks') || '{"checks": [{"state": "on fire"}]}')::json where build_id = $1 and module = 'security'`,
      [build?.id],
    );

    const errorsBefore = api.log.errors.length;
    const answer = await session.call("GET", "/cases/0142/modules/security");
    expect(answer.status).toBe(500);
    expect(answer.body).toEqual({
      ok: false,
      data: null,
      error: { code: "internal", message: "The server could not answer this request. It has been logged." },
      meta: { route: "GET /cases/0142/modules/security" },
    });
    const logged = api.log.errors.slice(errorsBefore).join("\n");
    expect(logged).toContain("contract violation in getModule (GET /cases/0142/modules/security)");
    expect(logged).toContain("checks");
    expect(JSON.stringify(answer.body)).not.toContain("on fire");

    const untouched = await session.call("GET", "/cases/0142/modules/overview");
    expect(untouched.status).toBe(200);
  });
});

describe("status stream", () => {
  it("replays every change from the first, then done, and resumes after Last-Event-ID", async () => {
    const session = new HttpSession(api.url);
    await session.call("POST", "/cases", { mint: "So11111111111111111111111111111111111111112" });
    const events = await session.events("0142");
    const ids = events.filter(e => e.event === "status").map(e => Number(e.id));
    /* 1 queued map plus 18 changes (nine modules, building then done), whenever the client connects. */
    expect(ids).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
    expect(events[0]?.data).toMatchObject({ modules: Object.fromEntries(Object.keys(modulesOf(events.at(-1))).map(id => [id, "queued"])) });
    expect(events.at(-1)?.event).toBe("done");

    const last = events.at(-1)?.id ?? "";
    const resumed = await session.events("0142", last);
    expect(resumed.map(e => e.event)).toEqual(["done"]);

    const fromMiddle = await session.events("0142", "3");
    expect(fromMiddle.filter(e => e.event === "status").map(e => Number(e.id))).toEqual(
      Array.from({ length: 16 }, (_, i) => i + 4),
    );
    expect(fromMiddle.at(-1)?.event).toBe("done");
    expect(fromMiddle.at(-1)?.data).toEqual(events.at(-1)?.data);
  });

  it("answers the cached build at once for a session that never built", async () => {
    const events = await new HttpSession(api.url).events("0142");
    expect(events.map(e => [e.event, e.id])).toEqual([
      ["status", "0"],
      ["done", "0"],
    ]);
  });

  it("answers not_found for an unknown case", async () => {
    const answer = await new HttpSession(api.url).call("GET", "/cases/9999/events");
    expect(answer.status).toBe(404);
    expect(answer.body).toMatchObject({ ok: false, error: { code: "not_found", message: "No case 9999." } });
  });
});

/** The module map of a stream event. */
function modulesOf(event: { data: unknown } | undefined): Record<string, string> {
  const data = event?.data;
  if (typeof data !== "object" || data === null || !("modules" in data)) throw new Error("not a status event");
  return data.modules as Record<string, string>;
}
