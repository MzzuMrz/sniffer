import { short } from "../../format/index.js";
import type { ThirdPartyCheck } from "../../domain/facts.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";

export const id = "finding.third_party_discrepancy";

/**
 * Where a third party's check says something the chain read contradicts (an authority, the
 * metadata, a transfer fee, the supply), the chain read stands as the fact and this finding says
 * both, with the read it rests on (rule 7: the third party is cited, never taken as ours). It is a
 * fact: both reads happened. Why they differ is not concluded; the text names the usual reasons.
 */
const text = template(
  `${id}.text`,
  (p: { provider: string; says: string; chain: string; account: string; slot: string }) =>
    `${p.provider} reports ${p.says}; the ${p.account} read at slot ${p.slot} shows ${p.chain}. This case uses the chain read.`,
  [
    { provider: "GoPlus", says: "that an account can still mint new supply", chain: "no mint authority", account: "mint account", slot: "331,204,118" },
    { provider: "GoPlus", says: "a supply of 937,805,059.97", chain: "a supply of 1,000,000,000", account: "mint account", slot: "331,204,118" },
  ],
);
const why = template(
  `${id}.why`,
  () => "A third party can read an earlier state, cache its answer or read another account; the chain read is what this case relies on.",
  [{}],
);

type Says = ThirdPartyCheck["says"];

const PHRASES = {
  mint_authority: {
    present: "that an account can still mint new supply",
    absent: "that no account can mint new supply",
    chainPresent: (a: string) => `a mint authority (${a})`,
    chainAbsent: "no mint authority",
  },
  freeze_authority: {
    present: "that an account can still freeze balances",
    absent: "that no account can freeze balances",
    chainPresent: (a: string) => `a freeze authority (${a})`,
    chainAbsent: "no freeze authority",
  },
} as const;

const whole = (raw: string, decimals: number): number => Number(BigInt(raw)) / 10 ** decimals;
const number = (value: number): string => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

export function run(ctx: Context): void {
  const mintRead = ctx.facts.account_reads.find(r => r.kind === "mint" && r.outcome === "ok");
  const metadataRead = ctx.facts.account_reads.find(r => r.kind === "metadata" && r.outcome === "ok");
  for (const check of ctx.facts.third_party_checks ?? []) {
    const differences: { says: string; chain: string; read: NonNullable<typeof mintRead> }[] = [];
    if (mintRead !== undefined) {
      for (const field of ["mint_authority", "freeze_authority"] as const) {
        const theirs: Says[typeof field] = check.says[field];
        const authority = mintRead.observed[field];
        if (theirs === undefined || authority === undefined) continue;
        const ours = authority === null ? "absent" : "present";
        if (theirs === ours) continue;
        const phrases = PHRASES[field];
        differences.push({ says: phrases[theirs], chain: authority === null ? phrases.chainAbsent : phrases.chainPresent(short(authority)), read: mintRead });
      }
      const extensions = mintRead.observed.extensions;
      if (check.says.transfer_fee !== undefined && extensions !== undefined) {
        const ours = extensions.includes("transferFeeConfig");
        if (check.says.transfer_fee !== ours) {
          differences.push({
            says: check.says.transfer_fee ? "a transfer fee" : "no transfer fee",
            chain: ours ? "a transfer-fee extension" : "no transfer-fee extension",
            read: mintRead,
          });
        }
      }
      if (check.says.supply !== undefined) {
        const theirs = Number(check.says.supply);
        const ours = whole(ctx.facts.token.supply_raw, ctx.facts.token.decimals);
        /* Rounding of a decimal string is not a difference: more than a hundredth of a percent is. */
        if (Number.isFinite(theirs) && Math.abs(theirs - ours) > ours * 0.0001) {
          differences.push({ says: `a supply of ${number(theirs)}`, chain: `a supply of ${number(ours)}`, read: mintRead });
        }
      }
    }
    if (metadataRead !== undefined && check.says.metadata_mutable !== undefined && metadataRead.observed.is_mutable !== undefined) {
      if (check.says.metadata_mutable !== metadataRead.observed.is_mutable) {
        differences.push({
          says: check.says.metadata_mutable ? "that the metadata can still be changed" : "that the metadata can no longer be changed",
          chain: metadataRead.observed.is_mutable ? "metadata that an update authority can still change" : "metadata that can no longer be changed",
          read: metadataRead,
        });
      }
    }
    for (const difference of differences) {
      const read = difference.read;
      const key = ctx.evidence.account(
        { account: read.account, slot: read.slot ?? 0, read_at: read.read_at, source: read.source },
        { kind: read.kind, observed: read.observed },
      );
      makeFinding(ctx, {
        rule: id,
        module: "security",
        level: "fact",
        text: text({
          provider: check.provider,
          says: difference.says,
          chain: difference.chain,
          account: read.kind === "mint" ? "mint account" : "metadata account",
          slot: (read.slot ?? 0).toLocaleString("en-US"),
        }),
        keys: [key],
        gaps: [],
        alternatives: [],
        why: why({}),
        in_summary: true,
      });
      ctx.note("third-party discrepancy", id, [`${check.provider} (${check.source}, read ${check.read_at}): ${difference.says}`, `${read.account} at slot ${String(read.slot)}: ${difference.chain}`]);
    }
  }
}
