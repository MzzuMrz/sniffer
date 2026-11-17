import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { grainFacts, W } from "../domain/fixtures/grain.js";
import { analyzeCase } from "../engine/analyze.js";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { addressesToRecall, MemoryStore, observationsOf } from "./memory-store.js";

/*
 * Cross-case memory (ADR 0032): what a case shows of its key addresses is kept with the transaction that
 * shows it; recording again changes nothing; a case never recalls itself; labeled accounts (pools,
 * exchanges, the curve) are never kept, so a busy service can never make every case look related.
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

describe("what a case leaves in the memory", () => {
  const facts = grainFacts();
  const analysis = analyzeCase(facts);

  it("the creator, its funder, the group's members and its funder, each with a transaction of the case", () => {
    const seen = observationsOf(facts, analysis);
    const roleOf = (address: string) => seen.filter(o => o.address === address).map(o => o.role);
    expect(roleOf(W.deployer)).toEqual(["creator"]);
    expect(roleOf(W.funder)).toContain("creator_funder");
    expect(seen.filter(o => o.role === "group_member").map(o => o.address)).toEqual(expect.arrayContaining([W.subject, W.w2, W.w3]));
    for (const o of seen) expect(facts.transactions.some(t => t.signature === o.signature), o.address).toBe(true);
  });

  it("never a labeled account: pools, exchanges and the bonding curve stay out", () => {
    const labeled = new Set(facts.wallets.filter(w => w.labels.length > 0).map(w => w.address));
    for (const o of observationsOf(facts, analysis)) expect(labeled.has(o.address), o.address).toBe(false);
  });

  it("is recorded once; a case never recalls itself; another case does", async () => {
    const memory = new MemoryStore(api.runtime.database.db);
    const first = await memory.record("0142", facts, analysis);
    expect(first).toBeGreaterThan(3);
    expect(await memory.record("0142", facts, analysis)).toBe(0);
    expect(await memory.priorFor([W.deployer, W.funder], "0142")).toEqual([]);
    const prior = await memory.priorFor(addressesToRecall(facts), "k3j9x2m1q8zt");
    expect(prior.find(o => o.address === W.deployer)).toMatchObject({ role: "creator", case_id: "0142", symbol: "GRAIN", mint: facts.token.mint });
  });
});
