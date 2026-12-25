import { screenDate, usd, word } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { bestPeak, historyProviders, launchOutcomes, withHistory } from "../launch-outcomes.js";
import { makeFinding } from "../invariants.js";
import { citeTx } from "./cite.js";

export const id = "finding.launch_outcomes";

/**
 * What happened to the deployer's earlier launches' markets (ADR 0037): in how many trading faded
 * within launchFadeDays of creation, by the daily volumes of its market history, and the highest peak among them.
 * It speaks with at least patternMinLaunches launches that have a market history, old enough to tell,
 * and when at least launchFadeMinShare of them faded. An indication: a market that fades says nothing
 * about intent, and most launchpad tokens fade whoever creates them.
 */
const text = template(
  `${id}.text`,
  (p: { faded: string; total: string; days: number; peak: string; providers: string }) =>
    `In ${p.faded} of its ${p.total} earlier launches with a market history, trading faded within ${p.days} days of creation, by ${p.providers}'s daily volumes.${p.peak}`,
  [{ faded: "9", total: "12", days: 7, peak: " The highest peak among them was $310K (MOSS, 2026-03-02).", providers: "CoinGecko" }],
);
const moduleText = template(
  `${id}.module_text`,
  (p: { faded: string; total: string; days: number; providers: string }) => `Trading faded within ${p.days} days of creation in ${p.faded} of ${p.total} earlier launches (${p.providers} daily volumes).`,
  [{ faded: "9", total: "12", days: 7, providers: "CoinGecko" }],
);
const peakText = template(
  `${id}.peak`,
  (p: { value: string; symbol: string; day: string }) => ` The highest peak among them was ${p.value} (${p.symbol}, ${p.day}).`,
  [{ value: "$310K", symbol: "MOSS", day: "2026-03-02" }],
);
const alternative = template(
  `${id}.alternative`,
  () => "The observed volumes describe these markets, not the deployer's intent. No comparison with all launchpad tokens is established here.",
  [{}],
);

export function run(ctx: Context): void {
  const days = ctx.threshold("launchFadeDays");
  const earlier = ctx.facts.launches.filter(l => l.creator === ctx.deployer && l.created_at < ctx.createdAt);
  const { told, faded } = launchOutcomes(earlier, days);
  if (told.length < ctx.threshold("patternMinLaunches")) return;
  if (faded.length === 0 || faded.length * 100 < told.length * ctx.threshold("launchFadeMinShare")) return;
  const creates = faded.map(l => ctx.txs.find(tx => tx.signature === l.create_signature)).filter((t): t is NonNullable<typeof t> => t !== undefined);
  if (creates.length === 0) return;
  const top = bestPeak(withHistory(earlier));
  const peak = top === undefined ? "" : peakText({ value: usd(top.peak_market_cap_usd.value), symbol: top.symbol, day: screenDate(top.peak_market_cap_usd.at) });
  const counts = { faded: word(faded.length), total: word(told.length), days, providers: historyProviders(told) };
  makeFinding(ctx, {
    rule: id,
    module: "deployer",
    level: "indication",
    text: text({ ...counts, peak }),
    module_text: moduleText(counts),
    keys: creates.map(tx => citeTx(ctx, tx)),
    gaps: [],
    alternatives: [alternative({})],
    in_summary: true,
  });
  ctx.note("launch outcomes", id, faded.map(l => l.symbol), ["launchFadeDays", "launchFadeMinShare", "patternMinLaunches"]);
}
