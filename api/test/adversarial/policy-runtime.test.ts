import { describe, expect, it } from "vitest";
import { grainFacts, W } from "../../src/domain/fixtures/grain.js";
import { analyzeCase } from "../../src/engine/analyze.js";
import { presentCase } from "../../src/presenters/index.js";

/*
 * Item A3 of the hardening stage: a text of our own that breaks the language policy at runtime
 * drops what that rule would have shown, with a gap that says so; it never takes the module or the
 * case down, and the gap does not repeat the forbidden text.
 */
describe("a policy break at runtime", () => {
  it("drops the rule's output with a gap; the case is analyzed and presented", () => {
    const facts = structuredClone(grainFacts());
    /* The source of a label is our own wording around it: one that reads as a verdict breaks the policy. */
    const deployerFunding = facts.transactions.find(t => t.moves.some(m => m.to === W.deployer && m.asset === "SOL"));
    const source = deployerFunding?.moves.find(m => m.to === W.deployer)?.from;
    const label = facts.wallets.find(w => w.address === source);
    label?.labels.push({ label: "Exchange A hot wallet", category: "exchange", label_source: "scam-tracker", read_at: "2026-10-19T14:22:00Z" });
    const analysis = analyzeCase(facts);
    const gap = analysis.gaps.find(g => g.text.includes("did not pass the language policy"));
    expect(gap).toBeDefined();
    expect(gap?.text).not.toMatch(/scam/i);
    expect(() => presentCase({ facts, analysis, view: null, saved: [] })).not.toThrow();
    expect(analysis.findings.length).toBeGreaterThan(5);
  });
});
