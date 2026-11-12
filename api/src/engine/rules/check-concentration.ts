import { shareValue } from "../../format/index.js";
import type { Context } from "../context.js";
import { makeCheck } from "../invariants.js";

export const id = "check.concentration";

/**
 * Share of the ten largest holders, without pools, curves and labeled accounts. Above
 * concentrationDetectedPct it is `detected`, below it is `context`. No verdict either way.
 */
export function run(ctx: Context): void {
  const top = ctx
    .holdingsRead()
    .filter(h => !ctx.isKnownAccount(h.owner) && h.raw > 0n)
    .sort((a, b) => (b.raw > a.raw ? 1 : b.raw < a.raw ? -1 : 0))
    .slice(0, 10);
  /* Summed as raw amounts, then turned into a share once: no rounding error at the threshold. */
  const pct = shareValue(
    top.reduce((sum, h) => sum + h.raw, 0n),
    ctx.supply,
  );
  const groupPct = ctx.out.groups.map(g => ({ label: g.label, members: g.members.length, pct: shareValue(g.raw, ctx.supply) }));
  const read = ctx.facts.holdings[0];
  makeCheck(ctx, {
    check: "holder_concentration",
    state: pct > ctx.threshold("concentrationDetectedPct") ? "detected" : "context",
    observed: { top10_pct_excluding_known: Math.round(pct * 10) / 10, groups: groupPct },
    keys: [],
    source: read?.source ?? "holdings read",
    read_at: read?.read_at ?? ctx.facts.cutoff,
  });
  ctx.note("holder concentration", id, top.map(h => h.owner), ["concentrationDetectedPct"]);
}
