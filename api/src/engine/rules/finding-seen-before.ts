import { count, list, short } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { PriorObservation } from "../../domain/facts.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";

export const id = "finding.seen_before";

/*
 * Cross-case memory (ADR 0032): an address of this case that an earlier Threadline case saw as the
 * creator, the creator's funder, or a member or funder of a group of linked wallets. A fact: the earlier
 * transaction shows that role, and it is cited. It says what the address did, never who is behind it,
 * and it counts only the tokens Threadline analyzed, which its "why" says.
 */

const ROLE_HERE: Record<"creator" | "creator_funder" | "group_member" | "group_funder", string> = {
  creator: "the creator of this token",
  creator_funder: "a wallet that funded this token's creator",
  group_member: "a member of a group of linked wallets here",
  group_funder: "the wallet that funded a group of linked wallets here",
};
const ROLE_THERE: Record<PriorObservation["role"], string> = {
  creator: "the creator",
  creator_funder: "the creator's funder",
  group_member: "a member of a group of linked wallets",
  group_funder: "the funder of a group of linked wallets",
};

const text = template(
  `${id}.text`,
  (p: { address: string; here: string; n: string; plural: boolean; roles: string }) =>
    `${p.address}, ${p.here}, appears in ${p.n} earlier Threadline case${p.plural ? "s" : ""}: ${p.roles}.`,
  [
    { address: "5Lf1…a9F3", here: "a wallet that funded this token's creator", n: "2", plural: true, roles: "the creator's funder of $MOSS and the funder of a group of linked wallets of $TALLOW" },
    { address: "D3a9…7e2c", here: "the creator of this token", n: "1", plural: false, roles: "the creator of $MOSS" },
  ],
);
const roleOf = template(`${id}.role`, (p: { role: string; symbol: string }) => `${p.role} of ${p.symbol}`, [{ role: "the creator", symbol: "$MOSS" }]);
const why = template(
  `${id}.why`,
  () => "Counted over the tokens Threadline has analyzed, not over all of pump.fun: an address can have done more elsewhere.",
  [{}],
);

/** At most this many earlier cases are cited per address. */
const MAX_CITED = 4;

export function run(ctx: Context): void {
  const prior = ctx.facts.prior_observations;
  if (prior === undefined || prior.length === 0) return;
  const here = new Map<string, keyof typeof ROLE_HERE>();
  here.set(ctx.facts.token.creator, "creator");
  for (const link of ctx.out.links) {
    if (link.to === ctx.facts.token.creator && (link.type === "funding" || link.type === "mixed") && !here.has(link.from)) here.set(link.from, "creator_funder");
  }
  for (const tx of ctx.txs) {
    if (tx.at > ctx.facts.token.created_at) continue;
    for (const m of tx.moves) {
      if (m.asset === "SOL" && m.to === ctx.facts.token.creator && BigInt(m.raw) >= BigInt(ctx.threshold("minFundingLamports")) && !here.has(m.from)) here.set(m.from, "creator_funder");
    }
  }
  for (const group of ctx.out.groups) {
    for (const hub of group.hubs) if (!here.has(hub)) here.set(hub, "group_funder");
    for (const member of group.members) if (!here.has(member)) here.set(member, "group_member");
  }
  for (const [address, role] of here) {
    if (ctx.isService(address)) continue;
    const seen = prior.filter(o => o.address === address && o.mint !== ctx.facts.token.mint);
    const cases = [...new Map(seen.map(o => [o.case_id, o])).values()].slice(0, MAX_CITED);
    if (cases.length === 0) continue;
    const symbolOf = (o: PriorObservation) => `$${o.symbol.replace(/^\$/, "")}`;
    const keys = cases.map(o => ctx.evidence.tx([{ signature: o.signature, at: o.at, source: o.source, read_at: o.read_at }], { kind: "prior_case", role: o.role, symbol: symbolOf(o) }));
    makeFinding(ctx, {
      rule: id,
      module: role === "creator" || role === "creator_funder" ? "deployer" : "holders",
      level: "fact",
      text: text({
        address: short(address),
        here: ROLE_HERE[role],
        n: count(cases.length),
        plural: cases.length !== 1,
        roles: list(cases.map(o => roleOf({ role: ROLE_THERE[o.role], symbol: symbolOf(o) }))),
      }),
      keys,
      gaps: [],
      alternatives: [],
      why: why({}),
      in_summary: true,
    });
    ctx.note(`${short(address)} seen before`, id, cases.map(o => o.signature));
  }
}
