import { count, minutesBetween, short, sourceName } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeGap } from "../invariants.js";

export const id = "sources.conflict";

/**
 * When two sources disagree, both versions stay, each with its source, and a gap says so. No value
 * and no label is chosen in silence (rule 7; case C).
 */
const countGap = template(
  `${id}.holder_count`,
  (p: { first: string; firstSource: string; second: string; secondSource: string; minutes: number }) =>
    `Holder count differs between sources: ${p.first} (${p.firstSource}) and ${p.second} (${p.secondSource}, read ${p.minutes} minutes earlier).`,
  [{ first: "1,204", firstSource: "Helius DAS", second: "1,177", secondSource: "market aggregator", minutes: 9 }],
);
const labelGap = template(
  `${id}.label`,
  (p: { wallet: string; first: string; firstSource: string; second: string; secondSource: string }) =>
    `${p.wallet} is labeled ${p.first} by ${p.firstSource} and ${p.second} by ${p.secondSource}.`,
  [{ wallet: "Hm4Q…7Pz9", first: "an exchange hot wallet", firstSource: "Helius", second: "a market maker", secondSource: "InsightX" }],
);

const CATEGORY_WORDS: Record<string, string> = { exchange: "an exchange hot wallet", market_maker: "a market maker", bridge: "a bridge" };

export function run(ctx: Context): void {
  /* The latest reading of each source: a source that changed between two reads is not a conflict. */
  const latestBySource = new Map<string, (typeof ctx.facts.market)[number]>();
  for (const m of ctx.facts.market.filter(r => r.field === "holder_count").sort((a, b) => b.read_at.localeCompare(a.read_at))) {
    if (!latestBySource.has(m.source)) latestBySource.set(m.source, m);
  }
  const [latest, other] = [...latestBySource.values()];
  if (latest !== undefined && other !== undefined && latest.value !== other.value) {
    const gap = makeGap(ctx, {
      rule: id,
      module: "holders",
      kind: "conflicting_sources",
      tag: "open",
      text: countGap({
        first: count(latest.value),
        firstSource: sourceName(latest.source),
        second: count(other.value),
        secondSource: sourceName(other.source),
        minutes: minutesBetween(other.read_at, latest.read_at),
      }),
      keys: [],
    });
    ctx.note(gap.id, id, [`holder_count ${latest.value} from ${latest.source}`, `holder_count ${other.value} from ${other.source}`]);
  }
  for (const wallet of ctx.facts.wallets) {
    const categories = [...new Map(wallet.labels.map(l => [l.label_source, l])).values()];
    const [a, b] = categories;
    if (a === undefined || b === undefined || a.category === b.category) continue;
    const gap = makeGap(ctx, {
      rule: id,
      module: "holders",
      kind: "conflicting_sources",
      tag: "link",
      text: labelGap({
        wallet: short(wallet.address),
        first: CATEGORY_WORDS[a.category] ?? a.category,
        firstSource: sourceName(a.label_source),
        second: CATEGORY_WORDS[b.category] ?? b.category,
        secondSource: sourceName(b.label_source),
      }),
      keys: [],
    });
    ctx.note(gap.id, id, [`${wallet.address}: ${a.category} per ${a.label_source}`, `${wallet.address}: ${b.category} per ${b.label_source}`]);
  }
}
