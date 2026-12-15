import type { Context } from "../context.js";
import { makeGap } from "../invariants.js";
import { citeTx } from "./cite.js";
export const id = "check.curve_sanity";
export function run(ctx: Context): void {
  if (ctx.facts.launch_window === undefined) return;
  ctx.note("launch reserve reconciliation", id, ctx.txs.filter(t => (t.trades ?? []).some(trade => trade.market === ctx.facts.token.bonding_curve)).map(t => t.signature));
  for (const tx of ctx.txs) for (const trade of tx.trades ?? []) {
    if (trade.market !== ctx.facts.token.bonding_curve || trade.side !== "buy") continue;
    const q = trade.quote_raw === null ? null : BigInt(trade.quote_raw);
    const x = trade.virtual_sol_reserves === undefined ? null : BigInt(trade.virtual_sol_reserves);
    const y = trade.virtual_token_reserves === undefined ? null : BigInt(trade.virtual_token_reserves);
    const amount = BigInt(trade.token_raw);
    if (q === null || x === null || y === null) {
      makeGap(ctx, { rule: id, module: "deployer", kind: "check_failed", tag: "open", text: "A launch trade has no supported reserve event; its curve price could not be independently reconciled.", keys: [citeTx(ctx, tx)] });
      continue;
    }
    const before = (x - q) * (y + amount), after = x * y;
    const difference = after > before ? after - before : before - after;
    if (x <= q || y === 0n || difference > (after / 1000000n + x + y)) makeGap(ctx, {
      rule: id, module: "deployer", kind: "check_failed", tag: "open", text: "A launch trade's quoted amount and token amount do not reconcile with its recorded virtual reserves. The interpretation requires review; it is not evidence of unusual buying.", keys: [citeTx(ctx, tx)],
    });
  }
  const create = ctx.txs.find(t => t.signature === ctx.facts.token.create_signature);
  const migration = ctx.txs.find(t => t.signature === ctx.facts.token.migrate_signature);
  if (create?.initial_supply_raw === undefined || migration === undefined) return;
  const bought = ctx.txs.filter(t => t.slot <= migration.slot).flatMap(t => t.trades ?? []).filter(t => t.market === ctx.facts.token.bonding_curve).reduce((s, t) => s + (t.side === "buy" ? 1n : -1n) * BigInt(t.token_raw), 0n);
  const migrated = migration.moves.filter(m => m.asset === ctx.mint && m.from === ctx.facts.token.bonding_curve).reduce((s, m) => s + BigInt(m.raw), 0n);
  if (bought + migrated !== BigInt(create.initial_supply_raw)) makeGap(ctx, { rule: id, module: "deployer", kind: "check_failed", tag: "open", text: "The launch purchases read and the tokens transferred at migration do not account for the initial mint supply. Additional transactions, burns or protocol mechanics remain unresolved.", keys: [citeTx(ctx, create), citeTx(ctx, migration)] });
}
