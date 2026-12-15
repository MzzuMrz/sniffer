import { ICON_PATH } from "../components/Brand.jsx";
import { date, decorateReport, drawLaunchSpark, INK, MUTED, pct, RULE, TINT } from "./report-layout.js";
import { supportingGroup } from "./evidence-refs.js";
import { ledgerMagnitude } from "./ledger.js";
import { wrapPoints } from "./pdf.js";
import { solscanAccount, solscanToken } from "./explorer.js";
import { saleTiming } from "./sale-timing.js";
import { printableMetadata } from "./token-identity.js";

const strength = ["fact", "indication", "hypothesis", "weak"];
const unknown = "Unknown at this snapshot";

export function renderExecutiveReport(doc, model) {
  const { c, kase, edition, name, identity, mint, modules, missing, signals, evidence, buildId, caseUrl, sourceUrl, groupUrl } = model;
  const ov = modules.overview?.data, h = modules.holders?.data, sec = modules.security?.data;
  const dep = modules.deployer?.data, fund = modules.funding?.data, sum = modules.summary?.data;
  const ledger = fund?.sol_ledger || dep?.sol_ledger;
  const concentration = h?.concentration || sec?.concentration;
  const ledgerContext = ledger && `${ledger.rows.length} recorded balances · ${ledger.unresolved.length} unresolved · ${(ledger.coverage?.history_complete ?? ledger.complete) ? "history covered" : "history incomplete"}`;
  const market = key => ov?.token?.find(row => row.k === key);
  const line = (text, options) => doc.text(text, { size: 11, color: INK, leading: 1.34, gap: 7, ...options });
  const note = (text, options) => line(text, { size: 9.5, color: MUTED, ...options });
  const label = text => line(text.toUpperCase(), { size: 9, font: "mono", bold: true, gap: 6 });
  const excerpt = (text, max, size) => {
    const lines = wrapPoints(text, doc.width, { size });
    if (lines.length <= max) return lines.join("\n");
    return [...lines.slice(0, max - 1), `${lines[max - 1].replace(/\s+\S+$/, "")}…`].join("\n");
  };
  const sub = text => {
    doc.need(47);
    doc.space(5);
    line(text, { size: 13, bold: true, gap: 6 });
  };
  const chapter = (id, title, caption) => {
    doc.addPage();
    doc.page.section = title;
    doc.anchor(id, title);
    label(edition);
    line(title, { size: 27, bold: true, gap: 5 });
    note(caption);
    doc.space(10);
  };
  const cite = (ids, inSummary = false) => {
    const members = [...new Set(ids)];
    if (!members.length) return;
    const group = supportingGroup(members);
    const url = sourceUrl(members[0]) || caseUrl || undefined;
    const summaryLink = inSummary && members.length > 5 ? groupUrl(group.id) : "";
    note(members.length === 1 ? members[0] : `${group.label} · ${group.id}`, { url: summaryLink || url, gap: summaryLink ? 2 : 9, font: "mono" });
    if (summaryLink) note(`Open source record ${members[0]}`, { url, gap: 6 });
  };
  const findings = (sum?.blocks || []).flatMap(block => (block.items || []).map(item => ({ ...item, level: block.level })));
  const fallback = signals.items.filter(s => s.level && s.kind !== "na").map(s => ({ text: s.title, why: s.why, ev: s.ev, level: s.level }));
  const earlierLaunch = item => /^On the earlier launch /i.test(item.text);
  const evidenceStrength = item => item.level && strength.includes(item.level) ? strength.indexOf(item.level) : strength.length;
  const ranked = [...new Map((findings.length ? findings : fallback).map(f => [f.text, f])).values()]
    .sort((a, b) => Number(earlierLaunch(a)) - Number(earlierLaunch(b)) || evidenceStrength(a) - evidenceStrength(b));
  const coinGecko = () => note("Data by Coingecko API · Powered by CoinGecko", { size: 10, url: "https://www.coingecko.com/" });

  doc.page.section = "Findings";
  doc.anchor("findings", "Findings");
  doc.pixels(ICON_PATH, doc.margin, doc.y + 1, 2, INK);
  doc.textAt(doc.margin + 40, doc.y - 15, "sniffer", { size: 20, font: "mono", bold: true });
  doc.space(40);
  label(edition);
  line(name, { size: 33, bold: true, gap: 3 });
  note(`Solana · case ${c.caseId} · snapshot ${date(kase.meta?.read_at || kase.data.opened_at)} UTC`);
  if (mint) note(mint, { font: "mono", url: c.demo ? undefined : solscanToken(mint) });
  if (c.demo) label("Fictional demo data");
  if (identity.name && name !== identity.name) note(`Onchain name ${excerpt(printableMetadata(identity.name), 1, 9.5)} · symbol ${excerpt(printableMetadata(identity.symbol), 1, 9.5)}`);
  if (caseUrl) note("Open the full case and evidence", { url: caseUrl, bold: true });

  const metrics = ["Market cap", "Liquidity", "Volume 24h"].map(k => [k, market(k)?.v || "Not read"]);
  const cell = (doc.width - 16) / 3;
  metrics.forEach(([key, value], i) => {
    const x = doc.margin + i * (cell + 8);
    doc.rect(x, doc.y - 49, cell, 49, TINT);
    doc.textAt(x + 10, doc.y - 16, key, { font: "mono", color: MUTED, size: 8.5 });
    doc.textAt(x + 10, doc.y - 36, wrapPoints(value, cell - 20, { size: 15, bold: true })[0], { size: 15, bold: true });
  });
  doc.space(56);
  note(`Created ${market("Created")?.v || unknown} · ${market("Launchpad")?.v || market("Network")?.v || "Launchpad unverified"}`);
  if (modules.overview?.meta?.sources?.includes("coingecko")) coinGecko();

  sub("Principal findings");
  for (const item of ranked.slice(0, 4)) {
    line(excerpt(`${item.level?.toUpperCase() || "OBSERVED"}  ${item.text}`, 3, 11), { gap: 2 });
    if (item.why && item.level !== "fact") note(excerpt(item.why, 2, 9.5), { gap: 2 });
    cite(item.ev, findings.length > 0);
  }
  if (!ranked.length) note("No findings were available in this snapshot.");
  if (ranked.length > 4) note(`${ranked.length - 4} further findings are available in the case and Forensic report.`);
  doc.anchor("guide");
  const nav = [["supply", "Security and supply"], ["creator", "Creator and market"], ["funding", "Funds and coverage"]];
  nav.forEach(([id, title], i) => {
    const x = doc.margin + i * (cell + 8);
    const y = doc.y - 19;
    doc.line(x, y + 12, x + cell, y + 12, RULE, 0.6);
    doc.textAt(x, y, title, { size: 9.5, bold: true });
    doc.link(x, y - 4, cell, 15, { id });
  });

  chapter("supply", "Security and supply", "Authority checks and holder concentration at the recorded source reads.");
  if (sec?.checks?.length) {
    for (const check of sec.checks.slice(0, 8)) {
      line(`${check.name} · ${check.result}`, { bold: true, gap: 2 });
      note(`${check.state?.toUpperCase() || "UNKNOWN"} · ${check.source || "source not specified"}${check.text ? ` · ${excerpt(check.text, 2, 9.5)}` : ""}`, { gap: 7 });
    }
    if (sec.checks.length > 8) note(`${sec.checks.length - 8} further checks in the full case.`);
  } else note("Security checks were unavailable on this build.");
  sub("Observed distribution");
  note(`${h?.holders || "Holder count not read"}${concentration ? ` · Top 10 eligible holders: ${concentration.top10_pct_total_supply}% of current total supply.` : ""}`);
  const supply = (h?.supply || []).filter(row => Number.isFinite(Number(row.pct))).sort((a, b) => b.pct - a.pct).slice(0, 7);
  for (const row of supply) {
    const y = doc.y - 12, x = doc.margin + 225, bar = doc.width - 290;
    doc.textAt(doc.margin, y, wrapPoints(row.label, 212, { size: 9.5 })[0], { size: 9.5 });
    doc.rect(x, y - 1, bar, 6, TINT);
    doc.rect(x, y - 1, Math.min(100, Math.max(0, Number(row.pct))) * bar / 100, 6, INK);
    const v = Number(row.pct);
    const share = v > 0 && v < 0.01 ? "<0.01%" : `${v.toFixed(2)}%`;
    doc.textAt(x + bar + 8, y, share, { font: "mono", size: 9 });
    doc.space(19);
  }
  if (!supply.length) note("Distribution breakdown unavailable.");
  if (concentration) note(`Top-ten ranking excluded ${concentration.excluded.length} identified accounts. Read ${date(concentration.read_at)} UTC.`);
  if (h?.custody?.length) note(`${h.custody.length} custody accounts were described. Consult the case for beneficiaries, permissions and account reads.`);

  chapter("creator", "Creator and market", "Direct sales, token transfers and earlier-launch market activity.");
  if (dep?.address) {
    const address = dep.addresses?.[dep.address] || dep.address;
    line(`Creator ${address}`, { font: "mono", size: 10, url: c.demo ? undefined : solscanAccount(address) });
  }
  const activity = dep?.activity;
  if (activity && concentration) {
    const total = concentration.denominator_raw;
    line(`Direct sales ${pct(activity.direct_sold_raw, total)} · gross transfers ${pct(activity.transferred_raw, total)} of total supply.`, { bold: true });
    note(`Recipient-sale attribution ${pct(activity.receiver_sold_lower_raw, total)} to ${pct(activity.receiver_sold_upper_raw, total)}. Direct sale history ${activity.direct_sales_complete ? "covered" : "incomplete"}. ${activity.unresolved_recipients.length} recipient histories or boundaries unresolved.`);
  } else {
    const rows = (dep?.profile || []).filter(r => /sold|sell|launch|holding|allocation/i.test(r.k)).slice(0, 4);
    for (const row of rows) note(`${row.k} · ${row.v}`);
    if (!rows.length) note("Structured creator sales and transfer totals were unavailable.");
  }
  if (dep?.pattern?.text) {
    line(excerpt(dep.pattern.text, 2, 11), { gap: 3 });
    cite(dep.pattern.ev);
  }
  sub("Market trajectory");
  if (ov?.market_chart) drawLaunchSpark(doc, ov.market_chart);
  else note(market("Last active day") ? `Case token last active day: ${market("Last active day").v} (CoinGecko). Daily path unavailable in this build.` : "Case token daily market path unavailable in this build.");
  const launches = (dep?.launches || []).filter(l => !/^this token|^this case/i.test(l.active ?? "") && !/\(case token\)/i.test(l.token));
  const withChart = launches.filter(l => l.chart);
  if (launches.length) note(`${withChart.length} of ${launches.length} listed launches have a chart. Selected earlier launches in recorded order, with charted observations first.`);
  for (const launch of [...withChart, ...launches.filter(l => !l.chart)].slice(0, withChart.length ? 5 : 10)) {
    line(`${launch.token} · ${launch.created} | peak ${launch.peak} | latest ${launch.now}`, { size: 10, gap: 2, bold: true });
    note(excerpt(saleTiming(launch.dev), 1, 9.5), { gap: 3 });
    if (launch.chart) drawLaunchSpark(doc, launch.chart);
  }
  if (withChart.length || ov?.market_chart || modules.deployer?.meta?.sources?.includes("coingecko")) {
    note("The chart plots the first 30 days. Reported peak and last active dates can extend past that window.");
    coinGecko();
  }

  chapter("funding", "Funds and coverage", "Recorded funding paths and the limits that affect interpretation.");
  const groups = fund?.groups || [];
  const origin = groups.find(g => g.label === "Origin");
  const importantHops = origin ? origin.hops.slice(0, 3) : (groups[0]?.hops || []).slice(0, 4);
  if (groups.length) note(groups.map(g => `${g.label}: ${g.hops.length}`).join(" · "));
  for (const hop of importantHops) {
    line(`${hop.from} → ${hop.to} · ${hop.amount || "amount unverified"}`, { bold: true, size: 10, gap: 2 });
    note(excerpt([hop.when, hop.note || hop.fromNote].filter(Boolean).join(" · "), 2, 9.5), { gap: 2 });
    cite(hop.ev);
  }
  if (!origin) note("The recorded trace leaves the original funding source unverified.");
  for (const link of (dep?.connections || []).slice(0, 2)) {
    line(excerpt(`${link.level?.toUpperCase() || "OBSERVED"} · ${link.text}`, 2, 10), { size: 10, gap: 2 });
    cite(link.ev);
  }
  if (ledger) {
    sub("Creator SOL reconciliation");
    line(ledgerContext, { size: 10.5, bold: true, gap: 4 });
    note(`${date(ledger.from)} to ${date(ledger.to)} UTC. The two series measure different boundaries and cannot be added.`);
    ledgerMagnitude(ledger).forEach(text => note(text, { gap: 3 }));
  }
  sub("Unknowns and source coverage");
  const gaps = [...new Set(Object.values(modules).flatMap(m => (m.data.gaps || []).map(g => g.text)))].filter(t => !t.startsWith("Creator SOL ledger "));
  for (const text of [...missing, ...gaps].slice(0, ledger ? 4 : 6)) note(excerpt(text, 2, 9.5), { gap: 4 });
  if (!missing.length && !gaps.length) note("The returned modules list no additional limitations.");
  note(`${evidence.length} cited records · ${Object.values(modules).filter(m => m.data.status === "partial").length} partial modules. The Forensic report carries all recorded limitations and evidence associations.`);
  if (buildId) note(`Build ${buildId}`, { font: "mono" });
  if (caseUrl) note("Open full case", { url: caseUrl, bold: true });
  return decorateReport(doc, { c, caseUrl, edition, guide: "guide" });
}
