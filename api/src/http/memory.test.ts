import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { signalsDataSchema } from "../contract/index.js";
import { addressObservations } from "../db/schema.js";
import { createTestDatabase, HttpSession, startTestApi, waitUntilBuilt, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { replayFetch, withMintCheck, type Recording } from "../testing/replay.js";
import { signIn, testWallet } from "../testing/wallet.js";
import { violations } from "../text/policy.js";

/*
 * Cross-case memory over HTTP, live mode (ADR 0032): a built case leaves its creator in the memory; an
 * earlier case that saw the same creator shows up in the next read of the case as a fact, with the
 * earlier transaction as evidence, in the summary and in the case in short.
 */

const MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const recording = JSON.parse(readFileSync(new URL("../live/fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
const envelope = z.object({ ok: z.boolean(), data: z.unknown() }).loose();
const data = (body: unknown) => parseOrFail(envelope, body, "envelope").data as Record<string, unknown>;

let db: TestDatabase;
let api: TestApi;
beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({
    databaseUrl: db.url,
    fetch: withMintCheck(replayFetch(recording)),
    moduleTimeoutMs: 20_000,
    env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", PROVIDER_TIMEOUT_MS: "300", PROVIDER_RETRIES: "1", REBUILD_MIN_INTERVAL_MS: "0" },
  });
}, 60_000);
afterAll(async () => {
  await api?.close();
  await db?.drop();
});

describe("cross-case memory", () => {
  it("a case leaves its creator; an earlier case of the same creator is cited in the next read, as a fact", async () => {
    const session = new HttpSession(api.url);
    await signIn(session, testWallet());
    const caseId = String(data((await session.call("POST", "/cases", { mint: MINT })).body)["case_id"]);
    await waitUntilBuilt(session, caseId, 20_000);

    const recorded = await api.runtime.database.db.select().from(addressObservations);
    const creator = recorded.find(o => o.caseId === caseId && o.role === "creator");
    expect(creator, "the creator is in the memory").toBeDefined();
    expect(recorded.every(o => o.caseId === caseId)).toBe(true);

    /* An earlier case, of another token, where the same address was the creator. */
    await api.runtime.database.db.insert(addressObservations).values({
      address: creator?.address ?? "",
      caseId: "earlier00001",
      role: "creator",
      mint: "So11111111111111111111111111111111111111112",
      symbol: "MOSS",
      /* Its own transaction: the creator's create of that other token (a signature of the right shape). */
      signature: [...(creator?.signature ?? "")].reverse().join(""),
      at: new Date("2026-10-01T10:00:00Z"),
      source: "helius-history",
      readAt: new Date("2026-10-01T10:05:00Z"),
    });

    /* The queue lets the first build go before a rebuild is admitted (else it answers "skipped"). */
    const until = Date.now() + 20_000;
    while (Date.now() < until) {
      const queue = data((await session.call("GET", "/queue")).body) as { waiting: number; building: number };
      if (queue.waiting === 0 && queue.building === 0) break;
      await new Promise(r => setTimeout(r, 100));
    }
    const rebuilt = data((await session.call("POST", "/cases", { mint: MINT }, { "cache-control": "no-cache" })).body) as { refresh?: { state: string } };
    expect(rebuilt.refresh?.state).toBe("queued");
    await new Promise(r => setTimeout(r, 300));
    await waitUntilBuilt(session, caseId, 20_000);
    const summary = JSON.stringify(data((await session.call("GET", `/cases/${caseId}/modules/summary`)).body));
    expect(summary).toMatch(/the creator of this token, appears in 1 earlier Threadline case: the creator of \$MOSS\./);
    const signals = parseOrFail(signalsDataSchema, data((await session.call("GET", `/cases/${caseId}/signals`)).body), "signals");
    const line = signals.items.find(i => i.title === "Wallets of this case appear in earlier cases");
    expect(line).toMatchObject({ kind: "off", level: "fact", module: "deployer" });
    expect(line?.why).toContain("Counted over the tokens Threadline has analyzed");
    for (const text of [signals.gist, line?.title ?? "", line?.why ?? ""]) expect(violations(text), text).toEqual([]);
    /* The earlier transaction opens as evidence of this case, saying where it comes from. */
    const alias = line?.ev[0] ?? "";
    const evidence = data((await session.call("GET", `/cases/${caseId}/evidence/${alias}`)).body);
    expect(String(evidence["text"])).toContain("in an earlier Threadline case, $MOSS");
  }, 90_000);
});
