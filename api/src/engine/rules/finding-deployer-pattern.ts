import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";

export const id = "finding.deployer_pattern";

/**
 * How the deployer handled its allocation in earlier launches. With fewer than patternMinLaunches
 * earlier launches there is no pattern to describe (case B). It is an indication: past behaviour
 * says nothing about intent, and its alternative is read from this launch itself.
 */
const text = template(
  `${id}.text`,
  (p: { exits: string; launches: string; hours: number }) =>
    `In ${p.exits} of its ${p.launches} earlier launches, the deployer sold its entire allocation within ${p.hours} hours.`,
  [{ exits: "2", launches: "3", hours: 24 }],
);
const moduleText = template(
  `${id}.module_text`,
  (p: { exits: string; launches: string; hours: number }) =>
    `In ${p.exits} of ${p.launches} earlier launches, the deployer sold its entire allocation within ${p.hours} hours.`,
  [{ exits: "2", launches: "3", hours: 24 }],
);
const alternativeSlower = template(
  `${id}.alternative.slower`,
  (p: { symbol: string }) => `${p.symbol}'s slower sell-off may reflect a different plan for this token.`,
  [{ symbol: "GRAIN" }],
);
const alternativeGeneric = template(
  `${id}.alternative.generic`,
  () => "Each launch had its own market; a fast exit in one does not set what happens in the next.",
  [{}],
);

export function run(ctx: Context): void {
  const earlier = ctx.facts.launches.filter(l => l.creator === ctx.deployer && l.created_at < ctx.createdAt);
  if (earlier.length < ctx.threshold("patternMinLaunches")) return;
  const windowMs = ctx.threshold("patternExitHours") * 3_600_000;
  const exits = earlier.filter(l => {
    const soldInWindow = l.dev_sells.filter(s => Date.parse(s.at) - Date.parse(l.created_at) <= windowMs).reduce((sum, s) => sum + BigInt(s.raw), 0n);
    return BigInt(l.dev_bought_raw) > 0n && soldInWindow >= BigInt(l.dev_bought_raw);
  });
  if (exits.length === 0) return;
  const devBuy = ctx.txs.find(tx => tx.signature === ctx.facts.token.create_signature)?.moves.find(m => m.to === ctx.deployer && m.asset === ctx.mint);
  const soldThisDay = ctx.sells(m => m.from === ctx.deployer && Date.parse(m.tx.at) - Date.parse(ctx.createdAt) <= windowMs);
  const slower = devBuy !== undefined && soldThisDay.reduce((sum, m) => sum + BigInt(m.raw), 0n) < BigInt(devBuy.raw);
  const keys = exits.flatMap(l => [l.create_signature, ...l.dev_sells.map(s => s.signature)])
    .map(signature => ctx.txs.find(tx => tx.signature === signature))
    .filter((tx): tx is NonNullable<typeof tx> => tx !== undefined)
    .map(tx => ctx.evidence.tx([tx], { kind: tx.kind }));
  makeFinding(ctx, {
    rule: id,
    module: "deployer",
    level: "indication",
    text: text({ exits: String(exits.length), launches: String(earlier.length), hours: ctx.threshold("patternExitHours") }),
    module_text: moduleText({ exits: String(exits.length), launches: String(earlier.length), hours: ctx.threshold("patternExitHours") }),
    keys,
    gaps: [],
    alternatives: [slower ? alternativeSlower({ symbol: ctx.facts.token.symbol }) : alternativeGeneric({})],
    in_summary: true,
  });
  ctx.note("deployer pattern", id, exits.map(l => l.symbol), ["patternMinLaunches", "patternExitHours"]);
}
