import { count, list, share, short, sol, tokens } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context, Move } from "../context.js";
import { makeFinding } from "../invariants.js";
import { citeTx } from "./cite.js";
import { launchWindow } from "./scope.js";

export const id = "finding.deployer_funder";

/**
 * Who funded the deployer for this launch, as a fact, in one of three forms: a labeled service
 * (its label cited with its source, rule 7), a wallet that also funded the deployer's earlier
 * launches and got supply back, or a wallet whose SOL came from selling another token.
 */
const viaService = template(
  `${id}.service`,
  (p: { label: string; source: string }) => `The deployer was funded by a withdrawal from ${p.label} (label per ${p.source}).`,
  [{ label: "Exchange A hot wallet", source: "helius-wallet-identity" }],
);
const repeatFunder = template(
  `${id}.repeat`,
  (p: { funder: string; launches: string; back?: string; symbol: string }) =>
    `${p.funder}: funded this address before ${p.launches}${p.back === undefined ? "." : `, and received ${p.back} of ${p.symbol} back.`}`,
  [{ funder: "5Lf1…a9F3", launches: "GRAIN, MOSS and TALLOW", back: "1.1%", symbol: "GRAIN" }],
);
const viaSwap = template(
  `${id}.swap`,
  (p: { amount: string; wallet: string; sold: string; from: string }) =>
    `The ${p.amount} ${p.wallet} sent to the deployer came from selling ${p.sold} of another token that ${p.wallet} had received from ${p.from}.`,
  [{ amount: "9.00 SOL", wallet: "8Pnb…DRmC", sold: "48,000,000,000,000 base units", from: "F2nW…Qx8z" }],
);

export function run(ctx: Context): void {
  const fundings = launchWindow(ctx, ctx.solTransfers(m => m.to === ctx.deployer && m.tx.at <= ctx.createdAt && !ctx.isDust(m.raw)));
  const funding = fundings.at(-1);
  if (funding === undefined) return;
  const funder = funding.from;

  if (ctx.isService(funder)) {
    const label = ctx.labelOf(funder);
    makeFinding(ctx, {
      rule: id,
      module: "funding",
      level: "fact",
      text: viaService({ label: label?.label ?? short(funder), source: label?.label_source ?? "an unnamed source" }),
      keys: [citeTx(ctx, funding.tx)],
      gaps: [],
      alternatives: [],
      in_summary: false,
    });
    ctx.note("deployer funder", id, [funding.tx.signature]);
    return;
  }

  const swap = swapBehind(ctx, funder, funding);
  if (swap !== undefined) {
    makeFinding(ctx, {
      rule: id,
      module: "funding",
      level: "fact",
      /* The token sold is another token: its decimals are not the case token's, so its amount is in base units (audit). */
      text: viaSwap({
        amount: sol(funding.raw),
        wallet: short(funder),
        sold: swap.sold.asset === ctx.mint ? tokens(swap.sold.raw, ctx.facts.token.decimals) : `${count(swap.sold.raw)} base units`,
        from: short(swap.received.from),
      }),
      keys: [swap.received, swap.sale, funding].map(m => citeTx(ctx, m.tx)),
      gaps: [],
      alternatives: [],
      in_summary: false,
    });
    ctx.note("deployer funder", id, [swap.received.tx.signature, swap.sale.tx.signature, funding.tx.signature]);
    return;
  }

  /* A wallet: did it fund the deployer before its earlier launches too, and did supply come back? */
  const earlier = ctx.facts.launches.filter(l => l.creator === ctx.deployer && l.created_at < ctx.createdAt);
  /* The funding of each earlier launch is the last transfer after the launch before it. */
  const sorted = [...earlier].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const fundingOf = (index: number): Move | undefined => {
    const launch = sorted[index];
    const previous = sorted[index - 1];
    if (launch === undefined) return undefined;
    return ctx
      .solTransfers(m => m.from === funder && m.to === ctx.deployer && m.tx.at <= launch.created_at && (previous === undefined || m.tx.at > previous.created_at))
      .at(-1);
  };
  const funded = sorted.map((launch, i) => ({ launch, move: fundingOf(i) })).filter((f): f is { launch: (typeof sorted)[number]; move: Move } => f.move !== undefined);
  const before = funded.map(f => f.launch);
  const priorFundings = funded.map(f => f.move);
  const back = ctx.tokenTransfers(m => m.from === ctx.deployer && m.to === funder);
  const backRaw = back.reduce((sum, m) => sum + BigInt(m.raw), 0n);
  makeFinding(ctx, {
    rule: id,
    module: "deployer",
    level: "fact",
    text: repeatFunder({
      funder: short(funder),
      launches: list([ctx.facts.token.symbol, ...before.map(l => l.symbol)]),
      ...(back.length > 0 ? { back: share(backRaw, ctx.supply) } : {}),
      symbol: ctx.facts.token.symbol,
    }),
    keys: [funding, ...priorFundings, ...back].sort((a, b) => a.tx.at.localeCompare(b.tx.at)).map(m => citeTx(ctx, m.tx)),
    gaps: [],
    alternatives: [],
    in_summary: false,
  });
  ctx.note("deployer funder", id, [funding, ...priorFundings, ...back].map(m => m.tx.signature));
}

/** The swap that gave `wallet` its SOL, and the transfer that gave it the token it sold. */
export function swapBehind(ctx: Context, wallet: string, funding: Move): { sale: Move; sold: Move; received: Move } | undefined {
  if (ctx.solTransfers(m => m.to === wallet && m.tx.at <= funding.tx.at).length > 0) return undefined;
  const sale = ctx.moves(m => m.to === wallet && m.asset === "SOL" && m.tx.kind === "swap" && m.tx.at <= funding.tx.at)[0];
  const sold = sale?.tx.moves.find(m => m.from === wallet && m.asset !== "SOL");
  if (sale === undefined || sold === undefined) return undefined;
  const received = ctx.moves(m => m.to === wallet && m.asset === sold.asset && m.tx.at <= sale.tx.at)[0];
  if (received === undefined) return undefined;
  return { sale, sold: { ...sold, tx: sale.tx }, received };
}
