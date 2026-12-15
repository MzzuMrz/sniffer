/* Paper layout shared by live and demo exports. The narrative, reconciliation and source register
   have separate reading paths. Exact accounting and the unfiltered trace are embedded as CSVs. */
import { ICON_PATH } from "../components/Brand.jsx";
import { textWidth, wrapPoints, wrap } from "./pdf.js";
import { sparkColumns, sparkLabel, WINDOW_DAYS } from "./survival.js";
import { evidenceGroups, evidenceLabel } from "./evidence-refs.js";
import { solscanAccount, solscanToken, solscanTx } from "./explorer.js";
import { saleTiming } from "./sale-timing.js";

const INK = [0.08, 0.13, 0.16], MUTED = [0.32, 0.38, 0.41], RULE = [0.8, 0.84, 0.85];
const TINT = [0.95, 0.97, 0.97], ACCENT = [0.05, 0.37, 0.39], AMBER = [0.57, 0.32, 0.07];
const LEVEL = { fact: "FACT", indication: "INDICATION", hypothesis: "HYPOTHESIS", weak: "WEAK" };
const date = v => String(v ?? "").replace("T", " ").slice(0, 16);
const refs = ids => ids?.length ? ` [${evidenceGroups(ids).map(evidenceLabel).join(", ")}]` : "";
const unique = rows => {
  const merged = new Map();
  for (const row of rows) {
    const prior = merged.get(row.text);
    merged.set(row.text, prior ? { ...prior, ev: [...new Set([...(prior.ev || []), ...(row.ev || [])])] } : row);
  }
  return [...merged.values()];
};
const short = v => v?.length > 20 ? `${v.slice(0, 4)}…${v.slice(-4)}` : v || "not read";
const csv = rows => rows.map(row => row.map(v => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
const rawSol = raw => {
  const value = BigInt(raw ?? "0"), n = value < 0n ? -value : value;
  return `${value < 0n ? "-" : ""}${n / 1_000_000_000n}.${String(n % 1_000_000_000n).padStart(9, "0")}`;
};
const displaySol = raw => BigInt(raw ?? "0") === 0n ? "—" : rawSol(raw).replace(/0+$/, "").replace(/\.$/, "");
const pct = (raw, supply) => {
  if (raw == null || !supply || BigInt(supply) <= 0n) return "not read";
  const n = BigInt(raw), total = BigInt(supply), value = Number(n * 1000000n / total) / 10000;
  if (n > 0n && value < 0.005) return "<0.01%";
  if (n < total && value >= 99.995) return ">99.99%";
  return `${value.toFixed(2)}%`;
};

export function renderReport(doc, { c, kase, modules, signals, evidence, missing, buildId, caseUrl, generated, name, symbol, mint, drawHolderMap }) {
  const ov = modules.overview?.data, sec = modules.security?.data, h = modules.holders?.data;
  const dep = modules.deployer?.data, fund = modules.funding?.data, soc = modules.social?.data, sum = modules.summary?.data;
  const ledger = fund?.sol_ledger || dep?.sol_ledger;
  const allocations = dep?.activity?.recipients || [];
  const supply = h?.concentration?.denominator_raw;
  const evBySignature = new Map(evidence.flatMap(e => (e.signatures || []).map(s => [s, e.id])));
  const summaryItems = unique((sum?.blocks || []).flatMap(b => (b.items || []).map(i => ({ ...i, level: b.level }))));
  const gaps = unique(Object.values(modules).flatMap(m => m.data?.gaps || []));
  const sections = [];
  const paragraph = (text, opts = {}) => doc.text(text, { size: 11, color: INK, leading: 1.4, gap: 7, ...opts });
  const note = text => { if (text) paragraph(text, { size: 10, color: MUTED }); };
  const subhead = title => { doc.need(65); doc.space(8); paragraph(title, { size: 13, bold: true, gap: 8 }); };
  const section = (id, title, subtitle, start = true) => {
    if (start) doc.addPage(); else doc.need(70);
    doc.page.section = title;
    doc.anchor(id, title);
    sections.push({ id, title, page: doc.pages.length });
    paragraph(title, { size: 23, bold: true, leading: 1.15, gap: 10 });
    if (subtitle) note(subtitle);
    doc.space(6);
  };
  const fact = item => {
    doc.need(50);
    paragraph(`${LEVEL[item.level] ?? item.level?.toUpperCase() ?? "OBSERVED"}  ${item.text}${refs(item.ev)}`, { gap: item.why ? 3 : 9 });
    if (item.why) note(item.why);
  };
  const table = (headers, rows, widths, { size = 10, mono = [], aligns = [], repeat = "", padding = 7 } = {}) => {
    const width = widths.reduce((a, b) => a + b, 0);
    const header = () => {
      doc.need(45);
      doc.rect(doc.margin, doc.y - 27, width, 27, INK);
      let x = doc.margin;
      headers.forEach((t, i) => { doc.textAt(x + padding, doc.y - 17, t, { size: 9, bold: true, color: [1, 1, 1] }); x += widths[i]; });
      doc.y -= 27;
    };
    header();
    rows.forEach((row, index) => {
      const lines = row.map((v, i) => wrapPoints(String(v ?? "—"), widths[i] - 2 * padding, { size, font: mono.includes(i) ? "mono" : "sans" }));
      const lineHeight = size * 1.35;
      const height = Math.max(...lines.map(l => l.length)) * lineHeight + 2 * padding;
      if (doc.y - height < doc.bottom) {
        doc.addPage();
        if (repeat) paragraph(`${repeat} · continued`, { size: 12, bold: true });
        header();
      }
      // Oversized source cells can flow across pages; never draw below the footer.
      let offset = 0, remaining = Math.max(...lines.map(l => l.length));
      while (remaining > 0) {
        const capacity = Math.max(1, Math.floor((doc.y - doc.bottom - 2 * padding) / lineHeight));
        const count = Math.min(remaining, capacity), partHeight = count * lineHeight + 2 * padding;
        if (index % 2 === 0) doc.rect(doc.margin, doc.y - partHeight, width, partHeight, TINT);
        let x = doc.margin;
        lines.forEach((cell, i) => {
          cell.slice(offset, offset + count).forEach((line, j) => {
            const font = mono.includes(i) ? "mono" : "sans";
            const left = aligns[i] === "right" ? x + widths[i] - padding - textWidth(line, size, font) : x + padding;
            doc.textAt(left, doc.y - padding - size - j * lineHeight, line, { size, font, color: INK });
          });
          x += widths[i];
        });
        doc.y -= partHeight;
        doc.line(doc.margin, doc.y, doc.margin + width, doc.y, RULE, 0.4);
        offset += count; remaining -= count;
        if (remaining > 0) { doc.addPage(); header(); }
      }
    });
    doc.space(9);
  };
  const kv = rows => table(["Item", "Observation"], rows.map(r => [r.k, `${r.v}${refs(r.ev)}${r.note ? `\n${r.note}${refs(r.noteEv)}` : ""}`]), [112, doc.width - 112]);
  const coinGecko = module => {
    if (modules[module]?.meta?.sources?.includes("coingecko")) paragraph("Data provided by CoinGecko · Powered by CoinGecko", { size: 10, color: ACCENT, url: "https://www.coingecko.com/" });
  };

  // Cover: only the primary findings. Their explanations live beside the relevant detail below.
  doc.page.section = "Case findings";
  doc.pixels(ICON_PATH, doc.margin, doc.y + 3, 2.5, INK);
  doc.textAt(doc.margin + 52, doc.y - 18, "sniffer", { size: 24, font: "mono", bold: true, color: INK });
  doc.space(58);
  paragraph(`${name || symbol || "Token"} / case report`, { size: 28, bold: true, gap: 8 });
  note(`Solana · case ${c.caseId} · generated ${date(generated)} UTC`);
  paragraph(mint, { size: 9.5, font: "mono", color: MUTED, gap: 13, url: c.demo ? undefined : solscanToken(mint) });
  if (c.demo) paragraph("FICTIONAL DEMO DATA. All tokens, addresses and amounts in this case are invented.", { bold: true, color: AMBER });
  if (caseUrl) paragraph(`Open the case, with every piece of evidence: ${caseUrl}`, { size: 10, color: ACCENT, url: caseUrl });
  doc.anchor("findings", "Case findings");
  sections.push({ id: "findings", title: "Case findings", page: 1 });
  subhead("What the evidence establishes");
  const highlights = summaryItems.length ? summaryItems : signals.items.filter(s => s.kind !== "na").map(s => ({ text: s.title, level: s.level, ev: s.ev }));
  for (const [i, item] of highlights.entries()) {
    const lines = wrapPoints(item.text + refs(item.ev), doc.width - 32, { size: 11 });
    doc.need(lines.length * 15.4 + 28);
    doc.textAt(doc.margin, doc.y - 12, String(i + 1).padStart(2, "0"), { size: 11, bold: true, color: ACCENT });
    doc.text(`${LEVEL[item.level] || "OBSERVATION"}  ${item.text}${refs(item.ev)}`, { size: 11, indent: 32, leading: 1.4, gap: 9, color: INK });
    if (/transferred .*recipient addresses/.test(item.text) && allocations.some(r => r.custody)) {
      doc.text(`${allocations.filter(r => r.custody).length} recipients have decoded ${[...new Set(allocations.filter(r => r.custody).map(r => r.custody.category))].join(" / ")} conditions. See Supply and custody for withdrawal and reassignment permissions.`, { size: 10, color: MUTED, indent: 32, gap: 9 });
    }
    if (/funding address\.$/.test(item.text)) doc.text("The endpoint's service identity and customer are unverified; this does not establish collusion.", { size: 10, color: MUTED, indent: 32, gap: 9 });
  }
  if (ledger || dep?.activity) {
    subhead("Limits that affect the conclusion");
    if (dep?.activity) note(`Direct sales and recipient sales are separate. ${dep.activity.unresolved_recipients.length} recipient histories or service boundaries remain unresolved. Observing no direct sale does not establish zero total sales.`);
    if (ledger) note(`SOL accounting is ${ledger.complete ? "complete for the recorded interval" : "incomplete"}: ${ledger.unresolved.length} transactions have unexplained balance changes or intervening gaps. The reconciliation is in Appendix A.`);
  }
  note(`${gaps.length} distinct open questions and source limitations are listed together later. Evidence IDs link to the source register.`);

  // Reserve a real contents page; page references are filled after layout is complete.
  doc.addPage();
  const contentsPage = doc.page;
  doc.anchor("guide");
  contentsPage.section = "Reading guide";

  section("token", "Token overview", "Snapshot values retain their source dates. Generating this report does not refresh cached reads.");
  kv((ov?.token || []).filter(r => r.k !== "Mint"));
  coinGecko("overview");
  const already = new Set(summaryItems.map(f => f.text));
  (ov?.findings || []).filter(f => !already.has(f.text)).forEach(fact);
  if (sec) {
    subhead("Token security");
    for (const ch of sec.checks || []) {
      doc.need(75);
      paragraph(`${ch.name}: ${ch.result}${refs(ch.ev)}`, { size: 12, bold: true, gap: 3 });
      if (ch.text) paragraph(ch.text, { size: 10.5, gap: 3 });
      note(`${ch.state.toUpperCase()} · ${ch.source || "source not specified"}`);
      doc.space(4);
    }
  }

  if (h) {
    section("supply", "Supply and custody", "Current holdings, gross transfers and scheduled vesting amounts measure different things.");
    paragraph(`${h.holders || "Holder count not read"}${h.concentration ? ` · Top 10 eligible holders: ${h.concentration.top10_pct_total_supply}% of total supply` : ""}`, { bold: true });
    if (h.concentration) note(`Ranking excludes only the listed accounts (${h.concentration.excluded.length}); the denominator remains total supply. Read ${date(h.concentration.read_at)} UTC.`);
    table(["Current distribution", "% of total supply"], (h.supply || []).map(s => [s.label, `${s.pct}%`]), [doc.width - 125, 125], { aligns: ["left", "right"] });
    note("Distribution percentages use current supply. Exact base-unit amounts and source dates are retained in the evidence and accounting details.");
    if (allocations.length) {
      subhead("Creator transfers by recipient");
      table(["Recipient", "Gross transferred", "Custody"], allocations.map(r => [short(r.address) + refs(r.signatures.map(s => evBySignature.get(s)).filter(Boolean)), pct(r.raw, supply), r.custody?.category ?? "unverified"]), [170, 130, doc.width - 300]);
      note("Gross transfers are cumulative flows, not current balances or sales. Percentages use current total supply; individual rounded rows may not add to the rounded total.");
    }
    const custodians = allocations.filter(r => r.custody);
    if (custodians.length) {
      subhead("Vesting conditions");
      table(["Vault", "Unvested*", "Cliff (UTC)", "End (UTC)"], custodians.map(r => [short(r.address), pct(r.custody.locked_raw, supply), r.custody.cliff?.slice(0, 10) ?? "unverified", r.custody.end?.slice(0, 10) ?? "unverified"]), [115, 100, 135, doc.width - 350]);
      note("*Unvested is the scheduled amount at the account read, excluding protocol fees. Cancellation permissions may release funds outside that schedule. Full accounts, exact UTC times and permission flags are in Appendix C.");
      const conditions = new Map();
      for (const r of custodians) {
        const c = r.custody, flag = v => v === true ? "enabled" : v === false ? "disabled" : "unverified";
        const condition = `Cancellation: sender ${flag(c.cancelable_by_sender)}, beneficiary ${flag(c.cancelable_by_recipient)}. Beneficiary reassignment: sender ${flag(c.transferable_by_sender)}, beneficiary ${flag(c.transferable_by_recipient)}. Pausing ${flag(c.pausable)}; rate changes ${flag(c.rate_change_allowed)}. ${c.withdrawable_raw === "0" ? "No tokens withdrawable at this read." : `Withdrawable: ${c.withdrawable_raw ?? "unverified"} base units.`} Read ${date(c.read_at)} UTC.`;
        conditions.set(condition, [...(conditions.get(condition) || []), short(r.address)]);
      }
      for (const [condition, accounts] of conditions) { paragraph(`${accounts.length === custodians.length ? "All listed vaults" : accounts.join(", ")}: ${condition}`); }
      note("A vesting schedule establishes withdrawal conditions. It does not identify who controls each beneficiary address; reassignment can change the beneficiary without changing the schedule.");
    }
    if (h.groups?.length) kv(h.groups);
  }

  if (dep || fund) {
    section("creator", "Creator and funds", "Observed sales, token transfers and native SOL movements are accounted for separately.");
    if (dep?.address) paragraph(`Creator ${dep.address}`, { size: 9.5, font: "mono", url: c.demo ? undefined : solscanAccount(dep.address) });
    kv((dep?.profile || []).filter(r => !/^Transferred to /.test(r.k)));
    for (const item of summaryItems.filter(i => i.why && !/transferred .*recipient addresses/.test(i.text))) fact(item);
    const allocationFinding = summaryItems.find(i => /transferred .*recipient addresses/.test(i.text));
    if (allocationFinding?.why) note(allocationFinding.why.split(/(?=[A-Za-z0-9]{4}…[A-Za-z0-9]{4}:)/)[0].trim());
    if (dep?.activity) note("Recipient-sale bounds follow the transferred tokens. They do not establish common ownership of the recipient wallets.");
    if (dep?.pattern?.text) fact(dep.pattern);
    note(dep?.pattern?.criterion);
    if (dep?.launches?.length) {
      subhead("Tokens created by this address");
      for (const launch of dep.launches) {
        paragraph(`${launch.token} · ${launch.created}`, { size: 12, bold: true, gap: 4 });
        paragraph(`Creator activity: ${saleTiming(launch.dev)}. Peak ${launch.peak}; now ${launch.now}${launch.active ? `; ${launch.active}` : ""}. Promoted by ${launch.by || "no linked account"}.`, { size: 10.5 });
        if (launch.chart) drawLaunchSpark(doc, launch.chart);
      }
    }
    coinGecko("deployer"); note(dep?.attribution);
    if (dep?.connections?.length) { subhead("Documented connections"); dep.connections.forEach(fact); }
    if (fund?.groups?.length) {
      subhead("Funding trace");
      const count = fund.groups.reduce((n, g) => n + g.hops.length, 0);
      note(`${count} trace rows are preserved in the attached funding-trace.csv. Transactions cited here also appear in the evidence register; SOL balance effects appear in Appendix A.`);
      // Show the origin and findings' transactions. The unfiltered trace remains machine-readable.
      const important = new Set(summaryItems.flatMap(i => i.ev || []));
      for (const g of fund.groups) {
        const selected = g.hops.filter(hop => g.label === "Origin" || hop.ev?.some(e => important.has(e)));
        if (!selected.length) continue;
        subhead(g.label);
        const canonical = new Map();
        for (const hop of selected) {
          for (const id of hop.ev || []) {
            const record = evidence.find(e => e.id === id);
            if (record) canonical.set(id, [record.at, record.text, id]);
            else canonical.set(id, [hop.when, `${hop.from} → ${hop.to}: ${hop.amount ?? "unknown amount"}${hop.note ? `; ${hop.note}` : ""}`, id]);
          }
        }
        table(["UTC", "Canonical transaction", "Evidence"], [...canonical.values()], [88, doc.width - 148, 60], { size: 10, repeat: g.label });
      }
    }
  }

  if (soc) {
    section("social", "Public links and history", "A metadata link is not proof of account ownership or a verified history.");
    if (soc.account_id) note(`Account ID: ${soc.account_id}`);
    kv(soc.account || []);
    for (const handle of soc.handles || []) paragraph(`${handle.date} · ${handle.text}`);
    if (soc.timeline?.length) {
      subhead("Posts against onchain events · UTC");
      table(["UTC", "Onchain / account"], soc.timeline.map(r => [r.when, [r.onchain ? `Chain: ${r.onchain}${refs(r.onEv)}` : "", r.account ? `Account: ${r.account}${refs(r.accEv)}${r.gone ? " (deleted)" : ""}` : "", r.accNote].filter(Boolean).join("\n")]), [85, doc.width - 85]);
    }
    note(soc.note);
  }

  section("limits", "Open questions and coverage", "Each unresolved point appears once. These limits constrain the conclusions; they are not evidence of wrongdoing.");
  for (const item of missing) paragraph(`NOT READ: ${item}`, { color: AMBER });
  for (const gap of gaps) {
    // Every numerical residue is shown in the exception table instead of a second dense paragraph.
    const isLedger = ledger && gap.text.startsWith("Creator SOL ledger ");
    paragraph(`${/not read|not asked|off in this deployment|partial/i.test(gap.text + (gap.tag || "")) ? "NOT READ" : "OPEN"} · ${isLedger ? `Creator SOL history is ${ledger.complete ? "complete" : "incomplete"}. ${ledger.unresolved.length} transaction balances or intervening gaps remain unresolved; exact amounts and evidence IDs are listed in Appendix A.` : gap.text}${isLedger ? "" : refs(gap.ev)}`);
  }
  // Signals can carry source limitations or alternative explanations that aren't in summary blocks.
  const knownText = new Set([...summaryItems.map(i => i.text), ...gaps.map(g => g.text)]);
  const signalOnly = signals.items.filter(s => !knownText.has(s.title) && !["mint_authority", "freeze_authority", "metadata_mutable", "holder_concentration", "liquidity", "offchain_allocations", "social-unread"].includes(s.id) && !s.id?.startsWith("launch_same_block"));
  if (signalOnly.length) { subhead("Additional checks"); signalOnly.forEach(s => fact({ text: s.title, level: s.level, why: s.why, ev: s.ev })); }
  note(sum?.note);
  if (!fund?.groups?.length && !soc?.timeline?.length && signals.timeline?.length) {
    subhead("Timeline · UTC");
    table(["UTC", "Observation"], signals.timeline.map(t => [t.when, `${t.text}${refs(t.ev)}${t.note ? `\n${t.note}` : ""}`]), [85, doc.width - 85]);
  }

  if (ledger) {
    section("ledger", "Appendix A / SOL reconciliation", `${date(ledger.from)} to ${date(ledger.to)} UTC · ${ledger.rows.length} transactions · coverage ${ledger.complete ? "complete" : "incomplete"}`);
    note("All amounts in SOL. Credits = native transfers in + account closures. Debits = native transfers out + rent + wrapping + transaction fees. Balance is the observed post-transaction native balance; it excludes WSOL and other token accounts. These flows are not profit or token-sale proceeds.");
    note("Exact components, pre-balances, full UTC times, protocol actions and signatures are preserved in the attached creator-sol-ledger.csv. Each E-ID below opens its transaction in Appendix D.");
    const exceptions = ledger.rows.filter(r => BigInt(r.unexplained) !== 0n || BigInt(r.discontinuity) !== 0n);
    if (exceptions.length) {
      subhead("Unresolved amounts");
      table(["Evidence", "UTC", "Within transaction", "Between transactions"], exceptions.map(r => [evBySignature.get(r.signature) || short(r.signature), date(r.at), displaySol(r.unexplained), displaySol(r.discontinuity)]), [65, 135, 140, doc.width - 340], { size: 9.5, aligns: ["left", "left", "right", "right"], repeat: "Unresolved amounts" });
      note("Within transaction = observed change minus classified components. Between transactions = the next opening balance minus the preceding closing balance. Neither is silently treated as a sale.");
    }
    subhead("All recorded balances");
    note("Asterisk (*) marks an unresolved row above. An em dash means exactly zero, not an unread amount. Dates below include the year; the attachment retains the time of day.");
    table(["UTC date / ID", "Credits", "Debits", "Balance after"], ledger.rows.map(r => [
      `${r.at.slice(0, 10)}  ${evBySignature.get(r.signature) || short(r.signature)}${BigInt(r.unexplained) || BigInt(r.discontinuity) ? " *" : ""}`,
      displaySol(BigInt(r.transfer_in) + BigInt(r.close_received)),
      displaySol(BigInt(r.transfer_out) + BigInt(r.rent_paid) + BigInt(r.wrapped) + BigInt(r.fees)), displaySol(r.post),
    ]), [110, 125, 125, doc.width - 360], { size: 9.5, aligns: ["left", "right", "right", "right"], padding: 5, repeat: "All recorded balances · SOL" });
    const fields = ["signature", "at", "pre", "post", "transfer_in", "transfer_out", "rent_paid", "close_received", "wrapped", "fees", "unexplained", "discontinuity"];
    doc.attach("creator-sol-ledger.csv", csv([["evidence_id", ...fields, "protocol_actions", "unit"], ...ledger.rows.map(r => [evBySignature.get(r.signature), ...fields.map(f => r[f]), r.protocol_actions?.join("; "), "lamports"])]), "Exact native balances and components; integer lamports, UTC times.");
  }

  if (h?.links?.length) {
    section("connections", "Appendix B / Holder connections", "A transaction link does not by itself establish common ownership. Unknown links remain unknown.");
    if (Object.keys(h.nodes || {}).length <= 14) drawHolderMap(doc, h);
    subhead("Links");
    for (const l of h.links) { fact({ level: l.level, text: `${l.title} · ${l.type}`, ev: l.ev }); paragraph(l.reason, { size: 10.5, gap: 3 }); note(l.caveat); }
  }

  if (allocations.some(r => r.custody)) {
    section("accounts", "Appendix C / Custody accounts", "Addresses are complete and clickable. Token-account ownership and the controlling program are distinct fields. Raw amounts are integer token base units.");
    for (const r of allocations.filter(r => r.custody)) {
      const custody = r.custody;
      const addresses = [["Vault", r.address], ["Token account", custody.token_account], ["Token authority", custody.token_authority], ["Account owner", custody.owner_program], ["Controller program", custody.controller_program], ["Contract", custody.contract], ["Beneficiary", custody.beneficiary], ["Sender", custody.sender]]
        .filter(([label, address]) => address !== r.address || label === "Vault");
      const timing = `Start ${custody.start ?? "unverified"}; cliff ${custody.cliff ?? "unverified"}; end ${custody.end ?? "unverified"}. Read ${custody.read_at}; source ${custody.source}.`;
      const amounts = `Raw net deposit ${custody.deposited_raw ?? "unverified"}; escrow ${custody.escrow_balance_raw ?? "unverified"}; protocol fees remaining ${custody.protocol_fees_remaining_raw ?? "unverified"}; scheduled unvested ${custody.locked_raw ?? "unverified"}; withdrawn ${custody.withdrawn_raw ?? "unverified"}; withdrawable ${custody.withdrawable_raw ?? "unverified"}.`;
      const detail = custody.detail || "";
      const noteHeight = [timing, amounts, detail].reduce((n, t) => n + wrapPoints(t, doc.width, { size: 10 }).length * 14 + 7, 0);
      doc.need(Math.min(640, 42 + addresses.length * 22 + noteHeight));
      subhead(`${short(r.address)} · ${custody.category}`);
      for (const [label, address] of addresses) {
        doc.textAt(doc.margin, doc.y - 12, label, { size: 10, bold: true, color: INK });
        doc.textAt(doc.margin + 114, doc.y - 12, address || "unverified", { size: 9.5, font: "mono", color: ACCENT, ...(address ? { url: `https://solscan.io/account/${address}` } : {}) });
        doc.y -= 22;
      }
      note(timing); note(amounts); note(detail);
    }
  }

  if (evidence.length) {
    section("evidence", "Appendix D / Evidence", `${evidence.length} cited records, ordered by ID. Full signatures are clickable explorer links. All timestamps are UTC.`);
    note("One ID identifies one canonical record. A transaction can contain several movements; those movements do not become different transactions. Unknown foreign-token decimals are shown as raw base units.");
    const movements = evidence.flatMap(e => (e.movements || []).map(m => [
      e.id, m.signature, m.asset, m.from, m.to, m.operation, m.raw, m.instruction,
    ]));
    if (movements.length) {
      doc.attach("evidence-movements.csv", csv([["evidence_id", "signature", "asset", "from", "to", "operation", "raw_amount", "instruction"], ...movements]), "Decoded movements keyed by evidence ID and transaction signature.");
      note("The attached evidence-movements.csv lists decoded assets, addresses, operations and exact amounts by evidence ID.");
    }
    for (const e of evidence) {
      const textLines = wrapPoints(e.text, doc.width, { size: 10 });
      const signatures = e.signatures?.length ? [...new Set(e.signatures)] : e.ref ? [e.ref] : [];
      const height = 17 + textLines.length * 12.5 + signatures.reduce((n, s) =>
        n + wrapPoints(s, doc.width, { size: 9, font: "mono" }).length * 10.8 + 2, 0);
      doc.need(height <= 841.89 - doc.top - doc.bottom ? height : 40);
      doc.anchor(e.id);
      paragraph(`${e.id}  ${e.at} UTC`, { size: 9.5, bold: true, color: ACCENT, gap: 2, leading: 1.25, linkEvidence: false });
      paragraph(e.text, { size: 10, leading: 1.25, gap: 2 });
      for (const signature of signatures) {
        const url = e.kind === "tx" ? (c.demo ? undefined : solscanTx(signature)) : /^https?:\/\//.test(signature) ? signature : undefined;
        paragraph(signature, { size: 9, font: "mono", color: MUTED, leading: 1.2, gap: 2, ...(url ? { url } : {}) });
      }
      doc.space(1); doc.line(doc.margin, doc.y, doc.margin + doc.width, doc.y, RULE, 0.45); doc.space(3);
    }
  }
  for (const { id } of evidence) {
    if (!doc.anchors.has(id)) throw new Error(`Evidence ${id} is missing from the PDF appendix`);
  }
  if (fund?.groups?.length) doc.attach("funding-trace.csv", csv([["group", "utc", "from", "from_note", "to", "to_note", "amount", "evidence_ids", "note"], ...fund.groups.flatMap(g => g.hops.map(h => [g.label, h.when, h.from, h.fromNote, h.to, h.toNote, h.amount, h.ev?.join("; "), h.note]))]), "All funding trace rows, with roles, amounts and evidence IDs.");

  const finalPage = doc.page, finalY = doc.y;
  doc.page = contentsPage; doc.y = 841.89 - doc.top;
  paragraph("Reading guide", { size: 23, bold: true, gap: 14 });
  note("Start with the findings and the main sections. Use the appendices to audit amounts, relationships and transaction evidence. Click a section or an evidence ID to jump there.");
  for (const s of sections) {
    const y = doc.y - 18;
    doc.textAt(doc.margin, y, s.title, { size: 11, color: INK });
    doc.textAt(doc.margin + doc.width - 22, y, String(s.page), { size: 11, bold: true, color: ACCENT });
    doc.link(doc.margin, y - 4, doc.width, 22, { id: s.id });
    doc.y -= 26;
  }
  subhead("Evidence levels");
  note("FACT: a recorded transaction proves the stated action. INDICATION: a consistent pattern with a plausible alternative. HYPOTHESIS: a missing fact could confirm it. WEAK: timing or a shared service alone.");
  subhead("Dates and reproducibility");
  note(`Opened ${date(kase.data.opened_at)} UTC. Generated ${date(generated)} UTC. Source reads can predate generation; each dated observation keeps its own date.`);
  if (buildId) paragraph(`Build ${buildId}`, { size: 9.5, font: "mono", color: MUTED });
  const sourceDates = Object.values(modules).map(m => m.meta?.read_at).filter(Boolean).sort();
  if (sourceDates.length) note(`Oldest module read marker: ${date(sourceDates[0])} UTC. Newer observations retain their own read dates in the checks and custody sections.`);
  if (doc.attachments.length) note(`Attached data: ${doc.attachments.map(a => a.name).join(", ")}. Open the PDF attachments panel in a reader that supports embedded files. All cited evidence remains in this document.`);
  doc.page = finalPage; doc.y = finalY;

  return doc.build((page, i, count) => {
    doc.pixels(ICON_PATH, doc.margin, 811, 0.95, INK, page);
    doc.textAt(doc.margin + 21, 800, "sniffer", { size: 10, bold: true, font: "mono", color: INK }, page);
    const running = page.section || "Case report";
    doc.textAt(doc.margin + 94, 800, running, { size: 9, color: MUTED }, page);
    doc.line(doc.margin, 789, doc.margin + doc.width, 789, RULE, 0.5, page);
    doc.line(doc.margin, 47, doc.margin + doc.width, 47, RULE, 0.5, page);
    const footer = caseUrl && caseUrl.length < 70 ? `Generated with Sniffer · ${caseUrl}` : `Generated with Sniffer · case ${c.caseId}`;
    doc.textAt(doc.margin, 32, footer, { size: 8, color: MUTED }, page);
    doc.textAt(doc.margin + doc.width - 115, 32, "Contents", { size: 8, color: ACCENT }, page);
    doc.link(doc.margin + doc.width - 118, 28, 43, 14, { id: "guide" }, page);
    doc.textAt(doc.margin + doc.width - 62, 32, `page ${i + 1} of ${count}`, { size: 8, color: MUTED }, page);
  });
}

/** The case report's chart renderer, also used by the offline proof sheet. */
export function drawLaunchSpark(doc, chart) {
  const H = 14, P = 3;
  const x0 = doc.margin + 12;
  const textX = x0 + (WINDOW_DAYS + 1) * P + 8;
  const label = `${sparkLabel(chart)}${chart.pool_url ? " · pool on GeckoTerminal" : ""}`;
  /* Courier at 8 pt: wrap long histories inside the remaining width. */
  const lines = wrap(label, Math.floor((doc.margin + doc.width - textX) / (8 * 0.6)));
  const height = Math.max(H + 9, lines.length * 11 + 6);
  doc.need(height);
  const base = doc.y - H - 2;
  const columns = sparkColumns(chart.points, { height: H, pitch: P, gap: 1 });
  const top = Math.max(0, ...columns.map(c => c.permille));
  doc.line(x0, base, x0 + (WINDOW_DAYS + 1) * P, base, RULE, 0.5);
  for (const d of [1, 7, 30]) doc.line(x0 + d * P + 1, base, x0 + d * P + 1, base - 2.5, MUTED, 0.5);
  for (const c of columns) doc.rect(x0 + c.x, base, c.w, c.h, c.permille === top ? INK : MUTED);
  lines.forEach((line, i) => doc.textAt(textX, doc.y - 10 - i * 11, line, { size: 8, color: MUTED }));
  doc.y -= height;
}
