import type { SourceRead, ThirdPartyCheck } from "../domain/facts.js";
import { GoPlusClient, type GoPlusToken } from "../providers/goplus.js";
import { failedRead, SOURCE, type ReadContext } from "./read-context.js";

/**
 * Third-party checks of the token (ADR 0020). Only GoPlus is integrated: it has a public API and
 * publishes no terms that forbid showing it (none at all, checked 2026-11-13). Each check keeps
 * its provider, what it reports and ignores, its page and its read time; it is never combined.
 * What it says about authorities, metadata, transfer fees and supply is kept to compare with the
 * chain reads.
 */

export const GOPLUS = {
  provider: "GoPlus",
  provider_id: "goplus",
  measures: ["which token functions an authority can still use (mint, freeze, close, metadata, transfer fee and hook)", "the top holders", "the supply"],
  ignores: ["wallet relationships", "deployer history", "social accounts"],
} as const;

const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/** A GoPlus flag: "1" = the function is available, "0" = it is not; anything else says nothing. */
const flag = (value: { status: string } | undefined): boolean | undefined =>
  value?.status === "1" ? true : value?.status === "0" ? false : undefined;

export function goplusSays(token: GoPlusToken): ThirdPartyCheck["says"] {
  const mint = flag(token.mintable);
  const freeze = flag(token.freezable);
  const metadata = flag(token.metadata_mutable);
  const fee = token.transfer_fee;
  const hasFee = fee === undefined ? undefined : typeof fee === "object" && fee !== null && Object.keys(fee).length > 0;
  return {
    ...(mint === undefined ? {} : { mint_authority: mint ? "present" : "absent" }),
    ...(freeze === undefined ? {} : { freeze_authority: freeze ? "present" : "absent" }),
    ...(metadata === undefined ? {} : { metadata_mutable: metadata }),
    ...(hasFee === undefined ? {} : { transfer_fee: hasFee }),
    ...(token.total_supply === undefined || token.total_supply === "" ? {} : { supply: token.total_supply }),
  };
}

export async function readThirdParty(r: ReadContext, mint: string): Promise<{ checks: ThirdPartyCheck[]; sourceReads: SourceRead[] }> {
  const what = `third-party check (${GOPLUS.provider})`;
  if (r.goplus === undefined) {
    const detail = "it is off in this deployment until its terms allow this use";
    return { checks: [], sourceReads: [{ module: "security", what, outcome: "not_queried", detail, source: SOURCE.goplus, read_at: iso(new Date()) }] };
  }
  try {
    const answer = await r.goplus.tokenSecurity(mint, r.ctx, r.signal);
    const readAt = iso(answer.raw.fetchedAt);
    const token = answer.data.code === 1 ? answer.data.result?.[mint] : undefined;
    if (token === undefined) {
      return {
        checks: [],
        sourceReads: [{ module: "security", what, outcome: "not_found", detail: `GoPlus has no check of this mint (code ${answer.data.code}: ${answer.data.message})`, source: SOURCE.goplus, read_at: readAt }],
      };
    }
    return {
      checks: [{ ...GOPLUS, measures: [...GOPLUS.measures], ignores: [...GOPLUS.ignores], url: GoPlusClient.pageOf(mint), says: goplusSays(token), source: SOURCE.goplus, read_at: readAt }],
      sourceReads: [],
    };
  } catch (error) {
    return { checks: [], sourceReads: [failedRead(r, "security", what, error)] };
  }
}
