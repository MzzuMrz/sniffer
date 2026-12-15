import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { meDataSchema, queueSummarySchema } from "../contract/index.js";
import { FixedWalletHistory } from "../auth/wallet-history.js";
import { dayKey } from "../providers/budget.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { withMintCheck } from "../testing/replay.js";
import { signIn, testWallet, type TestWallet } from "../testing/wallet.js";

/*
 * What the page is told before it asks for an analysis, in live mode (contract-changes.md C28, C29):
 * whether a wallet may take a free analysis is said when it signs in, not after it pastes a token;
 * and when today's credit cap cannot pay one more build, POST /cases says so with the hour it
 * resets, before it spends a free place, a mint check or a history check.
 */

type Setup = { api: TestApi; db: TestDatabase; calls: string[] };
let current: Setup | undefined;

async function setup(history: FixedWalletHistory, env: Record<string, string> = {}): Promise<Setup> {
  const db = await createTestDatabase();
  const calls: string[] = [];
  /* No chain: every mint exists (the B12 check); any other read is a 404. Every request is counted. */
  const inner = withMintCheck(async () => new Response("{}", { status: 404 }));
  const fetch: typeof globalThis.fetch = async (input, init) => {
    calls.push(String(input));
    return inner(input, init);
  };
  const api = await startTestApi({
    databaseUrl: db.url,
    walletHistory: history,
    fetch,
    workers: false,
    env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", ...env },
  });
  current = { api, db, calls };
  return current;
}

afterEach(async () => {
  await current?.api.close();
  await current?.db.drop();
  current = undefined;
});

const envelope = z.object({ ok: z.boolean(), data: z.unknown(), error: z.object({ code: z.string(), message: z.string() }).nullable() }).loose();
const me = (body: unknown) => parseOrFail(meDataSchema, parseOrFail(envelope, body, "envelope").data, "me");
const errorOf = (body: unknown) => parseOrFail(envelope, body, "envelope").error;
const queueOf = async (s: Setup) => parseOrFail(queueSummarySchema, parseOrFail(envelope, (await new HttpSession(s.api.url).call("GET", "/queue")).body, "q").data, "queue");

async function signedIn(s: Setup, wallet: TestWallet): Promise<{ session: HttpSession; verified: unknown }> {
  const session = new HttpSession(s.api.url);
  const answer = await signIn(session, wallet);
  expect(answer.status).toBe(200);
  return { session, verified: answer.body };
}

describe("whether a wallet may take a free analysis (C28)", () => {
  it("is said on sign-in and by /auth/me: true with history, false without, null when it cannot be read", async () => {
    const [seasoned, fresh, unknown] = [testWallet(), testWallet(), testWallet()];
    const s = await setup(new FixedWalletHistory(new Map([[seasoned.address, true], [fresh.address, false], [unknown.address, null]])));
    for (const [wallet, eligible] of [[seasoned, true], [fresh, false], [unknown, null]] as const) {
      const { session, verified } = await signedIn(s, wallet);
      expect(me(verified).eligible, wallet.address).toBe(eligible);
      expect(me((await session.call("GET", "/auth/me")).body).eligible, wallet.address).toBe(eligible);
    }
    /* Nobody signed in: nothing to say. */
    expect(me((await new HttpSession(s.api.url).call("GET", "/auth/me")).body)).toEqual({ wallet: null, free_analysis_used: false });
  });

  it("what it says on sign-in is what POST /cases does: a wallet told no is refused, and spends nothing", async () => {
    const fresh = testWallet();
    const s = await setup(new FixedWalletHistory(new Map([[fresh.address, false]])));
    const { session, verified } = await signedIn(s, fresh);
    expect(me(verified).eligible).toBe(false);
    const answer = await session.call("POST", "/cases", { mint: testWallet().address });
    expect(errorOf(answer.body)?.code).toBe("wallet_not_eligible");
    expect((await queueOf(s)).free_used).toBe(0);
  });

  it("an admin wallet is eligible without a history check", async () => {
    const admin = testWallet();
    const s = await setup(new FixedWalletHistory(new Map([[admin.address, false]])), { ADMIN_WALLETS: admin.address });
    const { verified } = await signedIn(s, admin);
    expect(me(verified)).toMatchObject({ admin: true, eligible: true });
  });

  it("demo mode does not say it: no free analysis is ever spent there", async () => {
    const db = await createTestDatabase();
    const api = await startTestApi({ databaseUrl: db.url, workers: false });
    current = { api, db, calls: [] };
    const session = new HttpSession(api.url);
    const answer = await signIn(session, testWallet());
    expect(me(answer.body)).not.toHaveProperty("eligible");
  });
});

describe("today's credit cap (C29)", () => {
  /** Spends `credits` of today's cap, as builds earlier in the day would have. */
  const spend = async (s: Setup, credits: number) => {
    const ledger = s.api.runtime.live?.ledger;
    if (ledger === undefined) throw new Error("live mode has a ledger");
    expect((await ledger.reserve(dayKey(new Date()), credits, Number.MAX_SAFE_INTEGER)).ok).toBe(true);
  };

  it("refuses a new analysis with the hour it resets, before any read and before a free place is spent", async () => {
    const s = await setup(new FixedWalletHistory(new Map(), true), { DAILY_CREDIT_CAP: "10000", CASE_BUDGET_CREDITS: "2000" });
    const { session } = await signedIn(s, testWallet());
    await spend(s, 10_000);
    s.calls.length = 0;
    const answer = await session.call("POST", "/cases", { mint: testWallet().address });
    expect(answer.status).toBe(503);
    const error = errorOf(answer.body);
    expect(error?.code).toBe("daily_limit_reached");
    expect(error?.message).toContain("00:00 UTC");
    expect(error?.message).not.toMatch(/in a minute/i);
    const retryAfter = Number(answer.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(86_400);
    /* Nothing was read for it (no mint check, no history check), and the free week is untouched. */
    expect(s.calls).toEqual([]);
    expect((await queueOf(s)).free_used).toBe(0);
  });

  it("lets a new analysis in while the day has room (each read past the cap is refused, and the module says so)", async () => {
    const s = await setup(new FixedWalletHistory(new Map(), true), { DAILY_CREDIT_CAP: "10000", CASE_BUDGET_CREDITS: "2000" });
    const { session } = await signedIn(s, testWallet());
    await spend(s, 9_000);
    const answer = await session.call("POST", "/cases", { mint: testWallet().address });
    expect(answer.status).toBe(201);
    expect((await queueOf(s)).free_used).toBe(1);
  });

  it("holds for an admin wallet too; a case already asked for still opens", async () => {
    const admin = testWallet();
    const s = await setup(new FixedWalletHistory(new Map(), true), { DAILY_CREDIT_CAP: "10000", CASE_BUDGET_CREDITS: "2000", ADMIN_WALLETS: admin.address });
    const { session } = await signedIn(s, admin);
    const mint = testWallet().address;
    expect((await session.call("POST", "/cases", { mint })).status).toBe(201);
    await spend(s, 10_000);
    expect(errorOf((await session.call("POST", "/cases", { mint: testWallet().address })).body)?.code).toBe("daily_limit_reached");
    /* The mint already asked for answers its case as it stands: no reads, no cap. */
    const anonymous = new HttpSession(s.api.url);
    expect((await anonymous.call("POST", "/cases", { mint })).status).toBe(201);
    const evaluator = await anonymous.call("POST", "/cases?evaluate=true", { mint });
    expect(evaluator.status).toBe(401);
    expect(errorOf(evaluator.body)?.code).toBe("unauthenticated");
    expect((await session.call("POST", "/cases?evaluate=true", { mint })).status).toBe(201);
  });
});

describe("a read refused by today's cap (C29)", () => {
  it("is not 'try again in a minute': a history check the cap refuses answers daily_limit_reached", async () => {
    /* Room for the mint check (1 credit), not for the history check (10): the provider refuses it for the day. */
    const s = await setup(new FixedWalletHistory(new Map(), true), { DAILY_CREDIT_CAP: "10000" });
    const { HeliusWalletHistory } = await import("../auth/wallet-history.js");
    const live = s.api.runtime.live;
    if (live === undefined) throw new Error("live mode");
    (s.api.runtime as { walletHistory: unknown }).walletHistory = new HeliusWalletHistory(live.helius);
    const wallet = testWallet();
    const { session } = await signedIn(s, wallet);
    const ledger = live.ledger;
    expect((await ledger.reserve(dayKey(new Date()), 9_995, Number.MAX_SAFE_INTEGER)).ok).toBe(true);
    const answer = await session.call("POST", "/cases", { mint: testWallet().address });
    expect(errorOf(answer.body)?.code).toBe("daily_limit_reached");
    expect(Number(answer.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await queueOf(s)).free_used).toBe(0);
    /* /auth/me does not fail on it: eligibility is simply not checked now. */
    expect(me((await session.call("GET", "/auth/me")).body).eligible).toBeNull();
  });
});

describe("reading a case again (C30)", () => {
  it("says whether the rebuild was queued, or skipped and when it can be asked again", async () => {
    const s = await setup(new FixedWalletHistory(new Map(), true), { REBUILD_MIN_INTERVAL_MS: "900000" });
    const { session } = await signedIn(s, testWallet());
    const mint = testWallet().address;
    expect((await session.call("POST", "/cases", { mint })).status).toBe(201);
    const refreshOf = (body: unknown) => (parseOrFail(envelope, body, "envelope").data as { refresh?: { state: string; next_at: string | null } }).refresh;
    /* A build under way: skipped, with no time to wait for (it is the answer). */
    expect(refreshOf((await session.call("POST", "/cases", { mint }, { "cache-control": "no-cache" })).body)).toEqual({ state: "skipped", next_at: null });
    /* The build ended within the interval: skipped until 15 minutes after it started. */
    await s.api.runtime.database.pool.query("update analysis_queue set state = 'done'");
    const skipped = refreshOf((await session.call("POST", "/cases", { mint }, { "cache-control": "no-cache" })).body);
    expect(skipped?.state).toBe("skipped");
    const wait = Date.parse(skipped?.next_at ?? "") - Date.now();
    expect(wait).toBeGreaterThan(14 * 60_000);
    expect(wait).toBeLessThanOrEqual(15 * 60_000);
    /* Past the interval: queued. A plain POST (no rebuild asked for) says nothing about it. */
    await s.api.runtime.database.pool.query("update builds set created_at = created_at - interval '16 minutes'");
    expect(refreshOf((await session.call("POST", "/cases", { mint }, { "cache-control": "no-cache" })).body)).toEqual({ state: "queued", next_at: null });
    expect(refreshOf((await session.call("POST", "/cases", { mint })).body)).toBeUndefined();
  });
});
