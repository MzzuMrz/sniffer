import { minutesBetween, word } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";
import { citeGroup, citeTx, runs } from "./cite.js";

export const id = "finding.group_coordination";

/**
 * A group whose members were funded by one wallet and bought within the coordination window is an
 * indication of coordination. It always carries its alternative (ADR 0008): a payout service or an
 * OTC desk funding clients who do not know each other.
 */
const text = template(
  `${id}.text`,
  (p: { group: string; window: number; fresh: string; transfers: string }) =>
    `${p.group} acted in coordination: same funder, buys within ${word(p.window)} minutes, ${p.fresh}, and ${p.transfers} between members.`,
  [
    { group: "Cluster A", window: 4, fresh: "no earlier history", transfers: "one direct transfer" },
    { group: "Cluster A", window: 3, fresh: "one of them with no earlier history", transfers: "no direct transfer" },
  ],
);
const alternative = template(
  `${id}.alternative`,
  () => "a payout service or OTC desk funding unrelated clients who all followed the same launch.",
  [{}],
);

export function run(ctx: Context): void {
  for (const group of ctx.out.groups) {
    const hub = group.hubs[0];
    if (hub === undefined) continue;
    const fundings = ctx.solTransfers(m => m.from === hub && group.members.includes(m.to) && m.tx.at.slice(0, 10) === ctx.createdAt.slice(0, 10));
    const funded = [...new Set(fundings.map(m => m.to))];
    const buys = funded.flatMap(w => ctx.buys(m => m.to === w).slice(0, 1)).sort((a, b) => a.tx.at.localeCompare(b.tx.at));
    const first = fundings[0];
    const last = buys.at(-1);
    if (first === undefined || last === undefined || funded.length < 2) continue;
    const window = minutesBetween(first.tx.at, last.tx.at);
    if (window > ctx.threshold("coordinationWindowMinutes")) continue;
    const fresh = funded.filter(w => {
      const funding = fundings.find(m => m.to === w);
      return funding !== undefined && ctx.isFreshAt(w, funding.tx.at);
    }).length;
    const transfers = ctx.tokenTransfers(m => group.members.includes(m.from) && group.members.includes(m.to));
    makeFinding(ctx, {
      rule: id,
      module: "holders",
      level: "indication",
      text: text({
        group: group.label,
        window,
        fresh: fresh === funded.length ? "no earlier history" : fresh === 0 ? "with earlier history" : `${word(fresh)} of them with no earlier history`,
        transfers: transfers.length === 0 ? "no direct transfer" : `${word(transfers.length)} direct transfer${transfers.length === 1 ? "" : "s"}`,
      }),
      /* What the text states: the fundings, the buys (one piece of evidence per run) and the transfers between members. */
      keys: [
        ...fundings.map(m => citeTx(ctx, m.tx)),
        ...runs(buys, m => m.tx.at, ctx.threshold("evidenceGroupWindowMinutes")).map(run =>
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
    ]);
  }
}
