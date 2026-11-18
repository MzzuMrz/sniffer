/* The case report as a PDF: what the case shows, read through the API, with Threadline's mark on every
   page and its name in the file's metadata. Built in the browser from the same answers the page shows;
   nothing is added that the case does not say. */
import { ICON_PATH } from "../components/Brand.jsx";
import { PdfDoc } from "./pdf.js";

const BLACK = [0.06, 0.06, 0.06];
const GRAY = [0.42, 0.43, 0.43];
const LIGHT = [0.85, 0.86, 0.86];
const LEVEL = { fact: "FACT", indication: "INDICATION", hypothesis: "HYPOTHESIS", weak: "WEAK" };
/* One name per mark, as on the stage: the level's own word heads its block, whatever the contract titles it. */
const LEVEL_WORD = { fact: "Facts", indication: "Indications", hypothesis: "Hypotheses", weak: "Weak links" };
const SITE = "threadline";
const MAX_EVIDENCE = 80;

const minute = iso => (typeof iso === "string" ? `${iso.slice(0, 16).replace("T", " ")} UTC` : "");
const evs = ids => (ids && ids.length ? ` [${ids.join(", ")}]` : "");

/** Every evidence id a payload cites, in order of appearance. */
function citedIds(value, into = new Set()) {
  if (Array.isArray(value)) value.forEach(v => citedIds(v, into));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if ((k === "ev" || k === "noteEv" || k === "onEv" || k === "accEv") && Array.isArray(v)) v.forEach(id => into.add(id));
      else citedIds(v, into);
    }
  }
  return into;
}

/**
 * Reads the case through the API and returns the PDF and a file name.
 * @param {object} api  the page's API client (mock or real)
 * @param {{ caseId: string, demo: boolean, title?: string, mint?: string, url?: string }} c
 */
export async function buildCaseReport(api, c) {
  const kase = await api.getCase(c.caseId);
  if (!kase.ok) throw new Error(kase.error.message);
  const modules = {};
  for (const m of ["overview", "summary", "holders", "security", "deployer", "funding", "social"]) {
    const res = await api.getModule(c.caseId, m);
    if (res.ok) modules[m] = { data: res.data, meta: res.meta };
  }
  const ids = [...citedIds(Object.values(modules).map(m => m.data))].slice(0, MAX_EVIDENCE);
  const evidence = [];
  for (const id of ids) {
    const res = await api.getEvidence(c.caseId, id);
    if (res.ok) evidence.push(res.data);
  }

  const ov = modules.overview?.data;
  const symbol = ov?.symbol || "";
  const name = ov?.name || c.title || "";
  const mint = kase.data.mint || c.mint || "";
  const readAt = kase.meta?.read_at;
  const generated = new Date().toISOString();
  /* Where the case opens, with every piece of evidence one click away: on the cover and in each footer. */
  const caseUrl = c.url ? `${c.url.replace(/\/+$/, "")}/?case=${encodeURIComponent(c.caseId)}` : "";

  const doc = new PdfDoc({
    title: `Threadline case ${c.caseId}${symbol ? ` · ${symbol}` : ""}`,
    author: "Threadline",
    subject: `Threadline onchain research case file${name ? ` for ${name}` : ""}. Evidence-backed; no verdicts, no trading advice.`,
    keywords: ["Threadline", "Solana", `case ${c.caseId}`, mint].filter(Boolean),
    creator: `Threadline${c.url ? ` (${c.url})` : ""}`,
    producer: "Threadline report",
  });

  /* ---- cover --------------------------------------------------------------------------------------- */
  doc.pixels(ICON_PATH, doc.margin, doc.y + 8, 3.2, BLACK);
  doc.textAt(doc.margin + 64, doc.y - 14, SITE, { size: 22, bold: true, color: BLACK });
  doc.textAt(doc.margin + 64, doc.y - 30, "Onchain research, in one place.", { size: 9, color: GRAY });
  doc.space(70);
  doc.text(`Case ${c.caseId}${name ? ` · ${name}` : ""}${symbol && !name.includes(symbol) ? ` ${symbol}` : ""}`, { size: 16, bold: true, gap: 6 });
  doc.text(`Mint ${mint}`, { size: 9, color: GRAY });
  if (kase.data.opened_at) doc.text(`Opened ${minute(kase.data.opened_at)} · read ${minute(readAt)}`, { size: 9, color: GRAY });
  doc.text(`Report generated ${minute(generated)} with Threadline.`, { size: 9, color: GRAY, gap: caseUrl ? 3 : 10 });
  if (caseUrl) doc.text(`Open the case, with every piece of evidence: ${caseUrl}`, { size: 9, color: GRAY, gap: 10 });
  if (c.demo) {
    doc.text("FICTIONAL DEMO DATA. This is the demo case: every token, address and amount in it is invented.", { size: 11, bold: true, gap: 10 });
  }
  doc.text("How to read it: every statement carries its evidence level (FACT: a transaction proves it; INDICATION: a consistent pattern, an alternative remains; HYPOTHESIS: one missing fact would confirm it; WEAK: timing or a shared service only) and the evidence ids it rests on, listed at the end with their transactions. What could not be checked is listed as such. Threadline gives no verdicts and no trading advice.", { size: 8.5, color: GRAY, gap: 14 });

  const heading = text => {
    doc.need(40);
    doc.space(8);
    doc.line(doc.margin, doc.y, doc.margin + doc.width, doc.y, LIGHT, 0.8);
    doc.space(4);
    doc.text(text, { size: 12, bold: true, gap: 6 });
  };
  const leveled = (level, text, ids) => doc.text(`${LEVEL[level] ?? String(level).toUpperCase()}  ${text}${evs(ids)}`, { size: 9, gap: 4 });
  const kv = rows => rows.forEach(r => doc.text(`${r.k}: ${r.v}${r.note ? ` (${r.note})` : ""}${evs(r.ev)}`, { size: 9, gap: 2 }));
  const gaps = list => list.forEach(g => doc.text(`OPEN  ${g.text}${evs(g.ev)}`, { size: 9, color: GRAY, gap: 3 }));

  /* ---- summary -------------------------------------------------------------------------------------- */
  const sum = modules.summary?.data;
  if (sum) {
    heading("Summary");
    for (const block of sum.blocks || []) {
      doc.text(LEVEL_WORD[block.level] || block.title, { size: 10, bold: true, gap: 3 });
      for (const item of block.items || []) {
        leveled(block.level, item.text, item.ev);
        if (item.why) doc.text(item.why, { size: 8.5, color: GRAY, indent: 12, gap: 4 });
      }
    }
    if (sum.gaps?.length) {
      doc.text("Still to check", { size: 10, bold: true, gap: 3 });
      gaps(sum.gaps);
    }
  }

  /* ---- overview ------------------------------------------------------------------------------------- */
  if (ov) {
    heading("Token overview");
    kv(ov.token || []);
    (ov.findings || []).forEach(f => leveled(f.level, f.text, f.ev));
    gaps(ov.gaps || []);
  }

  /* ---- holders -------------------------------------------------------------------------------------- */
  const h = modules.holders?.data;
  if (h) {
    heading("Holder connections");
    if (h.holders) doc.text(h.holders, { size: 9, gap: 4 });
    (h.supply || []).forEach(s => doc.text(`${s.pct}%  ${s.label}`, { size: 9, gap: 1 }));
    doc.space(4);
    kv(h.groups || []);
    if (h.links?.length) doc.text("Links", { size: 10, bold: true, gap: 3 });
    for (const l of h.links || []) {
      leveled(l.level, `${l.title} · ${l.type}`, l.ev);
      if (l.reason) doc.text(l.reason, { size: 8.5, indent: 12, gap: 1 });
      if (l.caveat) doc.text(l.caveat, { size: 8.5, color: GRAY, indent: 12, gap: 4 });
    }
  }

  /* ---- security ------------------------------------------------------------------------------------- */
  const sec = modules.security?.data;
  if (sec) {
    heading("Token security");
    for (const ch of sec.checks || []) {
      doc.text(`${ch.name}: ${ch.result} (${ch.state})`, { size: 9, bold: true, gap: 1 });
      if (ch.text) doc.text(ch.text, { size: 8.5, indent: 12, gap: 1 });
      if (ch.source) doc.text(ch.source, { size: 8, color: GRAY, indent: 12, gap: 4 });
    }
  }

  /* ---- deployer ------------------------------------------------------------------------------------- */
  const dep = modules.deployer?.data;
  if (dep) {
    heading("Deployer research");
    if (dep.address) doc.text(`Deployer ${dep.address}`, { size: 9, gap: 3 });
    kv(dep.profile || []);
    if (dep.pattern?.text) leveled(dep.pattern.level, dep.pattern.text, dep.pattern.ev);
    (dep.launches || []).forEach(l => doc.text(`${l.token} · created ${l.created} · peak ${l.peak} · now ${l.now} · dev ${l.dev}`, { size: 8.5, gap: 1 }));
    (dep.connections || []).forEach(x => leveled(x.level, x.text, x.ev));
  }

  /* ---- funding -------------------------------------------------------------------------------------- */
  const fund = modules.funding?.data;
  if (fund?.groups?.length) {
    heading("Funding trace");
    for (const g of fund.groups) {
      doc.text(g.label, { size: 10, bold: true, gap: 3 });
      for (const hop of g.hops || []) {
        doc.text(`${hop.when}  ${hop.from} -> ${hop.to}  ${hop.amount ?? ""}${evs(hop.ev)}`, { size: 8.5, gap: 1 });
        if (hop.note) doc.text(hop.note, { size: 8, color: GRAY, indent: 12, gap: 2 });
      }
    }
  }

  /* ---- social --------------------------------------------------------------------------------------- */
  const soc = modules.social?.data;
  if (soc) {
    heading("Social history");
    if (soc.account_id) doc.text(soc.account_id, { size: 9, gap: 3 });
    kv(soc.account || []);
    (soc.handles || []).forEach(x => doc.text(`${x.date}  ${x.text}`, { size: 8.5, gap: 1 }));
    gaps(soc.gaps || []);
  }

  /* ---- evidence ------------------------------------------------------------------------------------- */
  if (evidence.length) {
    heading("Evidence");
    for (const e of evidence) {
      doc.text(`${e.id}  ${e.at} UTC  ${e.text}`, { size: 8.5, gap: 1 });
      if (e.ref) doc.text(`${e.kind === "tx" ? "transaction " : ""}${e.ref}`, { size: 8, color: GRAY, indent: 12, gap: 3 });
    }
  }

  const bytes = doc.build((page, i, count) => {
    /* Every page: the mark and the name at the top, the case and the page at the bottom. */
    const top = 841.89 - 30;
    doc.pixels(ICON_PATH, doc.margin, top + 4, 1.1, BLACK, page);
    doc.textAt(doc.margin + 24, top - 10, SITE, { size: 10, bold: true, color: BLACK }, page);
    doc.textAt(doc.margin + doc.width - 210, top - 10, `case ${c.caseId}${c.demo ? " · demo, fictional data" : ""}`, { size: 8, color: GRAY }, page);
    doc.line(doc.margin, top - 18, doc.margin + doc.width, top - 18, LIGHT, 0.6, page);
    doc.line(doc.margin, 44, doc.margin + doc.width, 44, LIGHT, 0.6, page);
    /* Courier at 7.5 pt: about 100 characters fit before the page number; a longer link keeps the plain footer. */
    const linked = `Generated with Threadline · ${caseUrl}`;
    const footer = caseUrl && linked.length <= 100 ? linked : `Generated with Threadline · case ${c.caseId} · read ${minute(readAt)}`;
    doc.textAt(doc.margin, 32, footer, { size: 7.5, color: GRAY }, page);
    doc.textAt(doc.margin + doc.width - 60, 32, `page ${i + 1} of ${count}`, { size: 7.5, color: GRAY }, page);
  });
  const file = `threadline-case-${c.caseId}${symbol ? `-${symbol.replace(/[^A-Za-z0-9]/g, "")}` : ""}.pdf`;
  return { bytes, file };
}

/** Hands the file to the browser as a download. */
export function download(bytes, file) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
