import { shareValue } from "../../format/index.js";
import type { Context } from "../context.js";
import { makeCheck, makeGap } from "../invariants.js";

export const id = "check.concentration";

/**
 * Share of the ten largest holders, without pools, curves and labeled accounts. Above
 * concentrationDetectedPct it is `detected`, below it is `context`. No verdict either way.
 */
export function run(ctx: Context): void {
  const summed = ctx.holdingsRead().reduce((sum, h) => sum + h.raw, 0n);
  if (ctx.supply <= 0n || ctx.facts.holdings.length === 0 || summed > ctx.supply) {
    const reason = ctx.supply <= 0n ? "The current supply is zero; concentration has no defined denominator." : summed > ctx.supply ? "The balances read exceed the mint supply. Read times or duplicate accounts must be reconciled before calculating concentration." : "No holder balances were read; concentration is unavailable.";
    const gap = makeGap(ctx, { rule: id, module: "security", kind: "check_failed", tag: "partial", keys: [], text: reason });
    makeCheck(ctx, { check: "holder_concentration", state: "unverified", observed: { reason }, keys: [], gap: gap.id, source: "holdings read", read_at: ctx.facts.cutoff });
    return;
  }
  const top = ctx
    .holdingsRead()
    .filter(h => !ctx.isExcludedFromConcentration(h.owner) && h.raw > 0n)
    .sort((a, b) => (b.raw > a.raw ? 1 : b.raw < a.raw ? -1 : 0))
    .slice(0, 10);
  /* Summed as raw amounts, then turned into a share once: no rounding error at the threshold. */
  const pct = shareValue(
    top.reduce((sum, h) => sum + h.raw, 0n),
    ctx.supply,
  );
  /* What joins each group, said with its numbers instead of "related wallets" (audit, Anexo A 8). */
  const groupPct = ctx.out.groups.map(g => {
    const links = ctx.groupLinks.get(g.id) ?? [];
    const between = links.filter(l => g.members.includes(l.from) && g.members.includes(l.to));
    const funders = g.hubs.length;
    const transfers = between.filter(l => l.type === "token_transfer").length;
    const mixed = between.filter(l => l.type === "mixed").length;
    return { label: g.label, members: g.members.length, pct: shareValue(g.raw, ctx.supply), funders, transfers, mixed };
  });
  const read = ctx.facts.holdings[0];
  makeCheck(ctx, {
    check: "holder_concentration",
    state: top.reduce((sum, h) => sum + h.raw, 0n) * 10000n > ctx.supply * BigInt(Math.round(ctx.threshold("concentrationDetectedPct") * 100)) ? "detected" : "context",
    observed: { top10_pct_excluding_known: Math.round(pct * 10) / 10, top10_pct_total_supply: Math.round(pct * 10) / 10,
      denominator_raw: String(ctx.supply), denominator: "total_supply", groups: groupPct,
      excluded: ctx.holdingsRead().filter(h => ctx.isExcludedFromConcentration(h.owner)).map(h => ({ address: h.owner, raw: String(h.raw), category: ctx.labelOf(h.owner)?.category ?? "unknown" })),
      unclassified_programs_included: ctx.holdingsRead().filter(h => ctx.labelsOf(h.owner).some(l => l.category === "program") && ctx.facts.wallets.find(w => w.address === h.owner)?.custody === undefined).map(h => h.owner),
    },
    keys: [],
    source: read?.source ?? "holdings read",
    read_at: read?.read_at ?? ctx.facts.cutoff,
  });
  ctx.note("holder concentration", id, top.map(h => h.owner), ["concentrationDetectedPct"]);
}
