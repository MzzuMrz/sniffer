import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";
import { replayFetch, withMintCheck, type Recording } from "../../src/testing/replay.js";
import { signIn, testWallet } from "../../src/testing/wallet.js";

/*
 * A flood of POST /cases (audit, Anexo B; hardening B10): one address signs in wallet after wallet
 * and asks for new mints and refreshes as fast as it can. The rate limits per IP stop most of it,
 * what gets through never spends past the global daily cap, and another user's case, asked for in
 * the middle of the flood from another address, still builds.
 *
 * Live mode on recorded answers: the attacker's mints have no recording, so its builds fail at the
 * provider, and failed calls are charged too (B10).
 */

const VICTIM_MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const recording = JSON.parse(readFileSync(new URL("../../src/live/fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
const DAILY_CAP = 6_000;
const ATTACKER = { "x-forwarded-for": "198.51.100.66" };
const VICTIM = { "x-forwarded-for": "192.0.2.10" };

/** A different base58 mint per index, none with a recording: the victim's with four middle characters replaced. */
const DIGITS = "123456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const fakeMint = (i: number): string => {
  const tag = [...String(i).padStart(4, "0")].map(d => DIGITS[Number(d) + 10] ?? "Z").join("");
  return `${VICTIM_MINT.slice(0, 20)}${tag}${VICTIM_MINT.slice(24)}`;
};

describe("a flood of POST /cases", () => {
  let db: TestDatabase;
  let api: TestApi;
  beforeAll(async () => {
    db = await createTestDatabase();
    api = await startTestApi({
      databaseUrl: db.url,
      fetch: withMintCheck(replayFetch(recording)),
      moduleTimeoutMs: 20_000,
      env: {
        DATA_MODE: "live",
        HELIUS_API_KEY: "fake-helius-key-0123456789abcdef",
        PROVIDER_TIMEOUT_MS: "300",
        PROVIDER_RETRIES: "1",
        RATE_LIMITS: "true",
        TRUST_PROXY_HOPS: "1",
        DAILY_CREDIT_CAP: String(DAILY_CAP),
        REBUILD_MIN_INTERVAL_MS: "60000",
      },
    });
  }, 60_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("stays under the daily cap, is mostly refused, and another user's case still builds", async () => {
    const statuses: number[] = [];
    const attack = async (i: number) => {
      const session = new HttpSession(api.url, ATTACKER);
      const signed = await signIn(session, testWallet()).catch(() => ({ status: 0 }));
      statuses.push(signed.status);
      for (const mint of [fakeMint(i), fakeMint(i + 100)]) statuses.push((await session.call("POST", "/cases", { mint })).status);
      statuses.push((await session.call("POST", "/cases", { mint: fakeMint(i) }, { "cache-control": "no-cache" })).status);
    };
    const flood = Promise.all(Array.from({ length: 40 }, (_, i) => attack(i)));

    const victim = new HttpSession(api.url, VICTIM);
    expect((await signIn(victim, testWallet())).status).toBe(200);
    const created = await victim.call("POST", "/cases", { mint: VICTIM_MINT });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const caseId = String((created.body as { data: { case_id: string } }).data.case_id);
    await flood;

    let overview = "";
    const until = Date.now() + 60_000;
    while (Date.now() < until && overview !== "ready" && overview !== "partial" && overview !== "failed") {
      const kase = await victim.call("GET", `/cases/${caseId}`);
      overview = String((kase.body as { data: { modules: Record<string, string> } }).data.modules["overview"]);
      if (overview !== "ready") await new Promise(r => setTimeout(r, 200));
    }
    expect(overview).toBe("ready");

    expect(statuses.filter(s => s === 429).length, "refused by the limits").toBeGreaterThan(statuses.length / 2);
    const day = new Date().toISOString().slice(0, 10);
    const ledger = Number((await api.runtime.fastRedis.get(`${api.runtime.config.queuePrefix}:budget:day:${day}`)) ?? "0");
    const metered = (await api.runtime.database.pool.query<{ n: number }>("select coalesce(sum(credits), 0)::int as n from provider_calls")).rows[0]?.n ?? 0;
    expect(ledger).toBeLessThanOrEqual(DAILY_CAP);
    expect(metered).toBeLessThanOrEqual(DAILY_CAP);
    expect(metered).toBeGreaterThan(0);
  }, 120_000);
});

describe("a flood that the limits let through", () => {
  const CAP = 20;
  let db: TestDatabase;
  let api: TestApi;
  beforeAll(async () => {
    db = await createTestDatabase();
    api = await startTestApi({
      databaseUrl: db.url,
      fetch: withMintCheck(replayFetch(recording)),
      moduleTimeoutMs: 20_000,
      /* Limits off: many addresses, or a botnet. Only the daily cap stands between it and the bill. */
      env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", PROVIDER_TIMEOUT_MS: "300", PROVIDER_RETRIES: "1", DAILY_CREDIT_CAP: String(CAP) },
    });
  }, 60_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("never spends past the global daily cap, failed calls included; past it, calls are refused, not sent", async () => {
    await Promise.all(
      Array.from({ length: 15 }, async (_, i) => {
        const session = new HttpSession(api.url);
        await signIn(session, testWallet());
        await session.call("POST", "/cases", { mint: fakeMint(500 + i) });
      }),
    );
    /* Until every queued build has run (concurrency 5). */
    const until = Date.now() + 90_000;
    while (Date.now() < until) {
      const queue = (await new HttpSession(api.url).call("GET", "/queue")).body as { data: { waiting: number; building: number } };
      if (queue.data.waiting === 0 && queue.data.building === 0) break;
      await new Promise(r => setTimeout(r, 300));
    }
    const day = new Date().toISOString().slice(0, 10);
    const ledger = Number((await api.runtime.fastRedis.get(`${api.runtime.config.queuePrefix}:budget:day:${day}`)) ?? "0");
    const calls = await api.runtime.database.pool.query<{ credits: number; refused: number }>(
      "select coalesce(sum(credits), 0)::int as credits, count(*) filter (where outcome = 'budget')::int as refused from provider_calls",
    );
    const { credits = 0, refused = 0 } = calls.rows[0] ?? {};
    expect(ledger).toBeLessThanOrEqual(CAP);
    expect(credits).toBeLessThanOrEqual(CAP);
    expect(refused, "the cap was reached and refused calls").toBeGreaterThan(0);
  }, 150_000);
});
