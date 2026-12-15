import { share } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";
import { citeTx } from "./cite.js";

export const id = "finding.two_way_flow";

/** The deployer sent supply back to the wallet that funded it: value moved in both directions. */
const text = template(
  `${id}.text`,
  (p: { sent: string; sold: string }) => `The deployer sent ${p.sent} of supply to the funder after selling ${p.sold}.`,
  [{ sent: "1.1%", sold: "2.0%" }],
);
const textWithoutSale = template(
  `${id}.text.plain`,
  (p: { sent: string }) => `The deployer sent ${p.sent} of supply to the wallet that funded it.`,
  [{ sent: "1.1%" }],
);
const why = template(`${id}.why`, () => "Value moved in both directions between deployer and funder.", [{}]);

export function run(ctx: Context): void {
  for (const link of ctx.out.links.filter(l => l.type === "mixed" && l.from === ctx.deployer)) {
    const back = ctx.tokenTransfers(m => m.from === ctx.deployer && m.to === link.to);
    const first = back[0];
    if (first === undefined) continue;
    const funding = ctx.solTransfers(m => m.from === link.to && m.to === ctx.deployer && m.tx.at <= ctx.createdAt && m.tx.at < first.tx.at && !ctx.isDust(m.raw));
    if (funding.length === 0 || ctx.isService(link.to)) continue;
    const fundingProof = funding.at(-1);
    if (fundingProof === undefined) continue;
    const sent = back.reduce((sum, m) => sum + BigInt(m.raw), 0n);
    const sales = ctx.sells(m => m.from === ctx.deployer && m.tx.at <= first.tx.at);
    const sold = sales.reduce((sum, m) => sum + BigInt(m.raw), 0n);
    makeFinding(ctx, {
      rule: id,
      claim: { kind: "funding_return", from: ctx.deployer, to: link.to, asset: ctx.mint, raw: String(sent) },
      module: "deployer",
      level: "fact",
      text: sales.length > 0 ? text({ sent: share(sent, ctx.supply), sold: share(sold, ctx.supply) }) : textWithoutSale({ sent: share(sent, ctx.supply) }),
      keys: [fundingProof, ...sales, ...back].map(m => citeTx(ctx, m.tx)),
      gaps: [],
      alternatives: [],
      why: why({}),
      in_summary: true,
    });
    ctx.note("two-way flow", id, [fundingProof, ...sales, ...back].map(m => m.tx.signature));
  }
}
