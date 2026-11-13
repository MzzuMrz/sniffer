import { list, short } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding, makeGap } from "../invariants.js";
import { citeTx } from "./cite.js";

export const id = "finding.sibling_launcher";

/**
 * A wallet funded by the same service that starts the deployer's funding chain, which also
 * launched pump.fun tokens, is worth naming, and only as a hypothesis with a gap: a shared
 * exchange proves nothing (rule 3). What would support it is funding from a wallet of the chain.
 */
/* About where the funds come from, never about who is behind the wallets (rule 2). */
const text = template(
  `${id}.text`,
  (p: { wallet: string }) => `${p.wallet}'s funds may come from the same chain of wallets as the deployer's.`,
  [{ wallet: "Kp2v…9sTx" }],
);
const moduleText = template(
  `${id}.module`,
  (p: { wallet: string; count: string; month: string }) =>
    `${p.wallet} launched ${p.count} tokens in ${p.month} after funding from the same source. Not yet confirmed as part of this case.`,
  [{ wallet: "Kp2v…9sTx", count: "two", month: "February" }],
);
const confirm = template(`${id}.confirm`, (p: { wallets: string }) => `funding from ${p.wallets}.`, [{ wallets: "5Lf1 or 8eZ1" }]);
const gapText = template(
  `${id}.gap`,
  (p: { wallet: string }) => `Whether ${p.wallet} shares a funding source with the deployer.`,
  [{ wallet: "Kp2v…9sTx" }],
);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const COUNTS = ["zero", "one", "two", "three", "four", "five"];

export function run(ctx: Context): void {
  const origin = ctx.trace.filter(n => n.direction === "backward" && n.via !== undefined && ctx.isService(n.wallet));
  const chain = ctx.trace.filter(n => n.direction === "backward" && n.depth > 0 && !ctx.isService(n.wallet) && n.gap === undefined);
  for (const service of new Set(origin.map(n => n.wallet))) {
    const recipients = ctx.solTransfers(m => m.from === service).map(m => m.to);
    for (const wallet of new Set(recipients)) {
      if (wallet === ctx.deployer || chain.some(n => n.wallet === wallet) || ctx.holding(wallet) > 0n) continue;
      const launches = ctx.facts.launches.filter(l => l.creator === wallet);
      if (launches.length === 0) continue;
      const funding = ctx.solTransfers(m => m.from === service && m.to === wallet)[0];
      const creates = ctx.txs.filter(tx => launches.some(l => l.create_signature === tx.signature));
      const keys = [...(funding === undefined ? [] : [citeTx(ctx, funding.tx)]), ...creates.map(tx => citeTx(ctx, tx))];
      const gap = makeGap(ctx, { rule: id, module: "deployer", kind: "link_unconfirmed", tag: "link", text: gapText({ wallet: short(wallet) }), keys: [] });
      const months = [...new Set(launches.map(l => MONTHS[Number(l.created_at.slice(5, 7)) - 1] ?? ""))];
      makeFinding(ctx, {
        rule: id,
        module: "deployer",
        level: "hypothesis",
        text: text({ wallet: short(wallet) }),
        module_text: moduleText({ wallet: short(wallet), count: COUNTS[launches.length] ?? String(launches.length), month: list(months) }),
        keys,
        gaps: [gap.id],
        alternatives: [],
        confirm_with: confirm({ wallets: list(chain.map(n => n.wallet.slice(0, 4))).replace(" and ", " or ") }),
        in_summary: true,
      });
      ctx.note(`sibling ${short(wallet)}`, id, [...(funding === undefined ? [] : [funding.tx.signature]), ...creates.map(tx => tx.signature)]);
    }
  }
}
