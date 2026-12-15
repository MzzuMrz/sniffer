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
  if (!ctx.closedWorld) {
    const slots = new Map<number, typeof ctx.txs>();
    for (const tx of ctx.txs) slots.set(tx.slot, [...(slots.get(tx.slot) ?? []), tx]);
    for (const [slot, txs] of slots) if (txs.length > 1 && txs.some(tx => tx.transaction_index === undefined)) {
      for (const module of ["funding", "deployer"] as const) makeGap(ctx, {
        rule: id, module, kind: "unverifiable", tag: "open", keys: [],
        text: `Slot ${slot} contains ${txs.length} recorded transactions without a complete set of transaction indices. Their order within the slot is unverified; balance continuity and token provenance cannot be established from timestamp ordering alone.`,
      });
    }
  }
  for (const module of ["deployer", "funding", "holders"] as const) {
    for (const tx of ctx.txs) for (const text of (tx.parsing_gaps ?? []).filter(t => module === "funding" || !t.startsWith("Native balances"))) makeGap(ctx, {
      rule: id, module, kind: "check_failed", tag: "partial", keys: [], text: `Transaction ${tx.signature}: ${text}`,
    });
    for (const read of ctx.facts.history_reads ?? []) for (const text of read.gaps ?? []) makeGap(ctx, {
      rule: id, module, kind: "check_failed", tag: "partial", keys: [], text: `History of ${read.wallet}: ${text}`,
    });
    for (const read of ctx.facts.history_reads ?? []) for (const excluded of read.excluded_transactions ?? []) makeGap(ctx, {
      rule: id, module, kind: module === "holders" || Date.parse(excluded.at) < Date.parse(ctx.createdAt) ? "unverifiable" : "check_failed", tag: "open", keys: [],
      text: `History of ${read.wallet}: transaction ${excluded.signature} at ${excluded.at} was not decoded. ${excluded.detail} History coverage does not cross this instant.`,
    });
  }
  for (const read of ctx.facts.history_reads ?? []) if (read.fee_coverage_gap !== undefined) makeGap(ctx, {
    rule: id, module: "funding", kind: "check_failed", tag: "partial", keys: [], text: `History of ${read.wallet}: ${read.fee_coverage_gap}`,
  });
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
