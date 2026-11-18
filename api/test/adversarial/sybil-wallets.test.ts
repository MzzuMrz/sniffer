import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FixedWalletHistory } from "../../src/auth/wallet-history.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";
import { withMintCheck } from "../../src/testing/replay.js";
import { signIn, testWallet } from "../../src/testing/wallet.js";

/*
 * Many wallets in one hand (ADR 0035): an attacker makes twenty wallets, gives each one transaction,
 * and asks for a free analysis with each, from one address and then from addresses of its IPv6 /64.
 * With the shipped defaults (FREE_PER_IP 3) it takes three of the free week's places, and the wallets
 * it made after the week began take none. Another visitor still gets one.
 */

const ATTACKER_V4 = "198.51.100.66";
const ATTACKER_V6 = (i: number) => `2001:db8:66:1::${(i + 1).toString(16)}`;
const VISITOR = "192.0.2.10";

describe("one hand, many wallets", () => {
  let db: TestDatabase;
  let api: TestApi;
  const made = Array.from({ length: 20 }, () => testWallet());
  const preparedEarlier = made.slice(0, 10);
  const visitor = testWallet();

  beforeAll(async () => {
    db = await createTestDatabase();
    const history = new FixedWalletHistory(
      new Map<string, boolean | Date | null>([
        /* Half were funded the day before launch, half after it. */
        ...preparedEarlier.map(w => [w.address, new Date("2026-11-30T12:00:00Z")] as const),
        ...made.slice(10).map(w => [w.address, new Date("2026-12-01T00:05:00Z")] as const),
        [visitor.address, true],
      ]),
    );
    api = await startTestApi({
      databaseUrl: db.url,
      walletHistory: history,
      fetch: withMintCheck(async () => new Response("{}", { status: 404 })),
      workers: false,
      /* The shipped cap, not the harness's (which turns it off for the other tests). */
      env: {
        DATA_MODE: "live",
        HELIUS_API_KEY: "fake-helius-key-0123456789abcdef",
        TRUST_PROXY_HOPS: "1",
        FREE_PER_IP: "3",
        FREE_WALLET_FIRST_TX_BEFORE: "2026-12-01T00:00:00Z",
      },
    });
  }, 60_000);

  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  const tryWith = async (ip: string, wallet = testWallet()) => {
    const session = new HttpSession(api.url, { "x-forwarded-for": ip });
    await signIn(session, wallet);
    return (await session.call("POST", "/cases", { mint: testWallet().address })).status;
  };

  it("takes at most FREE_PER_IP places per connection, and none with wallets made after the week began", async () => {
    const fromV4 = [];
    for (const wallet of made) fromV4.push(await tryWith(ATTACKER_V4, wallet));
    expect(fromV4.filter(status => status === 201)).toHaveLength(3);
    /* Its other connection, an IPv6 /64, rotating the address for every wallet. */
    const fromV6 = [];
    for (const [i, wallet] of made.entries()) fromV6.push(await tryWith(ATTACKER_V6(i), wallet));
    expect(fromV6.filter(status => status === 201)).toHaveLength(3);
    /* Every place it took went to a wallet prepared before the week. */
    const { rows } = await api.runtime.database.pool.query<{ wallet: string }>(
      "select u.wallet from analysis_queue q join users u on u.id = q.user_id where q.free",
    );
    expect(rows).toHaveLength(6);
    const early = new Set(preparedEarlier.map(w => w.address));
    for (const row of rows) expect(early.has(row.wallet)).toBe(true);
    expect(await tryWith(VISITOR, visitor)).toBe(201);
  }, 60_000);
});
