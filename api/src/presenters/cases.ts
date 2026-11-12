import { count, percent, screenDate, shareValue, usd } from "../format/index.js";
import { template } from "../text/templates.js";
import type { Presenting } from "./context.js";

/** 09 Saved investigations: the user's cases and the live values a snapshot is compared with. */
const T = {
  items: template(
    "present.cases.items",
    (p: { items: number; notes: number }) => `${count(p.items)} items${p.notes > 0 ? ` · ${p.notes} notes` : ""}`,
    [{ items: 18, notes: 0 }, { items: 9, notes: 2 }],
  ),
  cluster: template("present.cases.cluster", (p: { members: number; pct: string }) => `${p.members} wallets · ${p.pct}`, [{ members: 4, pct: "18.4%" }]),
};

export function presentCases(p: Presenting): { payload: Record<string, unknown>; sources: string[] } {
  const { facts, analysis } = p;
  const shown = analysis.evidence.filter(e => e.kind !== "account").length;
  const cases = p.input.saved.map(saved => {
    const current = saved.number === facts.case_id;
    return {
      id: saved.number,
      subject: `$${saved.symbol}`,
      opened: screenDate(saved.opened_at),
      last: screenDate(saved.last_read_at),
      evidence: T.items({ items: current ? shown : (saved.evidence_items ?? 0), notes: current ? 0 : saved.notes }),
      status: saved.status,
      ...(current ? { current: true } : {}),
    };
  });
  const live: Record<string, string> = {};
  const holders = p.market("holder_count");
  if (holders !== undefined) live["Holders"] = count(holders.value);
  const marketCap = p.market("market_cap_usd");
  if (marketCap !== undefined) live["Market cap"] = usd(marketCap.value);
  for (const group of analysis.groups) live[group.label] = T.cluster({ members: group.members.length, pct: `${percent(shareValue(group.raw, p.supply))}%` });
  live["Deployer balance"] = p.pctText(facts.token.creator);
  const bio = facts.social?.profiles.filter(s => s.bio !== undefined).sort((a, b) => a.observed_at.localeCompare(b.observed_at)).at(-1)?.bio;
  if (bio !== undefined) live["Account bio"] = bio;
  return { payload: { cases, live }, sources: ["case-store"] };
}

export function presentWatchlists(): { payload: Record<string, unknown>; sources: string[] } {
  return { payload: {}, sources: ["watch-service"] };
}
