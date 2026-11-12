import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeCheck, makeGap } from "../invariants.js";

export const id = "check.third_party_score";

/**
 * A score is never ours (rule 6). A third party's score is shown with its provider and what it
 * measures and ignores (rule 7); if the provider did not answer, nothing is shown and a gap says so.
 */
const failed = template(
  `${id}.failed`,
  (p: { detail: string }) => `The third-party score did not answer (${p.detail}); no score is shown.`,
  [{ detail: "timeout after 10 s" }],
);

export function run(ctx: Context): void {
  for (const score of ctx.facts.scores) {
    makeCheck(ctx, {
      check: "third_party_score",
      state: "context",
      observed: { provider: score.provider, value: score.value, scale: score.scale, measures: score.measures, ignores: score.ignores },
      keys: [],
      source: score.source,
      read_at: score.read_at,
    });
    ctx.note("third_party_score", id, [`${score.provider} via ${score.source}, read ${score.read_at}`]);
  }
  for (const read of ctx.facts.source_reads.filter(r => r.module === "security" && r.what === "third-party score" && r.outcome !== "ok")) {
    const gap = makeGap(ctx, { rule: id, module: "security", kind: "source_unavailable", tag: "partial", text: failed({ detail: read.detail }), keys: [] });
    makeCheck(ctx, { check: "third_party_score", state: "unverified", observed: {}, keys: [], gap: gap.id, source: read.source, read_at: read.read_at });
    ctx.note(gap.id, id, [`${read.source}: ${read.outcome} (${read.detail})`]);
  }
}
