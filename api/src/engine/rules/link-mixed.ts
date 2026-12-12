import { screenDate, share, short, sol } from "../../format/index.js";
import type { Group } from "../../domain/analysis.js";
import { template } from "../../text/templates.js";
import type { Context, Move } from "../context.js";
import { makeLink } from "../invariants.js";
import { citeTx } from "./cite.js";
import { caseWallets, launchWindow, nameOf, signaturesOf } from "./scope.js";

export const id = "link.mixed";

/**
 * SOL one way and the token (either way) between the same two case wallets: one link, `fact`.
 * Its direction is the token's; its title names the SOL sender first.
 */

const reason = template(
  `${id}.reason`,
  (p: {
    solFrom: string;
    solTo: string;
    amount: string;
    /** "before launch" (GRAIN) or the day of the first SOL transfer when it came after the create. */
    when: string;
    tokenFrom: string;
    tokenTo: string;
    share: string;
    back: boolean;
    /** Whether the token moved after the SOL ("later") or not ("also"). */
    tokenLater: boolean;
  }) =>
    `${p.solFrom} sent ${p.solTo} ${p.amount} ${p.when}; ${p.tokenFrom} ${p.tokenLater ? "later" : "also"} sent ${p.share} of supply ${p.back ? "back " : ""}to ${p.tokenTo}.`,
  [
    { solFrom: "The funder", solTo: "the deployer", amount: "24.00 SOL", when: "before launch", tokenFrom: "the deployer", tokenTo: "the funder", share: "1.1%", back: true, tokenLater: true },
    { solFrom: "3boQ…iyYw", solTo: "D5yy…Sk3M", amount: "1.00 SOL", when: "on 2025-06-11", tokenFrom: "3boQ…iyYw", tokenTo: "D5yy…Sk3M", share: "4.5%", back: false, tokenLater: false },
  ],
);
const caveat = template(
  `${id}.caveat`,
  (p: { group?: string; opposite?: boolean }) =>
    `${p.opposite === false ? "SOL and tokens moved in the same direction; this does not establish a funding return." : "Value moved in both directions."}${p.group === undefined ? "" : ` This is the strongest link between the deployer and ${p.group} in the case.`}`,
  [{ group: "cluster A" }, {}],
);

export function run(ctx: Context): void {
  const wallets = caseWallets(ctx);
  const sol = ctx.solTransfers(m => wallets.has(m.from) && wallets.has(m.to) && m.from !== m.to && !ctx.isService(m.from));
  const tokens = ctx.tokenTransfers(m => wallets.has(m.from) && wallets.has(m.to) && m.from !== m.to);
  const pairKey = (a: string, b: string) => [a, b].sort().join("|");
  const pairs = new Map<string, { sol: Move[]; token: Move[] }>();
  for (const move of sol) {
    const entry = pairs.get(pairKey(move.from, move.to)) ?? { sol: [], token: [] };
    entry.sol.push(move);
    pairs.set(pairKey(move.from, move.to), entry);
  }
  for (const move of tokens) {
    const entry = pairs.get(pairKey(move.from, move.to));
    if (entry !== undefined) entry.token.push(move);
  }

  for (const entry of pairs.values()) {
    const solMoves = launchWindow(ctx, entry.sol);
    const firstSol = solMoves[0];
    const firstToken = entry.token[0];
    if (firstSol === undefined || firstToken === undefined) continue;
    const tokenMoves = entry.token.filter(m => m.from === firstToken.from && m.to === firstToken.to);
    const directedSol = solMoves.filter(m => m.from === firstSol.from && m.to === firstSol.to);
    const opposite = firstToken.from === firstSol.to && firstToken.to === firstSol.from;
    const tokenRaw = tokenMoves.reduce((sum, m) => sum + BigInt(m.raw), 0n);
    makeLink(ctx, {
      rule: id,
      from: firstToken.from,
      to: firstToken.to,
      type: "mixed",
      level: "fact",
      reason: reason({
        solFrom: nameOf(ctx, firstSol.from, { capital: true }),
        solTo: nameOf(ctx, firstSol.to),
        amount: ctx.isService(firstSol.from) ? "" : solTotal(directedSol),
        /* Read live (2025): a transfer two months after the create was worded "before launch". */
        when: firstSol.tx.at <= ctx.createdAt ? "before launch" : `on ${screenDate(firstSol.tx.at)}`,
        tokenLater: firstToken.tx.at > firstSol.tx.at,
        tokenFrom: nameOf(ctx, firstToken.from),
        tokenTo: nameOf(ctx, firstToken.to),
        share: share(tokenRaw, ctx.supply),
        back: firstToken.from === firstSol.to,
      }),
      caveat: "",
      caveatWithGroups: (groups: readonly Group[]) => {
        const other = firstToken.from === ctx.deployer ? firstToken.to : firstToken.to === ctx.deployer ? firstToken.from : undefined;
        const group = other === undefined ? undefined : groups.find(g => g.hubs.includes(other) || g.members.includes(other));
        return caveat({ opposite, ...(group === undefined ? {} : { group: group.label.replace(/^Cluster/, "cluster") }) });
      },
      joinsGroups: opposite && !ctx.labelsOf(firstToken.to).some(l => l.category === "program" || l.category === "vesting" || l.category === "multisig"),
      title_from: firstSol.from,
      keys: [...solMoves, ...entry.token].sort((a, b) => a.tx.at.localeCompare(b.tx.at)).map(m => citeTx(ctx, m.tx)),
      gaps: [],
      at: firstSol.tx.at,
    });
    ctx.note(`link ${short(firstToken.from)}->${short(firstToken.to)}`, id, signaturesOf([...solMoves, ...entry.token]));
  }
}

const solTotal = (moves: readonly Move[]): string => sol(moves.reduce((sum, m) => sum + BigInt(m.raw), 0n));
