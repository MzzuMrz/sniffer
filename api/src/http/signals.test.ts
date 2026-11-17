import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { signalsDataSchema } from "../contract/index.js";
import { createTestDatabase, HttpSession, startTestApi, waitUntilBuilt, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { replayFetch, withMintCheck, type Recording } from "../testing/replay.js";
import { signIn, testWallet } from "../testing/wallet.js";
import { violations } from "../text/policy.js";

/* GET /cases/{id}/signals (C26) over HTTP: the demo case and a live one, complete or on its way. */

const envelope = z.object({ ok: z.boolean(), data: z.unknown(), error: z.object({ code: z.string() }).nullable() }).loose();
const signalsOf = (body: unknown) => parseOrFail(signalsDataSchema, parseOrFail(envelope, body, "envelope").data, "signals");

describe("signals of the demo case", () => {
  let db: TestDatabase;
  let api: TestApi;
  beforeAll(async () => {
    db = await createTestDatabase();
    api = await startTestApi({ databaseUrl: db.url, timeScale: 10 });
  }, 60_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("answers the case in short once built, worded within the policy, with the evidence the case cites", async () => {
    const session = new HttpSession(api.url);
    await session.call("POST", "/cases", { mint: "So11111111111111111111111111111111111111112" });
    await waitUntilBuilt(session, "0142");
    const signals = signalsOf((await session.call("GET", "/cases/0142/signals")).body);
    expect(signals.complete).toBe(true);
    expect(signals.items[0]).toMatchObject({ kind: "off", title: "One wallet funded the creator and early buyers", level: "fact", module: "holders" });
    for (const text of [signals.gist, ...signals.items.map(i => i.title)]) expect(violations(text), text).toEqual([]);
    /* Every alias it cites opens as evidence of the case. */
    for (const alias of new Set(signals.items.flatMap(i => i.ev))) expect((await session.call("GET", `/cases/0142/evidence/${alias}`)).status, alias).toBe(200);
  });

  it("an unknown case is not_found", async () => {
    const answer = await new HttpSession(api.url).call("GET", "/cases/nope/signals");
    expect(answer.status).toBe(404);
    expect(parseOrFail(envelope, answer.body, "envelope").error?.code).toBe("not_found");
  });
});

describe("signals of a live case", () => {
  const recording = JSON.parse(readFileSync(new URL("../live/fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
  let db: TestDatabase;
  let api: TestApi;
  beforeAll(async () => {
    db = await createTestDatabase();
    api = await startTestApi({
      databaseUrl: db.url,
      fetch: withMintCheck(replayFetch(recording)),
      moduleTimeoutMs: 20_000,
      env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef", PROVIDER_TIMEOUT_MS: "300", PROVIDER_RETRIES: "1", SOCIAL_ARCHIVE_ENABLED: "true" },
    });
  }, 60_000);
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it("are the token's own: nothing of GRAIN; still on its curve, it says there is no pool yet", async () => {
    const session = new HttpSession(api.url);
    await signIn(session, testWallet());
    const created = parseOrFail(envelope, (await session.call("POST", "/cases", { mint: "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump" })).body, "created").data as { case_id: string };
    await waitUntilBuilt(session, created.case_id, 20_000);
    const signals = signalsOf((await session.call("GET", `/cases/${created.case_id}/signals`)).body);
    expect(signals.complete).toBe(true);
    const text = JSON.stringify(signals);
    for (const grain of ["GRAIN", "5Lf1", "18.4%"]) expect(text).not.toContain(grain);
    expect(signals.items.map(i => i.title)).toContain("Still on pump.fun's curve: there is no pool yet");
    for (const text of [signals.gist, ...signals.items.flatMap(i => [i.title, i.why])]) expect(violations(text), text).toEqual([]);
  }, 60_000);
});
