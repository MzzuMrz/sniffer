import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { alerts, moduleResults, sessions, watches } from "../../db/schema.js";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../../testing/api-harness.js";
import { GoldenRuleError } from "../../store/build-store.js";
import { WatchStore } from "../../watch/store.js";

/*
 * R0, the golden rule (backlog 3-05): no link, finding or alert is stored with neither evidence nor
 * a gap. The repository refuses it, and if the repository is skipped, Postgres does (CHECK
 * constraints of migration 0008). Case 0142 as stored: every link and finding it shows is backed.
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

/** The constraint Postgres refused the insert with (Drizzle wraps the error; its cause is Postgres's). */
const refusedBy = (insert: PromiseLike<unknown>): Promise<string | undefined> =>
  Promise.resolve(insert).then(
    () => undefined,
    (error: unknown) => {
      const cause = (error as { cause?: { constraint?: string } }).cause;
      return cause?.constraint;
    },
  );

const reading = (claims: { kind: "link" | "finding"; id: string; evidence: string[]; gaps: string[] }[]) => ({
  payload: {},
  sources: [],
  readAt: new Date(),
  partial: false,
  gaps: [],
  cites: [],
  claims,
});

describe("R0: the golden rule in persistence", () => {
  it("rejects a link, a finding or an alert with neither evidence nor gap", async () => {
    const { builds } = api.runtime;
    const { build } = await builds.createBuild({ caseId: "0142", sessionId: null, mint: "7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump", faults: {} });
    /* The repository. */
    await expect(builds.recordResult(build.id, "holders", reading([{ kind: "link", id: "L-01", evidence: [], gaps: [] }]))).rejects.toBeInstanceOf(GoldenRuleError);
    await expect(builds.recordResult(build.id, "summary", reading([{ kind: "finding", id: "F-01", evidence: [], gaps: [] }]))).rejects.toBeInstanceOf(GoldenRuleError);
    await expect(builds.recordResult(build.id, "overview", reading([{ kind: "finding", id: "F-02", evidence: [], gaps: ["G-01"] }]))).resolves.toBeUndefined();
    /* The database, when the repository is skipped. */
    const direct = api.runtime.database.db.insert(moduleResults).values({
      buildId: build.id,
      module: "security",
      payload: {},
      sources: [],
      readAt: new Date(),
      claims: [{ kind: "link", id: "L-09", evidence: [], gaps: [] }],
    });
    expect(await refusedBy(direct)).toBe("module_results_golden_rule");

    const [session] = await api.runtime.database.db.insert(sessions).values({}).returning({ id: sessions.id });
    if (session === undefined) throw new Error("no session");
    const bareAlert = api.runtime.database.db.insert(alerts).values({ sessionId: session.id, publicId: "a-bare", firedAt: new Date(), text: "something happened", seen: false });
    expect(await refusedBy(bareAlert)).toBe("alerts_golden_rule");
    const [watch] = await api.runtime.database.db
      .insert(watches)
      .values({ sessionId: session.id, publicId: "w-r0", kind: "wallet", target: "D3a9…7e2c", rule: "creates a token", rules: [], targetRef: null })
      .returning();
    if (watch === undefined) throw new Error("no watch");
    const store = new WatchStore(api.runtime.database.db);
    await expect(store.addAlert(watch, { ruleId: "wallet.creates_token", dedupKey: "k", text: "x", eventAt: new Date(), evidence: [] }, new Date(), new Date())).rejects.toBeInstanceOf(GoldenRuleError);
    await expect(store.addAlert(watch, { ruleId: "wallet.creates_token", dedupKey: "k2", text: "x", eventAt: new Date(), evidence: [], gap: "not read" }, new Date(), new Date())).resolves.toBe(true);
  });

  it("case 0142 as stored: every link and finding a module shows has evidence or a gap", async () => {
    const rows = await api.runtime.database.db.select({ module: moduleResults.module, claims: moduleResults.claims }).from(moduleResults);
    const claims = rows.flatMap(r => r.claims);
    expect(claims.filter(c => c.kind === "link").length).toBeGreaterThanOrEqual(7);
    expect(claims.filter(c => c.kind === "finding").length).toBeGreaterThan(5);
    expect(claims.filter(c => c.evidence.length === 0 && c.gaps.length === 0)).toEqual([]);
    const [count] = (await api.runtime.database.db.execute<{ n: string }>(sql`select count(*) as n from alerts where gap is null and ev is null and evidence is null`)).rows;
    expect(Number(count?.n ?? 0)).toBe(0);
    expect(rows.find(r => r.module === "holders")).toBeDefined();
  });
});
