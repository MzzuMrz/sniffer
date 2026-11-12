import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeCheck, makeGap } from "../invariants.js";

export const id = "check.offchain";

/** Allocations outside the chain cannot be checked from it: always `unverified`, with its gap. */
const gapText = template(`${id}.gap`, () => "Any team allocation outside the token's own wallets.", [{}]);

export function run(ctx: Context): void {
  const gap = makeGap(ctx, { rule: id, module: "security", kind: "unverifiable", tag: "off-chain", text: gapText({}), keys: [] });
  makeCheck(ctx, {
    check: "offchain_allocations",
    state: "unverified",
    observed: { claims: ctx.facts.offchain_claims.map(c => c.claim) },
    keys: [],
    gap: gap.id,
    source: "none",
    read_at: ctx.facts.cutoff,
  });
  ctx.note(gap.id, id, ctx.facts.offchain_claims.length === 0 ? ["no onchain source for allocations outside the token's wallets"] : ctx.facts.offchain_claims.map(c => `claim "${c.claim}" in ${c.said_in}`));
}
