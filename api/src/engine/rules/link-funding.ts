import { clock, minutesBetween, minutesInWords, share, short, shortDate, shortDateTime, sol, spanInWords } from "../../format/index.js";
import { FUNDING_CAVEAT } from "../../text/policy.js";
import { template } from "../../text/templates.js";
import type { Context, Move } from "../context.js";
import { makeLink } from "../invariants.js";
import { citeTx } from "./cite.js";
import { caseWallets, launchWindow, signaturesOf } from "./scope.js";

export const id = "link.funding";

/**
 * A direct SOL transfer from one case wallet to another is a funding link at the level `fact`: the
 * transaction proves the transfer. Its caveat always says funding does not show a common owner
 * (rule 2). Pairs that also moved the token go to link.mixed.
 */

const reasonRepeated = template(
  `${id}.reason.repeated`,
  (p: { amount: string; time: string; sameDay: boolean; day: string; toBuy: string; again: string; againDay: string }) =>
    `Funded with ${p.amount} at ${p.time} ${p.sameDay ? "on launch day" : `on ${p.day}`}, ${p.toBuy} before its first buy, and again with ${p.again} on ${p.againDay}.`,
  [{ amount: "18.00 SOL", time: "17:06", sameDay: true, day: "03-12", toBuy: "one minute", again: "12.50 SOL", againDay: "03-14" }],
);
const reasonOnce = template(
  `${id}.reason.once`,
  (p: { amount: string; time: string; bought?: string; boughtAt?: string; venue: string; fresh: boolean }) =>
    `Funded with ${p.amount} at ${p.time}${p.bought === undefined ? "" : `, bought ${p.bought} ${p.venue} at ${p.boughtAt ?? ""}`}.${
      p.fresh ? " No activity before that day." : ""
    }`,
  [
    { amount: "16.00 SOL", time: "17:07", bought: "6.9%", boughtAt: "17:08", venue: "on the bonding curve", fresh: false },
    { amount: "22.00 SOL", time: "17:09", bought: "7.4%", boughtAt: "17:10", venue: "on the bonding curve", fresh: true },
    { amount: "2.00 SOL", time: "09:00", venue: "", fresh: false },
    { amount: "37.00 SOL", time: "04-02 19:40", bought: "1.0%", boughtAt: "04-01 18:42", venue: "in the pool", fresh: false },
  ],
);
const reasonDeployer = template(
  `${id}.reason.deployer`,
  (p: { from: string; amount: string; span: string; after: boolean }) => `${p.from} sent the deployer ${p.amount} ${p.span} ${p.after ? "after" : "before"} the create.`,
  [
    { from: "8Pnb…DRmC", amount: "9.00 SOL", span: "34 minutes", after: false },
    { from: "QpRC…yCMT", amount: "3.10 SOL", span: "3 years", after: false },
    { from: "48aa…e1Hf", amount: "0.01 SOL", span: "3 days", after: true },
  ],
);
const caveat = template(
  `${id}.caveat`,
  (p: { fresh: boolean; repeatFunder: boolean }) =>
    `${FUNDING_CAVEAT}${
      p.fresh
        ? " Fresh wallets are common on launch day and are not evidence by themselves."
        : p.repeatFunder
          ? " A common funder can also be a service paying out to several clients."
          : ""
    }`,
  [
    { fresh: false, repeatFunder: false },
    { fresh: false, repeatFunder: true },
    { fresh: true, repeatFunder: true },
  ],
);

export function run(ctx: Context): void {
  const wallets = caseWallets(ctx);
  const tokenPairs = new Set(
    ctx.tokenTransfers(m => wallets.has(m.from) && wallets.has(m.to)).flatMap(m => [`${m.from}|${m.to}`, `${m.to}|${m.from}`]),
  );
  const pairs = new Map<string, Move[]>();
  for (const move of ctx.solTransfers(
    m =>
      wallets.has(m.from) &&
      wallets.has(m.to) &&
      m.from !== m.to &&
      !ctx.isService(m.from) &&
      BigInt(m.raw) >= BigInt(ctx.threshold("minFundingLamports")),
  )) {
    const key = `${move.from}|${move.to}`;
    if (tokenPairs.has(key)) continue;
    pairs.set(key, [...(pairs.get(key) ?? []), move]);
  }

  const linksPerFunder = new Map<string, number>();
  const ordered = [...pairs.values()].map(moves => launchWindow(ctx, moves)).sort((a, b) => (a[0]?.tx.at ?? "").localeCompare(b[0]?.tx.at ?? ""));
  for (const moves of ordered) {
    const first = moves[0];
    if (first === undefined) continue;
    const funder = first.from;
    const funded = first.to;
    const nth = (linksPerFunder.get(funder) ?? 0) + 1;
    linksPerFunder.set(funder, nth);
    const fresh = ctx.isFreshAt(funded, first.tx.at);
    const firstBuy = ctx.buys(m => m.to === funded && m.tx.at >= first.tx.at)[0];
    const second = moves[1];

    let reason: string;
    if (funded === ctx.deployer) {
      /* spanInWords has no sign: whether it was before or after the create is said apart (audit P9). */
      reason = reasonDeployer({ from: short(funder), amount: sol(first.raw), span: spanInWords(first.tx.at, ctx.createdAt), after: first.tx.at > ctx.createdAt });
    } else if (second !== undefined && firstBuy !== undefined) {
      reason = reasonRepeated({
        amount: sol(first.raw),
        time: clock(first.tx.at),
        sameDay: first.tx.at.slice(0, 10) === ctx.createdAt.slice(0, 10),
        day: shortDate(first.tx.at),
        toBuy: minutesInWords(minutesBetween(first.tx.at, firstBuy.tx.at)),
        again: sol(second.raw),
        againDay: shortDate(second.tx.at),
      });
    } else {
      /* Times alone when both moves are on launch day (GRAIN); day and time otherwise, for both. */
      const onLaunchDay = [first.tx.at, ...(firstBuy === undefined ? [] : [firstBuy.tx.at])].every(at => at.slice(0, 10) === ctx.createdAt.slice(0, 10));
      const when = (at: string) => (onLaunchDay ? clock(at) : shortDateTime(at));
      reason = reasonOnce({
        amount: sol(first.raw),
        time: when(first.tx.at),
        ...(firstBuy === undefined ? {} : { bought: share(firstBuy.raw, ctx.supply), boughtAt: when(firstBuy.tx.at) }),
        venue: firstBuy !== undefined && firstBuy.from === ctx.facts.token.bonding_curve ? "on the bonding curve" : "in the pool",
        fresh,
      });
    }

    const keys = moves.map(m => citeTx(ctx, m.tx));
    makeLink(ctx, {
      rule: id,
      from: funder,
      to: funded,
      type: "funding",
      level: "fact",
      reason,
      caveat: caveat({ fresh, repeatFunder: nth > 1 }),
      title_from: funder,
      keys,
      gaps: [],
      at: first.tx.at,
    });
    ctx.note(`link ${short(funder)}->${short(funded)}`, id, signaturesOf(moves), ["minFundingLamports", "freshWalletHours"]);
  }
}
