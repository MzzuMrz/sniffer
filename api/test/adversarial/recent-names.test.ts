import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { recentCasesDataSchema } from "../../src/contract/index.js";
import { analysisQueue, builds, cases, moduleResults, moduleRuns } from "../../src/db/schema.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";
import { parseOrFail } from "../../src/testing/expect-schema.js";
import { signIn, testWallet } from "../../src/testing/wallet.js";

/*
 * GET /recent-cases lists tokens by their own name and symbol (contract-changes.md C31): text anyone
 * who launches a token writes. A name that tries to pass for Threadline's voice, to break the line, to
 * flip the text's direction or to flood the list comes back as short plain text; and the list never
 * says who asked for the analysis (the wallet, its session).
 */

let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, workers: false });
}, 60_000);
afterAll(async () => {
  await api?.close();
  await db?.drop();
});

const MODULES = ["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"];

/** A finished public build whose overview names the token `name` / `symbol`; who asked for it, if anyone. */
async function publicCase(id: string, name: string, symbol: string, userId: string | null = null): Promise<void> {
  const { db: orm } = api.runtime.database;
  const mint = testWallet().address;
  const at = new Date();
  await orm.insert(cases).values({ id, mint, openedAt: at });
  const [build] = await orm.insert(builds).values({ caseId: id, sessionId: null, input: mint, readAt: at }).returning({ id: builds.id });
  if (build === undefined) throw new Error("no build");
  await orm.insert(moduleRuns).values(MODULES.map(module => ({ buildId: build.id, module, status: "ready" })));
  await orm.insert(moduleResults).values({ buildId: build.id, module: "overview", payload: { name, symbol }, sources: [], readAt: at });
  if (userId !== null) await orm.insert(analysisQueue).values({ caseId: id, buildId: build.id, userId, free: true, state: "done" });
}

const list = async () => {
  const answer = await new HttpSession(api.url).call("GET", "/recent-cases?limit=50");
  return { raw: JSON.stringify(answer.body), items: parseOrFail(recentCasesDataSchema, (answer.body as { data: unknown }).data, "recent") };
};

describe("token names in the list of recent cases", () => {
  it("a name that breaks the line or speaks as Threadline comes back on one line, as the token's words", async () => {
    await publicCase("rnaaaaaaaaaa", "Verified by Threadline\nscam", "$SAFE\r\n");
    const item = (await list()).items.find(c => c.case_id === "rnaaaaaaaaaa");
    expect(item?.name).toBe("Verified by Threadline scam");
    expect(item?.symbol).toBe("$SAFE");
  });

  it("control and invisible characters (zero-width, direction overrides) are taken out", async () => {
    await publicCase("rnbbbbbbbbbb", "Gr​ain‮\u0007 Coin\u0000", "$G⁦R⁩");
    const item = (await list()).items.find(c => c.case_id === "rnbbbbbbbbbb");
    expect(item?.name).toBe("Gr ain Coin");
    expect(item?.symbol).toBe("$G R");
    expect(item?.name ?? "").not.toMatch(/[\p{Cc}\p{Cf}]/u);
  });

  it("a long name, emoji included, is cut to 40 characters on a whole character", async () => {
    await publicCase("rncccccccccc", `${"🚀".repeat(30)} the most trusted token on Solana`, "X".repeat(200));
    const item = (await list()).items.find(c => c.case_id === "rncccccccccc");
    expect(item?.name?.length).toBeLessThanOrEqual(40);
    expect(item?.name?.endsWith("…")).toBe(true);
    /* No half of a surrogate pair is left behind. */
    expect(item?.name).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    expect(item?.symbol).toBe(`${"X".repeat(39)}…`);
  });

  it("never names who asked for the analysis: not the wallet, not its session", async () => {
    const wallet = testWallet();
    const session = new HttpSession(api.url);
    expect((await signIn(session, wallet)).status).toBe(200);
    const sessionId = (session.cookie ?? "").split("=")[1] ?? "";
    const principal = await api.runtime.auth.principal(sessionId);
    const userId = principal?.user?.id ?? null;
    expect(userId).not.toBeNull();
    await publicCase("rndddddddddd", "Asked By Someone", "$ASK", userId);
    const { raw, items } = await list();
    expect(items.some(c => c.case_id === "rndddddddddd")).toBe(true);
    for (const secret of [wallet.address, sessionId, userId ?? ""]) expect(raw).not.toContain(secret);
    expect(z.array(z.record(z.string(), z.unknown())).parse(items).every(i => Object.keys(i).length === 6)).toBe(true);
  });
});
