import { short, shortDate, sol } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context, Move } from "../context.js";
import { makeGap } from "../invariants.js";
import { citeTx } from "./cite.js";

export const id = "trace.forward";

/**
 * Where the money went (ADR 0012): SOL that group members and the deployer sent out after the
 * launch, up to traceDepthForward hops. A transfer to a labeled bridge or exchange ends the trace
 * with a gap: the destination is not visible from here (rule 4, and the PRD's "visibility ends").
 */

const bridgeEnd = template(
  `${id}.end.bridge`,
  (p: { amount: string; day: string }) => `Destination of the ${p.amount} bridged out on ${p.day}.`,
  [{ amount: "91 SOL", day: "04-02" }],
);
const bridgeEndOverview = template(
  `${id}.end.bridge.overview`,
  (p: { amount: string; day: string }) => `Destination of ${p.amount} bridged out on ${p.day}. Visibility ends at the bridge.`,
  [{ amount: "91 SOL", day: "04-02" }],
);
const exchangeEnd = template(
  `${id}.end.exchange`,
  (p: { amount: string; day: string; wallet: string }) =>
    `${p.wallet} sent ${p.amount} to an exchange on ${p.day}: what happened after is not visible onchain.`,
  [{ amount: "12 SOL", day: "04-02", wallet: "9cTe…4b7W" }],
);

const roundSol = (lamports: string): string => sol(lamports).replace(/\.00 SOL$/, " SOL");

export function run(ctx: Context): void {
  const starts = [...new Set([ctx.deployer, ...ctx.out.groups.flatMap(g => g.members)])];
  const seen = new Set(starts);
  let frontier = starts.map(wallet => ({ wallet, depth: 0 }));
  while (frontier.length > 0) {
    const next: { wallet: string; depth: number }[] = [];
    for (const { wallet, depth } of frontier) {
      const outflows = ctx.moves(
        m => m.from === wallet && m.asset === "SOL" && m.tx.at > ctx.createdAt && (m.tx.kind === "transfer" || m.tx.kind === "bridge_deposit"),
      );
      for (const move of outflows) {
        if (ctx.isService(move.to)) {
          end(ctx, move);
          continue;
        }
        if (depth + 1 < ctx.threshold("traceDepthForward") && !seen.has(move.to) && !ctx.isKnownAccount(move.to)) {
          seen.add(move.to);
          ctx.trace.push({ wallet: move.to, depth: depth + 1, direction: "forward", via: move });
          next.push({ wallet: move.to, depth: depth + 1 });
        }
      }
    }
    frontier = next;
  }
}

function end(ctx: Context, move: Move): void {
  const bridge = ctx.serviceCategory(move.to) === "bridge";
  const params = { amount: roundSol(move.raw), day: shortDate(move.tx.at), wallet: short(move.from) };
  const gap = makeGap(ctx, {
    rule: id,
    module: "funding",
    kind: "trace_end",
    reason: bridge ? "service_bridge" : "service_exchange",
    tag: "trace",
    text: bridge ? bridgeEnd(params) : exchangeEnd(params),
    ...(bridge ? { overview_text: bridgeEndOverview(params) } : {}),
    keys: [citeTx(ctx, move.tx)],
  });
  ctx.trace.push({ wallet: move.to, depth: 1, direction: "forward", via: move, gap: gap.id });
  ctx.note(gap.id, id, [move.tx.signature], ["traceDepthForward"]);
}
