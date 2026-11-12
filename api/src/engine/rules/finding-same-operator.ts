import { short } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";

export const id = "finding.same_operator";

/**
 * Rule 2 forbids deriving a common owner from funding. Value that moved both ways between the
 * deployer and its funder is more than funding, and still only a hypothesis: it says what would
 * support it, taken from where the funding trace stopped.
 */
const text = template(
  `${id}.text`,
  () => "The funder and the deployer are operated by the same person or team.",
  [{}],
  { allowOwnership: true },
);
const confirm = template(
  `${id}.confirm`,
  (p: { upstream?: string; inflow?: string }) =>
    `a shared funding source${p.upstream === undefined ? "" : ` upstream of ${p.upstream}`}${p.inflow === undefined ? "" : `, or the ${p.inflow} inflow resolving to the deployer`}.`,
  [{ upstream: "8eZ1", inflow: "40 SOL" }, {}],
);

export function run(ctx: Context): void {
  const link = ctx.out.links.find(l => l.type === "mixed" && (l.from === ctx.deployer || l.to === ctx.deployer));
  if (link === undefined) return;
  const coverage = ctx.out.gaps.find(g => g.kind === "trace_end" && g.reason === "coverage");
  const deepest = ctx.trace.filter(n => n.direction === "backward" && !ctx.isService(n.wallet) && n.gap === undefined).sort((a, b) => b.depth - a.depth)[0];
  const inflow = coverage === undefined ? undefined : /^(\d+(?:\.\d+)? SOL)/.exec(coverage.text)?.[1];
  makeFinding(ctx, {
    rule: id,
    module: "deployer",
    level: "hypothesis",
    text: text({}),
    keys: [...link.keys],
    gaps: coverage === undefined ? [] : [coverage.id],
    alternatives: [],
    confirm_with: confirm({
      ...(deepest === undefined || deepest.depth === 0 ? {} : { upstream: short(deepest.wallet).slice(0, 4) }),
      ...(inflow === undefined ? {} : { inflow }),
    }),
    in_summary: true,
  });
  ctx.note("same operator", id, link.keys);
}
