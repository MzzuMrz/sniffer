import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { moduleIdSchema } from "../contract/index.js";
import { SIG, W } from "../domain/fixtures/grain.js";
import { ENGINE_CONFIG } from "../engine/config.js";
import { moduleExplainSchema } from "../presenters/index.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";

/*
 * Explain mode: GET /cases/{id}/modules/{module}?explain=1 answers the same envelope plus an
 * `explain` field outside `data`, with the rule, the facts and the thresholds behind every link,
 * finding, gap and check the module shows (contract-changes.md C18). Without the flag, nothing
 * changes.
 */

let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, timeScale: 10 });
});

afterAll(async () => {
  await api?.close();
  await db?.drop();
});

const answerSchema = z
  .object({ ok: z.literal(true), data: z.record(z.string(), z.unknown()), explain: z.object({ module: z.string(), items: moduleExplainSchema }) })
  .loose();

async function explained(module: string) {
  const session = new HttpSession(api.url);
  const plain = await session.call("GET", `/cases/0142/modules/${module}`);
  const withExplain = await session.call("GET", `/cases/0142/modules/${module}?explain=1`);
  expect(withExplain.status).toBe(200);
  return { plain: plain.body, answer: parseOrFail(answerSchema, withExplain.body, `${module} with explain`) };
}

describe("explain mode", () => {
  it.each(moduleIdSchema.options)("%s: same data and meta, plus explain outside data", async module => {
    const { plain, answer } = await explained(module);
    const { explain, ...rest } = answer;
    expect(rest).toEqual(plain);
    expect(explain.module).toBe(module);
    expect(plain).not.toHaveProperty("explain");
  });

  it("holders: every link of the map, by the id the map shows, with its rule, transactions and thresholds", async () => {
    const { answer } = await explained("holders");
    const links = answer.explain.items.filter(i => i.kind === "link");
    const data = parseOrFail(z.object({ links: z.array(z.object({ id: z.string() }).loose()) }).loose(), answer.data, "holders");
    expect(links.map(l => l.output)).toEqual(data.links.map(l => l.id));
    const subject = links.find(l => l.output === "f-subj");
    expect(subject).toMatchObject({ rule: "link.funding", level: "fact", evidence: ["E-05", "E-12"] });
    expect(subject?.facts).toEqual(expect.arrayContaining([`${W.funder} -> ${W.subject}`, SIG.E05, SIG.E12]));
    expect(subject?.thresholds).toContainEqual({ name: "minFundingLamports", value: ENGINE_CONFIG.minFundingLamports.value, unit: "lamports" });
    expect(links.find(l => l.output === "b7-c22")).toMatchObject({ rule: "link.shared_service", level: "weak" });
    const coordination = answer.explain.items.find(i => i.rule === "finding.group_coordination");
    expect(coordination?.thresholds.map(t => t.name)).toEqual(expect.arrayContaining(["coordinationWindowMinutes", "freshWalletHours"]));
  });

  it("security: every check with its rule, state and what was read", async () => {
    const { answer } = await explained("security");
    const checks = answer.explain.items.filter(i => i.kind === "check");
    expect(checks.map(c => c.output)).toEqual(
      expect.arrayContaining(["mint_authority", "freeze_authority", "metadata_mutable", "holder_concentration", "liquidity", "third_party_score", "offchain_allocations"]),
    );
    expect(checks.find(c => c.output === "holder_concentration")?.thresholds).toContainEqual({
      name: "concentrationDetectedPct",
      value: ENGINE_CONFIG.concentrationDetectedPct.value,
      unit: "% of supply",
    });
    expect(checks.find(c => c.output === "offchain_allocations")).toMatchObject({ level: "unverified", rule: "check.offchain" });
  });

  it("summary: every finding and gap the summary lists, with its evidence", async () => {
    const { answer } = await explained("summary");
    const findings = answer.explain.items.filter(i => i.kind === "finding");
    expect(findings.map(f => f.level)).toEqual(["fact", "fact", "fact", "indication", "indication", "hypothesis", "hypothesis"]);
    expect(findings.every(f => f.evidence.length > 0 && f.facts.length > 0)).toBe(true);
    expect(answer.explain.items.filter(i => i.kind === "gap")).toHaveLength(6);
  });

  it("any other value of the flag answers as without it", async () => {
    const session = new HttpSession(api.url);
    const plain = await session.call("GET", "/cases/0142/modules/overview");
    const other = await session.call("GET", "/cases/0142/modules/overview?explain=yes");
    expect(other.body).toEqual(plain.body);
  });
});
