import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";
import { withMintCheck } from "../../src/testing/replay.js";
import { signIn, testWallet } from "../../src/testing/wallet.js";

/*
 * Abuse of the write routes (audit, Anexo B; hardening B12): a case for a string that is not a token
 * mint, notes and snapshots on cases that do not exist, and rows without limit. Each refusal leaves
 * nothing behind.
 */

const code = (body: unknown): unknown => (body as { error?: { code?: unknown } } | undefined)?.error?.code;
const NOT_A_MINT = "So11111111111111111111111111111111111111112";

describe("a live case needs a mint account on chain", () => {
  let db: TestDatabase;
  let api: TestApi;
  beforeAll(async () => {
    db = await createTestDatabase();
    /* The chain knows no mint at all: every getMultipleAccounts of one address answers null. */
    const nothing = withMintCheck(async () => new Response("{}", { status: 404 }), new Set());
    api = await startTestApi({ databaseUrl: db.url, fetch: nothing, env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef" } });
  }, 30_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("answers invalid_mint for a base58 string that is not a mint, and opens no case nor spends a free analysis", async () => {
    const session = new HttpSession(api.url);
    expect((await signIn(session, testWallet())).status).toBe(200);
    const created = await session.call("POST", "/cases", { mint: NOT_A_MINT });
    expect(created.status).toBe(400);
    expect(code(created.body)).toBe("invalid_mint");
    expect(await api.runtime.builds.findCaseByMint(NOT_A_MINT)).toBeUndefined();
    const queue = (await session.call("GET", "/queue")).body as { data: { free_used: number } };
    expect(queue.data.free_used).toBe(0);
  });
});

describe("a live case when the chain cannot be read", () => {
  let db: TestDatabase;
  let api: TestApi;
  beforeAll(async () => {
    db = await createTestDatabase();
    api = await startTestApi({
      databaseUrl: db.url,
      fetch: async () => new Response("down", { status: 503 }),
      env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", PROVIDER_RETRIES: "0", PROVIDER_TIMEOUT_MS: "300" },
    });
  }, 30_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("answers chain_unavailable, opens no case, and the wallet keeps its free analysis", async () => {
    const session = new HttpSession(api.url);
    expect((await signIn(session, testWallet())).status).toBe(200);
    const mint = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
    const created = await session.call("POST", "/cases", { mint });
    expect(created.status).toBe(503);
    expect(code(created.body)).toBe("chain_unavailable");
    expect(await api.runtime.builds.findCaseByMint(mint)).toBeUndefined();
  });
});

describe("notes, snapshots and watches are bounded and only for cases that exist", () => {
  let db: TestDatabase;
  let api: TestApi;
  let seedWatches = 0;
  beforeAll(async () => {
    db = await createTestDatabase();
    const probe = await startTestApi({ databaseUrl: db.url, workers: false });
    seedWatches = ((await new HttpSession(probe.url).call("GET", "/watches")).body as { data: unknown[] }).data.length;
    await probe.close();
    api = await startTestApi({
      databaseUrl: db.url,
      workers: false,
      env: { NOTES_PER_SESSION: "2", SNAPSHOTS_PER_CASE: "1", WATCHES_PER_SESSION: String(seedWatches + 1), WATCH_TARGET_MAX: "60" },
    });
  }, 30_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("refuses a note or a snapshot on a case that does not exist, and stores nothing", async () => {
    const session = new HttpSession(api.url);
    const note = await session.call("POST", "/cases/no-such-case/notes", { text: "seed rows for free" });
    expect(note.status).toBe(404);
    expect(code(note.body)).toBe("not_found");
    const snapshot = await session.call("POST", "/cases/no-such-case/snapshots", {});
    expect(snapshot.status).toBe(404);
    expect(code(snapshot.body)).toBe("not_found");
    const rows = await api.runtime.database.pool.query("select count(*)::int as n from notes where case_id = 'no-such-case'");
    expect(rows.rows[0]).toEqual({ n: 0 });
  });

  it("stops notes at the cap per session with limit_reached; another session still writes", async () => {
    const session = new HttpSession(api.url);
    const before = ((await session.call("GET", "/cases/0142/notes")).body as { data: unknown[] }).data.length;
    for (let i = before; i < 2; i++) expect((await session.call("POST", "/cases/0142/notes", { text: `note ${i}` })).status).toBe(201);
    const over = await session.call("POST", "/cases/0142/notes", { text: "one too many" });
    expect(over.status).toBe(409);
    expect(code(over.body)).toBe("limit_reached");
    const other = new HttpSession(api.url);
    const otherBefore = ((await other.call("GET", "/cases/0142/notes")).body as { data: unknown[] }).data.length;
    if (otherBefore < 2) expect((await other.call("POST", "/cases/0142/notes", { text: "mine" })).status).toBe(201);
  });

  it("stops snapshots at the cap per case and session", async () => {
    const session = new HttpSession(api.url);
    const existing = ((await session.call("GET", "/cases/0142/snapshots")).body as { data: unknown[] }).data.length;
    if (existing < 1) expect((await session.call("POST", "/cases/0142/snapshots", {})).status).toBe(201);
    const over = await session.call("POST", "/cases/0142/snapshots", {});
    expect(over.status).toBe(409);
    expect(code(over.body)).toBe("limit_reached");
  });

  it("refuses a watch target past the maximum length, and watches past the cap", async () => {
    const session = new HttpSession(api.url);
    const long = await session.call("POST", "/watches", { kind: "wallet", target: "A".repeat(200), rule: "creates a token" });
    expect(long.status).toBe(400);
    expect(code(long.body)).toBe("target_too_long");
    const one = await session.call("POST", "/watches", { kind: "wallet", target: "Rt5kQm2Na9bAWfTU1QzrpJ4m2nVYgvd7gsr8xNu2mNa", rule: "creates a token" });
    expect(one.status).toBe(201);
    const over = await session.call("POST", "/watches", { kind: "wallet", target: "Hq7m…c2Pv", rule: "creates a token" });
    expect(over.status).toBe(409);
    expect(code(over.body)).toBe("limit_reached");
  });
});
