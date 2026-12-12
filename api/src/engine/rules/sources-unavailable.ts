import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeGap } from "../invariants.js";

export const id = "sources.unavailable";

/**
 * A read that did not come back is a gap of the module that needed it (rule 4): a timeout, a rate
 * limit, an error or the case's spent budget leaves the module partial and says what is missing (a
 * budget stop is never an error); a source that answered
 * "nothing here" is an open gap of a complete module. The third-party score and the social module
 * word their own failures (check.third_party_score, social.history), so they are left to them.
 */
const failed = template(
  `${id}.failed`,
  (p: { what: string; outcome: string; detail: string }) =>
    `${p.what.charAt(0).toUpperCase()}${p.what.slice(1)} could not be read (${p.outcome}: ${p.detail}). The next refresh retries it.`,
  [{ what: "price, volume and liquidity", outcome: "timeout", detail: "dexscreener tokens/v1: timeout: no answer within 8000 ms" }],
);
const missing = template(
  `${id}.not_found`,
  (p: { what: string; detail: string }) => `${p.what.charAt(0).toUpperCase()}${p.what.slice(1)}: ${p.detail}.`,
  [{ what: "price, volume and liquidity", detail: "DexScreener lists no pool for this mint" }],
);
const budget = template(
  `${id}.budget`,
  (p: { what: string; detail: string }) => `${p.what.charAt(0).toUpperCase()}${p.what.slice(1)} was not read: ${p.detail}. A refresh starts with a new budget.`,
  [{ what: "funding of 4 wallets", detail: "the case's budget of 2,000 credits was spent" }],
);
const notQueried = template(
  `${id}.not_queried`,
  (p: { what: string; detail: string }) => `${p.what.charAt(0).toUpperCase()}${p.what.slice(1)} was not read: ${p.detail}.`,
  [{ what: "the holder count", detail: "Jupiter is off in this deployment until its terms allow this use" }],
);
const truncated = template(
  `${id}.truncated`,
  (p: { what: string; detail: string }) => `Not read: ${p.what}, because ${p.detail}.`,
  [{ what: "the deployer's launches before 2025-03-31", detail: "the scan of its history reached its limit of 10,000 transactions" }],
);
const OUTCOMES = { timeout: "timeout", rate_limited: "rate limited", error: "error" } as const;

const handledElsewhere = (read: { module: string; what: string }): boolean =>
  read.module === "social" || (read.module === "security" && (read.what === "third-party score" || read.what.startsWith("third-party check")));

export function run(ctx: Context): void {
  for (const read of ctx.facts.source_reads) {
    if (read.outcome === "ok" || handledElsewhere(read)) continue;
    const comparison = read.what === "the holder count" && ctx.facts.market.some(m => m.field === "holder_count")
      ? "Jupiter comparison only: " : "";
    const gap =
      read.outcome === "not_found" || read.outcome === "not_queried"
        ? makeGap(ctx, {
            rule: id,
            module: read.module,
            kind: "unverifiable",
            tag: "open",
            text: comparison + (read.outcome === "not_found" ? missing({ what: read.what, detail: read.detail }) : notQueried({ what: read.what, detail: read.detail })) + (comparison ? " The displayed holder count comes from the RPC scan." : ""),
            keys: [],
          })
        : read.outcome === "budget" || read.outcome === "truncated"
          ? makeGap(ctx, {
              rule: id,
              module: read.module,
              kind: "source_unavailable",
              tag: "partial",
              text: read.outcome === "budget" ? budget({ what: read.what, detail: read.detail }) : truncated({ what: read.what, detail: read.detail }),
              keys: [],
            })
          : makeGap(ctx, {
            rule: id,
            module: read.module,
            kind: "source_unavailable",
            tag: "partial",
            text: comparison + failed({ what: read.what, outcome: OUTCOMES[read.outcome], detail: read.detail }) + (comparison ? " The displayed holder count comes from the RPC scan." : ""),
            keys: [],
          });
    ctx.note(gap.id, id, [`${read.source}: ${read.outcome} (${read.detail})`]);
  }
}
