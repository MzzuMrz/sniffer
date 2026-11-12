import { short } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";
import { citeTx } from "./cite.js";
import { swapBehind } from "./finding-deployer-funder.js";
import { launchWindow } from "./scope.js";

export const id = "finding.upstream_wallet";

/**
 * When the deployer's funder got its SOL by selling a token another wallet gave it, that other
 * wallet is a hypothesis, never a fact: the transfer chain does not show it funded the deployer or
 * controls it. It says what would confirm it and points at the trace gap.
 */
const text = template(
  `${id}.text`,
  (p: { wallet: string }) => `${p.wallet} is connected to the deployer beyond this transfer chain.`,
  [{ wallet: "F2nW…Qx8z" }],
  { allowOwnership: true },
);
const confirm = template(
  `${id}.confirm`,
  (p: { wallet: string }) => `Where ${p.wallet} got that token, or any direct transfer between ${p.wallet} and the deployer.`,
  [{ wallet: "F2nW…Qx8z" }],
);

export function run(ctx: Context): void {
  const funding = launchWindow(ctx, ctx.solTransfers(m => m.to === ctx.deployer && m.tx.at <= ctx.createdAt)).at(-1);
  if (funding === undefined || ctx.isService(funding.from)) return;
  const swap = swapBehind(ctx, funding.from, funding);
  if (swap === undefined) return;
  const upstream = swap.received.from;
  const gap = ctx.out.gaps.find(g => g.kind === "trace_end" && g.reason === "non_sol_asset");
  makeFinding(ctx, {
    rule: id,
    module: "funding",
    level: "hypothesis",
    text: text({ wallet: short(upstream) }),
    keys: [citeTx(ctx, swap.received.tx), citeTx(ctx, swap.sale.tx)],
    gaps: gap === undefined ? [] : [gap.id],
    alternatives: [],
    confirm_with: confirm({ wallet: short(upstream) }),
    in_summary: true,
  });
  ctx.note(`upstream ${short(upstream)}`, id, [swap.received.tx.signature, swap.sale.tx.signature]);
}
