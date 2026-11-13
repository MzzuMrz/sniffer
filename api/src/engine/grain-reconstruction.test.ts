import { describe, expect, it } from "vitest";
import { z } from "zod";
import { moduleIdSchema, type ModuleId } from "../contract/index.js";
import { grainFacts, GRAIN_PRIOR_ALIASES, W } from "../domain/fixtures/grain.js";
import { GRAIN_SAVED_CASES, GRAIN_VIEW } from "../domain/fixtures/grain-view.js";
import { applyDifferences, differencePaths, GRAIN_DIFFERENCES, readPath } from "../presenters/grain-differences.js";
import { presentCase } from "../presenters/index.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { loadWebContract } from "../testing/web-contract.js";
import { analyzeCase } from "./analyze.js";

/*
 * Case 0142 rebuilt from raw facts: facts -> engine -> presenters must give what web/js/data.js
 * shows, with the closed list of differences (presenters/grain-differences.ts) applied and nothing
 * else. data.js is only read.
 */

const facts = grainFacts();
const analysis = analyzeCase(facts);
const presented = presentCase({ facts, analysis, view: GRAIN_VIEW, saved: GRAIN_SAVED_CASES });
const web = loadWebContract();
const original = { FIXTURE: web.constant("FIXTURE"), EVIDENCE: web.constant("EVIDENCE") };
const expected = structuredClone(original);
applyDifferences(expected);

const served = (module: ModuleId): Record<string, unknown> => {
  const m = presented.modules[module];
  return { sources: m.sources, ...m.payload };
};
const want = (path: string): unknown => readPath(expected, path);

const linkShape = z.array(z.object({ id: z.string(), from: z.string(), to: z.string(), level: z.string(), ev: z.array(z.string()).optional() }).loose());
const project = (links: unknown) =>
  parseOrFail(linkShape, links, "links").map(l => ({ id: l.id, from: l.from, to: l.to, level: l.level, ev: l.ev ?? [] }));

describe("GRAIN rebuilt from facts", () => {
  it("links: same ids, ends, levels and evidence", () => {
    expect(project(served("holders")["links"])).toEqual(project(want("FIXTURE.holders.links")));
  });

  it("the engine's links behind them: three funding links, two token transfers, the mixed deployer link and one weak link", () => {
    /* Token transfers are indications since the hardening stage (D-16, ADR 0008): the transfer is a fact, the relationship is not. */
    expect(analysis.links.map(l => [l.type, l.level, l.evidence])).toEqual([
      ["funding", "fact", ["E-05", "E-12"]],
      ["funding", "fact", ["E-06"]],
      ["funding", "fact", ["E-07"]],
      ["token_transfer", "indication", ["E-16"]],
      ["token_transfer", "indication", ["E-11"]],
      ["mixed", "fact", ["E-03", "E-13"]],
      ["shared_service", "weak", ["E-27"]],
    ]);
  });

  it("groups and percentages: Cluster A, four wallets, 18.4%, the funder as the tie and not a member", () => {
    expect(analysis.groups).toHaveLength(1);
    const [group] = analysis.groups;
    expect(group?.label).toBe("Cluster A");
    expect(group?.members).toHaveLength(4);
    expect(group?.members).toEqual([W.subject, W.w2, W.w3, W.w4]);
    expect(group?.hubs).toEqual([W.funder]);
    expect(group?.raw).toBe("184000000000000");
    const holders = served("holders");
    expect(holders["groups"]).toEqual(want("FIXTURE.holders.groups"));
    expect(holders["supply"]).toEqual(want("FIXTURE.holders.supply"));
    expect(holders["nodes"]).toEqual(want("FIXTURE.holders.nodes"));
    expect(holders["holders"]).toEqual(want("FIXTURE.holders.holders"));
  });

  it("findings by level with their evidence, in every module that lists them", () => {
    expect(served("overview")["findings"]).toEqual(want("FIXTURE.overview.findings"));
    expect(served("summary")["blocks"]).toEqual(want("FIXTURE.summary.blocks"));
    expect(served("deployer")["pattern"]).toEqual(want("FIXTURE.deployer.pattern"));
    expect(served("deployer")["connections"]).toEqual(want("FIXTURE.deployer.connections"));
    expect(served("security")["checks"]).toEqual(want("FIXTURE.security.checks"));
  });

  it("gaps: overview, social and summary", () => {
    expect(served("overview")["gaps"]).toEqual(want("FIXTURE.overview.gaps"));
    expect(served("social")["gaps"]).toEqual(want("FIXTURE.social.gaps"));
    expect(served("summary")["gaps"]).toEqual(want("FIXTURE.summary.gaps"));
  });

  it.each(moduleIdSchema.options)("%s: the payload is data.js's with the closed list applied, key order included", module => {
    expect(served(module)).toEqual(want(`FIXTURE.${module}`));
    expect(JSON.stringify(served(module))).toBe(JSON.stringify(want(`FIXTURE.${module}`)));
  });

  it("EVIDENCE is data.js's with the closed list applied", () => {
    expect(presented.evidence).toEqual(expected.EVIDENCE);
  });

  it("without the list, exactly the listed paths differ", () => {
    const differing: string[] = [];
    const walk = (path: string, a: unknown, b: unknown): void => {
      if (JSON.stringify(a) === JSON.stringify(b)) return;
      if (differencePaths().includes(path)) {
        differing.push(path);
        return;
      }
      if (typeof a === "object" && a !== null && typeof b === "object" && b !== null) {
        for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
          walk(`${path}.${key}`, (a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]);
        }
        return;
      }
      differing.push(`unlisted: ${path}`);
    };
    for (const module of moduleIdSchema.options) walk(`FIXTURE.${module}`, readPath(original, `FIXTURE.${module}`), served(module));
    walk("EVIDENCE", original.EVIDENCE, presented.evidence);
    expect(differing.filter(p => p.startsWith("unlisted"))).toEqual([]);
    expect(new Set(differing)).toEqual(new Set(differencePaths()));
  });

  it("module statuses: data.js's cached case has social partial and the rest ready", async () => {
    const answer = parseOrFail(z.object({ data: z.object({ modules: z.record(z.string(), z.string()) }) }).loose(), await web.call("getCase", "0142"), "getCase");
    expect(analysis.modules).toEqual(answer.data.modules);
    expect(presented.modules.social.partial).toBe(true);
    expect(presented.modules.social.gaps.map(g => g.tag)).toEqual(["partial"]);
  });

  it("aliases: data.js's stay; new evidence takes E-17 onward and S-03 onward, in time order (ADR 0013)", () => {
    for (const prior of GRAIN_PRIOR_ALIASES) expect(analysis.evidence.find(e => e.key === prior.key)?.alias).toBe(prior.alias);
    const fresh = analysis.evidence.filter(e => !GRAIN_PRIOR_ALIASES.some(p => p.key === e.key));
    const tx = fresh.filter(e => e.kind !== "social");
    expect(tx.map(e => e.alias)).toEqual(tx.map((_, i) => `E-${String(17 + i).padStart(2, "0")}`));
    const last = (e: (typeof tx)[number]) => (e.kind === "tx" ? (e.at_end ?? e.at) : e.at);
    expect(tx.map(last)).toEqual(tx.map(last).sort());
    expect(fresh.filter(e => e.kind === "social").map(e => e.alias)).toEqual(["S-03", "S-04"]);
  });

  it("is deterministic: the same facts give the same analysis and the same payloads", () => {
    const again = analyzeCase(grainFacts());
    expect(JSON.stringify(again)).toBe(JSON.stringify(analysis));
    const presentedAgain = presentCase({ facts: grainFacts(), analysis: again, view: GRAIN_VIEW, saved: GRAIN_SAVED_CASES });
    expect(JSON.stringify(presentedAgain)).toBe(JSON.stringify(presented));
  });

  it("the script the parity and e2e tests run on the mock applies the same list", () => {
    const patched = loadWebContract({ differences: GRAIN_DIFFERENCES });
    expect(JSON.stringify(patched.constant("FIXTURE"))).toBe(JSON.stringify(expected.FIXTURE));
    expect(patched.constant("EVIDENCE")).toEqual(expected.EVIDENCE);
  });

  it("every difference is tied to a rule or to a datum that cannot be derived", () => {
    for (const difference of GRAIN_DIFFERENCES) {
      expect(difference.because, difference.id).toMatch(/^(Rule \d|Golden rule|Not derivable|Wording|Consequence)/);
      expect(difference.changes.length, difference.id).toBeGreaterThan(0);
    }
    expect(GRAIN_DIFFERENCES.map(d => d.id)).toEqual(GRAIN_DIFFERENCES.map((_, i) => `D-${String(i + 1).padStart(2, "0")}`));
  });
});
