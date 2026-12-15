import type { Gap } from "../domain/analysis.js";
import { template } from "../text/templates.js";
import type { Presenting } from "./context.js";

/** 07 Research summary: findings by level with their reason or alternative, and the open gaps. */
const T = {
  alternative: template("present.summary.alternative", (p: { text: string }) => `Alternative: ${p.text}`, [{ text: "a payout service." }]),
  supported: template("present.summary.supported", (p: { text: string }) => `Would be supported by: ${p.text}`, [{ text: "funding from 5Lf1 or 8eZ1." }]),
  note: template(
    "present.summary.note",
    () =>
      "Sniffer explains and cross-checks public data. It does not tell you whether to buy or sell, and no score here is a guarantee of safety.",
    [{}],
  ),
};
const BLOCKS = [
  /* The level's own name: "Verified" read as a verdict about the token (audit, Anexo A 8). */
  ["fact", "Facts"],
  ["indication", "Indications"],
  ["hypothesis", "Hypotheses"],
] as const;
const TAG_ORDER = ["trace", "link", "social", "off-chain", "open"];
const TRACE_ORDER = ["coverage", "non_sol_asset", "depth", "not_read", "no_inflow", "program", "service_activity", "service_bridge", "service_exchange"];

/** Open gaps of the case, in the order the summary lists them; transient source failures are not. */
export function summaryGaps(p: Presenting): Gap[] {
  return p
    .gaps(g => ["finding.accounting", "check.curve_sanity"].includes(g.rule) || g.kind !== "source_unavailable" && g.kind !== "check_failed" && g.kind !== "conflicting_sources")
    .sort(
      (a, b) =>
        TAG_ORDER.indexOf(a.tag) - TAG_ORDER.indexOf(b.tag) ||
        TRACE_ORDER.indexOf(a.reason ?? "") - TRACE_ORDER.indexOf(b.reason ?? ""),
    );
}

export function presentSummary(p: Presenting): { payload: Record<string, unknown>; sources: string[] } {
  const blocks = BLOCKS.map(([level, title]) => ({
    level,
    title,
    items: p.analysis.findings
      .filter(f => f.in_summary && f.level === level)
      .map(f => {
        const why =
          f.level === "indication" && f.alternatives[0] !== undefined
            ? T.alternative({ text: f.alternatives[0] })
            : f.level === "hypothesis" && f.confirm_with !== undefined
              ? T.supported({ text: f.confirm_with })
              : f.why;
        return { text: f.text, ...p.evField(f.evidence), ...(why === undefined ? {} : { why }) };
      }),
  })).filter(b => b.items.length > 0);
  return {
    payload: { blocks, gaps: summaryGaps(p).map(g => ({ tag: g.tag, text: g.text, ...(p.facts.history_reads === undefined ? {} : p.evField(g.evidence)) })), note: T.note({}) },
    sources: ["derived from modules 01-06"],
  };
}
