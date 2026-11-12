import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeCheck, makeGap } from "../invariants.js";

export const id = "check.metadata";

/** Whether the metadata can still change, read from the metadata account; a failed read is a gap. */
const failed = template(
  `${id}.failed`,
  (p: { detail: string }) => `Metadata mutability could not be read: the metadata account read failed with ${p.detail}.`,
  [{ detail: "HTTP 429 after 3 retries" }],
);

export function run(ctx: Context): void {
  const read = ctx.facts.account_reads.find(r => r.kind === "metadata");
  if (read === undefined) return;
  if (read.outcome !== "ok" || read.slot === null) {
    const gap = makeGap(ctx, { rule: id, module: "security", kind: "check_failed", tag: "open", text: failed({ detail: read.detail ?? read.outcome }), keys: [] });
    makeCheck(ctx, { check: "metadata_mutable", state: "unverified", observed: {}, keys: [], gap: gap.id, source: read.source, read_at: read.read_at });
    return;
  }
  const key = ctx.evidence.account({ account: read.account, slot: read.slot, read_at: read.read_at, source: read.source }, { kind: "metadata", observed: read.observed });
  makeCheck(ctx, {
    check: "metadata_mutable",
    state: read.observed.is_mutable === false ? "clear" : "detected",
    observed: { is_mutable: read.observed.is_mutable ?? null },
    keys: [key],
    source: read.source,
    read_at: read.read_at,
  });
  ctx.note("metadata", id, [`metadata account at slot ${read.slot}`]);
}
