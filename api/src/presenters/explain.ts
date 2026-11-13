import { z } from "zod";
import type { ModuleId } from "../contract/index.js";
import type { Check, Evidence, Finding, Gap } from "../domain/analysis.js";
import type { Presenting } from "./context.js";
import { overviewFindings, overviewGaps } from "./overview.js";
import { summaryGaps } from "./summary.js";

/**
 * Explain mode (`GET /cases/{id}/modules/{module}?explain=1`): for every link, finding, gap and
 * check a module shows, the rule that produced it, the facts it rests on and the thresholds with
 * their values. A debugging aid outside the contract (contract-changes.md C18); the front does not
 * read it.
 */

export const explainItemSchema = z.strictObject({
  /** The id the module shows: a link id of the view (`f-subj`), or the engine's (`F-03`, `G-02`, a check name). */
  output: z.string().min(1),
  kind: z.enum(["link", "finding", "gap", "check"]),
  rule: z.string().min(1),
  /** Evidence level of a link or a finding, state of a check, kind of a gap. */
  level: z.string().min(1),
  evidence: z.array(z.string()),
  /** Signatures, accounts read at a slot, archive captures, addresses: what the rule read. */
  facts: z.array(z.string().min(1)),
  thresholds: z.array(z.strictObject({ name: z.string(), value: z.number(), unit: z.string() })),
});
export type ExplainItem = z.infer<typeof explainItemSchema>;
export const moduleExplainSchema = z.array(explainItemSchema);

/** The rule behind each check (checks carry their name, not a rule id). */
const CHECK_RULES: Record<Check["check"], string> = {
  mint_authority: "check.authorities",
  freeze_authority: "check.authorities",
  metadata_mutable: "check.metadata",
  transfer_fees: "check.transfer_fees",
  holder_concentration: "check.concentration",
  liquidity: "check.liquidity",
  third_party_score: "check.third_party_score",
  third_party_check: "check.third_party_check",
  offchain_allocations: "check.offchain",
};

export function presentExplain(p: Presenting, module: ModuleId): ExplainItem[] {
  const { analysis } = p;
  const thresholds = (rule: string): ExplainItem["thresholds"] => {
    const seen = new Map<string, ExplainItem["thresholds"][number]>();
    for (const entry of analysis.explain.filter(e => e.rule === rule)) {
      for (const t of entry.thresholds) if (typeof t.value === "number") seen.set(t.name, { name: t.name, value: t.value, unit: t.unit });
    }
    return [...seen.values()];
  };
  const factsOf = (aliases: readonly string[]): string[] =>
    aliases.flatMap(alias => {
      const e: Evidence | undefined = analysis.evidence.find(x => x.alias === alias);
      if (e === undefined) return [];
      if (e.kind === "tx") return e.signatures;
      if (e.kind === "account") return [`${e.account} at slot ${e.slot}`];
      return [e.capture_url];
    });
  const ruleFacts = (rule: string): string[] => analysis.explain.filter(e => e.rule === rule).flatMap(e => e.facts);
  /* A gap's own notes when the rule left some for it; the rule's otherwise (older rules note per rule). */
  const gapFacts = (g: Gap): string[] => {
    const own = analysis.explain.filter(e => e.output === g.id).flatMap(e => e.facts);
    return own.length > 0 ? own : ruleFacts(g.rule);
  };

  const finding = (f: Finding): ExplainItem => ({
    output: f.id,
    kind: "finding",
    rule: f.rule,
    level: f.level,
    evidence: f.evidence,
    facts: unique([...factsOf(f.evidence), ...f.gaps.map(g => `gap ${g}`)]),
    thresholds: thresholds(f.rule),
  });
  const gap = (g: Gap): ExplainItem => ({
    output: g.id,
    kind: "gap",
    rule: g.rule,
    level: g.reason === undefined ? g.kind : `${g.kind} (${g.reason})`,
    evidence: g.evidence,
    facts: unique(g.evidence.length > 0 ? factsOf(g.evidence) : gapFacts(g)),
    thresholds: thresholds(g.rule),
  });
  const check = (c: Check): ExplainItem => {
    const rule = CHECK_RULES[c.check];
    return {
      output: c.check,
      kind: "check",
      rule,
      level: c.state,
      evidence: c.evidence,
      facts: unique([...factsOf(c.evidence), `${c.source}, read ${c.read_at}`, ...(c.gap === undefined ? [] : [`gap ${c.gap}`])]),
      thresholds: thresholds(rule),
    };
  };
  const links = (): ExplainItem[] =>
    analysis.links.map(l => ({
      output: p.input.view?.links.find(v => v.from === l.from && v.to === l.to)?.id ?? l.id,
      kind: "link",
      rule: l.rule,
      level: l.level,
      evidence: l.evidence,
      facts: unique([`${l.from} -> ${l.to}`, ...factsOf(l.evidence)]),
      thresholds: thresholds(l.rule),
    }));
  const ofModule = (m: ModuleId) => [
    ...analysis.findings.filter(f => f.module === m).map(finding),
    ...analysis.gaps.filter(g => g.module === m).map(gap),
  ];

  switch (module) {
    case "overview":
      return [...overviewFindings(p).map(finding), ...overviewGaps(p).map(gap)];
    case "holders":
      return [...links(), ...ofModule("holders")];
    case "security":
      return [...analysis.checks.map(check), ...ofModule("security")];
    case "deployer":
    case "funding":
    case "social":
      return ofModule(module);
    case "summary":
      return [...analysis.findings.filter(f => f.in_summary).map(finding), ...summaryGaps(p).map(gap)];
    case "watchlists":
    case "cases":
      return [];
  }
}

const unique = (items: readonly string[]): string[] => [...new Set(items)];
