import { capitalized, clock, minutesBetween, minutesInWords, short, word } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";
import { citeGroup, citeTx, runs } from "./cite.js";

export const id = "finding.group_coordination";

/**
 * What the members of a group did around their common funder, as observed: how many received SOL
 * from it and when, and how soon each bought after its own funding. An indication, always with its
 * alternative (ADR 0008): a payout service or an OTC desk funding clients who do not know each other.
 *
 * Hardening (audit P3): a wallet counts only if its funding came before its first buy and within
 * the coordination window; funding after the buys says nothing about them, and no window is ever
 * negative. The text describes what happened; it never says the wallets "acted in coordination".
 */
const text = template(
  `${id}.text`,
  (p: { group: string; count: string; hub: string; from: string; to: string; within: string; fresh: string; transfers: string }) =>
    `In ${p.group}, ${p.count} wallets received SOL from ${p.hub} between ${p.from} and ${p.to}, and each bought within ${p.within} of its funding. ${p.fresh} ${p.transfers}`,
  [
    { group: "Cluster A", count: "three", hub: "5Lf1…a9F3", from: "17:06", to: "17:09", within: "one minute", fresh: "One of them had no earlier activity.", transfers: "One direct token transfer joins two of them." },
    { group: "Cluster B", count: "two", hub: "Rt5k…2mNa", from: "17:06", to: "17:07", within: "two minutes", fresh: "Both had earlier activity.", transfers: "No token moved between them." },
  ],
);
const alternative = template(
  `${id}.alternative`,
  () => "a payout service or OTC desk funding unrelated clients who all followed the same launch.",
  [{}],
);

const freshText = (fresh: number, total: number): string =>
  fresh === 0 ? (total === 2 ? "Both had earlier activity." : "All had earlier activity.") : fresh === total ? (total === 2 ? "Neither had earlier activity." : "None had earlier activity.") : `${capitalized(word(fresh))} of them had no earlier activity.`;

export function run(ctx: Context): void {
  const window = ctx.threshold("coordinationWindowMinutes");
  for (const group of ctx.out.groups) {
    const hub = group.hubs[0];
    if (hub === undefined) continue;
    /* Each member's first buy, and the hub's last funding of it at or before that buy, on launch day. */
    const pairs = group.members.flatMap(member => {
      const buy = ctx.buys(m => m.to === member)[0];
      if (buy === undefined) return [];
      const funding = ctx
        .solTransfers(m => m.from === hub && m.to === member && !ctx.isDust(m.raw) && m.tx.at.slice(0, 10) === ctx.createdAt.slice(0, 10) && m.tx.at <= buy.tx.at)
        .at(-1);
      if (funding === undefined) return [];
      const delay = minutesBetween(funding.tx.at, buy.tx.at);
      return delay >= 0 && delay <= window ? [{ member, funding, buy, delay }] : [];
    });
    if (pairs.length < 2) continue;
    const fundings = pairs.map(p => p.funding).sort((a, b) => a.tx.at.localeCompare(b.tx.at));
    const buys = pairs.map(p => p.buy).sort((a, b) => a.tx.at.localeCompare(b.tx.at));
    const fresh = pairs.filter(p => ctx.isFreshAt(p.member, p.funding.tx.at)).length;
    /* Transfers between members that the group stands on (dust and unused transfers are not group links). */
    const transferLinks = (ctx.groupLinks.get(group.id) ?? []).filter(l => l.type === "token_transfer" && group.members.includes(l.from) && group.members.includes(l.to));
    const transfers = ctx.tokenTransfers(m => transferLinks.some(l => l.from === m.from && l.to === m.to));
    const within = Math.max(1, ...pairs.map(p => p.delay));
    makeFinding(ctx, {
      rule: id,
      module: "holders",
      level: "indication",
      text: text({
        group: group.label,
        count: word(pairs.length),
        hub: short(hub),
        from: clock(fundings[0]?.tx.at ?? ""),
        to: clock(fundings.at(-1)?.tx.at ?? ""),
        within: minutesInWords(within),
        fresh: freshText(fresh, pairs.length),
        transfers:
          transferLinks.length === 0
            ? "No token moved between them."
            : `${capitalized(word(transferLinks.length))} direct token transfer${transferLinks.length === 1 ? " joins two" : "s join"} of them.`,
      }),
      /* What the text states: the fundings, the buys (one piece of evidence per run) and the transfers between members. */
      keys: [
        ...fundings.map(m => citeTx(ctx, m.tx)),
        ...runs(buys, m => m.tx.at, ctx.threshold("evidenceGroupWindowMinutes")).flatMap(run =>
          citeGroup(ctx, run.map(m => m.tx), { kind: "buys", wallets: run.map(m => m.to) }),
        ),
        ...transfers.map(m => citeTx(ctx, m.tx)),
      ],
      gaps: [],
      alternatives: [alternative({})],
      in_summary: true,
    });
    ctx.note(group.label, id, [...fundings, ...buys, ...transfers].map(m => m.tx.signature), [
      "coordinationWindowMinutes",
      "freshWalletHours",
      "evidenceGroupWindowMinutes",
      "minFundingLamports",
    ]);
  }
}
