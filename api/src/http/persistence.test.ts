import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { W } from "../domain/fixtures/grain.js";
import { createTestDatabase, HttpSession, startTestApi, type TestDatabase } from "../testing/api-harness.js";

/*
 * What the user owns lives in Postgres, not in the process: a restart keeps it, and a session only
 * ever sees its own rows.
 */

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase();
});

afterAll(async () => {
  await db?.drop();
});

describe("persistence", () => {
  it("keeps notes and watches across an API restart", async () => {
    const first = await startTestApi({ databaseUrl: db.url, workers: false });
    const session = new HttpSession(first.url);
    const note = `kept across restarts ${Date.now()}`;
    const added = await session.call("POST", "/cases/0142/notes", { text: note });
    expect(added.status).toBe(201);
    const watch = await session.call("POST", "/watches", { kind: "wallet", target: "Hq7m…c2Pv", rule: "creates a token" });
    expect(watch.status).toBe(201);
    const watchId = (watch.body as { data: { id: string } }).data.id;
    await first.close();

    const second = await startTestApi({ databaseUrl: db.url, workers: false });
    try {
      const again = new HttpSession(second.url);
      again.cookie = session.cookie;
      const notes = await again.call("GET", "/cases/0142/notes");
      expect((notes.body as { data: { text: string }[] }).data.map(n => n.text)).toContain(note);
      const watches = await again.call("GET", "/watches");
      /* The watch keeps its text and, since phase 3, its rule by id and its complete target (C06). */
      expect((watches.body as { data: { id: string; target: string }[] }).data).toContainEqual({
        id: watchId,
        kind: "wallet",
        target: "Hq7m…c2Pv",
        rule: "creates a token",
        target_ref: { address: W.inter },
        rules: [{ rule_id: "wallet.creates_token", params: {}, label: "creates a token" }],
      });
      expect(again.cookie).toBe(session.cookie);
    } finally {
      await second.close();
    }
  });

  it("keeps each session's notes, watches and alerts apart", async () => {
    const api = await startTestApi({ databaseUrl: db.url, workers: false });
    try {
      const alice = new HttpSession(api.url);
      const bob = new HttpSession(api.url);
      await alice.call("POST", "/cases/0142/notes", { text: "only alice wrote this" });
      await alice.call("POST", "/alerts/seen", {});
      await alice.call("DELETE", "/watches/w1");

      const bobNotes = await bob.call("GET", "/cases/0142/notes");
      expect(JSON.stringify(bobNotes.body)).not.toContain("only alice wrote this");
      const bobAlerts = (await bob.call("GET", "/alerts")).body as { data: { seen: boolean }[] };
      expect(bobAlerts.data.some(a => !a.seen)).toBe(true);
      const bobWatches = (await bob.call("GET", "/watches")).body as { data: { id: string }[] };
      expect(bobWatches.data.map(w => w.id)).toContain("w1");
      expect(alice.cookie).not.toBe(bob.cookie);
    } finally {
      await api.close();
    }
  });

  it("refuses to update a snapshot (rule 5)", async () => {
    const api = await startTestApi({ databaseUrl: db.url, workers: false });
    try {
      const session = new HttpSession(api.url);
      await session.call("POST", "/cases/0142/snapshots", {});
      await expect(api.runtime.database.pool.query("update snapshots set by = 'someone else'")).rejects.toThrow(/immutable/);
    } finally {
      await api.close();
    }
  });
});
