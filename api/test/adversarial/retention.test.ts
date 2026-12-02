import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";
import { signIn, testWallet } from "../../src/testing/wallet.js";

/*
 * Retention (audit, Anexo B; hardening B16): raw provider answers older than RAW_RETENTION_DAYS are
 * deleted unless a case cites them as evidence; expired sessions go with their rows; a user's data
 * session and a live session stay. CoinGecko's answers go after 24 h (its terms 6.1; ADR 0037).
 */

const DAY = 24 * 3600 * 1000;

describe("retention purge", () => {
  let db: TestDatabase;
  let api: TestApi;
  beforeAll(async () => {
    db = await createTestDatabase();
    api = await startTestApi({ databaseUrl: db.url, workers: false, env: { RAW_RETENTION_DAYS: "30" } });
  }, 30_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  const insertRaw = async (hash: string, lastFetched: Date, provider = "helius"): Promise<string> => {
    const result = await api.runtime.database.pool.query<{ id: string }>(
      `insert into raw_responses (provider, endpoint, query, query_hash, body, body_hash, bytes, first_fetched_at, last_fetched_at)
       values ($3, 'getAccountInfo', '{}', $1, '{}', $1, 2, $2, $2) returning id`,
      [hash, lastFetched, provider],
    );
    return result.rows[0]?.id ?? "";
  };
  const exists = async (table: string, id: string): Promise<boolean> =>
    ((await api.runtime.database.pool.query(`select 1 from ${table} where id = $1`, [id])).rowCount ?? 0) > 0;

  it("deletes old raw answers no case cites, and keeps cited and recent ones", async () => {
    const now = new Date();
    const old = await insertRaw("old-uncited", new Date(now.getTime() - 31 * DAY));
    const cited = await insertRaw("old-cited", new Date(now.getTime() - 400 * DAY));
    const recent = await insertRaw("recent", new Date(now.getTime() - 2 * DAY));
    await api.runtime.database.pool.query("insert into evidence_raw (case_id, alias, raw_id) values ('0142', 'E-01', $1)", [cited]);
    const purged = await api.runtime.retention.purge(now);
    expect(purged.raw).toBeGreaterThanOrEqual(1);
    expect(await exists("raw_responses", old)).toBe(false);
    expect(await exists("raw_responses", cited)).toBe(true);
    expect(await exists("raw_responses", recent)).toBe(true);
  });

  it("deletes CoinGecko's uncited answers after 24 h, and keeps other providers' of the same age", async () => {
    const now = new Date();
    const HOUR = 3600 * 1000;
    const stale = await insertRaw("cg-stale", new Date(now.getTime() - 25 * HOUR), "coingecko");
    const fresh = await insertRaw("cg-fresh", new Date(now.getTime() - 23 * HOUR), "coingecko");
    const helius = await insertRaw("helius-25h", new Date(now.getTime() - 25 * HOUR));
    const purged = await api.runtime.retention.purge(now);
    expect(purged.raw).toBeGreaterThanOrEqual(1);
    expect(await exists("raw_responses", stale)).toBe(false);
    expect(await exists("raw_responses", fresh)).toBe(true);
    expect(await exists("raw_responses", helius)).toBe(true);
  });

  it("deletes expired sessions with their notes; keeps live ones and a user's data session", async () => {
    const expired = new HttpSession(api.url);
    await expired.call("POST", "/cases/0142/notes", { text: "an abandoned note" });
    const expiredId = expired.cookie?.split("=")[1] ?? "";
    const alive = new HttpSession(api.url);
    await alive.call("POST", "/cases/0142/notes", { text: "a kept note" });
    const aliveId = alive.cookie?.split("=")[1] ?? "";
    const user = new HttpSession(api.url);
    await signIn(user, testWallet());
    await user.call("POST", "/cases/0142/notes", { text: "a user's note" });

    await api.runtime.database.pool.query("update sessions set expires_at = now() - interval '1 minute' where id = $1", [expiredId]);
    /* Even a user's data session marked as expired is never purged: no cookie names it. */
    await api.runtime.database.pool.query("update sessions set expires_at = now() - interval '1 minute' where id in (select data_session_id from users)");
    const purged = await api.runtime.retention.purge(new Date());
    expect(purged.sessions).toBe(1);
    expect(await exists("sessions", expiredId)).toBe(false);
    expect(await exists("sessions", aliveId)).toBe(true);
    const notes = (await api.runtime.database.pool.query<{ text: string }>("select text from notes")).rows.map(r => r.text);
    expect(notes).not.toContain("an abandoned note");
    expect(notes).toEqual(expect.arrayContaining(["a kept note", "a user's note"]));
  });
});
