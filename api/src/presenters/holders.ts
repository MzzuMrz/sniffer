import { concentrationField } from "./security.js";
import { count, distinctShorts, list, percent, shareValue, word } from "../format/index.js";
import type { Link } from "../domain/analysis.js";
import { ENGINE_CONFIG } from "../engine/config.js";
import { template } from "../text/templates.js";
import type { Presenting } from "./context.js";
import { layoutNodes } from "./layout.js";

/** 02 Holder connections: the supply bar, the map's nodes and links, and the groups. */
const groupNote = template(
  "present.holders.group_note",
  (p: { hub?: string; transfers: string }) =>
    `linked by ${p.hub === undefined ? "direct transfers" : `a shared funder (${p.hub})`}${p.transfers === "" ? "" : ` and ${p.transfers}`}`,
  [{ hub: "5Lf1…a9F3", transfers: "one direct token transfer" }, { transfers: "" }],
);
const knownNote = template("present.holders.known_note", () => "excluded from concentration figures", [{}]);
const formerNote = template("present.holders.former_note", () => "kept on the map because supply passed through them", [{}]);
const othersLabel = template("present.holders.others", (p: { count: string }) => `${p.count} others`, [{ count: "2,306" }]);

const TYPE_LABEL = (link: Link, hub: boolean, emptied: boolean): string => {
  if (link.type === "funding") return hub ? "Shared funding source" : "Funding";
  if (link.type === "token_transfer") return emptied ? "Token transfer, now empty" : "Token transfer";
  if (link.type === "mixed") return "Funding + token transfer";
  return "Timing only";
};

export function presentHolders(p: Presenting): { payload: Record<string, unknown>; sources: string[] } {
  const { analysis, facts } = p;
  const view = p.input.view;
  const members = new Set(analysis.groups.flatMap(g => g.members));
  const hubs = new Set(analysis.groups.flatMap(g => g.hubs));
  const linked = new Set(analysis.links.flatMap(l => [l.from, l.to]));
  const holders = [...new Set(facts.holdings.map(h => h.owner))];
  const minPct = ENGINE_CONFIG.holderMapMinPct.value;

  /* Nodes: known accounts, other large or linked holders, group members, hubs, the deployer, former holders. */
  const byShare = (a: string, b: string) => p.pct(b) - p.pct(a);
  const known = holders.filter(a => p.isKnown(a) && p.pct(a) > 0).sort(byShare);
  const others = holders.filter(a => !p.isKnown(a) && !members.has(a) && !hubs.has(a) && (p.pct(a) >= minPct || linked.has(a))).sort(byShare);
  const memberNodes = [...members].sort(byShare);
  const hubNodes = [...hubs];
  const deployer = linked.has(facts.token.creator) ? [facts.token.creator] : [];
  const former = [...linked].filter(a => p.holding(a) === 0n && a !== facts.token.creator && !hubs.has(a));
  const order = [...new Set([...known, ...others, ...memberNodes, ...hubNodes, ...deployer, ...former])];

  /*
   * Every wallet this module names, told apart: two wallets whose 4…4 forms match (a poisoning
   * address) would otherwise share one node key, and one node would silently take the other's
   * place and links (labels harness, hardening-3).
   */
  const short = distinctShorts([...order, ...analysis.links.flatMap(l => [l.from, l.to]), ...analysis.groups.flatMap(g => [...g.members, ...g.hubs])]);
  const focus = new Set(view?.focus ?? []);
  const keyOf = (address: string): string => view?.nodes.find(n => n.address === address)?.key ?? short(address);
  const nodes: Record<string, Record<string, unknown>> = {};
  /* Nodes the saved view does not place get the backend's layout (C08, ADR 0016). */
  const unplaced = order.filter(address => view?.nodes.find(n => n.address === address) === undefined);
  const layout = layoutNodes(
    unplaced.map(address => ({
      key: address,
      pct: p.pct(address),
      role: p.isKnown(address) ? "known" : members.has(address) ? "member" : hubs.has(address) ? "hub" : "other",
    })),
  );
  order.forEach(address => {
    const placed = view?.nodes.find(n => n.address === address) ?? layout.get(address);
    const pct = p.pct(address);
    let label = p.isKnown(address) ? (p.labelOf(address) ?? short(address)) : short(address);
    if (p.isKnown(address)) label = p.categoryOf(address) === "pool" ? `${p.venue(address)} pool` : `${p.labelOf(address) ?? short(address)} (labeled)`;
    else if (p.categoryOf(address) === "program" || p.facts.wallets.find(w => w.address === address)?.custody !== undefined) label = `${short(address)} (${p.labelOf(address) ?? "custody unverified"})`;
    else if (address === facts.token.creator) label = `${short(address)} (deployer, ${p.pctText(address)})`;
    else if (hubs.has(address)) label = `${short(address)} (funder)`;
    else if (focus.has(address)) label = `${short(address)} (subject)`;
    else if (pct === 0) label = `${short(address)} (${p.pctText(address)})`;
    const kind = p.isKnown(address) ? "known" : members.has(address) ? "clu" : hubs.has(address) ? "fund" : p.holding(address) === 0n ? "zero" : undefined;
    nodes[keyOf(address)] = {
      x: placed?.x ?? 0,
      y: placed?.y ?? 0,
      pct,
      label,
      ...(kind === undefined ? {} : { kind }),
    };
  });

  const links = analysis.links.map(link => {
    const id = view?.links.find(v => v.from === link.from && v.to === link.to)?.id ?? link.id;
    const other = link.title_from === link.from ? link.to : link.from;
    const title =
      link.type === "mixed" && !link.caveat.includes("same direction")
        ? `${short(link.title_from)} <-> ${short(other)}`
        : link.level === "weak"
          ? `${short(link.from)} · ${short(link.to)}`
          : `${short(link.from)} -> ${short(link.to)}`;
    return {
      id,
      from: keyOf(link.from),
      to: keyOf(link.to),
      level: link.level,
      type: TYPE_LABEL(link, hubs.has(link.from), p.holding(link.to) === 0n),
      title,
      ev: p.ev(link.evidence),
      reason: link.reason,
      caveat: link.caveat,
    };
  });

  const groups: Record<string, unknown>[] = analysis.groups.map(group => {
    const ordered = [...group.members].sort((a, b) => Number(focus.has(b)) - Number(focus.has(a)) || byShare(a, b));
    const transfers = facts.transactions.filter(
      tx => tx.kind === "transfer" && tx.moves.some(m => m.asset === facts.token.mint && group.members.includes(m.from) && group.members.includes(m.to)),
    ).length;
    return {
      k: group.label,
      v: `${percent(shareValue(group.raw, p.supply))}% · ${ordered.map(short).join(", ")}`,
      note: groupNote({
        ...(group.hubs[0] === undefined ? {} : { hub: short(group.hubs[0]) }),
        transfers: transfers === 0 ? "" : `${word(transfers)} direct token transfer${transfers === 1 ? "" : "s"}`,
      }),
    };
  });
  if (known.length > 0) {
    groups.push({
      k: "Known accounts",
      v: known.map(a => `${p.categoryOf(a) === "pool" ? `${p.venue(a)} pool` : `labeled ${p.labelOf(a) ?? short(a)}`} ${p.pctText(a)}`).join(" · "),
      note: knownNote({}),
    });
  }
  const tokenHistory = new Set(facts.transactions.flatMap(tx => tx.moves.filter(m => m.asset === facts.token.mint && BigInt(m.raw) > 0n).flatMap(m => [m.from, m.to])));
  const emptyLinked = [...former, ...deployer.filter(a => p.holding(a) === 0n)];
  const formerHolders = emptyLinked.filter(a => tokenHistory.has(a));
  const otherLinked = emptyLinked.filter(a => !tokenHistory.has(a));
  if (otherLinked.length > 0) groups.push({ k: "Other linked addresses", v: otherLinked.map(short).join(", "), note: "No current token balance or token movement in the history read; retained for their recorded links." });
  if (formerHolders.length > 0) groups.push({ k: "Former holders", v: formerHolders.map(short).join(", "), note: formerNote({}) });

  /* Supply bar: pool, each group, other drawn holders, hubs and labeled exchanges, everyone else. */
  const pool = known.filter(a => p.categoryOf(a) === "pool");
  const exchanges = known.filter(a => p.categoryOf(a) !== "pool");
  const custody = others.filter(a => p.facts.wallets.find(w => w.address === a)?.custody !== undefined || p.categoryOf(a) === "program");
  const ordinary = others.filter(a => !custody.includes(a));
  const sum = (addresses: readonly string[]) => shareValue([...new Set(addresses)].reduce((total, a) => total + p.holding(a), 0n), p.supply);
  const round = (value: number) => facts.history_reads === undefined ? Math.round(value * 10) / 10 : value;
  const supply: Record<string, unknown>[] = [
    ...pool.map(a => ({ cls: "pool", pct: p.pct(a), label: `${p.venue(a)} pool` })),
    ...analysis.groups.map(g => ({ cls: "clu", pct: shareValue(g.raw, p.supply), label: `${g.label.replace(/^Cluster/, "cluster")} (${g.members.length} wallets)` })),
    ...custody.map(a => ({ cls: "oth", pct: p.pct(a), label: `${short(a)}: ${p.facts.wallets.find(w => w.address === a)?.custody?.category ?? "unclassified program"}` })),
    ...(ordinary.length === 0 ? [] : [{ cls: "oth", pct: round(sum(ordinary)), label: facts.history_reads === undefined ? "other top holders" : "other displayed holders" }]),
    ...(hubNodes.length + exchanges.length === 0
      ? []
      : [{ cls: "oth faded", pct: round(sum([...hubNodes, ...exchanges])), label: list([...(hubNodes.length > 0 ? ["funder"] : []), ...(exchanges.length > 0 ? [exchanges.every(a => p.categoryOf(a) === "exchange") ? "exchange" : "identified services"] : [])]).replace(" and ", " + ") }]),
  ];
  const drawn = supply.reduce((total, s) => total + Number(s["pct"]), 0);
  const counted = facts.holdings.filter(h => BigInt(h.raw) > 0n && order.includes(h.owner)).length;
  const counts = p.readings("holder_count").map(r => Number(r.value));
  const othersCount = (counts.length === 0 ? [facts.holdings.length] : [...new Set(counts)]).map(n => count(n - counted)).join(" or ");
  const remainingRaw = p.supply - [...new Set([...pool, ...analysis.groups.flatMap(g => g.members), ...custody, ...ordinary, ...hubNodes, ...exchanges])].reduce((total, address) => total + p.holding(address), 0n);
  if (facts.history_reads === undefined) supply.push({ cls: "rest", pct: round(Math.max(0, 100 - drawn)), label: othersLabel({ count: othersCount }) });
  else {
    const represented = new Set([...pool, ...analysis.groups.flatMap(g => g.members), ...custody, ...ordinary, ...hubNodes, ...exchanges]);
    const remaining = holders.filter(a => !represented.has(a) && p.holding(a) > 0n);
    const observedRemaining = remaining.reduce((sum, a) => sum + p.holding(a), 0n);
    supply.push({ cls: "rest", pct: shareValue(observedRemaining, p.supply), label: `${remaining.length} other observed holders` });
    if (remainingRaw > observedRemaining) supply.push({ cls: "rest", pct: shareValue(remainingRaw - observedRemaining, p.supply), label: "supply not reconciled to observed holdings" });
  }

  const labelSources = facts.wallets.flatMap(w => w.labels.map(l => l.label_source));
  return {
    payload: { holders: (facts.history_reads === undefined ? undefined : p.holderDisplay()?.label) ?? `${p.holderCount()} holders`, supply, nodes, links, groups, ...concentrationField(p), ...(p.facts.history_reads === undefined ? {} : { custody: p.facts.wallets.flatMap(w => w.custody === undefined ? [] : [w.custody]) }) },
    sources: p.sources([...facts.transactions.map(t => t.source), ...facts.holdings.map(h => h.source), ...labelSources]),
  };
}
