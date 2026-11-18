import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { meDataSchema, queueSummarySchema } from "../contract/index.js";
import { FixedWalletHistory, type WalletHistory, type WalletStart } from "../auth/wallet-history.js";
import { connectionOf } from "../queue/ip-key.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { withMintCheck } from "../testing/replay.js";
import { signIn, testWallet, type TestWallet } from "../testing/wallet.js";

/*
 * The free week against many wallets in one hand (ADR 0035): a free analysis needs a wallet in use
 * before the free week (FREE_WALLET_FIRST_TX_BEFORE), and one connection takes at most FREE_PER_IP
 * free analyses (an IPv6 /64 is one connection). The IP is never stored, only its HMAC.
 */

type Setup = { api: TestApi; db: TestDatabase };
let current: Setup | undefined;

const WEEK_STARTS = "2026-12-01T00:00:00Z";

async function setup(history: WalletHistory, env: Record<string, string> = {}): Promise<Setup> {
  const db = await createTestDatabase();
  const api = await startTestApi({
    databaseUrl: db.url,
    walletHistory: history,
    /* No chain: every mint exists (the B12 check); any other read is a 404. No builds run. */
    fetch: withMintCheck(async () => new Response("{}", { status: 404 })),
    workers: false,
    /* One proxy in front, so each test client can say its IP with X-Forwarded-For. */
    env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", TRUST_PROXY_HOPS: "1", ...env },
  });
  current = { api, db };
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
const freeUsed = async (s: Setup) =>
  parseOrFail(queueSummarySchema, parseOrFail(envelope, (await new HttpSession(s.api.url).call("GET", "/queue")).body, "q").data, "queue").free_used;

/** A wallet signed in from `ip`; its session keeps saying that IP. */
async function from(s: Setup, ip: string, wallet: TestWallet = testWallet()): Promise<{ session: HttpSession; verified: unknown }> {
  const session = new HttpSession(s.api.url, { "x-forwarded-for": ip });
  const answer = await signIn(session, wallet);
  expect(answer.status).toBe(200);
  return { session, verified: answer.body };
}

const ask = async (session: HttpSession, mint = testWallet().address) => session.call("POST", "/cases", { mint });

/** Counts the history reads, to see that a wallet's start is read once. */
class CountingHistory implements WalletHistory {
  reads = 0;
  constructor(private readonly inner: WalletHistory) {}
  start(wallet: string): Promise<WalletStart | null> {
    this.reads += 1;
    return this.inner.start(wallet);
  }
}

describe("one connection, as the free week counts it", () => {
  it("is the IPv4 address, or the IPv6 /64 however it is written", () => {
    expect(connectionOf("198.51.100.7")).toBe("198.51.100.7");
    expect(connectionOf("::ffff:198.51.100.7")).toBe("198.51.100.7");
    const one = connectionOf("2001:db8:1:2::1");
    expect(one).toBe("2001:db8:1:2::/64");
    expect(connectionOf("2001:0db8:0001:0002:ffff:0:0:9")).toBe(one);
    expect(connectionOf("2001:DB8:1:2:a:b:c:d")).toBe(one);
    expect(connectionOf("2001:db8:1:3::1")).not.toBe(one);
    expect(connectionOf("::1")).toBe("0:0:0:0::/64");
    expect(connectionOf("not an ip")).toBeNull();
  });
});

describe("a wallet in use before the free week (FREE_WALLET_FIRST_TX_BEFORE)", () => {
  it("one from before takes its free analysis; one made since is refused, told why, and spends nothing", async () => {
    const [seasoned, fresh, onTheDot] = [testWallet(), testWallet(), testWallet()];
    const history = new FixedWalletHistory(
      new Map<string, boolean | Date | null>([
        [seasoned.address, new Date("2026-11-30T23:59:59Z")],
        [fresh.address, new Date("2026-12-02T10:00:00Z")],
        [onTheDot.address, new Date(WEEK_STARTS)],
      ]),
    );
    const s = await setup(history, { FREE_WALLET_FIRST_TX_BEFORE: WEEK_STARTS });
    expect((await ask((await from(s, "192.0.2.1", seasoned)).session)).status).toBe(201);
    for (const wallet of [fresh, onTheDot]) {
      const { session, verified } = await from(s, "192.0.2.2", wallet);
      /* Said on sign-in, so the page does not promise what POST /cases refuses (C28). */
      expect(me(verified).eligible).toBe(false);
      const answer = await ask(session);
      expect(answer.status).toBe(403);
      expect(errorOf(answer.body)?.code).toBe("wallet_not_eligible");
      expect(errorOf(answer.body)?.message).toContain("2026-12-01");
    }
    expect(await freeUsed(s)).toBe(1);
  });

  it("is read once per wallet: its first transaction never changes", async () => {
    const wallet = testWallet();
    const history = new CountingHistory(new FixedWalletHistory(new Map([[wallet.address, new Date("2026-12-05T00:00:00Z")]])));
    const s = await setup(history, { FREE_WALLET_FIRST_TX_BEFORE: WEEK_STARTS });
    const { session } = await from(s, "192.0.2.3", wallet);
    const reads = history.reads;
    expect(reads).toBeGreaterThan(0);
    await ask(session);
    await ask(session);
    await session.call("GET", "/auth/me");
    expect(history.reads).toBe(reads);
  });

  it("without the setting, any earlier transaction is enough (ADR 0023 as it was)", async () => {
    const wallet = testWallet();
    const s = await setup(new FixedWalletHistory(new Map([[wallet.address, new Date("2026-12-02T10:00:00Z")]])));
    expect((await ask((await from(s, "192.0.2.4", wallet)).session)).status).toBe(201);
  });

  it("a first transaction the chain gives no time for is not let in on a guess", async () => {
    const wallet = testWallet();
    const undated: WalletHistory = { start: () => Promise.resolve({ kind: "since", at: null }) };
    const s = await setup(undated, { FREE_WALLET_FIRST_TX_BEFORE: WEEK_STARTS });
    const answer = await ask((await from(s, "192.0.2.5", wallet)).session);
    expect(answer.status).toBe(503);
    expect(errorOf(answer.body)?.code).toBe("history_unavailable");
  });
});

describe("free analyses per connection (FREE_PER_IP)", () => {
  it("one IP takes at most its share; the next wallet from it is refused with a word about VPNs, and keeps its own free analysis", async () => {
    const s = await setup(new FixedWalletHistory(new Map(), true), { FREE_PER_IP: "3" });
    for (let i = 0; i < 3; i++) expect((await ask((await from(s, "198.51.100.7")).session)).status).toBe(201);
    const fourth = testWallet();
    const refused = await ask((await from(s, "198.51.100.7", fourth)).session);
    expect(refused.status).toBe(403);
    expect(errorOf(refused.body)?.code).toBe("free_analysis_used");
    expect(errorOf(refused.body)?.message).toContain("VPN");
    expect(errorOf(refused.body)?.message).not.toMatch(/network/i);
    expect(await freeUsed(s)).toBe(3);
    /* The wallet spent nothing: from another connection it takes its analysis. */
    expect((await ask((await from(s, "192.0.2.10", fourth)).session)).status).toBe(201);
    expect(await freeUsed(s)).toBe(4);
  });

  it("a token already analyzed still opens from a connection past its share: no quota is spent there", async () => {
    const s = await setup(new FixedWalletHistory(new Map(), true), { FREE_PER_IP: "1" });
    const mint = testWallet().address;
    const caseOf = (body: unknown) => z.object({ case_id: z.string() }).loose().parse(parseOrFail(envelope, body, "envelope").data).case_id;
    const first = await ask((await from(s, "198.51.100.8")).session, mint);
    expect(first.status).toBe(201);
    const again = await ask((await from(s, "198.51.100.8")).session, mint);
    expect(errorOf(again.body)).toBeNull();
    expect(caseOf(again.body)).toBe(caseOf(first.body));
    expect(await freeUsed(s)).toBe(1);
  });

  it("an IPv6 /64 is one connection: rotating addresses inside it does not reset the count", async () => {
    const s = await setup(new FixedWalletHistory(new Map(), true), { FREE_PER_IP: "1" });
    expect((await ask((await from(s, "2001:db8:1:2::1")).session)).status).toBe(201);
    const rotated = await ask((await from(s, "2001:db8:1:2:ffff::9")).session);
    expect(errorOf(rotated.body)?.code).toBe("free_analysis_used");
    expect((await ask((await from(s, "2001:db8:1:3::1")).session)).status).toBe(201);
  });

  it("the IP is never stored: the queue keeps an HMAC, the same for the same connection", async () => {
    const s = await setup(new FixedWalletHistory(new Map(), true), { FREE_PER_IP: "3" });
    await ask((await from(s, "198.51.100.9")).session);
    await ask((await from(s, "198.51.100.9")).session);
    const { rows } = await s.api.runtime.database.pool.query<{ ip_key: string | null }>("select ip_key from analysis_queue where free");
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.ip_key).toMatch(/^[0-9a-f]{32}$/);
      expect(row.ip_key).not.toContain("198.51");
    }
    expect(rows[0]?.ip_key).toBe(rows[1]?.ip_key);
  });

  it("an admin wallet is not counted against its connection", async () => {
    const admin = testWallet();
    const s = await setup(new FixedWalletHistory(new Map(), true), { FREE_PER_IP: "1", ADMIN_WALLETS: admin.address });
    expect((await ask((await from(s, "198.51.100.11")).session)).status).toBe(201);
    expect((await ask((await from(s, "198.51.100.11", admin)).session)).status).toBe(201);
    expect((await ask((await from(s, "198.51.100.11", admin)).session)).status).toBe(201);
  });

  it("FREE_PER_IP=0 turns the cap off", async () => {
    const s = await setup(new FixedWalletHistory(new Map(), true), { FREE_PER_IP: "0" });
    for (let i = 0; i < 5; i++) expect((await ask((await from(s, "198.51.100.12")).session)).status).toBe(201);
  });
});
