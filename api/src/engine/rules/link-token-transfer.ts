import { screenDate, share, short, shortDate, word } from "../../format/index.js";
import type { Group } from "../../domain/analysis.js";
import { template } from "../../text/templates.js";
import type { Context, Move } from "../context.js";
import { makeLink } from "../invariants.js";
import { citeTx } from "./cite.js";
import { caseWallets, signaturesOf } from "./scope.js";

export const id = "link.token_transfer";

/**
 * A direct transfer of the case token between two case wallets, without a swap. That the transfer
 * happened is a fact (its transaction); that the two wallets are related is an inference, and the
 * receiver cannot refuse a transfer. So the link is an `indication` at most (ADR 0008, hardening):
 *
 * - under `minTokenTransferBps` of supply it is `weak` and joins no group (dust costs nothing);
 * - if the receiver had its own history and never used the tokens (did not move them, sent no value
 *   back), it is shown but joins no group: a transfer it may not have asked for;
 * - otherwise (GRAIN's w2 -> w4: 1.2% to a new wallet) it joins its group.
 *
 * A wallet that received supply and no longer holds it stays on the map: it explains where supply
 * went. Pairs that also moved SOL go to link.mixed.
 */

const reasonSent = template(
  `${id}.reason.sent`,
  (p: { share: string; day: string; fresh: boolean }) =>
    `Sent ${p.share} of supply directly, without a swap, on ${p.day}.${p.fresh ? " The receiving wallet is new." : ""}`,
  [
    { share: "1.2%", day: "2026-10-18", fresh: true },
    { share: "0.5%", day: "2026-04-02", fresh: false },
  ],
);
const reasonEmptied = template(
  `${id}.reason.emptied`,
  (p: { share: string; received: string; left: string; how: "sold" | "moved" }) =>
    `Received ${p.share} on ${p.received}, ${p.how} all of it on ${p.left}. Holds nothing today.`,
  [{ share: "2.1%", received: "03-13", left: "03-15", how: "sold" }],
);
const caveatGrouped = template(
  `${id}.caveat.grouped`,
  (p: { members: string; total: string }) =>
    `The receiving wallet was new and the transfer moved real supply, so the group counts ${p.members} wallets. It still totals ${p.total}. A transfer shows that supply moved, not why.`,
  [{ members: "four", total: "18.4%" }],
);
const caveatDust = template(
  `${id}.caveat.dust`,
  (p: { min: string }) =>
    `Under ${p.min} of supply: a transfer this small costs the sender almost nothing and the receiver cannot refuse it. Shown as a weak link and not counted in any group.`,
  [{ min: "0.1%" }],
);
const caveatUnused = template(
  `${id}.caveat.unused`,
  () =>
    "The receiving wallet had its own history and has not moved these tokens or sent anything back: it may not have asked for them. Not counted in any group.",
  [{}],
);
const caveatEmptied = template(
  `${id}.caveat.emptied`,
  (p: { fromGroup: boolean }) =>
    `Wallets that no longer hold the token stay on the map: they explain where part of the ${p.fromGroup ? "cluster's " : ""}supply went.`,
  [{ fromGroup: true }, { fromGroup: false }],
);
const caveatPlain = template(
  `${id}.caveat.plain`,
  () => "A direct token transfer shows that supply moved between the two wallets. It does not say why, or that the receiver asked for it.",
  [{}],
);

export function run(ctx: Context): void {
  const wallets = caseWallets(ctx);
  const solPairs = new Set(
    ctx.solTransfers(m => wallets.has(m.from) && wallets.has(m.to) && !ctx.isService(m.from)).flatMap(m => [`${m.from}|${m.to}`, `${m.to}|${m.from}`]),
  );
  const pairs = new Map<string, Move[]>();
  for (const move of ctx.tokenTransfers(m => wallets.has(m.from) && wallets.has(m.to) && m.from !== m.to)) {
    const key = `${move.from}|${move.to}`;
    if (solPairs.has(key)) continue;
    pairs.set(key, [...(pairs.get(key) ?? []), move]);
  }

  for (const moves of pairs.values()) {
    const first = moves[0];
    if (first === undefined) continue;
    const { from, to } = first;
    const total = moves.reduce((sum, m) => sum + BigInt(m.raw), 0n);
    const emptied = ctx.holding(to) === 0n;
    /* Under the minimum share of supply: dust (weak, no group). */
    const minRaw = (ctx.supply * BigInt(ctx.threshold("minTokenTransferBps"))) / 10_000n;
    const dust = total < minRaw;
    /* Used: the receiver moved the token afterwards, or sent value back to the sender. */
    const used =
      ctx.moves(m => m.from === to && m.asset === ctx.mint && m.tx.at > first.tx.at && !moves.some(x => x.tx === m.tx)).length > 0 ||
      ctx.moves(m => m.from === to && m.to === from && m.tx.at > first.tx.at).length > 0;
    const fresh = ctx.isFreshAt(to, first.tx.at);
    const custody = ctx.labelsOf(to).some(l => ["program", "vesting", "lock", "multisig"].includes(l.category));
    const joinsGroups = !custody && !dust && (fresh || used);
    let reason: string;
    if (emptied) {
      const sale = ctx.sells(m => m.from === to && m.tx.at >= first.tx.at)[0];
      const out = sale ?? ctx.moves(m => m.from === to && m.asset === ctx.mint && m.tx.at >= first.tx.at && m.tx !== first.tx)[0];
      reason = reasonEmptied({
        share: share(total, ctx.supply),
        received: shortDate(first.tx.at),
        left: out === undefined ? "an unknown date" : shortDate(out.tx.at),
        how: sale === undefined ? "moved" : "sold",
      });
    } else {
      reason = reasonSent({ share: share(total, ctx.supply), day: screenDate(first.tx.at), fresh });
    }
    makeLink(ctx, {
      rule: id,
      from,
      to,
      type: "token_transfer",
      level: dust ? "weak" : "indication",
      reason,
      caveat: "",
      joinsGroups,
      caveatWithGroups: (groups: readonly Group[]) => {
        const decoded = ctx.facts.wallets.find(w => w.address === to)?.custody;
        if (decoded && decoded.category !== "unknown") return `This transfer proves an allocation to a ${decoded.category} account. Decoded conditions are listed under custody, read ${decoded.read_at}. The beneficiary's identity is not established, and this account does not join an ownership group.`;
        if (custody) return "This transfer proves the allocation to a program account. Its controller and withdrawal conditions must be verified separately; it does not join an ownership group.";
        if (dust) return caveatDust({ min: `${ctx.threshold("minTokenTransferBps") / 100}%` });
        /* "the cluster's supply" only when the sender is in a group (GRAIN's Hq7m); otherwise just "supply". */
        if (emptied) return caveatEmptied({ fromGroup: groups.some(g => g.members.includes(from)) });
        if (!joinsGroups) return caveatUnused({});
        const group = groups.find(g => g.members.includes(from) && g.members.includes(to));
        if (group === undefined) return caveatPlain({});
        return caveatGrouped({ members: word(group.members.length), total: share(group.raw, ctx.supply) });
      },
      title_from: from,
      keys: moves.map(m => citeTx(ctx, m.tx)),
      gaps: [],
      at: first.tx.at,
    });
    ctx.note(`link ${short(from)}->${short(to)}`, id, signaturesOf(moves), ["freshWalletHours", "minTokenTransferBps"]);
  }
}
