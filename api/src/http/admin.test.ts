import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../config.js";
import { FixedWalletHistory } from "../auth/wallet-history.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { withMintCheck } from "../testing/replay.js";
import { signIn, testWallet, type TestWallet } from "../testing/wallet.js";

/*
 * An admin wallet (ADMIN_WALLETS), for testing contracts on a published instance: no free quota, no
 * wallet-history check, no per-user limits, no wait between rebuilds. Everyone else keeps the free
 * week's rules. And what a tunnel whose URL changes on every start needs: same-origin writes are
 * accepted without listing the origin, and the sign-in message can name the host it was asked on.
 */

const mint = (i: number) => `9XUCwCAVQVrZvSH2pRZQ${["BBBB", "BBCB", "BBDB", "BBEB", "BBFB", "BBGB"][i] ?? "BBHB"}U9kKJSgNv4XHBePEpump`;
const code = (body: unknown): unknown => (body as { error?: { code?: unknown } } | undefined)?.error?.code;
const data = (body: unknown) => (body as { data: { case_id: string; queue?: { free: boolean } } }).data;

describe("an admin wallet", () => {
  let db: TestDatabase;
  let api: TestApi;
  let admin: TestWallet;
  let noHistory: TestWallet;
  beforeAll(async () => {
    admin = testWallet();
    noHistory = testWallet();
    db = await createTestDatabase();
    api = await startTestApi({
      databaseUrl: db.url,
      workers: false,
      dispatcher: false,
      fetch: withMintCheck(async () => new Response("{}", { status: 404 })),
      /* The admin has no earlier transactions either: the history check must not apply to it. */
      walletHistory: new FixedWalletHistory(new Map([[admin.address, false], [noHistory.address, false]]), true),
      env: {
        DATA_MODE: "live",
        HELIUS_API_KEY: "fake-helius-key-0123456789abcdef",
        ADMIN_WALLETS: admin.address,
        FREE_QUOTA_TOTAL: "1",
        RATE_LIMITS: "true",
        RATE_LIMIT_NEW_CASE_PER_MIN: "1",
        REBUILD_MIN_INTERVAL_MS: "900000",
      },
    });
  }, 30_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("visitors keep the free week's rules: one free analysis in total here, and a wallet with history", async () => {
    const first = new HttpSession(api.url);
    await signIn(first, testWallet());
    expect((await first.call("POST", "/cases", { mint: mint(0) })).status).toBe(201);
    const second = new HttpSession(api.url);
    await signIn(second, testWallet());
    expect(code((await second.call("POST", "/cases", { mint: mint(1) })).body)).toBe("quota_exhausted");
    const fresh = new HttpSession(api.url);
    await signIn(fresh, noHistory);
    expect(code((await fresh.call("POST", "/cases", { mint: mint(1) })).body)).toBe("wallet_not_eligible");
  });

  it("GET /auth/me says admin only for an admin wallet", async () => {
    const adminSession = new HttpSession(api.url);
    const signed = await signIn(adminSession, admin);
    expect((signed.body as { data: { admin?: boolean } }).data.admin).toBe(true);
    expect(((await adminSession.call("GET", "/auth/me")).body as { data: { admin?: boolean } }).data.admin).toBe(true);
    const visitor = new HttpSession(api.url);
    await signIn(visitor, testWallet());
    expect(((await visitor.call("GET", "/auth/me")).body as { data: Record<string, unknown> }).data).not.toHaveProperty("admin");
  });

  it("the admin analyzes new mints past the quota, without history and past the per-minute limit; none spends the free quota", async () => {
    const session = new HttpSession(api.url);
    expect((await signIn(session, admin)).status).toBe(200);
    for (const i of [2, 3, 4]) {
      const created = await session.call("POST", "/cases", { mint: mint(i) });
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      expect(data(created.body).queue?.free).toBe(false);
    }
    const queue = (await session.call("GET", "/queue")).body as { data: { free_used: number } };
    expect(queue.data.free_used).toBe(1);
  });

  it("the admin rebuilds without waiting; a visitor within the interval gets the build as it stands", async () => {
    const session = new HttpSession(api.url);
    await signIn(session, admin);
    await api.runtime.database.pool.query("update analysis_queue set state = 'done'");
    const before = (await api.runtime.database.pool.query<{ n: number }>("select count(*)::int as n from analysis_queue")).rows[0]?.n ?? 0;
    expect((await session.call("POST", "/cases", { mint: mint(2) }, { "cache-control": "no-cache" })).status).toBe(201);
    const after = (await api.runtime.database.pool.query<{ n: number }>("select count(*)::int as n from analysis_queue")).rows[0]?.n ?? 0;
    expect(after).toBe(before + 1);

    await api.runtime.database.pool.query("update analysis_queue set state = 'done'");
    const visitor = new HttpSession(api.url);
    await signIn(visitor, testWallet());
    await visitor.call("POST", "/cases", { mint: mint(2) }, { "cache-control": "no-cache" });
    const last = (await api.runtime.database.pool.query<{ n: number }>("select count(*)::int as n from analysis_queue")).rows[0]?.n ?? 0;
    expect(last).toBe(after);
  });

  it("a visitor past the per-minute limit for new cases gets 429; the admin did not", async () => {
    const visitor = new HttpSession(api.url);
    await signIn(visitor, testWallet());
    const statuses: number[] = [];
    for (const i of [5, 6]) statuses.push((await visitor.call("POST", "/cases", { mint: mint(i) })).status);
    expect(statuses).toContain(429);
  });
});

describe("behind a tunnel whose URL changes", () => {
  let db: TestDatabase;
  let api: TestApi;
  beforeAll(async () => {
    db = await createTestDatabase();
    api = await startTestApi({ databaseUrl: db.url, workers: false, env: { AUTH_DOMAIN: "auto", CORS_ORIGINS: "https://threadline.example" } });
  }, 30_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("accepts a write from the same origin it was sent to, and still refuses another site", async () => {
    const session = new HttpSession(api.url);
    const host = new URL(api.url).host;
    const same = await session.call("POST", "/cases/0142/notes", { text: "from the page itself" }, { origin: `http://${host}` });
    expect(same.status).toBe(201);
    const other = await session.call("POST", "/cases/0142/notes", { text: "from another site" }, { origin: "https://evil.example" });
    expect(other.status).toBe(403);
  });

  it("names the host the page was opened on in the sign-in message", async () => {
    const session = new HttpSession(api.url);
    const host = new URL(api.url).host;
    const challenge = await session.call("POST", "/auth/nonce", { wallet: testWallet().address });
    const message = (challenge.body as { data: { message: string } }).data.message;
    expect(message.startsWith(`${host} wants you to sign in`)).toBe(true);
    expect(message).toContain(`URI: http://${host}`);
  });

  it("refuses an ADMIN_WALLETS entry that is not an address", () => {
    expect(() => loadConfig({ ADMIN_WALLETS: "not-a-wallet" })).toThrow(/ADMIN_WALLETS/);
    expect([...loadConfig({ ADMIN_WALLETS: ` ${testWallet().address} , ` }).adminWallets]).toHaveLength(1);
  });
});
