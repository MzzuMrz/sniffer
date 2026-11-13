import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";
import { withMintCheck } from "../../src/testing/replay.js";
import { testWallet } from "../../src/testing/wallet.js";

/*
 * Rebuilds asked for at once (ADR 0027): the checks for a build still in the queue and for the
 * minimum interval run under the admission lock, so ten requests together queue one rebuild. With a
 * charge per rebuild, a second one would be a second analysis for one payment.
 */

const MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";

describe("concurrent rebuilds of one case", () => {
  let db: TestDatabase;
  let api: TestApi;
  beforeAll(async () => {
    db = await createTestDatabase();
    api = await startTestApi({
      databaseUrl: db.url,
      workers: false,
      dispatcher: false,
      fetch: withMintCheck(async () => new Response("{}", { status: 404 })),
      env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef" },
    });
  }, 30_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("queue exactly one rebuild; the others answer the queued build", async () => {
    const { runtime } = api;
    const userId = (await runtime.auth.signIn(await runtime.users.createSession(), testWallet().address, new Date())).user.id;
    const admitted = await runtime.queue.admitFree({ mint: MINT, userId }, new Date());
    if (!admitted.ok || !("kase" in admitted)) throw new Error("the case was not admitted");
    /* The first build ends, so a rebuild is allowed (no minimum interval here). */
    await runtime.database.pool.query("update analysis_queue set state = 'done'");
    const results = await Promise.all(Array.from({ length: 10 }, () => runtime.queue.admitRefresh({ kase: admitted.kase, userId, minIntervalMs: 0 }, new Date())));
    const queued = results.filter(r => !r.skipped);
    expect(queued).toHaveLength(1);
    const buildId = queued[0] !== undefined && !queued[0].skipped ? queued[0].build.id : "";
    for (const r of results.filter(x => x.skipped)) expect(r.skipped && r.buildId).toBe(buildId);
    const waiting = await runtime.database.pool.query<{ n: number }>("select count(*)::int as n from analysis_queue where state = 'waiting'");
    expect(waiting.rows[0]?.n).toBe(1);
  });

  it("within the minimum interval, no rebuild is queued", async () => {
    const { runtime } = api;
    await runtime.database.pool.query("update analysis_queue set state = 'done'");
    const kase = await runtime.builds.findCaseByMint(MINT);
    if (kase === undefined) throw new Error("no case");
    const again = await runtime.queue.admitRefresh({ kase, userId: null, minIntervalMs: 60_000 }, new Date());
    expect(again.skipped).toBe(true);
  });
});
