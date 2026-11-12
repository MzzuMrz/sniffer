import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";

export const id = "finding.authorities";

/**
 * What the authorities can still change, as a fact, when both the mint and the metadata accounts
 * were read. If either read failed, there is no finding: the security check says what is unknown.
 */
const text = template(
  `${id}.text`,
  (p: { mint: boolean; freeze: boolean; mutable: boolean }) =>
    `${p.mint && p.freeze ? "Mint and freeze authorities are revoked." : `${p.mint ? "The mint authority is revoked" : "A mint authority is set"}; ${p.freeze ? "the freeze authority is revoked" : "a freeze authority is set"}.`} ${p.mutable ? "Metadata can still be changed." : "Metadata is immutable."}`,
  [
    { mint: true, freeze: true, mutable: false },
    { mint: false, freeze: true, mutable: true },
  ],
);

export function run(ctx: Context): void {
  const mint = ctx.facts.account_reads.find(r => r.kind === "mint" && r.outcome === "ok" && r.slot !== null);
  const metadata = ctx.facts.account_reads.find(r => r.kind === "metadata" && r.outcome === "ok" && r.slot !== null);
  if (mint === undefined || metadata === undefined || mint.slot === null || metadata.slot === null) return;
  const keys = [
    ctx.evidence.account({ account: mint.account, slot: mint.slot, read_at: mint.read_at, source: mint.source }, { kind: "mint", observed: mint.observed }),
    ctx.evidence.account(
      { account: metadata.account, slot: metadata.slot, read_at: metadata.read_at, source: metadata.source },
      { kind: "metadata", observed: metadata.observed },
    ),
  ];
  makeFinding(ctx, {
    rule: id,
    module: "security",
    level: "fact",
    text: text({
      mint: mint.observed.mint_authority === null,
      freeze: mint.observed.freeze_authority === null,
      mutable: metadata.observed.is_mutable === true,
    }),
    keys,
    gaps: [],
    alternatives: [],
    headline: 2,
    in_summary: false,
  });
  ctx.note("authorities", id, [`mint account at slot ${mint.slot}`, `metadata account at slot ${metadata.slot}`]);
}
