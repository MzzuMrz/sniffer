import { describe, expect, it } from "vitest";
import { caseFacts } from "../domain/fixtures/cases-bc.js";
import { grainFacts } from "../domain/fixtures/grain.js";
import { GRAIN_SAVED_CASES, GRAIN_VIEW } from "../domain/fixtures/grain-view.js";
import { analyzeCase } from "../engine/analyze.js";
import { presentCase } from "../presenters/index.js";
import "../live/live-source.js";
import "../presenters/live.js";
import "../watch/service.js";
import { OWNERSHIP_CLAIMS, plain, violations } from "./policy.js";
import { registeredTemplates } from "./templates.js";

/*
 * Rule 2, phase 2: no text of links, findings or the summary states or suggests that two wallets
 * have the same owner, at any level, hypotheses included. A text may say where funds came from or
 * may come from; never who is behind two wallets. The one sentence that names an owner is the
 * rule-2 caveat, which denies it.
 */

const OWNERSHIP = new Set(OWNERSHIP_CLAIMS.map(r => r.id));
const ownershipClaims = (marked: string) => violations(marked).filter(v => OWNERSHIP.has(v.rule));

/** Template families whose texts end up in links, findings, the summary and the trace. */
const FAMILIES = ["link.", "group.", "finding.", "trace.", "present.summary.", "present.holders.", "present.funding.", "present.deployer.", "present.overview.", "present.social.", "social.", "watch.", "live."];

type Run = () => { analysis: ReturnType<typeof analyzeCase>; presented: ReturnType<typeof presentCase> };

const RUNS: [string, Run][] = [
  [
    "GRAIN",
    () => {
      const facts = grainFacts();
      const analysis = analyzeCase(facts);
      return { analysis, presented: presentCase({ facts, analysis, view: GRAIN_VIEW, saved: GRAIN_SAVED_CASES }) };
    },
  ],
  ...(["B", "C"] as const).map((id): [string, Run] => [
    `case ${id}`,
    () => {
      const { facts } = caseFacts(id);
      const analysis = analyzeCase(facts);
      return { analysis, presented: presentCase({ facts, analysis, view: null, saved: [] }) };
    },
  ]),
];

function texts(run: Run): string[] {
  const { analysis, presented } = run();
  const out: string[] = [];
  for (const l of analysis.links) out.push(l.reason, l.caveat);
  for (const f of analysis.findings) out.push(f.text, ...(f.headline_text === undefined ? [] : [f.headline_text]), ...(f.module_text === undefined ? [] : [f.module_text]), ...f.alternatives, ...(f.confirm_with === undefined ? [] : [f.confirm_with]), ...(f.why === undefined ? [] : [f.why]));
  /* As shown: every string of the summary and of the holder map's links, one by one. */
  const collect = (value: unknown): void => {
    if (typeof value === "string") out.push(value);
    else if (Array.isArray(value)) for (const item of value) collect(item);
    else if (typeof value === "object" && value !== null) for (const item of Object.values(value)) collect(item);
  };
  collect([presented.modules.summary.payload, presented.modules.holders.payload["links"], presented.modules.deployer.payload["connections"], presented.modules.funding.payload]);
  return out;
}

describe("no text says or suggests that two wallets have one owner", () => {
  it("in any template of links, groups, findings, the trace or the summary, with its examples", () => {
    const templates = registeredTemplates().filter(t => FAMILIES.some(f => t.id.startsWith(f)));
    expect(templates.length).toBeGreaterThan(80);
    for (const t of templates) for (const marked of t.marked) expect(ownershipClaims(marked), `${t.id}: ${plain(marked)}`).toEqual([]);
  });

  it.each(RUNS)("in every link, finding (hypotheses included) and the summary of %s", (_name, run) => {
    const all = texts(run);
    expect(all.length).toBeGreaterThan(5);
    for (const text of all) expect(ownershipClaims(text), text).toEqual([]);
  });

  it.each([
    "The funder and the deployer are operated by the same person or team.",
    "Kp2v…9sTx belongs to the same operator.",
    "These wallets share an owner.",
    "The two wallets are under common control.",
    "Both are alt wallets of the deployer.",
    "The deployer controls both wallets.",
    "It is one and the same wallet owner.",
    "A single entity runs the group.",
  ])("catches a text that would claim one: %s", text => {
    expect(ownershipClaims(text)).not.toEqual([]);
  });

  it("lets through texts about where funds come from, which say nothing about owners", () => {
    for (const text of [
      "The funder's and the deployer's funds may come from a common source upstream of 8eZ1…44dQ.",
      "Kp2v…9sTx's funds may come from the same chain of wallets as the deployer's.",
      "Shared funding source",
      "Two wallets withdrew from the same exchange within an hour.",
    ]) expect(ownershipClaims(text), text).toEqual([]);
  });
});
