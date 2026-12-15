import { moduleIdSchema, modules as contractModules, type ModuleId } from "../contract/index.js";
import { leavesIncomplete } from "../engine/analyze.js";
import { presentCases, presentWatchlists } from "./cases.js";
import { Presenting, type PresentInput } from "./context.js";
import { presentDeployer } from "./deployer.js";
import { addressBook } from "./addresses.js";
import { presentEvidence, type ContractEvidence } from "./evidence.js";
import type { Claim } from "../db/schema.js";
import { presentExplain, type ExplainItem } from "./explain.js";
import { presentFunding } from "./funding.js";
import { presentHolders } from "./holders.js";
import { presentOverview } from "./overview.js";
import { presentSecurity } from "./security.js";
import { presentSocial } from "./social.js";
import { presentSummary } from "./summary.js";
import { signalsOf, type Signal } from "../signals/derive.js";
import { gapSchema } from "../contract/shared.js";

export type { PresentInput, SavedCase } from "./context.js";
export type { ContractEvidence } from "./evidence.js";
export { moduleExplainSchema, type ExplainItem } from "./explain.js";

/** One module as the API serves it: the payload in contract shape and what goes around it. */
export type PresentedModule = {
  /** The payload without `sources`, keys in the contract's order. */
  payload: Record<string, unknown>;
  sources: string[];
  partial: boolean;
  /** Gaps of a partial module, as the build records them. */
  gaps: { tag: string; text: string }[];
  /** Evidence aliases the payload cites. */
  cites: string[];
  /** Rule, facts and thresholds behind every link, finding, gap and check the payload shows. */
  explain: ExplainItem[];
  /** Every link and finding the module shows, with its evidence and gaps: what the golden rule checks on write (R0). */
  claims: Claim[];
  /** The case in short (C26): computed with the summary, which reads every module's analysis; empty elsewhere. */
  signals: Signal[];
};

export type PresentedCase = { modules: Record<ModuleId, PresentedModule>; evidence: Record<string, ContractEvidence> };

const PRESENTERS: Record<ModuleId, (p: Presenting) => { payload: Record<string, unknown>; sources: string[] }> = {
  overview: presentOverview,
  holders: presentHolders,
  security: presentSecurity,
  deployer: presentDeployer,
  funding: presentFunding,
  social: presentSocial,
  summary: presentSummary,
  watchlists: () => presentWatchlists(),
  cases: presentCases,
};

const ALIAS = /"([ES]-\d{2,})"/g;

/** Every module of a case and its evidence, from the facts and the engine's analysis. */
export function presentCase(input: PresentInput): PresentedCase {
  const p = new Presenting(input);
  const evidence = presentEvidence(p);
  const modules = Object.fromEntries(moduleIdSchema.options.map(module => [module, presentWith(p, module, evidence)])) as Record<
    ModuleId,
    PresentedModule
  >;
  return { modules, evidence };
}

/** One module and the evidence it cites (live mode builds each module on its own). */
export function presentModule(input: PresentInput, module: ModuleId): { module: PresentedModule; evidence: Record<string, ContractEvidence> } {
  const p = new Presenting(input);
  const all = presentEvidence(p);
  const presented = presentWith(p, module, all);
  return { module: presented, evidence: Object.fromEntries(presented.cites.flatMap(alias => (all[alias] === undefined ? [] : [[alias, all[alias]]]))) };
}

function presentWith(p: Presenting, module: ModuleId, evidence: Record<string, ContractEvidence>): PresentedModule {
  const presented = PRESENTERS[module](p);
  const { sources } = presented;
  if (p.facts.history_reads !== undefined) {
    const existing = zGaps(presented.payload["gaps"]);
    const own = p.analysis.gaps.filter(g => g.module === module).map(g => ({ tag: leavesIncomplete(g) ? "partial" as const : g.tag, text: g.module_text ?? g.text, ...p.evField(g.evidence) }));
    presented.payload = { ...presented.payload, gaps: [...new Map([...existing, ...own].map(g => [g.text, g])).values()].sort((a, b) => a.text.localeCompare(b.text)) };
  }
  /* C01: the short forms the payload shows, with their whole addresses, last in key order. */
  const addresses = addressBook(p.facts, presented.payload);
  const payload = addresses === undefined ? presented.payload : { ...presented.payload, addresses };
  const checked = contractModules[module].fixture.safeParse({ sources, ...payload });
  if (!checked.success) throw new Error(`presenter ${module} produced a payload outside the contract: ${checked.error.message}`);
  const partial = p.analysis.modules[module] === "partial";
  const cites = [...new Set([...JSON.stringify(payload).matchAll(ALIAS)].map(m => m[1] ?? ""))].filter(alias => alias in evidence);
  const gaps = p.facts.history_reads !== undefined ? zGaps(payload["gaps"]) : partial
    ? p.analysis.gaps.filter(g => g.module === module && leavesIncomplete(g)).map(g => ({ tag: "partial", text: g.module_text ?? g.text }))
    : [];
  const explain = presentExplain(p, module);
  return { payload, sources, partial, gaps, cites, explain, claims: claimsOf(p, explain), signals: module === "summary" ? signalsOf(p) : [] };
}

const zGaps = (value: unknown) => gapSchema.array().parse(value ?? []);

/** The links and findings a module shows (its explain items), with what backs each one. */
function claimsOf(p: Presenting, explain: readonly ExplainItem[]): Claim[] {
  const viewId = (from: string, to: string) => p.input.view?.links.find(v => v.from === from && v.to === to)?.id;
  return explain.flatMap((item): Claim[] => {
    if (item.kind === "finding") {
      const finding = p.analysis.findings.find(f => f.id === item.output);
      return finding === undefined ? [] : [{ kind: "finding", id: finding.id, evidence: finding.evidence, gaps: finding.gaps }];
    }
    if (item.kind === "link") {
      const link = p.analysis.links.find(l => l.id === item.output || viewId(l.from, l.to) === item.output);
      return link === undefined ? [] : [{ kind: "link", id: item.output, evidence: link.evidence, gaps: link.gaps }];
    }
    return [];
  });
}
