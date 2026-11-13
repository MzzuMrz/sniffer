import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, HttpSession, startTestApi, waitUntilBuilt, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";
import { replayFetch, withMintCheck, type Recording } from "../../src/testing/replay.js";
import { signIn, testWallet } from "../../src/testing/wallet.js";

/*
 * Hardening B9 (audit, Anexo B 3): x-demo-fault let anyone mark a real case failed for everyone, or
 * keep it building. In live mode it does nothing, and CORS does not even allow the header.
 */

const MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const recording = JSON.parse(readFileSync(new URL("../../src/live/fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
const WEB = "https://threadline.example";
let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({
    databaseUrl: db.url,
    fetch: withMintCheck(replayFetch(recording)),
    moduleTimeoutMs: 20_000,
    corsOrigins: [WEB],
    env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", PROVIDER_TIMEOUT_MS: "300", PROVIDER_RETRIES: "1" },
  });
}, 60_000);
afterAll(async () => {
  await api?.close();
  await db?.drop();
});

describe("x-demo-fault in live mode", () => {
  it("does nothing: a case asked for with every fault builds like any other", async () => {
    const session = new HttpSession(api.url);
    expect((await signIn(session, testWallet())).status).toBe(200);
    const faults = "overview=failed,security=failed,holders=timeout,summary=failed";
    const created = await session.call("POST", "/cases", { mint: MINT }, { "x-demo-fault": faults });
    expect(created.status).toBe(201);
    const caseId = String((created.body as { data: { case_id: string } }).data.case_id);
    const modules = await waitUntilBuilt(session, caseId, 30_000);
    for (const module of ["overview", "security", "holders"]) expect(modules[module], module).toBe("ready");
    expect(Object.values(modules)).not.toContain("failed");
  });

  it("is not an allowed header for the web's origin", async () => {
    const preflight = await fetch(`${api.url}/cases`, {
      method: "OPTIONS",
      headers: { origin: WEB, "access-control-request-method": "POST", "access-control-request-headers": "content-type,x-demo-fault" },
    });
    expect(preflight.headers.get("access-control-allow-headers") ?? "").not.toMatch(/x-demo-fault/i);
  });
});
