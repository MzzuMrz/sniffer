import { list, sharePrecise, word, sellDuration } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";
import { citeTx } from "./cite.js";

export const id = "finding.earlier_launches";

/** The deployer's earlier launches, as a fact; with one, what it still holds of it (case B). */
const one = template(
  `${id}.one`,
  (p: { symbol: string; held: string; holds: boolean }) =>
    `The deployer has one earlier launch, ${p.symbol}, and ${p.holds ? `still holds the ${p.held} it bought at creation` : `no longer holds the ${p.held} it bought at creation`}.`,
  [
    { symbol: "PIPIT", held: "3.45%", holds: true },
    { symbol: "PIPIT", held: "3.45%", holds: false },
  ],
);
const several = template(
  `${id}.several`,
  (p: { count: string; symbols: string }) => `The deployer has ${p.count} earlier launches: ${p.symbols}.`,
  [{ count: "three", symbols: "MOSS, TALLOW and BRINE" }],
);

export function run(ctx: Context): void {
  const earlier = ctx.facts.launches.filter(l => l.creator === ctx.deployer && l.created_at < ctx.createdAt);
  if (earlier.length === 0) return;
  const creates = earlier.map(l => ctx.txs.find(tx => tx.signature === l.create_signature)).filter((t): t is NonNullable<typeof t> => t !== undefined);
  if (creates.length === 0) return;
  if (!ctx.closedWorld) for (const launch of earlier) {
    const total = launch.dev_sells.reduce((sum, s) => sum + BigInt(s.raw), 0n);
    const last = launch.dev_sells.at(-1);
    const txs = launch.dev_sells.flatMap(s => ctx.txs.filter(tx => tx.signature === s.signature));
    if (last === undefined || total === 0n || txs.length !== launch.dev_sells.length || BigInt(launch.dev_bought_raw) === 0n) continue;
    makeFinding(ctx, { rule: "finding.prior_sale", module: "deployer", level: "fact", in_summary: true,
      text: `On the earlier launch ${launch.symbol}, direct sales by the creator totaled ${sharePrecise(total, BigInt(launch.dev_bought_raw))} of its observed initial purchase within ${sellDuration(launch.created_at, last.at)}.`,
      why: "This describes one earlier launch; it does not establish a repeated pattern or intent.",
      keys: [...creates.filter(tx => tx.signature === launch.create_signature), ...txs].map(tx => citeTx(ctx, tx)), gaps: [], alternatives: [],
    });
  }
  const first = earlier[0];
  const text =
    earlier.length === 1 && first !== undefined
      ? one({
          symbol: first.symbol,
          held: sharePrecise(first.dev_bought_raw, ctx.supply),
          holds: BigInt(first.dev_holds_raw) >= BigInt(first.dev_bought_raw),
        })
      : several({ count: word(earlier.length), symbols: list(earlier.map(l => l.symbol)) });
  makeFinding(ctx, {
    rule: id,
    module: "deployer",
    level: "fact",
    text,
    keys: creates.map(tx => citeTx(ctx, tx)),
    gaps: [],
    alternatives: [],
    in_summary: false,
  });
  ctx.note("earlier launches", id, creates.map(tx => tx.signature));
}
