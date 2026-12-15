import { fudFacts } from "../testing/fud.js";
import { describe, expect, it } from "vitest";
import type { CaseAnalysis } from "../domain/analysis.js";
import type { CaseFacts } from "../domain/facts.js";
import { caseFacts } from "../domain/fixtures/cases-bc.js";
import { grainFacts, SIG, W } from "../domain/fixtures/grain.js";
import { presentCase } from "../presenters/index.js";
import { analyzeCase, RULES } from "./analyze.js";
import { ENGINE_CONFIG, type ThresholdName } from "./config.js";

/*
 * Each threshold of engine/config.ts at its edge: the value that still counts and the next one that
 * does not. Facts are copies of GRAIN, B or C with one fact moved. Each rule also records in
 * `explain` which thresholds it used.
 */

const second = (iso: string, seconds: number): string => new Date(Date.parse(iso) + seconds * 1000).toISOString().replace(".000Z", "Z");

function variant(base: CaseFacts, edit: (facts: CaseFacts) => void): CaseAnalysis {
  const facts = structuredClone(base);
  edit(facts);
  return analyzeCase(facts);
}

function moveTx(facts: CaseFacts, signature: string, at: string): void {
  const tx = facts.transactions.find(t => t.signature === signature);
  if (tx === undefined) throw new Error(`no transaction ${signature}`);
  tx.at = at;
}

const explained = (analysis: CaseAnalysis, rule: string, threshold: ThresholdName) =>
  analysis.explain.some(e => e.rule === rule && e.thresholds.some(t => t.name === threshold && t.value === ENGINE_CONFIG[threshold].value));

const B = caseFacts("B").facts;
const C = caseFacts("C").facts;
const signatureOf = (facts: CaseFacts, prefix: string): string => {
  const tx = facts.transactions.find(t => t.signature.startsWith(prefix));
  if (tx === undefined) throw new Error(`no transaction ${prefix}`);
  return tx.signature;
};

describe("thresholds at their edge", () => {
  it("sharedServiceWindowMinutes (60): withdrawals 60 min apart are a weak link, 60 min 1 s apart are not", () => {
    const later = signatureOf(B, "2wVdx8");
    const first = B.transactions.find(t => t.signature.startsWith("GYtUAZ"))?.at ?? "";
    const at = (seconds: number) => variant(B, f => moveTx(f, later, second(first, seconds)));
    expect(at(3600).links.filter(l => l.type === "shared_service")).toHaveLength(1);
    expect(at(3601).links.filter(l => l.type === "shared_service")).toHaveLength(0);
    expect(explained(at(3600), "link.shared_service", "sharedServiceWindowMinutes")).toBe(true);
  });

  it("timingWindowSeconds (120): two buys 120 s apart are a weak timing link, 121 s apart are not", () => {
    const firstBuy = B.transactions.find(t => t.signature.startsWith("28r9J7"))?.at ?? "";
    const next = signatureOf(B, "5pgVkW");
    const at = (seconds: number) => variant(B, f => moveTx(f, next, second(firstBuy, seconds)));
    const timing = (a: CaseAnalysis) => a.links.filter(l => l.type === "timing");
    expect(timing(at(120)).map(l => l.level)).toEqual(["weak"]);
    expect(timing(at(121))).toEqual([]);
    expect(explained(at(120), "link.timing", "timingWindowSeconds")).toBe(true);
  });

  it("minFundingLamports (0.01 SOL): a transfer of exactly 0.01 SOL funds, one lamport less is dust", () => {
    const at = (lamports: string) =>
      variant(grainFacts(), f => {
        const move = f.transactions.find(t => t.signature === SIG.E06)?.moves[0];
        if (move !== undefined) move.raw = lamports;
      });
    const funds = (a: CaseAnalysis) => a.links.some(l => l.type === "funding" && l.from === W.funder && l.to === W.w2);
    expect(funds(at("10000000"))).toBe(true);
    expect(funds(at("9999999"))).toBe(false);
  });

  it("evidenceGroupWindowMinutes (10): withdrawals 10 min apart are one piece of evidence, 10 min 1 s apart are two", () => {
    const second2 = C.transactions.find(t => t.signature.startsWith("5AsthN"))?.at ?? "";
    const third = signatureOf(C, "2gc3zK");
    const at = (seconds: number) => variant(C, f => moveTx(f, third, second(second2, seconds)));
    const withdrawals = (a: CaseAnalysis) => a.evidence.filter(e => e.subject["kind"] === "withdrawals" || (e.kind === "tx" && e.signatures.includes(third) && e.signatures.length === 1));
    expect(withdrawals(at(600))).toHaveLength(1);
    expect(withdrawals(at(601))).toHaveLength(2);
    expect(explained(at(600), "link.shared_service", "evidenceGroupWindowMinutes")).toBe(true);
  });

  it("freshWalletHours (24): first seen 24 h before its funding is fresh, 24 h 1 s is not", () => {
    const funding = "2026-03-12T17:06:10Z";
    const at = (seconds: number) =>
      variant(grainFacts(), f => {
        const wallet = f.wallets.find(w => w.address === W.subject);
        if (wallet !== undefined) wallet.first_seen_at = second(funding, -seconds);
      });
    const text = (a: CaseAnalysis) => a.findings.find(f => f.rule === "finding.group_coordination")?.text ?? "";
    /* Wording of the hardening stage (the finding describes what it saw); the 24 h boundary is the same. */
    expect(text(at(24 * 3600))).toMatch(/Two of them had no earlier activity/);
    expect(text(at(24 * 3600 + 1))).toMatch(/One of them had no earlier activity/);
    expect(explained(at(0), "finding.group_coordination", "freshWalletHours")).toBe(true);
  });

  it("coordinationWindowMinutes (10): a wallet that bought 10 min after its own funding counts, 11 min does not", () => {
    /*
     * Hardening (audit P3): the window runs from each wallet's funding to its own first buy, not from
     * the first funding of the group to the last buy. w3 was funded at 17:09:15.
     */
    const fundingW3 = "2026-03-12T17:09:15Z";
    const at = (seconds: number) => variant(grainFacts(), f => moveTx(f, SIG.buyW3, second(fundingW3, seconds)));
    const coordination = (a: CaseAnalysis) => a.findings.filter(f => f.rule === "finding.group_coordination");
    expect(coordination(at(600)).map(f => [f.level, /three wallets received SOL/.test(f.text)])).toEqual([["indication", true]]);
    expect(coordination(at(660)).map(f => [f.level, /two wallets received SOL/.test(f.text)])).toEqual([["indication", true]]);
    expect(explained(at(600), "finding.group_coordination", "coordinationWindowMinutes")).toBe(true);
  });

  it("patternMinLaunches (3): three earlier launches describe a pattern, two do not and the module says why", () => {
    const facts = grainFacts();
    expect(analyzeCase(facts).findings.some(f => f.rule === "finding.deployer_pattern")).toBe(true);
    const two = structuredClone(facts);
    two.launches = two.launches.filter(l => l.symbol !== "BRINE");
    const analysis = analyzeCase(two);
    expect(analysis.findings.some(f => f.rule === "finding.deployer_pattern")).toBe(false);
    const deployer = presentCase({ facts: two, analysis, view: null, saved: [] }).modules.deployer.payload;
    expect(deployer["pattern"]).toMatchObject({ text: "2 earlier launches; no pattern is described below 3." });
  });

  it("patternExitHours (24): a full sell 24 h after creation is a fast exit, 24 h 1 s is not", () => {
    const created = "2026-01-08T15:02:40Z";
    const at = (seconds: number) =>
      variant(grainFacts(), f => {
        const sell = f.launches.find(l => l.symbol === "MOSS")?.dev_sells[0];
        if (sell !== undefined) sell.at = second(created, seconds);
      });
    const text = (a: CaseAnalysis) => a.findings.find(f => f.rule === "finding.deployer_pattern")?.text ?? "";
    /* The finding says its numbers (D-18); the 24 h boundary is the same. */
    expect(text(at(24 * 3600))).toMatch(/In 2 of its 3 earlier launches/);
    expect(text(at(24 * 3600 + 1))).toMatch(/In 1 of its 3 earlier launches/);
    expect(explained(at(0), "finding.deployer_pattern", "patternExitHours")).toBe(true);
  });

  it("concentrationDetectedPct (20): a top 10 of 20.0% is context, 20.1% is detected", () => {
    const at = (raw: string) =>
      variant(C, f => {
        const holding = f.holdings.find(h => h.owner === f.token.creator);
        if (holding !== undefined) holding.raw = raw;
      });
    const state = (a: CaseAnalysis) => a.checks.find(c => c.check === "holder_concentration")?.state;
    expect(state(at("25000000000000"))).toBe("context");
    expect(state(at("26000000000000"))).toBe("detected");
    expect(explained(at("25000000000000"), "check.concentration", "concentrationDetectedPct")).toBe(true);
  });

  it("captureGapDays (14): captures 14 days apart leave no gap, 14 days 1 s apart do", () => {
    const from = "2026-03-13T23:40:00Z";
    const at = (seconds: number) =>
      variant(grainFacts(), f => {
        const capture = f.social?.captures.find(c => c.captured_at === "2026-04-01T08:00:00Z");
        if (capture !== undefined) capture.captured_at = second(from, seconds);
      });
    const startingThere = (a: CaseAnalysis) => a.social?.capture_gaps.filter(g => g.from === from) ?? [];
    expect(startingThere(at(14 * 86400))).toEqual([]);
    expect(startingThere(at(14 * 86400 + 1))).toHaveLength(1);
  });

  it("promotionWindowDays (3): a post 3 days after a launch promotes it, 3 days 1 s after does not", () => {
    const created = "2026-01-08T15:02:40Z";
    const at = (seconds: number) =>
      variant(grainFacts(), f => {
        const post = f.social?.posts.find(p => p.text === "MOSS is live.");
        if (post !== undefined) post.created_at = second(created, seconds);
      });
    const text = (a: CaseAnalysis) => a.findings.find(f => f.rule === "finding.account_promotions")?.text ?? "";
    expect(text(at(3 * 86400))).toMatch(/promoted two earlier launches/);
    expect(text(at(3 * 86400 + 1))).toMatch(/promoted one earlier launch /);
  });

  it("every threshold has a value, a unit, a source and a reason", () => {
    for (const [name, threshold] of Object.entries(ENGINE_CONFIG)) {
      expect(Number.isFinite(threshold.value), name).toBe(true);
      expect(threshold.unit.length, name).toBeGreaterThan(0);
      expect(threshold.source.length, name).toBeGreaterThan(0);
      expect(threshold.why.length, name).toBeGreaterThan(20);
    }
  });
});

describe("every rule runs on at least one of GRAIN, B and C and explains what it produced", () => {
  const analyses = [analyzeCase(grainFacts()), analyzeCase(B), analyzeCase(C)];

  it("each rule leaves an explain entry or an output with its id", () => {
    const produced = new Set(
      analyses.flatMap(a => [
        ...a.explain.map(e => e.rule),
        ...a.links.map(l => l.rule),
        ...a.findings.map(f => f.rule),
        ...a.gaps.map(g => g.rule),
      ]),
    );
    const timing = variant(B, f => moveTx(f, signatureOf(B, "5pgVkW"), second(B.transactions.find(t => t.signature.startsWith("28r9J7"))?.at ?? "", 60)));
    for (const entry of timing.explain) produced.add(entry.rule);
    /* B with its market read failed: sources.unavailable turns it into a gap. */
    const failedRead = variant(B, f => {
      f.source_reads.push({ module: "overview", what: "price, volume and liquidity", outcome: "timeout", detail: "no answer within 8000 ms", source: "dexscreener", read_at: f.cutoff });
    });
    for (const entry of failedRead.explain) produced.add(entry.rule);
    expect(failedRead.gaps.find(g => g.rule === "sources.unavailable")).toMatchObject({ module: "overview", kind: "source_unavailable", tag: "partial" });
    expect(failedRead.modules.overview).toBe("partial");
    /* B with a third party's check (phase 3) that contradicts the chain read: both third-party rules run. */
    const contrast = variant(B, f => {
      f.third_party_checks = [
        {
          provider: "GoPlus",
          provider_id: "goplus",
          url: "https://gopluslabs.io/token-security/solana/x",
          measures: ["token functions an authority can still use"],
          ignores: ["wallet relationships"],
          says: { mint_authority: "present" },
          source: "goplus",
          read_at: f.cutoff,
        },
      ];
    });
    for (const entry of contrast.explain) produced.add(entry.rule);
    for (const finding of contrast.findings) produced.add(finding.rule);
    /* B with a launch window (ADR 0033, live only) that flags a co-signed buy, a paid fee and a buyer in the creation's block. */
    const [t1, t2, t3] = B.transactions;
    const launch = variant(B, f => {
      f.launch_window = {
        create_slot: 1,
        complete: false,
        cosigned_buys: [t1?.signature ?? ""],
        creator_paid_fee_for: [t2?.signature ?? ""],
        same_slot_buyers: [B.holdings[0]?.owner ?? ""],
        same_slot_signatures: [t3?.signature ?? ""],
        next_slot_buyers: [],
        read_at: f.cutoff,
        source: "helius-history",
      };
    });
    for (const finding of launch.findings) produced.add(finding.rule);
    /* B whose creator an earlier case saw as a creator (cross-case memory, ADR 0032). */
    const remembered = variant(B, f => {
      f.prior_observations = [
        { address: f.token.creator, role: "creator", case_id: "k3j9x2m1q8zt", mint: "So11111111111111111111111111111111111111112", symbol: "MOSS", signature: f.token.create_signature, at: f.token.created_at, source: "helius-history", read_at: f.cutoff },
      ];
    });
    for (const finding of remembered.findings) produced.add(finding.rule);
    expect(remembered.findings.find(f => f.rule === "finding.seen_before")).toMatchObject({ level: "fact", module: "deployer" });
    expect(launch.findings.find(f => f.rule === "finding.launch_same_block")).toMatchObject({ level: "indication", alternatives: [expect.stringContaining("sniping bot")] });
    /* GRAIN with a market history for the deployer's earlier launches (ADR 0037): each faded within days. */
    const histories = variant(grainFacts(), f => {
      for (const launch of f.launches.filter(l => l.creator === W.deployer)) {
        launch.activity = { last_active_at: launch.created_at.slice(0, 10) + "T00:00:00Z", active_days: 1, source: "coingecko", read_at: f.cutoff };
      }
    });
    for (const finding of histories.findings) produced.add(finding.rule);
    expect(histories.findings.find(f => f.rule === "finding.launch_outcomes")).toMatchObject({ level: "indication", module: "deployer" });
    const ruleIds = RULES.map(rule => rule.id);
    const fud = analyzeCase(fudFacts());
    for (const entry of fud.explain) produced.add(entry.rule);
    for (const finding of fud.findings) produced.add(finding.rule);
    for (const gap of fud.gaps) produced.add(gap.rule);
    expect(ruleIds).toHaveLength(42);
    for (const rule of ruleIds) expect(produced.has(rule), rule).toBe(true);
  });

  it("explain names facts for every entry and only thresholds of the config", () => {
    for (const analysis of analyses) {
      for (const entry of analysis.explain) {
        expect(entry.facts.length, `${entry.rule} ${entry.output}`).toBeGreaterThan(0);
        for (const t of entry.thresholds) expect(ENGINE_CONFIG[t.name as ThresholdName]?.value).toBe(t.value);
      }
    }
  });
});
