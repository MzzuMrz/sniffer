import { describe, expect, it } from "vitest";
import type { CaseAnalysis } from "../domain/analysis.js";
import { caseFacts } from "../domain/fixtures/cases-bc.js";
import { presentCase, type PresentedCase } from "../presenters/index.js";
import { OWNERSHIP_CLAIMS, VERDICT_TERMS, violations } from "../text/policy.js";
import { analyzeCase } from "./analyze.js";

/*
 * Cases B and C of docs/backend/cases.md. The engine reads the facts of each case and must conclude
 * what "El motor concluye" says, and must not conclude anything that "El motor NO concluye" lists:
 * one assertion per item. Expectations come from the JSON blocks of cases.md, never fed to the engine.
 *
 * Gap ids are the engine's own numbering, so gaps and findings are matched by content (module, kind,
 * tag, evidence), not by id. What the engine adds beyond cases.md is a closed list (EXTRAS) that
 * docs/backend/engine.md explains.
 */

type Run = { analysis: CaseAnalysis; presented: PresentedCase; file: ReturnType<typeof caseFacts>["file"]; expected: ReturnType<typeof caseFacts>["expected"] };

function run(id: "B" | "C"): Run {
  const { facts, expected, file } = caseFacts(id);
  const analysis = analyzeCase(facts);
  return { analysis, presented: presentCase({ facts, analysis, view: null, saved: [] }), file, expected };
}

/** What the engine adds to cases.md, per case: checks every case runs and the off-chain gap of rule 4. */
const EXTRAS = {
  B: { checks: ["transfer_fees"], gaps: [] as string[] },
  C: { checks: ["transfer_fees", "offchain_allocations"], gaps: ["security/unverifiable/off-chain"] },
};

const gapKey = (g: { module: string; kind: string; tag: string }) => `${g.module}/${g.kind}/${g.tag}`;
const sorted = <T>(items: readonly T[]): T[] => [...items].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

const ownershipClaims = (text: string) => violations(text).filter(v => OWNERSHIP_CLAIMS.some(rule => rule.id === v.rule));

/** Every text a module payload, the evidence and the analysis carry. */
function texts(r: Run): string[] {
  const out: string[] = [];
  const walk = (value: unknown): void => {
    if (typeof value === "string") out.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (typeof value === "object" && value !== null) Object.values(value).forEach(walk);
  };
  walk(r.presented);
  walk([r.analysis.links, r.analysis.findings, r.analysis.gaps]);
  return out;
}

describe.each(["B", "C"] as const)("case %s", id => {
  const r = run(id);

  it("links: same pairs, types, levels and evidence", () => {
    const got = r.analysis.links.map(l => ({ from: l.from, to: l.to, type: l.type, level: l.level, evidence: l.evidence }));
    const want = r.expected.links.map(l => ({ from: l.from, to: l.to, type: l.type, level: l.level, evidence: l.evidence }));
    expect(got).toEqual(want);
  });

  it("groups: the same (none)", () => {
    expect(r.analysis.groups.map(g => g.members)).toEqual(r.expected.groups.map(g => g.wallets));
  });

  it("findings: same module, level, evidence and gaps", () => {
    const gapOf = (gapId: string, gaps: readonly { id: string; module: string; kind: string; tag: string }[]) => {
      const gap = gaps.find(g => g.id === gapId);
      return gap === undefined ? `missing ${gapId}` : gapKey(gap);
    };
    const got = r.analysis.findings.map(f => ({ module: f.module, level: f.level, evidence: sorted(f.evidence), gaps: f.gaps.map(g => gapOf(g, r.analysis.gaps)) }));
    const want = r.expected.findings.map(f => ({
      module: f.module,
      level: f.level,
      evidence: sorted(f.evidence),
      gaps: (f.gaps ?? []).map(g => gapOf(g, r.expected.gaps)),
    }));
    expect(sorted(got)).toEqual(sorted(want));
  });

  it("a hypothesis says what would confirm it", () => {
    for (const f of r.expected.findings.filter(f => f.level === "hypothesis")) {
      const found = r.analysis.findings.find(g => g.level === "hypothesis" && g.module === f.module);
      expect(found?.confirm_with).toBeDefined();
    }
  });

  it("gaps: the same, by module, kind, tag and evidence, plus the closed list of extras", () => {
    const got = r.analysis.gaps.map(g => ({ key: gapKey(g), evidence: g.evidence }));
    const want = r.expected.gaps.map(g => ({ key: gapKey(g), evidence: g.evidence ?? [] }));
    const extras = got.filter(g => !want.some(w => w.key === g.key));
    expect(sorted(got.filter(g => want.some(w => w.key === g.key)))).toEqual(sorted(want));
    expect(extras.map(g => g.key)).toEqual(EXTRAS[id].gaps);
  });

  it("checks: same states, evidence and gaps, plus the closed list of extras", () => {
    for (const want of r.expected.checks) {
      const got = r.analysis.checks.find(c => c.check === want.check);
      expect(got?.state, want.check).toBe(want.state);
      expect(got?.evidence, want.check).toEqual(want.evidence ?? []);
      const wantGap = r.expected.gaps.find(g => g.id === want.gap);
      const gotGap = r.analysis.gaps.find(g => g.id === got?.gap);
      expect(gotGap === undefined ? undefined : gapKey(gotGap), want.check).toBe(wantGap === undefined ? undefined : gapKey(wantGap));
    }
    const extra = r.analysis.checks.filter(c => !r.expected.checks.some(w => w.check === c.check)).map(c => c.check);
    expect(extra).toEqual(EXTRAS[id].checks);
  });

  it("module statuses: the same", () => {
    expect(r.analysis.modules).toEqual(r.expected.modules);
    for (const [module, status] of Object.entries(r.expected.modules)) {
      expect(r.presented.modules[module as keyof typeof r.presented.modules].partial, module).toBe(status === "partial");
    }
  });

  it("evidence: the same keys under the same aliases", () => {
    expect(r.analysis.evidence.map(e => [e.alias, e.key])).toEqual(r.expected.evidence.map(e => [e.alias, e.key]));
  });

  it("aliases from scratch follow time order: E for transactions and reads, S for captures (ADR 0013)", () => {
    const { facts } = caseFacts(id);
    const fresh = analyzeCase({ ...facts, aliases: [] });
    expect(sorted(fresh.evidence.map(e => e.key))).toEqual(sorted(r.analysis.evidence.map(e => e.key)));
    const tx = fresh.evidence.filter(e => e.kind !== "social");
    const last = (e: (typeof tx)[number]) => (e.kind === "tx" ? (e.at_end ?? e.at) : e.at);
    expect(tx.map(e => e.alias)).toEqual(tx.map((_, i) => `E-${String(i + 1).padStart(2, "0")}`));
    expect(tx.map(last)).toEqual(tx.map(last).sort());
  });

  it("presenters: every module payload is in the contract's shape", () => {
    expect(Object.keys(r.presented.modules)).toHaveLength(9);
  });

  it("states no verdict and no score of its own", () => {
    for (const text of texts(r)) {
      for (const rule of VERDICT_TERMS) expect(rule.pattern.test(text), `${rule.id} in "${text}"`).toBe(false);
    }
    expect(r.analysis.checks.map(c => c.check)).not.toContain("own_score");
  });
});

describe("case B: what the engine does not conclude", () => {
  const r = run("B");

  it("no group or cluster: the only link is weak", () => {
    expect(r.analysis.groups).toEqual([]);
    expect(r.analysis.links.every(l => l.level === "weak")).toBe(true);
    expect(JSON.stringify(r.presented.modules.holders.payload["groups"])).not.toMatch(/Cluster/);
  });

  it("no indication or hypothesis of coordination from a shared exchange", () => {
    expect(r.analysis.findings.filter(f => f.level === "indication" || f.level === "hypothesis")).toEqual([]);
  });

  it("no deployer pattern: with one earlier launch, deployer.pattern says there is no basis for one", () => {
    expect(r.analysis.findings.some(f => f.rule === "finding.deployer_pattern")).toBe(false);
    expect(r.presented.modules.deployer.payload["pattern"]).toMatchObject({ text: expect.stringMatching(/no pattern is described/) });
  });

  it("not that the token is safe, trustworthy or clean", () => {
    const words = /\b(safe|safety|trustworthy|trusted|clean|legit)\b/i;
    for (const text of texts(r).filter(t => !t.startsWith("Threadline explains"))) expect(words.test(text), text).toBe(false);
  });

  it("not that holders 3 and 6 have the same owner", () => {
    for (const text of texts(r)) expect(ownershipClaims(text), text).toEqual([]);
    expect(r.analysis.links[0]?.caveat).toMatch(/shared by thousands of users/);
  });
});

describe("case C: what the engine does not conclude", () => {
  const r = run("C");
  const [x, z] = ["8PnbpYvcQvmQ6kNQTYCKxJ9o3jgf8i1veFN6V7NHDRmC", "AEds1ecBDSPPULwK5X4zv3eLuukZzb6H15uoT3gp7x2Q"];
  const deployer = r.file.token.creator;

  it("not that X funded itself, is the origin of the funds or has no funding: the trace is cut and says where", () => {
    for (const text of texts(r)) expect(/self-funded|funded itself|origin of the funds|has no funding|no funding/i.test(text), text).toBe(false);
    const cut = r.analysis.gaps.find(g => g.kind === "trace_end");
    expect(cut?.reason).toBe("non_sol_asset");
    expect(cut?.text).toMatch(/8Pnb…DRmC never received SOL by transfer/);
  });

  it("not that Z controls the deployer, nor that Z funded it, as a fact", () => {
    const touches = (a: string, b: string) => (l: { from: string; to: string }) => (l.from === a && l.to === b) || (l.from === b && l.to === a);
    expect(r.analysis.links.some(touches(z, deployer))).toBe(false);
    const aboutZ = r.analysis.findings.filter(f => f.level !== "hypothesis" && /AEds…7x2Q/.test(f.text) && /deployer/.test(f.text));
    expect(aboutZ.every(f => !/AEds…7x2Q (funded|controls|sent)/.test(f.text))).toBe(true);
    const hypothesis = r.analysis.findings.find(f => f.level === "hypothesis");
    expect(hypothesis?.gaps).toHaveLength(1);
    for (const text of texts(r)) expect(ownershipClaims(text), text).toEqual([]);
    expect(r.analysis.links.find(touches(x, deployer))?.level).toBe("fact");
  });

  it("not that the post was deleted: gone is not set and no text about it says deleted", () => {
    expect(r.analysis.social?.posts.map(p => p.state)).toEqual(["inaccessible"]);
    const timeline = r.presented.modules.social.payload["timeline"];
    expect(JSON.stringify(timeline)).not.toMatch(/"gone"/);
    /* The module's fixed note speaks of deleted posts in general; every text about this post is checked. */
    const aboutThePost = [
      JSON.stringify(timeline),
      JSON.stringify(r.presented.evidence["S-01"]),
      ...r.analysis.findings.map(f => f.text),
      ...r.analysis.gaps.map(g => g.module_text ?? g.text),
      ...r.analysis.gaps.map(g => g.text),
      JSON.stringify(r.presented.modules.social.payload["gaps"]),
    ];
    for (const text of aboutThePost) expect(/\bdeleted\b/i.test(text), text).toBe(false);
  });

  it("not that the metadata is immutable, nor any score: the checks that did not run stay unverified", () => {
    expect(r.analysis.checks.find(c => c.check === "metadata_mutable")?.state).toBe("unverified");
    expect(r.analysis.checks.find(c => c.check === "third_party_score")?.state).toBe("unverified");
    for (const text of texts(r)) expect(/\bimmutable\b/i.test(text), text).toBe(false);
    const security = JSON.stringify(r.presented.modules.security.payload);
    expect(security).not.toMatch(/\d+\s*\/\s*100/);
  });

  it("not that K1, K2 and K3 form a group or share an owner", () => {
    expect(r.analysis.groups).toEqual([]);
    expect(r.analysis.links.filter(l => l.type === "shared_service").every(l => l.level === "weak")).toBe(true);
  });

  it("not one holder count or one label for the hot wallet chosen in silence", () => {
    const conflicts = r.analysis.gaps.filter(g => g.kind === "conflicting_sources");
    expect(conflicts.map(g => g.tag).sort()).toEqual(["link", "open"]);
    const overview = JSON.stringify(r.presented.modules.overview.payload);
    expect(overview).toMatch(/1,204 or 1,177/);
    expect(overview).toMatch(/Helius DAS reads 1,204 and market aggregator reads 1,177/);
    expect(r.presented.modules.cases.payload["live"]).toMatchObject({ Holders: "1,204 or 1,177" });
    expect(r.presented.evidence["E-05"]?.text).toMatch(/Exchange D hot wallet \(per Helius\) \/ Market maker \(per InsightX\)/);
  });
});
