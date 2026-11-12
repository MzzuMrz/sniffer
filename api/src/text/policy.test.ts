import { describe, expect, it } from "vitest";
import { caseFacts } from "../domain/fixtures/cases-bc.js";
import { grainFacts } from "../domain/fixtures/grain.js";
import { GRAIN_SAVED_CASES, GRAIN_VIEW } from "../domain/fixtures/grain-view.js";
import { analyzeCase } from "../engine/analyze.js";
import { presentCase } from "../presenters/index.js";
/* Live mode's templates (not-live modules, unreadable tokens) register on import and are checked too. */
import "../live/live-source.js";
import "../presenters/live.js";
import { FUNDING_CAVEAT, plain, quote, quotedSpans, verbatim, violations } from "./policy.js";
import { PolicyError, recordRenders, registeredTemplates, template, type Render } from "./templates.js";

/*
 * Language policy over everything the engine and the presenters can emit: every registered
 * template with its example parameters, and every text produced for GRAIN, B and C, both as each
 * template rendered it and as it reaches the payload. No exception outside quote() and verbatim(),
 * which mark words a source wrote (a post, a bio, a label).
 */

type Built = { renders: Render[]; strings: string[] };

function build(): Built[] {
  const runs: Built[] = [];
  const collect = (value: unknown, out: string[]): void => {
    if (typeof value === "string") out.push(value);
    else if (Array.isArray(value)) for (const item of value) collect(item, out);
    else if (typeof value === "object" && value !== null) for (const item of Object.values(value)) collect(item, out);
  };
  const cases = [
    () => {
      const facts = grainFacts();
      const analysis = analyzeCase(facts);
      return { analysis, presented: presentCase({ facts, analysis, view: GRAIN_VIEW, saved: GRAIN_SAVED_CASES }) };
    },
    ...(["B", "C"] as const).map(id => () => {
      const { facts } = caseFacts(id);
      const analysis = analyzeCase(facts);
      return { analysis, presented: presentCase({ facts, analysis, view: null, saved: [] }) };
    }),
  ];
  for (const one of cases) {
    const { result, renders } = recordRenders(one);
    const strings: string[] = [];
    collect([result.analysis.links, result.analysis.findings, result.analysis.gaps, result.presented], strings);
    runs.push({ renders, strings });
  }
  return runs;
}

const runs = build();

describe("language policy", () => {
  it("every registered template passes with its example parameters", () => {
    const templates = registeredTemplates();
    expect(templates.length).toBeGreaterThan(100);
    for (const t of templates) {
      expect(t.marked.length, `${t.id} has no examples`).toBeGreaterThan(0);
      for (const marked of t.marked) expect(violations(marked, { allowOwnership: t.allowOwnership }), `${t.id}: ${plain(marked)}`).toEqual([]);
    }
  });

  it("every text rendered for GRAIN, B and C passes, quotes aside", () => {
    for (const { renders } of runs) {
      expect(renders.length).toBeGreaterThan(0);
      for (const r of renders) expect(violations(r.marked, { allowOwnership: r.allowOwnership }), `${r.id}: ${plain(r.marked)}`).toEqual([]);
    }
  });

  it("every string that reaches a payload passes, with only the quotes the templates marked set aside", () => {
    for (const { renders, strings } of runs) {
      const quoted = [...new Set(renders.flatMap(r => quotedSpans(r.marked)))].filter(q => q !== "");
      const hypotheses = new Set(renders.filter(r => r.allowOwnership).map(r => plain(r.marked)));
      for (const text of strings) {
        let checked = text;
        for (const q of quoted) checked = checked.replaceAll(q, " ");
        expect(violations(checked, { allowOwnership: hypotheses.has(text) }), text).toEqual([]);
      }
    }
  });

  it("only hypotheses may name a common operator", () => {
    const owners = registeredTemplates().filter(t => t.allowOwnership).map(t => t.id);
    expect(owners.every(id => /hypothesis|same_operator|sibling|upstream/.test(id)), owners.join(", ")).toBe(true);
  });

  describe("rejects", () => {
    it.each([
      "This token is a scam.",
      "Classic rug pull by the deployer.",
      "The deployer rugged the pool.",
      "Insiders hold 18.4%.",
      "Fraudulent launch.",
      "Looks like a honeypot.",
      "The contract is safe.",
      "Returns are guaranteed.",
      "The team seems legit.",
      "A trustworthy deployer.",
      "The token looks clean.",
      "Pump and dump pattern.",
      "No red flags found.",
      "Our risk score is 82.",
    ])("verdicts: %s", text => {
      expect(violations(text)).not.toEqual([]);
    });

    it.each(["You should buy before the migration.", "Strong buy.", "Buy signal on the 5m chart.", "Sell now.", "Time to sell.", "Consider buying the dip.", "Ape in."])(
      "advice: %s",
      text => {
        expect(violations(text)).not.toEqual([]);
      },
    );

    it.each(["Both wallets have the same owner.", "One person runs both wallets.", "The funder controls the deployer.", "They are a single entity."])(
      "ownership claims outside a hypothesis: %s",
      text => {
        expect(violations(text)).not.toEqual([]);
        expect(violations(text, { allowOwnership: true })).toEqual([]);
      },
    );

    it("a template that renders a forbidden text throws instead of emitting it", () => {
      const bad = template("test.policy.bad", (p: { word: string }) => `The launch was a ${p.word}.`, [{ word: "launch" }]);
      expect(bad({ word: "launch" })).toBe("The launch was a launch.");
      expect(() => bad({ word: "scam" })).toThrow(PolicyError);
    });
  });

  describe("allows", () => {
    it.each(["bought 6.9% on the bonding curve", "D3a9…7e2c sells 2.0% for 38.40 SOL", "dev buy 3.1%", "the deployer sold its entire allocation", "Holders 3 and 6 were funded by the same exchange hot wallet"])(
      "describing trades and services: %s",
      text => {
        expect(violations(text)).toEqual([]);
      },
    );

    it("the rule-2 caveat, the one sentence that names an owner to deny it", () => {
      expect(violations(FUNDING_CAVEAT)).toEqual([]);
    });

    it("word-for-word quotes of evidence and verbatim labels, and nothing outside them", () => {
      expect(violations(`posted ${quote("this is not a rug, trust me")}`)).toEqual([]);
      expect(violations(`labeled ${verbatim("Scam reports desk")} by a provider`)).toEqual([]);
      expect(plain(`posted ${quote("safe")}`)).toBe('posted "safe"');
      expect(violations(`posted ${quote("hello")} and it is safe`)).not.toEqual([]);
    });
  });
});
