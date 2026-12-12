import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeCheck, makeGap } from "../invariants.js";

export const id = "check.authorities";

/**
 * Mint and freeze authority, read from the mint account. `clear` when revoked, `detected` when
 * set, `unverified` with a gap when the read failed (a failed check is never `clear`).
 */
const failed = template(
  `${id}.failed`,
  (p: { detail: string }) => `Mint and freeze authorities could not be read: the mint account read failed (${p.detail}).`,
  [{ detail: "HTTP 429 after 3 retries" }],
);

export function run(ctx: Context): void {
  const read = ctx.facts.account_reads.find(r => r.kind === "mint");
  if (read === undefined) return;
  if (read.outcome !== "ok" || read.slot === null) {
    const gap = makeGap(ctx, { rule: id, module: "security", kind: "check_failed", tag: "open", text: failed({ detail: read.detail ?? read.outcome }), keys: [] });
    for (const check of ["mint_authority", "freeze_authority"] as const) {
      makeCheck(ctx, { check, state: "unverified", observed: {}, keys: [], gap: gap.id, source: read.source, read_at: read.read_at });
    }
    return;
  }
  const key = ctx.evidence.account({ account: read.account, slot: read.slot, read_at: read.read_at, source: read.source }, { kind: "mint", observed: read.observed });
  for (const [check, field] of [
    ["mint_authority", "mint_authority"],
    ["freeze_authority", "freeze_authority"],
  ] as const) {
    const value = read.observed[field];
    if (value === undefined || (value !== null && typeof value !== "string")) {
      const gap = makeGap(ctx, { rule: id, module: "security", kind: "check_failed", tag: "partial", text: `The mint read did not establish ${field}; absence of this field does not prove revocation.`, keys: [key] });
      makeCheck(ctx, { check, state: "unverified", observed: {}, keys: [key], gap: gap.id, source: read.source, read_at: read.read_at });
      continue;
    }
    makeCheck(ctx, {
      check,
      state: value === null ? "clear" : "detected",
      observed: { [field]: value ?? null, slot: read.slot },
      keys: [key],
      source: read.source,
      read_at: read.read_at,
    });
  }
  ctx.note("authorities", id, [`mint account at slot ${read.slot}`]);
}
