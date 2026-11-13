import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeCheck, makeGap } from "../invariants.js";

export const id = "check.third_party_check";

/**
 * A third party's check of the token without a score (GoPlus): shown as a contrast, with its
 * provider, what it reports and ignores, and when it was read (rule 7). It is never combined with
 * our reads or with another provider; where it disagrees with the chain, the chain read stands and
 * finding.third_party_discrepancy says so. A provider that did not answer is a gap.
 */
const none = template(
  `${id}.none`,
  (p: { provider: string; detail: string }) => `${p.provider} has no check of this token (${p.detail}).`,
  [{ provider: "GoPlus", detail: "code 2: no data" }],
);
const off = template(
  `${id}.not_queried`,
  (p: { provider: string; detail: string }) => `${p.provider} was not asked for its check: ${p.detail}.`,
  [{ provider: "GoPlus", detail: "it is off in this deployment until its terms allow this use" }],
);
const failed = template(
  `${id}.failed`,
  (p: { provider: string; detail: string }) => `${p.provider} did not answer on this read (${p.detail}); its check is not shown. The next refresh retries it.`,
  [{ provider: "GoPlus", detail: "timeout: no answer within 8000 ms" }],
);

export function run(ctx: Context): void {
  for (const check of ctx.facts.third_party_checks ?? []) {
    makeCheck(ctx, {
      check: "third_party_check",
      state: "context",
      observed: { provider: check.provider, provider_id: check.provider_id, url: check.url, measures: check.measures, ignores: check.ignores, says: check.says },
      keys: [],
      source: check.source,
      read_at: check.read_at,
    });
    ctx.note("third_party_check", id, [`${check.provider} via ${check.source}, read ${check.read_at}`, check.url]);
  }
  for (const read of ctx.facts.source_reads.filter(r => r.module === "security" && r.what.startsWith("third-party check") && r.outcome !== "ok")) {
    const provider = read.what.replace(/^third-party check \((.+)\)$/, "$1");
    /* "Nothing about this token" is an answer: an open gap. A failure leaves the module partial. */
    const gap =
      read.outcome === "not_found" || read.outcome === "not_queried"
        ? makeGap(ctx, {
            rule: id,
            module: "security",
            kind: "unverifiable",
            tag: "open",
            text: read.outcome === "not_found" ? none({ provider, detail: read.detail }) : off({ provider, detail: read.detail }),
            keys: [],
          })
        : makeGap(ctx, { rule: id, module: "security", kind: "source_unavailable", tag: "partial", text: failed({ provider, detail: read.detail }), keys: [] });
    const observed = read.outcome === "not_queried" ? { provider, not_queried: true } : { provider };
    makeCheck(ctx, { check: "third_party_check", state: "unverified", observed, keys: [], gap: gap.id, source: read.source, read_at: read.read_at });
    ctx.note(gap.id, id, [`${read.source}: ${read.outcome} (${read.detail})`]);
  }
}
