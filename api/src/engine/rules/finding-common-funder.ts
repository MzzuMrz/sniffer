import { fraction, minutesBetween, minutesInWords, share, shareValue, short, word } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";

export const id = "finding.common_funder_launch";

/**
 * One wallet funded the deployer before the launch and also the members of a group, who bought
 * right after: a fact, since every transfer is a transaction. It says nothing about who controls
 * the wallets (rule 2); the indication about coordination is its own finding.
 */
const summary = template(
  `${id}.summary`,
  (p: { funder: string; minutes: number; count: string; share: string; window: number }) =>
    `${p.funder} funded the deployer ${p.minutes} min before launch, and ${p.count} wallets that bought ${p.share} within ${word(p.window)} minutes of it.`,
  [{ funder: "5Lf1…a9F3", minutes: 18, count: "three", share: "18.4%", window: 4 }],
);
const headline = template(
  `${id}.headline`,
  (p: { funder: string; minutes: number; count: string; share: string; window: number }) =>
    `One wallet, ${p.funder}, funded the deployer ${minutesInWords(p.minutes)} before launch and ${p.count} wallets that bought ${p.share} of supply in the first ${word(p.window)} minutes.`,
  [{ funder: "5Lf1…a9F3", minutes: 18, count: "three", share: "18.4%", window: 4 }],
);
const why = template(
  `${id}.why`,
  (p: { fraction: string }) => `Why it matters: ${p.fraction} of supply started in wallets with a common source.`,
  [{ fraction: "a fifth" }],
);

export function run(ctx: Context): void {
  for (const group of ctx.out.groups) {
    for (const hub of group.hubs) {
      const toDeployer = ctx.out.links.find(l => (l.type === "funding" || l.type === "mixed") && l.title_from === hub && (l.to === ctx.deployer || l.from === ctx.deployer));
      if (toDeployer === undefined) continue;
      const deployerFunding = ctx.solTransfers(m => m.from === hub && m.to === ctx.deployer && m.tx.at <= ctx.createdAt).at(-1);
      if (deployerFunding === undefined) continue;
      /* A member counts when the hub funded it on launch day before its first buy, within the coordination window (audit P3). */
      const pairs = group.members.flatMap(member => {
        const buy = ctx.buys(m => m.to === member)[0];
        if (buy === undefined) return [];
        const funding = ctx
          .solTransfers(m => m.from === hub && m.to === member && !ctx.isDust(m.raw) && m.tx.at.slice(0, 10) === ctx.createdAt.slice(0, 10) && m.tx.at <= buy.tx.at)
          .at(-1);
        if (funding === undefined) return [];
        const delay = minutesBetween(funding.tx.at, buy.tx.at);
        return delay >= 0 && delay <= ctx.threshold("coordinationWindowMinutes") ? [{ funding, buy }] : [];
      });
      const fundings = pairs.map(p => p.funding).sort((a, b) => a.tx.at.localeCompare(b.tx.at));
      const funded = [...new Set(fundings.map(m => m.to))];
      const buys = pairs.map(p => p.buy);
      if (funded.length < 2 || buys.length < 2) continue;
      const bought = buys.reduce((sum, m) => sum + BigInt(m.raw), 0n);
      const firstFunding = fundings[0];
      const lastFunding = fundings.at(-1);
      const lastBuy = [...buys].sort((a, b) => a.tx.at.localeCompare(b.tx.at)).at(-1);
      if (firstFunding === undefined || lastFunding === undefined || lastBuy === undefined) continue;
      const params = {
        funder: short(hub),
        minutes: minutesBetween(deployerFunding.tx.at, ctx.createdAt),
        count: word(funded.length),
        share: share(bought, ctx.supply),
        window: minutesBetween(firstFunding.tx.at, lastBuy.tx.at),
      };
      const deployerKey = ctx.evidence.tx([deployerFunding.tx], { kind: deployerFunding.tx.kind });
      const fundingKeys = fundings.map(m => ctx.evidence.tx([m.tx], { kind: m.tx.kind }));
      makeFinding(ctx, {
        rule: id,
        module: "holders",
        level: "fact",
        text: summary(params),
        headline_text: headline(params),
        keys: [deployerKey, ...fundingKeys],
        headline_keys: [deployerKey, fundingKeys[0] ?? deployerKey, fundingKeys.at(-1) ?? deployerKey],
        gaps: [],
        alternatives: [],
        why: why({ fraction: fraction(shareValue(bought, ctx.supply)) }),
        headline: 1,
        in_summary: true,
      });
      ctx.note(`common funder ${short(hub)}`, id, [deployerFunding.tx.signature, ...fundings.map(m => m.tx.signature)]);
    }
  }
}
