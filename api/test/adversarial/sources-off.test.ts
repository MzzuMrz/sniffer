import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.js";
import { createTestDatabase, HttpSession, startTestApi, waitUntilBuilt, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";
import { replayFetch, withMintCheck, type Recording } from "../../src/testing/replay.js";
import { signIn, testWallet } from "../../src/testing/wallet.js";

/*
 * Sources whose terms do not yet allow this use in writing (audit, Anexo C; hardening B15): in live
 * mode GoPlus, Jupiter's holder count and the Wayback Machine are off unless their flag is on. Off,
 * nothing is sent to them, and each module says what it did not read, as an open gap. X needs its
 * approval on file, named in config. CoinGecko (ADR 0037) is off unless COINGECKO_ENABLED, and on it needs
 * its key.
 */

const MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const recording = JSON.parse(readFileSync(new URL("../../src/live/fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
const OFF_HOSTS = ["gopluslabs.io", "jup.ag", "web.archive.org", "coingecko.com"];

describe("third-party sources off by default", () => {
  let db: TestDatabase;
  let api: TestApi;
  const asked: string[] = [];
  let caseId = "";
  let session: HttpSession;
  beforeAll(async () => {
    db = await createTestDatabase();
    const replay = withMintCheck(replayFetch(recording));
    const spy: typeof fetch = async (input, init) => {
      asked.push(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      return replay(input, init);
    };
    api = await startTestApi({ databaseUrl: db.url, fetch: spy, moduleTimeoutMs: 20_000, env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", PROVIDER_TIMEOUT_MS: "300", PROVIDER_RETRIES: "1" } });
    session = new HttpSession(api.url);
    await signIn(session, testWallet());
    caseId = String(((await session.call("POST", "/cases", { mint: MINT })).body as { data: { case_id: string } }).data.case_id);
    await waitUntilBuilt(session, caseId, 30_000);
  }, 60_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("are off in the default configuration", () => {
    expect(loadConfig({}).live.sources).toEqual({ goplus: false, jupiterHolders: false, socialArchive: false });
    expect(loadConfig({}).live.coingecko).toBeNull();
    /* A key alone does not turn it on. */
    expect(loadConfig({ COINGECKO_API_KEY: "fake-coingecko-key" }).live.coingecko).toBeNull();
  });

  it("send nothing to GoPlus, Jupiter, the Wayback Machine or CoinGecko", () => {
    expect(asked.length).toBeGreaterThan(0);
    for (const host of OFF_HOSTS) expect(asked.filter(url => url.includes(host)), host).toEqual([]);
  });

  it("say in each module what was not read, as an open gap", async () => {
    const text = async (module: string) => JSON.stringify((await session.call("GET", `/cases/${caseId}/modules/${module}`)).body);
    expect(await text("security")).toContain("GoPlus was not asked: it is off in this deployment until its terms allow this use.");
    expect(await text("overview")).toContain("The holder count was not read: Jupiter is off in this deployment until its terms allow this use.");
    expect(await text("social")).toContain("the Wayback Machine is off in this deployment until its terms allow this use");
  });

  it("CoinGecko: on without its key does not start", () => {
    expect(() => loadConfig({ COINGECKO_ENABLED: "true" })).toThrow(/COINGECKO_API_KEY/);
    expect(loadConfig({ COINGECKO_ENABLED: "true", COINGECKO_API_KEY: "fake-coingecko-key" }).live.coingecko).toMatchObject({ apiKey: "fake-coingecko-key" });
  });

  it("CoinGecko off: the market history the deployer module would show is an open gap, never a made-up figure", async () => {
    const text = JSON.stringify((await session.call("GET", `/cases/${caseId}/modules/deployer`)).body);
    expect(text).not.toContain("data provided by CoinGecko");
    expect(text).not.toContain("Powered by CoinGecko");
    expect(text).not.toMatch(/"active":/);
  });

  it("X: approved without the reference to its written approval does not start", () => {
    expect(() => loadConfig({ X_API_APPROVED: "true" })).toThrow(/X_API_APPROVAL_REF/);
    expect(loadConfig({ X_API_APPROVED: "true", X_API_APPROVAL_REF: "legal/x-api-approval-2026-11.pdf" }).live.xApiApprovalRef).toBe("legal/x-api-approval-2026-11.pdf");
  });
});
