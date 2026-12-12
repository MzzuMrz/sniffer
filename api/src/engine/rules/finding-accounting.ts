import { share, short, sol } from "../../format/index.js";
import { creatorActivity, creatorSolLedger } from "../creator-activity.js";
import type { Context } from "../context.js";
import { makeFinding, makeGap } from "../invariants.js";
import { citeTx } from "./cite.js";

export const id = "finding.accounting";
export function run(ctx: Context): void {
  if (ctx.closedWorld || !ctx.txs.some(tx => tx.native_balances !== undefined)) return;
  const activity = creatorActivity(ctx);
  const ledger = creatorSolLedger(ctx);
  const transferred = ctx.tokenTransfers(m => m.from === ctx.deployer && m.tx.at >= ctx.createdAt);
  const laterBuys = ctx.buys(m => m.to === ctx.deployer && m.tx.signature !== ctx.facts.token.create_signature && m.tx.at >= ctx.createdAt);
  if (transferred.length > 0) {
    makeFinding(ctx, { rule: id, module: "deployer", level: "fact", in_summary: true,
      text: `The creator transferred ${share(activity.transferred_raw, ctx.supply)} of current supply across ${activity.recipients.length} recipient addresses. Transfers are separate from direct sales.`,
      keys: [...new Set([...transferred, ...laterBuys].map(m => citeTx(ctx, m.tx)))], gaps: [], alternatives: [],
      why: (laterBuys.length === 0 ? "" : `After creation, recorded additional purchases added ${share(laterBuys.reduce((s, m) => s + BigInt(m.raw), 0n), ctx.supply)} of current supply to the creator. `) + activity.recipients.map(r => `${short(r.address)}: ${share(r.raw, ctx.supply)}${r.custody === null ? "; custody unverified" : `; ${r.custody.category}, ${r.custody.locked_raw === undefined ? "locked amount unverified" : `${share(r.custody.locked_raw, ctx.supply)} scheduled to remain locked`}, sender cancellation ${r.custody.cancelable_by_sender ? "enabled" : "disabled"}, beneficiary reassignment by sender ${r.custody.transferable_by_sender ? "enabled" : "disabled"}`}`).join(". "),
    });
  }
  if (!activity.direct_sales_complete || activity.unresolved_recipients.length > 0) {
    makeGap(ctx, { rule: id, module: "deployer", kind: "check_failed", tag: "open", keys: [],
      text: `Direct sales observed: ${share(activity.direct_sold_raw, ctx.supply)} of supply. Downstream sales attributable to transferred tokens: ${share(activity.receiver_sold_lower_raw, ctx.supply)} to ${share(activity.receiver_sold_upper_raw, ctx.supply)} in the transactions read. ${activity.unresolved_recipients.length} recipient histories or service boundaries remain unresolved; this does not establish zero total sales.`,
    });
  }
  const claims = ledger.rows.filter(row => row.protocol_actions.includes("creator_fee_collection") && row.unexplained === "0" && Date.parse(row.at) <= Date.parse(ctx.createdAt) + 86400000);
  if (claims.length > 0) makeFinding(ctx, { rule: "finding.creator_fees", module: "funding", level: "fact", in_summary: true,
    text: `${claims.length} launch-day transactions include protocol creator-fee collections and a net increase of ${sol(claims.reduce((s, r) => s + BigInt(r.change), 0n))} in the creator's SOL balance, after recorded rent and fees.`,
    why: "The reconciliation includes WSOL transfers into temporary token accounts and their closure. These credits are separate from token sales.",
    keys: claims.flatMap(row => ctx.txs.filter(tx => tx.signature === row.signature).map(tx => citeTx(ctx, tx))), gaps: [], alternatives: [],
  });
  const rowTxs = ledger.rows.flatMap(row => ctx.txs.filter(tx => tx.signature === row.signature));
  for (const tx of rowTxs) citeTx(ctx, tx);
  if (!ledger.complete || ledger.unresolved.length > 0 || ledger.rows.length === 0) {
    makeGap(ctx, { rule: id, module: "funding", kind: "check_failed", tag: "open", keys: rowTxs.filter(tx => ledger.unresolved.includes(tx.signature)).map(tx => citeTx(ctx, tx)),
      text: `Creator SOL ledger ${ledger.from} to ${ledger.to}: ${ledger.complete ? "history interval covered" : "history interval incomplete"}; ${ledger.unresolved.length} transactions have unexplained native balance changes or gaps between recorded balances. ${ledger.rows.filter(r => r.unexplained !== "0" || r.discontinuity !== "0").map(r => `${short(r.signature)}: unexplained ${Number(r.unexplained) / 1e9} SOL, intervening change ${Number(r.discontinuity) / 1e9} SOL`).join("; ")}`,
    });
  }
  let previousToken: { post: string; tx: (typeof ctx.txs)[number] } | undefined;
  for (const tx of ctx.txs.filter(t => t.at >= ctx.createdAt)) {
    const balance = tx.token_balances?.find(b => b.owner === ctx.deployer && b.asset === ctx.mint);
    if (balance === undefined) continue;
    if (previousToken !== undefined && previousToken.post !== balance.pre) makeGap(ctx, {
      rule: id, module: "deployer", kind: "check_failed", tag: "open",
      text: `The creator's token balances visible in consecutive recorded transactions differ by ${String(BigInt(balance.pre) - BigInt(previousToken.post))} base units before ${short(tx.signature)}. Additional receipts, movements or token accounts were not reconciled; transferred supply can therefore exceed the creation purchase.`,
      keys: [citeTx(ctx, previousToken.tx), citeTx(ctx, tx)],
    });
    previousToken = { post: balance.post, tx };
  }
  const services = ctx.solTransfers(m => m.to === ctx.deployer && m.tx.at <= ctx.createdAt && ctx.isService(m.from));
  for (const funding of services) {
    const out = ctx.solTransfers(m => m.from === ctx.deployer && m.tx.at > ctx.createdAt);
    // Prefer the amount-matched observed route; other withdrawals stay in the full trace.
    const routes = out.flatMap(withdrawal => {
      const sweep = ctx.solTransfers(m => m.from === withdrawal.to && m.to === funding.from && m.tx.at >= withdrawal.tx.at)[0];
      return sweep === undefined ? [] : [{ withdrawal, sweep }];
    }).sort((a, b) => Math.abs(Number(a.withdrawal.raw) - Number(a.sweep.raw)) / Number(a.withdrawal.raw) - Math.abs(Number(b.withdrawal.raw) - Number(b.sweep.raw)) / Number(b.withdrawal.raw));
    for (const { withdrawal, sweep } of routes.slice(0, 1)) {
      makeFinding(ctx, { rule: "finding.service_return", module: "funding", level: "fact", in_summary: true,
        text: `The creator received ${sol(funding.raw)} from ${short(funding.from)} and later sent ${sol(withdrawal.raw)} to ${short(withdrawal.to)}, which then sent ${sol(sweep.raw)} to the funding address.`,
        why: "The endpoint is labeled as a service or high-activity address. The transfers do not establish the service's identity, a shared customer or collusion.",
        keys: [funding, withdrawal, sweep].map(m => citeTx(ctx, m.tx)), gaps: [], alternatives: [],
      });
    }
  }
}
