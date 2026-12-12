import { short, shortDate, shortDay, sol } from "../../format/index.js";
import type { TraceEndReason } from "../../domain/analysis.js";
import type { InflowSummary } from "../../domain/facts.js";
import { template } from "../../text/templates.js";
import type { Context, Move } from "../context.js";
import { makeGap } from "../invariants.js";
import { citeTx } from "./cite.js";
import { hubs, caseWallets, launchWindow } from "./scope.js";

export const id = "trace.backward";

/**
 * Where the money came from (ADR 0012, 0018). From the deployer, and from each group hub, the trace
 * follows SOL inflows backward: per wallet, the largest inflows until they cover the share of what
 * it moved on (traceCoverage), at most traceMaxInflows, up to traceDepthBackward hops. Every place
 * it stops is a gap that says why (rule 4): a labeled service (its customers are not visible
 * onchain), a program account, an inflow left out by coverage, the depth, funds that came as
 * another token, no inflow at all, or history that was not read. "No inflow" is only said over
 * history read back to the wallet's first transaction; otherwise the cut is `not_read` and the
 * history it needs is recorded for live mode to read. A stop is never presented as the origin.
 */

const serviceEnd = template(
  `${id}.end.service`,
  (p: { whose: string; service: string }) => `${p.whose} funding ends at ${p.service}: the exchange customer is not visible onchain.`,
  [{ whose: "The deployer's", service: "Exchange A hot wallet" }],
);
const bridgeEnd = template(
  `${id}.end.bridge`,
  (p: { whose: string; service: string }) =>
    `${p.whose} funding ends at ${p.service}: the funds came in through a bridge, and where they were on the other chain is not visible from Solana.`,
  [{ whose: "The deployer's", service: "Wormhole bridge program" }],
);
const activityEnd = template(
  `${id}.end.activity`,
  (p: { whose: string; wallet: string }) =>
    `${p.whose} funding ends at ${p.wallet}, a wallet with a service's transaction rate and no third-party label: who it paid for is not visible onchain.`,
  [{ whose: "The deployer's", wallet: "5tzF…uAi9" }],
);
const programEnd = template(
  `${id}.end.program`,
  (p: { whose: string; wallet: string; label: string }) =>
    `${p.whose} funding comes from ${p.wallet}, ${p.label}: the trace stops at the program boundary. Its beneficiaries and withdrawal conditions require a separate account read.`,
  [{ whose: "The deployer's", wallet: "Hq7m…2bNw", label: "program-controlled address (no private key)" }],
);
const coverageEnd = template(
  `${id}.end.coverage`,
  (p: { amount: string; wallet: string; from: string }) => `${p.amount} into ${p.wallet} from ${p.from}.`,
  [{ amount: "40 SOL", wallet: "8eZ1…44dQ", from: "Ua4r…Tx61" }],
);
const coverageEndOverview = template(
  `${id}.end.coverage.overview`,
  (p: { amount: string; wallet: string; from: string }) => `Second source of ${p.wallet}: ${p.amount} from ${p.from}, not traced.`,
  [{ amount: "40 SOL", wallet: "8eZ1…44dQ", from: "Ua4r…Tx61" }],
);
const coverageMany = template(
  `${id}.end.coverage.many`,
  (p: { count: number; total: string; wallet: string; largest: string; from: string }) =>
    `${p.count} more inflows into ${p.wallet} (${p.total} in total, the largest ${p.largest} from ${p.from}) are not traced.`,
  [{ count: 4, total: "12.5 SOL", wallet: "8eZ1…44dQ", largest: "6 SOL", from: "Ua4r…Tx61" }],
);
const assetEnd = template(
  `${id}.end.asset`,
  (p: { wallet: string; from: string }) =>
    `${p.wallet} never received SOL by transfer: its SOL comes from selling another token received from ${p.from}. Where ${p.from} got that token is not traced.`,
  [{ wallet: "8Pnb…DRmC", from: "F2nW…Qx8z" }],
);
const depthEnd = template(
  `${id}.end.depth`,
  (p: { wallet: string; hops: number }) => `Funding of ${p.wallet} is not traced further: the trace stops after ${p.hops} hops.`,
  [{ wallet: "8eZ1…44dQ", hops: 3 }],
);
const noInflowEnd = template(
  `${id}.end.none`,
  (p: { wallet: string }) => `${p.wallet} received no SOL by transfer before it sent funds on: where its SOL came from is not known.`,
  [{ wallet: "8Pnb…DRmC" }],
);
const notReadEnd = template(
  `${id}.end.not_read`,
  (p: { wallet: string; until: string; short: boolean }) =>
    p.short
      ? `Funding of ${p.wallet} before ${p.until} is not read: the inflows read do not cover what it sent on.`
      : `Funding of ${p.wallet} before ${p.until} is not read: no inflow of SOL is in the part of its history that was read.`,
  [
    { wallet: "8eZ1…44dQ", until: "03-10", short: true },
    { wallet: "8eZ1…44dQ", until: "03-10", short: false },
  ],
);

const notReadMany = template(
  `${id}.end.not_read.many`,
  (p: { count: number; first: string; rest: number }) =>
    `Funding of ${p.count} wallets before the part of their history that was read is not read: ${p.first} and ${p.rest} more.`,
  [{ count: 5, first: "8eZ1…44dQ (before 03-10), Ua4r…Tx61 (before 03-09), 5Lf1…a9F3 (before 03-11)", rest: 2 }],
);
/** Up to this many not_read cuts are listed one by one; more are one gap that names the first ones. */
const LISTED = 3;
/** Cuts by history not read, collected while the trace runs and written when it ends. */
const unread = new WeakMap<Context, { wallet: string; until: string; partly: boolean }[]>();

/** `40 SOL`: whole amounts without decimals, as the gap texts of data.js write them. */
const roundSol = (lamports: string): string => sol(lamports).replace(/\.00 SOL$/, " SOL");

type Inflow = { kind: "move"; move: Move; raw: bigint } | { kind: "summary"; summary: InflowSummary; raw: bigint };

/** Whose funding a gap talks about: the deployer's, or the group funder's the trace started from. */
const whose = (ctx: Context, root: string): string => (root === ctx.deployer ? "The deployer's" : `${short(root)}'s`);

export function run(ctx: Context): void {
  const wallets = caseWallets(ctx);
  const visited = new Set<string>([ctx.deployer]);
  ctx.trace.push({ wallet: ctx.deployer, depth: 0, direction: "backward" });

  /* The deployer itself: its last inflow up to the create (dust left out). */
  const deployerInflows = launchWindow(
    ctx,
    ctx.solTransfers(m => m.to === ctx.deployer && m.tx.at <= ctx.createdAt && !ctx.isDust(m.raw)),
  );
  if (deployerInflows.length > 0) for (const move of deployerInflows) follow(ctx, move, 1, visited, ctx.deployer);
  else if (!ctx.closedWorld) inflowsOf(ctx, ctx.deployer, 0n, ctx.createdAt, 0, visited, ctx.deployer);

  /* Each group hub that the deployer's trace did not reach. */
  for (const hub of hubs(ctx, wallets)) {
    if (visited.has(hub)) continue;
    visited.add(hub);
    const out = ctx.solTransfers(m => m.from === hub && wallets.has(m.to));
    const sent = out.reduce((sum, m) => sum + BigInt(m.raw), 0n);
    const before = out[0]?.tx.at ?? ctx.createdAt;
    inflowsOf(ctx, hub, sent, before, 1, visited, hub);
  }

  /* Funding not read: one gap per wallet, or one for all when there are many. */
  const cuts = unread.get(ctx) ?? [];
  if (cuts.length <= LISTED) {
    for (const u of cuts) {
      const gap = makeGap(ctx, { rule: id, module: "funding", kind: "trace_end", reason: "not_read", tag: "trace", text: notReadEnd({ wallet: short(u.wallet), until: shortDate(u.until), short: u.partly }), keys: [] });
      ctx.note(gap.id, id, [`inflows of ${u.wallet} before ${u.until} not read`], ["traceDepthBackward"]);
    }
  } else {
    const first = cuts.slice(0, LISTED).map(u => `${short(u.wallet)} (before ${shortDate(u.until)})`).join(", ");
    const gap = makeGap(ctx, { rule: id, module: "funding", kind: "trace_end", reason: "not_read", tag: "trace", text: notReadMany({ count: cuts.length, first, rest: cuts.length - LISTED }), keys: [] });
    ctx.note(gap.id, id, cuts.map(u => `inflows of ${u.wallet} before ${u.until} not read`), ["traceDepthBackward"]);
  }
}

/** Where the trace already ended at a service or program, per trace root: one cut for all its inflows. */
const ended = new WeakMap<Context, Map<string, string>>();

/** Follows one inflow to the wallet it came from. */
function follow(ctx: Context, move: Move, depth: number, visited: Set<string>, root: string): void {
  const source = move.from;
  ctx.trace.push({ wallet: source, depth, direction: "backward", via: move });
  const cuts = ended.get(ctx) ?? new Map<string, string>();
  ended.set(ctx, cuts);
  const end = (reason: TraceEndReason, text: string) => {
    const known = cuts.get(`${root}|${source}`);
    const node = ctx.trace.at(-1);
    if (known !== undefined) {
      if (node !== undefined) node.gap = known;
      return;
    }
    const gap = makeGap(ctx, { rule: id, module: "funding", kind: "trace_end", reason, tag: "trace", text, keys: [citeTx(ctx, move.tx)] });
    cuts.set(`${root}|${source}`, gap.id);
    if (node !== undefined) node.gap = gap.id;
    ctx.note(gap.id, id, [move.tx.signature, ...ctx.labelsOf(source).map(l => `${l.label} (${l.label_source})`)]);
  };
  if (ctx.isService(source)) {
    const category = ctx.serviceCategory(source);
    const service = ctx.labelOf(source)?.label ?? short(source);
    if (category === "bridge") end("service_bridge", bridgeEnd({ whose: whose(ctx, root), service }));
    else if (category === "high_activity") end("service_activity", activityEnd({ whose: whose(ctx, root), wallet: short(source) }));
    else end("service_exchange", serviceEnd({ whose: whose(ctx, root), service }));
    return;
  }
  if (ctx.isKnownAccount(source)) {
    end("program", programEnd({ whose: whose(ctx, root), wallet: short(source), label: ctx.labelOf(source)?.label ?? "a program account" }));
    return;
  }
  if (visited.has(source)) return;
  visited.add(source);
  if (depth >= ctx.threshold("traceDepthBackward")) {
    const gap = makeGap(ctx, {
      rule: id,
      module: "funding",
      kind: "trace_end",
      reason: "depth",
      tag: "trace",
      text: depthEnd({ wallet: short(source), hops: depth }),
      keys: [citeTx(ctx, move.tx)],
    });
    ctx.note(gap.id, id, [move.tx.signature], ["traceDepthBackward"]);
    return;
  }
  inflowsOf(ctx, source, BigInt(move.raw), move.tx.at, depth, visited, root);
}

/** The inflows of a wallet before it moved `sent` on, followed by coverage. */
function inflowsOf(ctx: Context, wallet: string, sent: bigint, before: string, depth: number, visited: Set<string>, root: string): void {
  const dust = BigInt(ctx.threshold("minFundingLamports"));
  const transfers: Inflow[] = ctx
    .solTransfers(m => m.to === wallet && m.tx.at <= before && (ctx.closedWorld || BigInt(m.raw) >= dust))
    .map(move => ({ kind: "move", move, raw: BigInt(move.raw) }));
  const summaries: Inflow[] = ctx.facts.inflow_summaries
    .filter(s => s.to === wallet && s.day <= before.slice(0, 10))
    .map(summary => ({ kind: "summary", summary, raw: BigInt(summary.raw) }));
  const inflows = [...transfers, ...summaries].sort((a, b) => (b.raw > a.raw ? 1 : b.raw < a.raw ? -1 : 0));
  /* Down to where the wallet's history is read: null back to its first transaction. */
  const back = ctx.readBack(wallet, before);
  const notRead = (partly: boolean) => {
    const until = back ?? before;
    unread.set(ctx, [...(unread.get(ctx) ?? []), { wallet, until, partly }]);
    ctx.need(wallet, "in", until);
  };

  if (inflows.length === 0) {
    const swaps = ctx.moves(m => m.to === wallet && m.asset === "SOL" && m.tx.kind === "swap" && m.tx.at <= before);
    if (swaps.length > 0) {
      const swap = swaps[0];
      const sold = swap?.tx.moves.find(m => m.from === wallet && m.asset !== "SOL");
      const received = sold === undefined ? undefined : ctx.moves(m => m.to === wallet && m.asset === sold.asset && m.tx.at <= (swap?.tx.at ?? before))[0];
      const keys = [received, swap].filter((m): m is Move => m !== undefined).map(m => citeTx(ctx, m.tx));
      makeGap(ctx, {
        rule: id,
        module: "funding",
        kind: "trace_end",
        reason: "non_sol_asset",
        tag: "trace",
        text: assetEnd({ wallet: short(wallet), from: received === undefined ? "an unknown wallet" : short(received.from) }),
        keys,
      });
      ctx.note(`trace ${short(wallet)}`, id, keys);
      return;
    }
    if (back !== null) {
      notRead(false);
      return;
    }
    makeGap(ctx, { rule: id, module: "funding", kind: "trace_end", reason: "no_inflow", tag: "trace", text: noInflowEnd({ wallet: short(wallet) }), keys: [] });
    return;
  }

  const target = (sent * BigInt(Math.round(ctx.threshold("traceCoverage") * 1000))) / 1000n;
  let covered = 0n;
  let followed = 0;
  const left: Inflow[] = [];
  for (const inflow of inflows) {
    const enough = covered >= target || followed >= ctx.threshold("traceMaxInflows");
    if (!enough && inflow.kind === "move") {
      covered += inflow.raw;
      followed += 1;
      follow(ctx, inflow.move, depth + 1, visited, root);
      continue;
    }
    left.push(inflow);
  }
  /* Inflows left out: one gap each when there is one (or it is only known by its day), one for all otherwise. */
  const moves = left.filter((i): i is Extract<Inflow, { kind: "move" }> => i.kind === "move");
  for (const inflow of left) {
    if (inflow.kind === "move" && moves.length > 1) continue;
    leftOut(ctx, wallet, inflow, depth);
  }
  if (moves.length > 1) {
    const largest = moves[0];
    if (largest !== undefined) {
      const total = moves.reduce((sum, i) => sum + i.raw, 0n);
      const gap = makeGap(ctx, {
        rule: id,
        module: "funding",
        kind: "trace_end",
        reason: "coverage",
        tag: "trace",
        text: coverageMany({ count: moves.length, total: roundSol(total.toString()), wallet: short(wallet), largest: roundSol(largest.raw.toString()), from: short(largest.move.from) }),
        keys: [citeTx(ctx, largest.move.tx)],
      });
      ctx.trace.push({ wallet: largest.move.from, depth: depth + 1, direction: "backward", via: largest.move, gap: gap.id });
      ctx.note(gap.id, id, moves.map(i => i.move.tx.signature), ["traceCoverage", "traceMaxInflows"]);
    }
  }
  /* What was read does not cover what the wallet sent on, and older history was not read. */
  if (covered < target && followed < ctx.threshold("traceMaxInflows") && back !== null) notRead(true);
}

/** One inflow the trace did not follow, as a gap; an inflow only known by its day is also a hop. */
function leftOut(ctx: Context, wallet: string, inflow: Inflow, depth: number): void {
  const from = inflow.kind === "move" ? inflow.move.from : inflow.summary.from;
  const params = { amount: roundSol(inflow.raw.toString()), wallet: short(wallet), from: short(from) };
  const gap = makeGap(ctx, {
    rule: id,
    module: "funding",
    kind: "trace_end",
    reason: "coverage",
    tag: "trace",
    text: coverageEnd(params),
    overview_text: coverageEndOverview(params),
    keys: inflow.kind === "move" ? [citeTx(ctx, inflow.move.tx)] : [],
  });
  ctx.trace.push({
    wallet: from,
    depth: depth + 1,
    direction: "backward",
    ...(inflow.kind === "move" ? { via: inflow.move } : {}),
    gap: gap.id,
  });
  if (inflow.kind === "summary") {
    ctx.out.hops.push({
      phase: inflow.summary.day < ctx.createdAt.slice(0, 10) ? "origin" : inflow.summary.day === ctx.createdAt.slice(0, 10) ? "launch_day" : "after_launch",
      day: inflow.summary.day,
      from,
      to: wallet,
      kind: "untraced",
      amounts: [{ asset: "SOL", raw: inflow.summary.raw }],
      keys: [],
      ends: gap.id,
    });
  }
  ctx.note(gap.id, id, [`${short(from)} -> ${short(wallet)} on ${shortDay(inflow.kind === "summary" ? inflow.summary.day : inflow.move.tx.at.slice(0, 10))}`], [
    "traceCoverage",
    "traceMaxInflows",
    "traceDepthBackward",
  ]);
}
