import { short, shortDate, sol } from "../../format/index.js";
import type { TraceEndReason } from "../../domain/analysis.js";
import { template } from "../../text/templates.js";
import type { Context, Move } from "../context.js";
import { makeGap } from "../invariants.js";
import { citeTx } from "./cite.js";

export const id = "trace.forward";

/**
 * Where the money went (ADR 0012, 0018): SOL that group members and the deployer sent out after the
 * launch, and what the wallets it reached sent on after receiving it, up to traceDepthForward hops.
 * Per wallet, the largest traceMaxOutflows transfers are followed. Every stop is a gap that says
 * why (rule 4): a bridge or an exchange ("visibility ends": the other chain, the exchange's
 * customer), a wallet with a service's activity, a program account, the depth, transfers left out,
 * or outflows that were not read (recorded for live mode to read).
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
const bridgeEndModule = template(
  `${id}.end.bridge.module`,
  (p: { amount: string; day: string; wallet: string; bridge: string }) =>
    `${p.wallet} sent ${p.amount} into ${p.bridge} on ${p.day}. Visibility ends at the bridge: the destination chain and address are not read.`,
  [{ amount: "91 SOL", day: "04-02", wallet: "9cTe…4b7W", bridge: "Wormhole (Wrapped Token Transfers)" }],
);
const exchangeEnd = template(
  `${id}.end.exchange`,
  (p: { amount: string; day: string; wallet: string }) =>
    `${p.wallet} sent ${p.amount} to an exchange on ${p.day}: what happened after is not visible onchain.`,
  [{ amount: "12 SOL", day: "04-02", wallet: "9cTe…4b7W" }],
);
const activityEnd = template(
  `${id}.end.activity`,
  (p: { amount: string; day: string; wallet: string; to: string }) =>
    `${p.wallet} sent ${p.amount} on ${p.day} to ${p.to}, a wallet with a service's transaction rate and no third-party label: what happened after is not visible onchain.`,
  [{ amount: "12 SOL", day: "04-02", wallet: "9cTe…4b7W", to: "5tzF…uAi9" }],
);
const programEnd = template(
  `${id}.end.program`,
  (p: { amount: string; day: string; wallet: string; to: string; label: string }) =>
    `${p.wallet} sent ${p.amount} on ${p.day} to ${p.to}, ${p.label}: an account a program controls is not followed.`,
  [{ amount: "2 SOL", day: "04-02", wallet: "9cTe…4b7W", to: "Hq7m…2bNw", label: "program-controlled address (no private key)" }],
);
const manyEnd = template(
  `${id}.end.many`,
  (p: { wallet: string; count: number; total: string; first: string; last: string; to: string; why: string }) =>
    `${p.wallet} sent ${p.count} transfers (${p.total} in total) ${p.first === p.last ? `on ${p.first}` : `from ${p.first} to ${p.last}`} to ${p.to}: ${p.why}.`,
  [
    { wallet: "GWVi…sPfq", count: 32, total: "110 SOL", first: "10-09", last: "11-05", to: "an exchange", why: "what happened after is not visible onchain" },
    { wallet: "GWVi…sPfq", count: 3, total: "40 SOL", first: "10-09", last: "10-12", to: "Wormhole Wrapped Token Transfers bridge program", why: "visibility ends at the bridge" },
    { wallet: "E2jU…NHNd", count: 5, total: "334.27 SOL", first: "07-26", last: "07-26", to: "deBridge DlnSource bridge program", why: "visibility ends at the bridge" },
  ],
);
const manyWhy = {
  service_bridge: template(`${id}.end.many.bridge`, () => "visibility ends at the bridge, and the destination chain and address are not read", [{}]),
  service_exchange: template(`${id}.end.many.exchange`, () => "what happened after is not visible onchain", [{}]),
  service_activity: template(`${id}.end.many.activity`, () => "a wallet with a service's transaction rate and no third-party label, so what happened after is not visible onchain", [{}]),
  program: template(`${id}.end.many.program`, () => "an account a program controls, which the trace does not follow", [{}]),
};
const depthEnd = template(
  `${id}.end.depth`,
  (p: { amount: string; day: string; wallet: string; to: string; hops: number }) =>
    `Where ${p.to} sent the ${p.amount} it received from ${p.wallet} on ${p.day} is not traced: the trace stops after ${p.hops} hops.`,
  [{ amount: "12 SOL", day: "04-02", wallet: "9cTe…4b7W", to: "5tzF…uAi9", hops: 2 }],
);
const coverageOne = template(
  `${id}.end.coverage`,
  (p: { amount: string; day: string; wallet: string; to: string }) => `${p.amount} from ${p.wallet} to ${p.to} on ${p.day}, not followed.`,
  [{ amount: "3 SOL", day: "04-02", wallet: "9cTe…4b7W", to: "5tzF…uAi9" }],
);
const coverageMany = template(
  `${id}.end.coverage.many`,
  (p: { count: number; total: string; wallet: string; since: string }) =>
    `${p.wallet} sent ${p.count} more transfers after ${p.since} (${p.total} in total) that are not followed.`,
  [{ count: 7, total: "4.2 SOL", wallet: "9cTe…4b7W", since: "03-12" }],
);
const notReadEnd = template(
  `${id}.end.not_read`,
  (p: { wallet: string; after: string }) => `Where ${p.wallet}'s SOL went after ${p.after} is not read.`,
  [{ wallet: "9cTe…4b7W", after: "03-14" }],
);
const notReadMany = template(
  `${id}.end.not_read.many`,
  (p: { count: number; first: string; rest: number }) =>
    `Where ${p.count} wallets sent their SOL after the part of their history that was read is not read: ${p.first} and ${p.rest} more.`,
  [{ count: 12, first: "54vn…DExw (after 10-25), FQpu…HxRz (after 10-28), Egde…cZLu (after 10-27)", rest: 9 }],
);
/** Up to this many not_read cuts are listed one by one; more are one gap that names the first ones. */
const LISTED = 3;

const roundSol = (lamports: string): string => sol(lamports).replace(/\.00 SOL$/, " SOL");

type Node = { wallet: string; depth: number; since: string };

export function run(ctx: Context): void {
  const starts = [...new Set([ctx.deployer, ...ctx.out.groups.flatMap(g => g.members)])];
  const seen = new Set(starts);
  const dust = BigInt(ctx.threshold("minFundingLamports"));
  let frontier: Node[] = starts.map(wallet => ({ wallet, depth: 0, since: ctx.createdAt }));
  const unread: { wallet: string; after: string }[] = [];
  while (frontier.length > 0) {
    const next: Node[] = [];
    for (const node of frontier) {
      const outflows = ctx
        .moves(
          m =>
            m.from === node.wallet &&
            m.asset === "SOL" &&
            m.tx.at > node.since &&
            (m.tx.kind === "transfer" || m.tx.kind === "bridge_deposit") &&
            (ctx.closedWorld || BigInt(m.raw) >= dust),
        )
        .sort((a, b) => (BigInt(b.raw) > BigInt(a.raw) ? 1 : BigInt(b.raw) < BigInt(a.raw) ? -1 : a.tx.at.localeCompare(b.tx.at)));
      let followed = 0;
      const left: Move[] = [];
      /* Transfers to a service or a program account end the trace there: one cut per destination. */
      const exits = new Map<string, Move[]>();
      for (const move of outflows) {
        if (ctx.isService(move.to) || ctx.isKnownAccount(move.to)) {
          exits.set(move.to, [...(exits.get(move.to) ?? []), move]);
          continue;
        }
        if (seen.has(move.to)) continue;
        if (followed >= ctx.threshold("traceMaxOutflows")) {
          left.push(move);
          continue;
        }
        followed += 1;
        seen.add(move.to);
        if (node.depth + 1 >= ctx.threshold("traceDepthForward")) {
          /* The last hop: shown, and where the funds went from there is the cut. */
          cut(ctx, move, node.depth, "depth");
          continue;
        }
        ctx.trace.push({ wallet: move.to, depth: node.depth + 1, direction: "forward", via: move });
        next.push({ wallet: move.to, depth: node.depth + 1, since: move.tx.at });
      }
      for (const moves of exits.values()) end(ctx, moves, node.depth);
      leftOut(ctx, node, left);
      /* Outflows after what was read: open in live mode until read. */
      const read = ctx.readForward(node.wallet, node.since);
      if (read !== null) {
        const after = read ?? node.since;
        unread.push({ wallet: node.wallet, after });
        ctx.need(node.wallet, "out", after);
        ctx.note(`trace ${short(node.wallet)} outflows not read`, id, [`history of ${node.wallet} read from ${node.since} to ${after}`], ["traceDepthForward"]);
      }
    }
    frontier = next;
  }
  /* Outflows not read: one gap per wallet, or one for all when there are many. */
  if (unread.length <= LISTED) {
    for (const u of unread) {
      const gap = makeGap(ctx, { rule: id, module: "funding", kind: "trace_end", reason: "not_read", tag: "trace", text: notReadEnd({ wallet: short(u.wallet), after: shortDate(u.after) }), keys: [] });
      ctx.note(gap.id, id, [`outflows of ${u.wallet} after ${u.after} not read`], ["traceDepthForward"]);
    }
  } else {
    const first = unread.slice(0, LISTED).map(u => `${short(u.wallet)} (after ${shortDate(u.after)})`).join(", ");
    const gap = makeGap(ctx, { rule: id, module: "funding", kind: "trace_end", reason: "not_read", tag: "trace", text: notReadMany({ count: unread.length, first, rest: unread.length - LISTED }), keys: [] });
    ctx.note(gap.id, id, unread.map(u => `outflows of ${u.wallet} after ${u.after} not read`), ["traceDepthForward"]);
  }
}

/**
 * Transfers to one service or program account: visibility ends there. One gap for all of them
 * (the largest shown as the hop), so a wallet that paid an exchange 30 times is one cut, not 30.
 */
function end(ctx: Context, moves: readonly Move[], depth: number): void {
  const move = moves[0];
  if (move === undefined) return;
  const category = ctx.serviceCategory(move.to);
  const params = { amount: roundSol(move.raw), day: shortDate(move.tx.at), wallet: short(move.from) };
  const label = ctx.labelOf(move.to)?.label ?? short(move.to);
  const reason: TraceEndReason =
    category === "bridge" ? "service_bridge" : category === "high_activity" ? "service_activity" : category === undefined ? "program" : "service_exchange";
  const days = moves.map(m => m.tx.at).sort();
  const many = {
    wallet: short(move.from),
    count: moves.length,
    total: roundSol(moves.reduce((sum, m) => sum + BigInt(m.raw), 0n).toString()),
    first: shortDate(days[0] ?? move.tx.at),
    last: shortDate(days.at(-1) ?? move.tx.at),
    to: reason === "service_exchange" ? "an exchange" : reason === "service_bridge" ? label : short(move.to),
    why: manyWhy[reason === "service_bridge" || reason === "service_activity" || reason === "program" ? reason : "service_exchange"]({}),
  };
  const gap = makeGap(ctx, {
    rule: id,
    module: "funding",
    kind: "trace_end",
    reason,
    tag: "trace",
    text:
      moves.length > 1
        ? manyEnd(many)
        : reason === "service_bridge"
          ? bridgeEnd(params)
          : reason === "service_activity"
            ? activityEnd({ ...params, to: short(move.to) })
            : reason === "program"
              ? programEnd({ ...params, to: short(move.to), label })
              : exchangeEnd(params),
    ...(reason === "service_bridge" && moves.length === 1 ? { overview_text: bridgeEndOverview(params), module_text: bridgeEndModule({ ...params, bridge: label }) } : {}),
    keys: [citeTx(ctx, move.tx)],
  });
  ctx.trace.push({ wallet: move.to, depth: depth + 1, direction: "forward", via: move, gap: gap.id });
  ctx.note(gap.id, id, [...moves.map(m => m.tx.signature), ...ctx.labelsOf(move.to).map(l => `${l.label} (${l.label_source})`)], ["traceDepthForward"]);
}

/** The last hop the depth allows: the transfer is shown, and the trace stops at its destination. */
function cut(ctx: Context, move: Move, depth: number, reason: "depth"): void {
  const gap = makeGap(ctx, {
    rule: id,
    module: "funding",
    kind: "trace_end",
    reason,
    tag: "trace",
    text: depthEnd({ amount: roundSol(move.raw), day: shortDate(move.tx.at), wallet: short(move.from), to: short(move.to), hops: depth + 1 }),
    keys: [citeTx(ctx, move.tx)],
  });
  ctx.trace.push({ wallet: move.to, depth: depth + 1, direction: "forward", via: move, gap: gap.id });
  ctx.note(gap.id, id, [move.tx.signature], ["traceDepthForward"]);
}

/** Transfers past traceMaxOutflows: one gap each when there is one, one for all otherwise. */
function leftOut(ctx: Context, node: Node, left: Move[]): void {
  const first = left[0];
  if (first === undefined) return;
  const total = left.reduce((sum, m) => sum + BigInt(m.raw), 0n);
  const gap = makeGap(ctx, {
    rule: id,
    module: "funding",
    kind: "trace_end",
    reason: "coverage",
    tag: "trace",
    text:
      left.length === 1
        ? coverageOne({ amount: roundSol(first.raw), day: shortDate(first.tx.at), wallet: short(first.from), to: short(first.to) })
        : coverageMany({ count: left.length, total: roundSol(total.toString()), wallet: short(node.wallet), since: shortDate(node.since) }),
    keys: [citeTx(ctx, first.tx)],
  });
  ctx.trace.push({ wallet: first.to, depth: node.depth + 1, direction: "forward", via: first, gap: gap.id });
  ctx.note(gap.id, id, left.map(m => m.tx.signature), ["traceMaxOutflows"]);
}
