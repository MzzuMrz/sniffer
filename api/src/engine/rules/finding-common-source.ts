import { short } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";

export const id = "finding.common_source";

/**
 * Value that moved both ways between the deployer and its funder raises a question the chain can
 * answer: whether their funds come from a common source. That is the hypothesis, with what would
 * support it taken from where the funding trace stopped. It never says who is behind the wallets:
 * rule 2 forbids deriving, or suggesting, a common owner (phase 2).
 */
const text = template(
  `${id}.text`,
  (p: { upstream?: string }) =>
    `The funder's and the deployer's funds may come from a common source${p.upstream === undefined ? "" : ` upstream of ${p.upstream}`}.`,
  [{ upstream: "8eZ1…44dQ" }, {}],
);
const confirm = template(
  `${id}.confirm`,
  (p: { upstream?: string; inflow?: string }) =>
    `the sender and signature of the unresolved ${p.inflow ?? "SOL"} inflow upstream of ${p.upstream ?? "the funding trace"}, showing a direct origin at the deployer.`,
  [{ upstream: "8eZ1", inflow: "40 SOL" }, {}],
);

export function run(ctx: Context): void {
  const link = ctx.out.links.find(l => l.type === "mixed" && (l.from === ctx.deployer || l.to === ctx.deployer));
  if (link === undefined) return;
  if (!ctx.out.findings.some(f => f.rule === "finding.two_way_flow")) return;
  const coverage = ctx.out.gaps.find(g => g.kind === "trace_end" && g.reason === "coverage");
  const deepest = ctx.trace.filter(n => n.direction === "backward" && !ctx.isService(n.wallet) && n.gap === undefined).sort((a, b) => b.depth - a.depth)[0];
  const inflow = coverage === undefined ? undefined : /^(\d+(?:\.\d+)? SOL)/.exec(coverage.text)?.[1];
  if (coverage === undefined || inflow === undefined || deepest === undefined || deepest.depth === 0) return;
  const upstream = deepest === undefined || deepest.depth === 0 ? undefined : short(deepest.wallet);
  makeFinding(ctx, {
    rule: id,
    module: "deployer",
    level: "hypothesis",
    text: text(upstream === undefined ? {} : { upstream }),
    keys: [...link.keys],
    gaps: coverage === undefined ? [] : [coverage.id],
    alternatives: [],
    confirm_with: confirm({
      ...(deepest === undefined || deepest.depth === 0 ? {} : { upstream: short(deepest.wallet).slice(0, 4) }),
      ...(inflow === undefined ? {} : { inflow }),
    }),
    in_summary: true,
  });
  ctx.note("common source", id, link.keys);
}
