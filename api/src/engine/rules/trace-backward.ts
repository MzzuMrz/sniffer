import { short, shortDay, sol } from "../../format/index.js";
import type { InflowSummary } from "../../domain/facts.js";
import { template } from "../../text/templates.js";
import type { Context, Move } from "../context.js";
import { makeGap } from "../invariants.js";
import { citeTx } from "./cite.js";
import { directFundersOfDeployer, hubs, caseWallets, launchWindow } from "./scope.js";

export const id = "trace.backward";

/**
 * Where the money came from (ADR 0012). From the deployer, and from each group hub, the trace
 * follows SOL inflows backward: per wallet, the largest inflows until they cover the share of what
 * it moved on (traceCoverage), at most traceMaxInflows, up to traceDepthBackward hops. Every place
 * it stops is a gap that says why (rule 4): a labeled service (its customers are not visible
 * onchain), an inflow left out by coverage, the depth, funds that came as another token, or no
 * inflow at all. A stop is never presented as the origin of the money.
 */

const serviceEnd = template(
  `${id}.end.service`,
  (p: { service: string }) => `The deployer's funding ends at ${p.service}: the exchange customer is not visible onchain.`,
  [{ service: "Exchange A hot wallet" }],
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

/** `40 SOL`: whole amounts without decimals, as the gap texts of data.js write them. */
const roundSol = (lamports: string): string => sol(lamports).replace(/\.00 SOL$/, " SOL");

type Inflow = { kind: "move"; move: Move; raw: bigint } | { kind: "summary"; summary: InflowSummary; raw: bigint };

export function run(ctx: Context): void {
  const wallets = caseWallets(ctx);
  const starts = launchWindow(ctx, directFundersOfDeployer(ctx));
  const visited = new Set<string>([ctx.deployer]);
  ctx.trace.push({ wallet: ctx.deployer, depth: 0, direction: "backward" });

  /* The deployer itself: its inflows up to the create. */
  const deployerInflows = launchWindow(
    ctx,
    ctx.solTransfers(m => m.to === ctx.deployer && m.tx.at <= ctx.createdAt),
  );
  const firstInflows = deployerInflows.length > 0 ? deployerInflows : starts;
  for (const move of firstInflows) follow(ctx, move, 1, visited);

  /* Each group hub that the deployer's trace did not reach. */
  for (const hub of hubs(ctx, wallets)) {
    if (visited.has(hub)) continue;
    visited.add(hub);
    const out = ctx.solTransfers(m => m.from === hub && wallets.has(m.to));
    const sent = out.reduce((sum, m) => sum + BigInt(m.raw), 0n);
    const before = out[0]?.tx.at ?? ctx.createdAt;
    inflowsOf(ctx, hub, sent, before, 1, visited);
  }
}

/** Follows one inflow to the wallet it came from. */
function follow(ctx: Context, move: Move, depth: number, visited: Set<string>): void {
  const source = move.from;
  ctx.trace.push({ wallet: source, depth, direction: "backward", via: move });
  if (ctx.isService(source)) {
    const label = ctx.labelOf(source);
    const gap = makeGap(ctx, {
      rule: id,
      module: "funding",
      kind: "trace_end",
      reason: ctx.serviceCategory(source) === "bridge" ? "service_bridge" : "service_exchange",
      tag: "trace",
      text: serviceEnd({ service: label?.label ?? short(source) }),
      keys: [citeTx(ctx, move.tx)],
    });
    const node = ctx.trace.at(-1);
    if (node !== undefined) node.gap = gap.id;
    ctx.note(gap.id, id, [move.tx.signature]);
    return;
  }
  if (visited.has(source)) return;
  visited.add(source);
  if (depth >= ctx.threshold("traceDepthBackward")) {
    makeGap(ctx, {
      rule: id,
      module: "funding",
      kind: "trace_end",
      reason: "depth",
      tag: "trace",
      text: depthEnd({ wallet: short(source), hops: depth }),
      keys: [citeTx(ctx, move.tx)],
    });
    return;
  }
  inflowsOf(ctx, source, BigInt(move.raw), move.tx.at, depth, visited);
}

/** The inflows of a wallet before it moved `sent` on, followed by coverage. */
function inflowsOf(ctx: Context, wallet: string, sent: bigint, before: string, depth: number, visited: Set<string>): void {
  const transfers: Inflow[] = ctx
    .solTransfers(m => m.to === wallet && m.tx.at <= before)
    .map(move => ({ kind: "move", move, raw: BigInt(move.raw) }));
  const summaries: Inflow[] = ctx.facts.inflow_summaries
    .filter(s => s.to === wallet && s.day <= before.slice(0, 10))
    .map(summary => ({ kind: "summary", summary, raw: BigInt(summary.raw) }));
  const inflows = [...transfers, ...summaries].sort((a, b) => (b.raw > a.raw ? 1 : b.raw < a.raw ? -1 : 0));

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
    makeGap(ctx, { rule: id, module: "funding", kind: "trace_end", reason: "no_inflow", tag: "trace", text: noInflowEnd({ wallet: short(wallet) }), keys: [] });
    return;
  }

  const target = (sent * BigInt(Math.round(ctx.threshold("traceCoverage") * 1000))) / 1000n;
  let covered = 0n;
  let followed = 0;
  for (const inflow of inflows) {
    const enough = covered >= target || followed >= ctx.threshold("traceMaxInflows");
    if (!enough && inflow.kind === "move") {
      covered += inflow.raw;
      followed += 1;
      follow(ctx, inflow.move, depth + 1, visited);
      continue;
    }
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
}
