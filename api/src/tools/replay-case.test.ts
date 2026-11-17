import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { createTestDatabase, HttpSession, startTestApi, waitUntilBuilt, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { replayFetch, withMintCheck, type Recording } from "../testing/replay.js";
import { signIn, testWallet } from "../testing/wallet.js";
import { parseArgs, replayCase, replayCases } from "./replay-case.js";

/*
 * Offline replay (stage 3.0 of the plan of 2026-11-17): a live case built once from recorded mainnet
 * answers (live/fixtures/9XUC-spl-curve.json) is built again from the answers stored in Postgres alone,
 * with a network that refuses everything. Same payloads, nothing sent, nothing charged.
 */

const MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const recording = JSON.parse(readFileSync(new URL("../live/fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
/* The sources as the build was configured: a source off now would not be read on replay. */
const SOURCES = { GOPLUS_ENABLED: "true", JUPITER_HOLDERS_ENABLED: "true", SOCIAL_ARCHIVE_ENABLED: "true" };
const REDIS_URL = process.env["REDIS_URL"] ?? "redis://127.0.0.1:63799";

const envelope = z.object({ ok: z.boolean(), data: z.unknown() }).loose();

let db: TestDatabase;
let api: TestApi;
let caseId: string;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({
    databaseUrl: db.url,
    fetch: withMintCheck(replayFetch(recording)),
    moduleTimeoutMs: 20_000,
    env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", PROVIDER_TIMEOUT_MS: "300", PROVIDER_RETRIES: "1", ...SOURCES },
  });
  const session = new HttpSession(api.url);
  if ((await signIn(session, testWallet())).status !== 200) throw new Error("sign-in failed");
  const created = await session.call("POST", "/cases", { mint: MINT });
  if (created.status !== 201) throw new Error(`the case was not created: ${JSON.stringify(created.body)}`);
  caseId = String((parseOrFail(envelope, created.body, "created").data as { case_id: string }).case_id);
  await waitUntilBuilt(session, caseId, 20_000);
}, 60_000);

afterAll(async () => {
  await api?.close();
  await db?.drop();
});

describe("offline replay of a live case", () => {
  it("rebuilds the same holders, overview and security from stored answers alone: nothing sent, nothing charged", async () => {
    const original = await api.runtime.builds.cachedBuild(caseId);
    if (original === undefined) throw new Error("the case has a build");

    /* The network refuses everything: any request that reached it would fail the test here. */
    const reached: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (input => {
      reached.push(String(input instanceof Request ? input.url : input).replace(/api-key=[^&]+/, "api-key=…"));
      return Promise.reject(new Error("the network was used"));
    }) as typeof fetch;
    let result;
    try {
      result = await replayCase({ databaseUrl: db.url, redisUrl: REDIS_URL, caseId, env: SOURCES });
    } finally {
      globalThis.fetch = realFetch;
    }

    expect(reached).toEqual([]);
    expect(result.paid).toBe(0);
    /* Only what failed when the case was built is missing (a failure is never stored): here, the archive's list of captures. */
    const failed = await api.runtime.database.pool.query<{ call: string }>(
      "select distinct provider || ' ' || endpoint as call from provider_calls where build_id = $1 and outcome <> 'ok' and not cached",
      [original.id],
    );
    const failedBefore = new Set(failed.rows.map(r => r.call));
    expect(failedBefore.size).toBeGreaterThan(0);
    for (const call of result.missed) expect(failedBefore, call).toContain(call);
    expect(result.served).toBeGreaterThan(5);
    expect(result.buildId).not.toBe(original.id);
    /* The replay is the case's current build now, saved like any other. */
    expect((await api.runtime.builds.cachedBuild(caseId))?.id).toBe(result.buildId);

    const before = await api.runtime.builds.status(original.id);
    expect(result.modules).toEqual(before.modules);
    for (const module of ["holders", "overview", "security"] as const) {
      const a = await api.runtime.builds.result(original.id, module);
      const b = await api.runtime.builds.result(result.buildId, module);
      expect(b?.payload, module).toEqual(a?.payload);
      expect(b?.sources, module).toEqual(a?.sources);
      /* Read when the stored answers were read, not when the replay ran. */
      expect(b?.readAt.toISOString(), module).toBe(a?.readAt.toISOString());
    }
  }, 60_000);

  it("a query never asked before is a gap, not a network call", async () => {
    /* Social history off on replay: its answers are not used, and the overview still comes back. */
    const [result] = await replayCases({ databaseUrl: db.url, redisUrl: REDIS_URL, caseIds: "all", env: { ...SOURCES, SOCIAL_ARCHIVE_ENABLED: "false" } });
    expect(result?.caseId).toBe(caseId);
    expect(result?.paid).toBe(0);
    expect(result?.modules["overview"]).not.toBe("failed");
  }, 60_000);

  it("the command line says which cases, and refuses to guess", () => {
    expect(parseArgs(["--case", "abc", "--case", "def", "--db", "postgres://x/y"])).toEqual({ databaseUrl: "postgres://x/y", caseIds: ["abc", "def"] });
    expect(parseArgs(["--all"])).toEqual({ databaseUrl: undefined, caseIds: "all" });
    expect(() => parseArgs([])).toThrow(/--case <id>/);
    expect(() => parseArgs(["--all", "--case", "abc"])).toThrow(/--case <id>/);
    expect(() => parseArgs(["--case"])).toThrow(/needs a value/);
    expect(() => parseArgs(["--nope"])).toThrow(/unknown argument/);
  });
});
