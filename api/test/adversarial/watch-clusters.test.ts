import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";
import { replayFetch, withMintCheck, type Recording } from "../../src/testing/replay.js";
import { testWallet } from "../../src/testing/wallet.js";

/*
 * The cluster watch (hardening-2): reading a token's groups is the core of an analysis, so in live
 * mode the rule is accepted only on a mint that already has a case, and its reads spend from the
 * same global daily cap as everything else.
 */

const WITH_CASE = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const WITHOUT_CASE = "9XUCwCAVQVrZvSH2pRZQBBBBU9kKJSgNv4XHBePEpump";
const recording = JSON.parse(readFileSync(new URL("../../src/live/fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
const CAP = 5_000;
const cluster = (target: string) => ({ kind: "token", target, rule_id: "token.cluster_change_over", params: { min_pct: 0.5 } });
const code = (body: unknown): unknown => (body as { error?: { code?: unknown } } | undefined)?.error?.code;

describe("cluster watches in live mode", () => {
  let db: TestDatabase;
  let api: TestApi;
  const day = () => `${api.runtime.config.queuePrefix}:budget:day:${new Date().toISOString().slice(0, 10)}`;
  const credits = async () => (await api.runtime.database.pool.query<{ n: number }>("select coalesce(sum(credits), 0)::int as n from provider_calls")).rows[0]?.n ?? 0;
  beforeAll(async () => {
    db = await createTestDatabase();
    api = await startTestApi({
      databaseUrl: db.url,
      workers: false,
      dispatcher: false,
      fetch: withMintCheck(replayFetch(recording)),
      env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", DAILY_CREDIT_CAP: String(CAP), PROVIDER_RETRIES: "0", PROVIDER_TIMEOUT_MS: "300" },
    });
    const userId = (await api.runtime.auth.signIn(await api.runtime.users.createSession(), testWallet().address, new Date())).user.id;
    const admitted = await api.runtime.queue.admitFree({ mint: WITH_CASE, userId }, new Date());
    if (!admitted.ok) throw new Error("the case was not admitted");
  }, 30_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("refuses a cluster watch on a mint without a case with case_required, and spends nothing", async () => {
    await api.runtime.live?.meter.flush();
    const before = { credits: await credits(), ledger: Number((await api.runtime.fastRedis.get(day())) ?? "0") };
    const session = new HttpSession(api.url);
    const refused = await session.call("POST", "/watches", cluster(WITHOUT_CASE));
    expect(refused.status).toBe(409);
    expect(code(refused.body)).toBe("case_required");
    expect(((await session.call("GET", "/watches")).body as { data: { target: string }[] }).data.map(w => w.target)).not.toContain(WITHOUT_CASE);
    await api.runtime.live?.meter.flush();
    expect(await credits()).toBe(before.credits);
    expect(Number((await api.runtime.fastRedis.get(day())) ?? "0")).toBe(before.ledger);
  });

  it("accepts it on a mint with a case", async () => {
    expect((await new HttpSession(api.url).call("POST", "/watches", cluster(WITH_CASE))).status).toBe(201);
  });

  it("its reads spend from the global daily cap: with the cap spent, nothing is sent", async () => {
    const source = api.runtime.live?.source;
    if (source === undefined) throw new Error("no live source");
    await api.runtime.fastRedis.set(day(), String(CAP));
    const read = await source.readGroups(WITH_CASE);
    expect(read).toBeNull();
    await api.runtime.live?.meter.flush();
    const outcomes = await api.runtime.database.pool.query<{ outcome: string }>("select outcome from provider_calls where case_id = $1", [`watch:${WITH_CASE}`]);
    expect(outcomes.rows.length).toBeGreaterThan(0);
    expect(outcomes.rows.every(r => r.outcome === "budget")).toBe(true);
    expect(Number(await api.runtime.fastRedis.get(day()))).toBe(CAP);
  });
});
