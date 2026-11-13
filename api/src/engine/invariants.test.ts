import { describe, expect, it } from "vitest";
import { checkSchema, evidenceSchema, groupSchema } from "../domain/analysis.js";
import { caseFactsSchema } from "../domain/facts.js";
import { grainFacts, SIG, W } from "../domain/fixtures/grain.js";
import { FUNDING_CAVEAT } from "../text/policy.js";
import { analyzeCase } from "./analyze.js";
import { Context } from "./context.js";
import { InvariantError, makeCheck, makeFinding, makeGap, makeGroup, makeLink, type LinkDraft } from "./invariants.js";
import { citeTx } from "./rules/cite.js";

/*
 * The seven evidence rules of docs/prd.md and the golden rule, as the constructors enforce them:
 * each case below is a violation the constructor must refuse.
 */

function setup() {
  const ctx = new Context(grainFacts());
  const tx = (signature: string) => {
    const found = ctx.txs.find(t => t.signature === signature);
    if (found === undefined) throw new Error(`no transaction ${signature}`);
    return found;
  };
  const link = (over: Partial<LinkDraft>): LinkDraft => ({
    rule: "test.link",
    from: W.funder,
    to: W.subject,
    type: "funding",
    level: "fact",
    reason: "Funded with 18.00 SOL at 17:06.",
    caveat: FUNDING_CAVEAT,
    title_from: W.funder,
    keys: [citeTx(ctx, tx(SIG.E05))],
    gaps: [],
    at: "2026-03-12T17:06:10Z",
    ...over,
  });
  return { ctx, tx, link };
}

describe("rule 1: a link without a transaction between its two wallets is weak", () => {
  it("refuses a fact link whose evidence moves nothing between its ends", () => {
    const { ctx, link } = setup();
    expect(() => makeLink(ctx, link({ to: W.w4 }))).toThrow(/R1/);
  });

  it("accepts it as weak", () => {
    const { ctx, link } = setup();
    expect(() => makeLink(ctx, link({ to: W.w4, type: "timing", level: "weak", caveat: "Timing alone is a weak link." }))).not.toThrow();
  });

  it("refuses a link without reason or caveat", () => {
    const { ctx, link } = setup();
    expect(() => makeLink(ctx, link({ reason: " " }))).toThrow(/R1/);
    expect(() => makeLink(ctx, link({ caveat: "" }))).toThrow(/R1/);
  });
});

describe("rule 2: shared funding never claims a shared owner, and the caveat says so", () => {
  it("refuses a funding link without the rule's caveat", () => {
    const { ctx, link } = setup();
    expect(() => makeLink(ctx, link({ caveat: "A common funder can also be a service." }))).toThrow(/R2/);
  });

  it("refuses a reason that claims a common owner", () => {
    const { ctx, link } = setup();
    expect(() => makeLink(ctx, link({ reason: "Both wallets have the same owner." }))).toThrow(/R6/);
  });

  it("refuses a finding that names or suggests a common owner, at every level, hypotheses included", () => {
    const { ctx, tx } = setup();
    const keys = [citeTx(ctx, tx(SIG.E03)), citeTx(ctx, tx(SIG.E13))];
    const base = { rule: "test.finding", module: "deployer" as const, keys, gaps: [], in_summary: false };
    const text = "The funder and the deployer are operated by the same person or team.";
    expect(() => makeFinding(ctx, { ...base, level: "fact", text, alternatives: [] })).toThrow(/R6/);
    expect(() => makeFinding(ctx, { ...base, level: "indication", text, alternatives: ["a service."] })).toThrow(/R6/);
    expect(() => makeFinding(ctx, { ...base, level: "hypothesis", text, alternatives: [], confirm_with: "a shared funding source." })).toThrow(/R6/);
    const funds = "The funder's and the deployer's funds may come from a common source.";
    expect(() => makeFinding(ctx, { ...base, level: "hypothesis", text: funds, alternatives: [], confirm_with: "a shared funding source." })).not.toThrow();
  });
});

describe("rule 3: a labeled service gives a weak link and never joins a group", () => {
  it("refuses a shared-service or timing link above weak", () => {
    const { ctx, link } = setup();
    expect(() => makeLink(ctx, link({ type: "shared_service", level: "indication" }))).toThrow(/R3/);
    expect(() => makeLink(ctx, link({ type: "timing", level: "fact" }))).toThrow(/R3/);
  });

  it("refuses a group that uses a weak link", () => {
    const { ctx, link } = setup();
    const weak = link({ to: W.w2, type: "timing", level: "weak", caveat: "Timing." });
    expect(() => makeGroup(ctx, { id: "group-1", label: "Cluster A", members: [W.funder, W.w2], hubs: [], links: [weak] })).toThrow(/R3/);
  });

  it("refuses a group with a service, a pool or a curve among its wallets", () => {
    const { ctx, link } = setup();
    const funding = link({});
    for (const known of [W.exchange7, W.pool, W.curve]) {
      expect(() => makeGroup(ctx, { id: "group-1", label: "Cluster A", members: [W.funder, W.subject, known], hubs: [], links: [funding] })).toThrow(
        /R3/,
      );
    }
  });

  it("refuses a group of one, or with a member its links do not reach", () => {
    const { ctx, link } = setup();
    expect(() => makeGroup(ctx, { id: "group-1", label: "Cluster A", members: [W.subject], hubs: [], links: [] })).toThrow(/two members/);
    expect(() => makeGroup(ctx, { id: "group-1", label: "Cluster A", members: [W.subject, W.w3], hubs: [W.funder], links: [link({})] })).toThrow(
      /not joined/,
    );
  });
});

describe("rule 4: every trace that leaves the chain or is cut is a gap", () => {
  it("refuses a trace end that does not say why it ends, and a gap without text", () => {
    const { ctx } = setup();
    expect(() => makeGap(ctx, { rule: "trace.backward", module: "funding", kind: "trace_end", tag: "trace", text: "Ends here.", keys: [] })).toThrow(/R4/);
    expect(() => makeGap(ctx, { rule: "trace.backward", module: "funding", kind: "trace_end", reason: "depth", tag: "trace", text: " ", keys: [] })).toThrow(/R4/);
  });

  it("refuses a check left unverified without its gap", () => {
    const { ctx } = setup();
    expect(() =>
      makeCheck(ctx, { check: "metadata_mutable", state: "unverified", observed: {}, keys: [], source: "solana-rpc", read_at: "2026-10-19T14:22:00Z" }),
    ).toThrow(/R4/);
  });

  it("on GRAIN, the trace ends at the exchange, at the bridge and at the untraced 40 SOL, each with its gap and reason", () => {
    const analysis = analyzeCase(grainFacts());
    const ends = analysis.hops.filter(h => h.ends !== undefined).map(h => analysis.gaps.find(g => g.id === h.ends));
    expect(ends.map(g => [g?.kind, g?.reason])).toEqual(
      expect.arrayContaining([
        ["trace_end", "service_exchange"],
        ["trace_end", "service_bridge"],
        ["trace_end", "coverage"],
      ]),
    );
    for (const gap of analysis.gaps.filter(g => g.kind === "trace_end")) expect(gap.reason, gap.text).toBeDefined();
  });
});

describe("rule 5: every datum carries its read date", () => {
  const facts = grainFacts();

  it("facts without read_at are refused: a transaction, a holding, a label, a market reading", () => {
    const valid = JSON.parse(JSON.stringify(facts).replaceAll(facts.token.mint, "So11111111111111111111111111111111111111112")) as Record<string, unknown[]>;
    expect(caseFactsSchema.safeParse(valid).success).toBe(true);
    for (const list of ["transactions", "holdings", "market"]) {
      const broken = structuredClone(valid);
      broken[list] = (broken[list] ?? []).map(item => ({ ...(item as Record<string, unknown>), read_at: undefined }));
      expect(caseFactsSchema.safeParse(broken).success, list).toBe(false);
    }
    const labels = structuredClone(valid);
    labels["wallets"] = (labels["wallets"] ?? []).map(w => {
      const wallet = w as { labels: Record<string, unknown>[] };
      return { ...wallet, labels: wallet.labels.map(l => ({ ...l, read_at: undefined })) };
    });
    expect(caseFactsSchema.safeParse(labels).success).toBe(false);
  });

  it("outputs without read_at are refused: evidence, groups, checks", () => {
    const evidence = { kind: "tx", key: `sha256:${"a".repeat(64)}`, alias: "E-01", at: "2026-03-12T17:06:10Z", subject: {}, source: "indexer", signatures: [SIG.E05] };
    expect(evidenceSchema.safeParse({ ...evidence, read_at: "2026-10-19T14:22:00Z" }).success).toBe(true);
    expect(evidenceSchema.safeParse(evidence).success).toBe(false);
    expect(groupSchema.safeParse({ id: "group-1", label: "Cluster A", members: [W.subject, W.w2], hubs: [], links: [], raw: "1" }).success).toBe(false);
    expect(checkSchema.safeParse({ check: "liquidity", state: "context", observed: {}, evidence: [], source: "indexer" }).success).toBe(false);
  });
});

describe("rule 6: no verdict and no score of our own", () => {
  it("refuses a verdict in a reason, a caveat, a finding, an alternative or a gap", () => {
    const { ctx, link, tx } = setup();
    expect(() => makeLink(ctx, link({ reason: "Clearly a scam." }))).toThrow(/R6/);
    expect(() => makeLink(ctx, link({ caveat: `${FUNDING_CAVEAT} Looks safe.` }))).toThrow(/R6/);
    const base = { rule: "test.finding", module: "holders" as const, keys: [citeTx(ctx, tx(SIG.E05))], gaps: [], in_summary: false };
    expect(() => makeFinding(ctx, { ...base, level: "fact", text: "Insiders bought first.", alternatives: [] })).toThrow(/R6/);
    expect(() => makeFinding(ctx, { ...base, level: "indication", text: "Coordinated buys.", alternatives: ["a legit market maker."] })).toThrow(/R6/);
    expect(() => makeGap(ctx, { rule: "test.gap", module: "funding", kind: "unverifiable", tag: "open", text: "Probably a rug.", keys: [] })).toThrow(/R6/);
  });

  it("the analysis has no field for a score of its own: checks are states, and the third-party score is shown with its source", () => {
    expect(Object.keys(checkSchema.shape)).not.toContain("score");
    expect(checkSchema.shape.state.options).toEqual(["clear", "detected", "context", "unverified"]);
  });
});

describe("rule 7: third-party data is cited with its source", () => {
  it("refuses a third-party score without its source", () => {
    const { ctx } = setup();
    expect(() =>
      makeCheck(ctx, { check: "third_party_score", state: "context", observed: { value: 71 }, keys: [], source: " ", read_at: "2026-10-19T14:22:00Z" }),
    ).toThrow(/R7/);
  });

  it("facts refuse a label or a score without its source", () => {
    const facts = JSON.parse(JSON.stringify(grainFacts()).replaceAll(grainFacts().token.mint, "So11111111111111111111111111111111111111112")) as {
      wallets: { labels: Record<string, unknown>[] }[];
      scores: Record<string, unknown>[];
    };
    const noLabelSource = structuredClone(facts);
    noLabelSource.wallets = noLabelSource.wallets.map(w => ({ ...w, labels: w.labels.map(l => ({ ...l, label_source: undefined })) }));
    expect(caseFactsSchema.safeParse(noLabelSource).success).toBe(false);
    const noScoreSource = structuredClone(facts);
    noScoreSource.scores = noScoreSource.scores.map(s => ({ ...s, source: undefined }));
    expect(caseFactsSchema.safeParse(noScoreSource).success).toBe(false);
  });
});

describe("golden rule: every link and finding carries evidence or a gap", () => {
  it("refuses a link with neither", () => {
    const { ctx, link } = setup();
    expect(() => makeLink(ctx, link({ keys: [], gaps: [], level: "weak", type: "timing", caveat: "Timing." }))).toThrow(/golden rule/);
  });

  it("refuses a finding with neither, and a fact backed only by a gap", () => {
    const { ctx } = setup();
    const base = { rule: "test.finding", module: "funding" as const, text: "The 40 SOL inflow is not traced.", alternatives: [], in_summary: false };
    expect(() => makeFinding(ctx, { ...base, level: "fact", keys: [], gaps: [] })).toThrow(/golden rule/);
    expect(() => makeFinding(ctx, { ...base, level: "fact", keys: [], gaps: ["G-01"] })).toThrow(/fact/);
  });

  it("an indication names its alternative and a hypothesis what would confirm it", () => {
    const { ctx, tx } = setup();
    const base = { rule: "test.finding", module: "holders" as const, text: "Cluster A acted in coordination.", keys: [citeTx(ctx, tx(SIG.E05))], gaps: [], in_summary: false };
    expect(() => makeFinding(ctx, { ...base, level: "indication", alternatives: [] })).toThrow(/alternative/);
    expect(() => makeFinding(ctx, { ...base, level: "hypothesis", alternatives: [] })).toThrow(/confirm/);
  });
});

describe("the invariants hold on real output", () => {
  it("throws InvariantError, not a generic error", () => {
    const { ctx, link } = setup();
    expect(() => makeLink(ctx, link({ to: W.w4 }))).toThrow(InvariantError);
  });
});
