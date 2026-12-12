import { share } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";
import { citeTx } from "./cite.js";

export const id = "finding.dev_buy";

/** The create transaction proves who created the token and what the creator bought in it. */
const text = template(
  `${id}.text`,
  (p: { symbol: string; share: string; initial?: boolean }) => `The deployer created ${p.symbol} and bought ${p.share} of ${p.initial ? "initial " : ""}supply in the creation transaction.`,
  [{ symbol: "SORREL", share: "1.7%" }],
);

export function run(ctx: Context): void {
  const create = ctx.txs.find(tx => tx.signature === ctx.facts.token.create_signature);
  const bought = create?.moves.find(m => m.to === ctx.deployer && m.asset === ctx.mint);
  if (create === undefined || bought === undefined) return;
  makeFinding(ctx, {
    rule: id,
    module: "overview",
    level: "fact",
    text: text({ initial: create.initial_supply_raw !== undefined, symbol: ctx.facts.token.symbol, share: share(bought.raw, BigInt(create.initial_supply_raw ?? ctx.facts.token.supply_raw)) }),
    keys: [citeTx(ctx, create)],
    gaps: [],
    alternatives: [],
    headline: 4,
    in_summary: !ctx.closedWorld && BigInt(bought.raw) * 10n >= ctx.supply,
  });
  ctx.note("dev buy", id, [create.signature]);
}
