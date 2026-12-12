import type { Hop } from "../../domain/analysis.js";
import type { TransactionFact } from "../../domain/facts.js";
import type { Context, Move } from "../context.js";
import { citeTx } from "./cite.js";

export const id = "trace.hops";

/**
 * The funding module's list of hops, in three phases around the create: the transfers the
 * backward trace followed (and the inflows it did not), the deployer's own moves of SOL and of the
 * case token, what group hubs sent to members, and what members put into a pool or sent past a
 * service. Buys of group members, transfers between members and earlier launches are not hops of
 * this token's money; they are in the holder map and the deployer module.
 */
export function run(ctx: Context): void {
  const hops: (Omit<Hop, "evidence"> & { keys: string[] })[] = [];
  const add = (move: Move, kind: Hop["kind"], amounts: Hop["amounts"], ends?: string) => {
    hops.push({
      phase: phase(ctx, move.tx.at),
      at: move.tx.at,
      day: move.tx.at.slice(0, 10),
      from: move.from,
      to: move.to,
      kind,
      amounts,
      keys: [citeTx(ctx, move.tx)],
      ...(ends === undefined ? {} : { ends }),
    });
  };
  const seen = new Set<string>();
  const once = (tx: TransactionFact, key: string) => {
    const id = `${tx.signature}|${key}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  };

  /* Transfers the backward trace followed, and where it stopped (a service withdrawal, inflows left out). */
  for (const node of ctx.trace.filter(n => n.direction === "backward" && n.via !== undefined)) {
    const move = node.via;
    if (move === undefined || !once(move.tx, `move ${move.instruction ?? `${move.from}|${move.to}|${move.raw}`}`)) continue;
    /* A withdrawal from a service is where the trace stops: the hop carries that gap. */
    add(move, "transfer", [{ asset: "SOL", raw: move.raw }], node.gap);
  }

  /* The deployer's own moves on this token: the dev buy, sales, transfers of the token. */
  const create = ctx.txs.find(tx => tx.signature === ctx.facts.token.create_signature);
  /* The dev buy is the SOL paid into the curve; the create also pays rent to new accounts. */
  const intoCurve = (create?.moves ?? [])
    .filter(m => m.from === ctx.deployer && m.asset === "SOL" && m.to === ctx.facts.token.bonding_curve)
    .sort((a, b) => (BigInt(b.raw) > BigInt(a.raw) ? 1 : -1));
  const devBuy = intoCurve[0] ?? create?.moves.find(m => m.from === ctx.deployer && m.asset === "SOL");
  if (create !== undefined && devBuy !== undefined && once(create, "dev")) add({ ...devBuy, tx: create }, "dev_buy", [{ asset: "SOL", raw: devBuy.raw }]);
  for (const sale of ctx.sells(m => m.from === ctx.deployer)) {
    if (!once(sale.tx, "sell")) continue;
    const proceeds = sale.tx.moves.find(m => m.to === ctx.deployer && m.asset === "SOL");
    add(sale, "sell", [{ asset: ctx.mint, raw: sale.raw }, ...(proceeds === undefined ? [] : [{ asset: "SOL" as const, raw: proceeds.raw }])]);
  }
  for (const move of ctx.tokenTransfers(m => m.from === ctx.deployer)) {
    if (once(move.tx, `move ${move.instruction ?? `${move.from}|${move.to}|${move.raw}`}`)) add(move, "token_transfer", [{ asset: ctx.mint, raw: move.raw }]);
  }

  /* What hubs sent to group members. */
  const members = new Set(ctx.out.groups.flatMap(g => g.members));
  const groupHubs = new Set(ctx.out.groups.flatMap(g => g.hubs));
  for (const move of ctx.solTransfers(m => groupHubs.has(m.from) && members.has(m.to) && m.tx.at >= ctx.createdAt.slice(0, 10))) {
    if (once(move.tx, `move ${move.instruction ?? `${move.from}|${move.to}|${move.raw}`}`)) add(move, "transfer", [{ asset: "SOL", raw: move.raw }]);
  }

  /* What members put into a pool, and what they sent past a service. */
  for (const tx of ctx.txs.filter(t => t.kind === "liquidity_add" && t.moves.some(m => members.has(m.from)))) {
    const token = tx.moves.find(m => m.asset === ctx.mint);
    const solMove = tx.moves.find(m => m.asset === "SOL");
    const first = token ?? solMove;
    if (first === undefined || !once(tx, "liquidity")) continue;
    add({ ...first, tx }, "liquidity", [
      ...(token === undefined ? [] : [{ asset: ctx.mint, raw: token.raw }]),
      ...(solMove === undefined ? [] : [{ asset: "SOL" as const, raw: solMove.raw }]),
    ]);
  }
  /* Where the forward trace went: each transfer it followed, and the one where it stops (a bridge is its own kind). */
  for (const node of ctx.trace.filter(n => n.direction === "forward" && n.via !== undefined)) {
    const move = node.via;
    if (move === undefined || !once(move.tx, `move ${move.instruction ?? `${move.from}|${move.to}|${move.raw}`}`)) continue;
    const bridge = node.gap !== undefined && ctx.out.gaps.find(g => g.id === node.gap)?.reason === "service_bridge";
    add(move, bridge ? "bridge" : "transfer", [{ asset: "SOL", raw: move.raw }], node.gap);
  }

  if (ctx.txs.some(tx => tx.native_balances !== undefined)) for (const move of ctx.solTransfers(m => (m.from === ctx.deployer || m.to === ctx.deployer) && m.tx.at >= ctx.createdAt)) {
    if (once(move.tx, `move ${move.instruction ?? `${move.from}|${move.to}|${move.raw}`}`)) add(move, "transfer", [{ asset: "SOL", raw: move.raw }]);
  }
  /* Untraced inflows were added by trace.backward; keep everything in time order within each phase. */
  ctx.out.hops.push(...hops);
  if (hops.length > 0) ctx.note("funding hops", id, hops.map(h => `${h.kind} ${h.from} -> ${h.to} on ${h.day}`));
  const order = { origin: 0, launch_day: 1, after_launch: 2 } as const;
  ctx.out.hops.sort((a, b) => order[a.phase] - order[b.phase] || (a.at ?? `${a.day}T99`).localeCompare(b.at ?? `${b.day}T99`));
}

function phase(ctx: Context, at: string): Hop["phase"] {
  const day = at.slice(0, 10);
  const launch = ctx.createdAt.slice(0, 10);
  return day < launch ? "origin" : day === launch ? "launch_day" : "after_launch";
}
