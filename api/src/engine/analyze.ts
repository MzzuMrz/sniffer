import { z } from "zod";
import { moduleIdSchema, type ModuleStatus } from "../contract/index.js";
import { caseAnalysisSchema, type CaseAnalysis, type Finding, type Gap, type Link } from "../domain/analysis.js";
import type { CaseFacts } from "../domain/facts.js";
import { addressSchema } from "../domain/primitives.js";
import type { EngineConfig } from "./config.js";
import { Context } from "./context.js";
import { checkLink, EvidenceMismatch, InvariantError, makeGap } from "./invariants.js";
import { PolicyError, template } from "../text/templates.js";
import * as checkCurveSanity from "./rules/check-curve-sanity.js";
import * as checkAuthorities from "./rules/check-authorities.js";
import * as checkConcentration from "./rules/check-concentration.js";
import * as checkLiquidity from "./rules/check-liquidity.js";
import * as checkMetadata from "./rules/check-metadata.js";
import * as checkOffchain from "./rules/check-offchain.js";
import * as checkThirdParty from "./rules/check-third-party.js";
import * as checkThirdPartyScore from "./rules/check-third-party-score.js";
import * as checkTransferFees from "./rules/check-transfer-fees.js";
import * as findingAccounting from "./rules/finding-accounting.js";
import * as findingAccountPromotions from "./rules/finding-account-promotions.js";
import * as findingAuthorities from "./rules/finding-authorities.js";
import * as findingCommonFunder from "./rules/finding-common-funder.js";
import * as findingDeployerFunder from "./rules/finding-deployer-funder.js";
import * as findingLaunchOutcomes from "./rules/finding-launch-outcomes.js";
import * as findingDeployerPattern from "./rules/finding-deployer-pattern.js";
import * as findingDevBuy from "./rules/finding-dev-buy.js";
import * as findingEarlierLaunches from "./rules/finding-earlier-launches.js";
import * as findingGroupCoordination from "./rules/finding-group-coordination.js";
import * as findingPostVsChain from "./rules/finding-post-vs-chain.js";
import * as findingCommonSource from "./rules/finding-common-source.js";
import * as findingSharedService from "./rules/finding-shared-service.js";
import * as findingSiblingLauncher from "./rules/finding-sibling-launcher.js";
import * as findingThirdPartyDiscrepancy from "./rules/finding-third-party-discrepancy.js";
import * as findingTwoWayFlow from "./rules/finding-two-way-flow.js";
import * as findingSeenBefore from "./rules/finding-seen-before.js";
import { cosignedId, feePayerId, runCosigned, runFeePayer, runSameBlock, sameBlockId } from "./rules/finding-launch-window.js";
import * as findingUpstreamWallet from "./rules/finding-upstream-wallet.js";
import * as groupComponents from "./rules/group-components.js";
import * as linkFunding from "./rules/link-funding.js";
import * as linkMixed from "./rules/link-mixed.js";
import * as linkSharedService from "./rules/link-shared-service.js";
import * as linkTiming from "./rules/link-timing.js";
import * as linkTokenTransfer from "./rules/link-token-transfer.js";
import * as socialHistory from "./rules/social-history.js";
import * as sourcesConflict from "./rules/sources-conflict.js";
import * as sourcesUnavailable from "./rules/sources-unavailable.js";
import * as traceBackward from "./rules/trace-backward.js";
import * as traceForward from "./rules/trace-forward.js";
import * as traceHops from "./rules/trace-hops.js";

export type Rule = { id: string; run: (ctx: Context) => void };

/**
 * Every rule, in the order it runs. Links first, then groups (which complete some link caveats),
 * the trace, the checks, the social history and the conflicts, and last the findings, which read
 * all of the above. The order of the findings is the order of the summary.
 */
export const RULES: readonly Rule[] = [
  linkFunding,
  linkTokenTransfer,
  linkMixed,
  linkSharedService,
  linkTiming,
  groupComponents,
  traceBackward,
  traceForward,
  traceHops,
  checkCurveSanity,
  checkAuthorities,
  checkMetadata,
  checkTransferFees,
  checkConcentration,
  checkLiquidity,
  checkThirdPartyScore,
  checkThirdParty,
  checkOffchain,
  socialHistory,
  sourcesConflict,
  sourcesUnavailable,
  findingAccounting,
  findingCommonFunder,
  findingTwoWayFlow,
  findingPostVsChain,
  findingDeployerFunder,
  findingSeenBefore,
  findingUpstreamWallet,
  findingGroupCoordination,
  { id: cosignedId, run: runCosigned },
  { id: feePayerId, run: runFeePayer },
  { id: sameBlockId, run: runSameBlock },
  findingDeployerPattern,
  findingLaunchOutcomes,
  findingCommonSource,
  findingSiblingLauncher,
  findingEarlierLaunches,
  findingDevBuy,
  findingAuthorities,
  findingThirdPartyDiscrepancy,
  findingAccountPromotions,
  findingSharedService,
];

/** Gaps that leave a module incomplete: a source that did not answer, a check that did not run,
 * a trace cut by our own limits (the depth, another asset, history not read). A cut by visibility
 * (an exchange, a bridge, a service-like wallet, a program account) or by coverage is the normal end
 * of a trace and leaves the module ready. */
export const leavesIncomplete = (gap: Gap): boolean =>
  gap.kind === "source_unavailable" ||
  gap.kind === "check_failed" ||
  (gap.kind === "trace_end" && (gap.reason === "depth" || gap.reason === "non_sol_asset" || gap.reason === "not_read"));

const TYPE_ORDER = { funding: 0, token_transfer: 1, mixed: 2, shared_service: 3, timing: 4 } as const;

/** Runs the engine on the facts of one case. Pure: same facts (and thresholds), same analysis. */
/** Said when a rule's own text breaks the language policy: what it would have shown is left out. */
const policyGap = template(
  "engine.policy_gap",
  (p: { rule: string }) => `What rule ${p.rule} would have shown is left out: its text did not pass the language policy. The rest of the case is unaffected.`,
  [{ rule: "finding.dev_buy" }],
);

/** A text of our own that breaks the policy at runtime: the rule's output is dropped with a gap, never the case. */
const isPolicyBreak = (error: unknown): boolean =>
  error instanceof PolicyError || (error instanceof InvariantError && error.message.startsWith("R6:"));

export function analyzeCase(facts: CaseFacts, config?: EngineConfig): CaseAnalysis {
  const ctx = new Context(facts, config);
  const guarded = (rule: string, run: () => void): void => {
    try {
      run();
    } catch (error) {
      if (error instanceof EvidenceMismatch) {
        makeGap(ctx, { rule, module: "summary", kind: "unverifiable", tag: "open", text: `A conclusion from ${rule} was withheld because its cited transaction movements did not support its endpoints, direction or amount.`, keys: [] });
        return;
      }
      if (!isPolicyBreak(error)) throw error;
      makeGap(ctx, { rule, module: "summary", kind: "unverifiable", tag: "open", text: policyGap({ rule }), keys: [] });
    }
  };
  for (const rule of RULES) {
    guarded(rule.id, () => rule.run(ctx));
    if (rule === groupComponents) {
      /* A copy: a link whose caveat breaks the policy is removed from the list while it is walked. */
      const snapshot = ctx.out.links.slice();
      for (const link of snapshot) {
        if (link.caveatWithGroups !== undefined) {
          const render = link.caveatWithGroups;
          guarded(link.rule, () => {
            link.caveat = render(ctx.out.groups);
            checkLink(ctx, link);
          });
          /* A link whose caveat could not be written is not shown without one. */
          if (link.caveat === "") ctx.out.links.splice(ctx.out.links.indexOf(link), 1);
        }
      }
    }
  }

  const { aliasOf, evidence } = ctx.evidence.finalize(facts.aliases);
  const aliases = (keys: readonly string[]): string[] =>
    [...new Set(keys.map(aliasOf))].sort((a, b) => aliasNumber(a) - aliasNumber(b));

  const ordered = [...ctx.out.links].sort(
    (a, b) =>
      Number(a.level === "weak") - Number(b.level === "weak") ||
      TYPE_ORDER[a.type] - TYPE_ORDER[b.type] ||
      Number(ctx.holding(a.to) === 0n) - Number(ctx.holding(b.to) === 0n) ||
      a.at.localeCompare(b.at),
  );
  const linkIds = new Map(ordered.map((draft, i) => [draft, `L-${String(i + 1).padStart(2, "0")}`]));
  const links: Link[] = ordered.map(draft => ({
    id: linkIds.get(draft) ?? "",
    rule: draft.rule,
    from: draft.from,
    to: draft.to,
    type: draft.type,
    level: draft.level,
    reason: draft.reason,
    caveat: draft.caveat,
    title_from: draft.title_from,
    evidence: aliases(draft.keys),
    gaps: draft.gaps,
    at: draft.at,
  }));
  const groups = ctx.out.groups.map(group => ({
    ...group,
    links: (ctx.groupLinks.get(group.id) ?? []).map(draft => linkIds.get(draft) ?? "").filter(id => id !== ""),
  }));

  const findings: Finding[] = ctx.out.findings.map((draft, i) => ({
    id: `F-${String(i + 1).padStart(2, "0")}`,
    rule: draft.rule,
    module: draft.module,
    level: draft.level,
    text: draft.text,
    ...(draft.headline_text === undefined ? {} : { headline_text: draft.headline_text }),
    ...(draft.module_text === undefined ? {} : { module_text: draft.module_text }),
    evidence: aliases(draft.keys),
    headline_evidence: aliases(draft.headline_keys ?? draft.keys),
    gaps: draft.gaps,
    alternatives: draft.alternatives,
    ...(draft.confirm_with === undefined ? {} : { confirm_with: draft.confirm_with }),
    ...(draft.why === undefined ? {} : { why: draft.why }),
    ...(draft.headline === undefined ? {} : { headline: draft.headline }),
    in_summary: draft.in_summary,
  }));
  const gaps: Gap[] = ctx.out.gaps.map(({ keys, ...gap }) => ({ ...gap, evidence: aliases(keys) }));
  const checks = ctx.out.checks.map(({ keys, ...check }) => ({ ...check, evidence: aliases(keys) }));
  const hops = ctx.out.hops.map(({ keys, ...hop }) => ({ ...hop, evidence: aliases(keys) }));
  const social =
    ctx.out.social === null
      ? null
      : (() => {
          const { linked_keys, posts, onchain, ...rest } = ctx.out.social;
          return {
            ...rest,
            linked_evidence: aliases(linked_keys),
            onchain: onchain.map(({ keys, ...event }) => ({ ...event, evidence: aliases(keys) })),
            posts: posts.map(({ keys, ...post }) => ({ ...post, evidence: aliases(keys) })),
          };
        })();

  const modules = Object.fromEntries(
    moduleIdSchema.options.map(module => {
      const incomplete = gaps.some(g => g.module === module && leavesIncomplete(g));
      const status: ModuleStatus = incomplete ? "partial" : "ready";
      return [module, status];
    }),
  ) as Record<(typeof moduleIdSchema.options)[number], ModuleStatus>;

  const analysis: CaseAnalysis = {
    case_id: facts.case_id,
    cutoff: facts.cutoff,
    evidence,
    links,
    groups,
    findings,
    gaps,
    checks,
    hops,
    social,
    modules,
    explain: ctx.explain,
    needs: ctx.needs,
  };
  validate(analysis, facts.token.mint);
  return analysis;
}

const aliasNumber = (alias: string): number => (alias.startsWith("S-") ? 1_000_000 : 0) + Number(alias.slice(2));

/** A mint the facts declared as an exception (GRAIN's) is checked through a valid stand-in. */
function validate(analysis: CaseAnalysis, mint: string): void {
  const standIn = addressSchema.safeParse(mint).success ? undefined : "So11111111111111111111111111111111111111112";
  const checked: unknown = standIn === undefined ? analysis : JSON.parse(JSON.stringify(analysis).replaceAll(mint, standIn));
  const parsed = caseAnalysisSchema.safeParse(checked);
  if (!parsed.success) throw new Error(`the engine produced an invalid analysis:\n${z.prettifyError(parsed.error)}`);
}
