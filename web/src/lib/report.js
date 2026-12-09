/* The case report as a PDF: the detailed version of the case. The screen keeps what answers each node's
   question (step 9); this keeps everything the case says: the answer's checks and timeline, every row,
   every launch, every note, and the evidence by id. Read through the API, with Sniffer's mark on every
   page and its name in the file's metadata. Nothing is added that the case does not say. */
import { ICON_PATH } from "../components/Brand.jsx";
import { layoutHolderMap } from "./holder-map.js";
import { PdfDoc, wrap } from "./pdf.js";
import { deriveSignals } from "./signals.js";
import { sparkColumns, sparkLabel, WINDOW_DAYS } from "./survival.js";

const BLACK = [0.06, 0.06, 0.06];
const GRAY = [0.42, 0.43, 0.43];
const LIGHT = [0.85, 0.86, 0.86];
/* The screen's two warnings, darkened for paper: amber not proven yet, red looks off. */
const AMBER = [0.72, 0.48, 0.02];
const RED = [0.78, 0.18, 0.13];
const LEVEL = { fact: "FACT", indication: "INDICATION", hypothesis: "HYPOTHESIS", weak: "WEAK" };
/* One name per mark, as on the stage: the level's own word heads its block, whatever the contract titles it. */
const LEVEL_WORD = { fact: "Facts", indication: "Indications", hypothesis: "Hypotheses", weak: "Weak links" };
const SITE = "sniffer";
/* The answer's checks, as the screen names them. */
const CHECK = [["off", "Looks off"], ["ctx", "Needs context"], ["ok", "Looks fine"]];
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
  /* Listed by id, as the lines cite them: E-01 to E-16, then S-01. */
  evidence.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));

  /* The answer's checks: the API's lines where it has the whole case (C26), derived from the modules
     otherwise, as on the screen. */
  const payloads = Object.fromEntries(Object.entries(modules).map(([m, v]) => [m, v.data]));
  let signals = deriveSignals(payloads, kase.data.modules || {});
  if (typeof api.getSignals === "function") {
    const res = await api.getSignals(c.caseId).catch(() => null);
    if (res?.ok && res.data.complete && res.data.items.length > 0) signals = { ...signals, items: res.data.items };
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
    title: `Sniffer case ${c.caseId}${symbol ? ` · ${symbol}` : ""}`,
    author: "Sniffer",
    subject: `Sniffer onchain research case file${name ? ` for ${name}` : ""}. Evidence-backed; no verdicts, no trading advice.`,
    keywords: ["Sniffer", "Solana", `case ${c.caseId}`, mint].filter(Boolean),
    creator: `Sniffer${c.url ? ` (${c.url})` : ""}`,
    producer: "Sniffer report",
  });

  /* ---- cover --------------------------------------------------------------------------------------- */
  doc.pixels(ICON_PATH, doc.margin, doc.y + 8, 3.2, BLACK);
  doc.textAt(doc.margin + 64, doc.y - 14, SITE, { size: 22, bold: true, color: BLACK });
  doc.textAt(doc.margin + 64, doc.y - 30, "Onchain research, in one place.", { size: 9, color: GRAY });
  doc.space(70);
  doc.text(`Case ${c.caseId}${name ? ` · ${name}` : ""}${symbol && !name.includes(symbol) ? ` ${symbol}` : ""}`, { size: 16, bold: true, gap: 6 });
  doc.text(`Mint ${mint}`, { size: 9, color: GRAY });
  if (kase.data.opened_at) doc.text(`Opened ${minute(kase.data.opened_at)} · read ${minute(readAt)}`, { size: 9, color: GRAY });
  doc.text(`Report generated ${minute(generated)} with Sniffer.`, { size: 9, color: GRAY, gap: caseUrl ? 3 : 10 });
  if (caseUrl) doc.text(`Open the case, with every piece of evidence: ${caseUrl}`, { size: 9, color: GRAY, gap: 10 });
  if (c.demo) {
    doc.text("FICTIONAL DEMO DATA. This is the demo case: every token, address and amount in it is invented.", { size: 11, bold: true, gap: 10 });
  }
  doc.text("How to read it: every statement carries its evidence level (FACT: a transaction proves it; INDICATION: a consistent pattern, an alternative remains; HYPOTHESIS: one missing fact would confirm it; WEAK: timing or a shared service only) and the evidence ids it rests on, listed at the end with their transactions. What could not be checked is listed as such. Sniffer gives no verdicts and no trading advice.", { size: 8.5, color: GRAY, gap: 14 });


  const heading = text => {
    /* Keep a section heading with the first lines of its content. */
    doc.need(70);
    doc.space(8);
    doc.line(doc.margin, doc.y, doc.margin + doc.width, doc.y, LIGHT, 0.8);
    doc.space(4);
    doc.text(text, { size: 12, bold: true, gap: 6 });
  };
  const leveled = (level, text, ids) => doc.text(`${LEVEL[level] ?? String(level).toUpperCase()}  ${text}${evs(ids)}`, { size: 9, gap: 4 });
  const kv = rows => rows.forEach(r => doc.text(`${r.k}: ${r.v}${r.note ? ` (${r.note})` : ""}${evs(r.ev)}`, { size: 9, gap: 2 }));
  /* Two states, as on the screen: still open, or a source that was not read. */
  const gaps = list => list.forEach(g => doc.text(`${/not read|partial/.test(g.tag || "") ? "NOT READ" : "OPEN"}  ${g.text}${evs(g.ev)}`, { size: 9, color: GRAY, gap: 3 }));
  const note = t => { if (t) doc.text(t, { size: 8.5, color: GRAY, gap: 6 }); };
  /* CoinGecko's attribution, at 10 pt or more (its terms 4.3; ADR 0037), under each section that shows its data. */
  const COINGECKO = "Market history: Powered by CoinGecko (coingecko.com).";

  /* ---- summary -------------------------------------------------------------------------------------- */
  const sum = modules.summary?.data;
  if (sum) {
    heading("Summary");
    for (const [kind, title] of CHECK) {
      const lines = signals.items.filter(s => s.kind === kind);
      if (!lines.length) continue;
      doc.text(`${title} · ${lines.length}`, { size: 10, bold: true, gap: 3 });
      for (const s of lines) {
        if (s.level) leveled(s.level, s.title, s.ev);
        else doc.text(`${s.title}${evs(s.ev)}`, { size: 9, gap: 4 });
        if (s.why) doc.text(s.why, { size: 8.5, color: GRAY, indent: 12, gap: 4 });
      }
    }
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
    /* The case's timeline, when the social history does not carry it (there it is printed in full). */
    if (!modules.social?.data?.timeline?.length && signals.timeline.length) {
      doc.text("Timeline · UTC", { size: 10, bold: true, gap: 3 });
      signals.timeline.forEach(t => doc.text(`${t.when}  ${t.text}${evs(t.ev)}${t.note ? ` (${t.note})` : ""}`, { size: 8.5, gap: 1 }));
      doc.space(4);
    }
    note(sum.note);
  }

  /* ---- overview ------------------------------------------------------------------------------------- */
  if (ov) {
    heading("Token overview");
    kv(ov.token || []);
    if ((modules.overview?.meta?.sources || []).includes("coingecko")) doc.text(COINGECKO, { size: 10, color: GRAY, gap: 6 });
    (ov.findings || []).forEach(f => leveled(f.level, f.text, f.ev));
    gaps(ov.gaps || []);
  }

  /* ---- holders -------------------------------------------------------------------------------------- */
  const h = modules.holders?.data;
  if (h) {
    heading("Holder connections");
    if (h.holders) doc.text(h.holders, { size: 9, gap: 4 });
    (h.supply || []).forEach(s => doc.text(`${s.pct}%  ${s.label}`, { size: 9, gap: 1 }));
    doc.space(8);
    if (Object.keys(h.nodes || {}).length) drawHolderMap(doc, h);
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
    if (dep.pattern?.criterion) doc.text(dep.pattern.criterion, { size: 8.5, color: GRAY, indent: 12, gap: 4 });
    if (dep.launches?.length) doc.text("Tokens created by this address", { size: 10, bold: true, gap: 3 });
    (dep.launches || []).forEach(l => {
      doc.text(`${l.token} · created ${l.created} · peak ${l.peak} · now ${l.now}${l.active ? ` · ${l.active}` : ""} · dev ${l.dev} · promoted by ${l.by || "no linked account"}`, { size: 8.5, gap: 1 });
      if (l.chart) drawLaunchSpark(doc, l.chart);
    });
    /* CoinGecko's attribution goes next to its data (its terms 4.3; ADR 0037). */
    if ((modules.deployer?.meta?.sources || []).includes("coingecko")) doc.text(COINGECKO, { size: 10, color: GRAY, gap: 6 });
    note(dep.attribution);
    if (dep.connections?.length) doc.text("Documented connections", { size: 10, bold: true, gap: 3 });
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
    if (soc.timeline?.length) doc.text("Posts against onchain events · UTC", { size: 10, bold: true, gap: 3 });
    for (const r of soc.timeline || []) {
      const said = [r.onchain ? `chain: ${r.onchain}${evs(r.onEv)}` : "", r.account ? `account: ${r.account}${evs(r.accEv)}${r.gone ? " (deleted)" : ""}` : ""].filter(Boolean).join(" · ");
      doc.text(`${r.when}  ${said}`, { size: 8.5, gap: 1 });
      if (r.accNote) doc.text(r.accNote, { size: 8, color: GRAY, indent: 12, gap: 2 });
    }
    gaps(soc.gaps || []);
    note(soc.note);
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
    const linked = `Generated with Sniffer · ${caseUrl}`;
    const footer = caseUrl && linked.length <= 100 ? linked : `Generated with Sniffer · case ${c.caseId} · read ${minute(readAt)}`;
    doc.textAt(doc.margin, 32, footer, { size: 7.5, color: GRAY }, page);
    doc.textAt(doc.margin + doc.width - 60, 32, `page ${i + 1} of ${count}`, { size: 7.5, color: GRAY }, page);
  });
  const file = `sniffer-case-${c.caseId}${symbol ? `-${symbol.replace(/[^A-Za-z0-9]/g, "")}` : ""}.pdf`;
  return { bytes, file };
}

/* The holder map on paper: the screen's layout (lib/holder-map.js) at Courier 7 pt, in ink. A level is the
   wire's shape, as on the screen: fact solid black, indication dashed, hypothesis dotted, weak sparse and
   light. Wider or taller than the room left, it is drawn smaller, never cut. */
const PAPER = {
  size: 7, cw: 7 * 0.6, lh: 8.6, padX: 4, padY: 2.6, bar: 1.6, trunk: 8, bracket: 5, gap: 0.4, minGutter: 34,
  labelChars: 16, rowGap: 12, band: 12, looseGap: 7, margin: 2,
};
const WIRE = {
  fact: { color: BLACK, width: 0.9 },
  indication: { color: AMBER, width: 0.8, dash: [3, 2] },
  hypothesis: { color: AMBER, width: 0.9, dash: [0.1, 2], round: true },
  weak: { color: [0.62, 0.63, 0.63], width: 0.8, dash: [0.1, 2.6], round: true },
};
const MAP_LEVELS = ["fact", "indication", "hypothesis", "weak"];

function drawHolderMap(doc, h) {
  const map = layoutHolderMap(h, PAPER);
  const room = 841.89 - doc.top - doc.bottom - 40;
  const s = Math.min(1, doc.width / map.width, room / map.height);
  doc.need(map.height * s + 24);
  const ox = doc.margin, oy = doc.y;
  const X = x => ox + (x - map.x) * s;
  const Y = y => oy - (y - map.y) * s;
  const m = map.metrics;
  const size = m.size * s;
  const cw = m.cw * s;
  const text = (x, y, t, color = BLACK, anchor = "start") =>
    doc.textAt(anchor === "end" ? x - t.length * cw : x, y, t, { size, color });

  /* The cluster's frame, its name on its top edge over a patch of paper. */
  if (map.frame) {
    const f = map.frame;
    const ink = f.off ? RED : GRAY;
    doc.strokeRect(X(f.x), Y(f.y + f.h), f.w * s, f.h * s, { color: ink, width: f.off ? 0.7 : 0.5, dash: [2.5, 2] });
    doc.rect(X(f.x + m.padX) - 3, Y(f.y) - size * 0.5, f.label.length * cw + 6, size, [1, 1, 1]);
    text(X(f.x + m.padX), Y(f.y) - size * 0.32, f.label, ink);
  }
  if (map.looseHead) text(X(map.looseHead.x), Y(map.looseHead.y), "No link found", GRAY);

  /* The wires, their arrowheads where the title says the value moved, their reasons on their branches. */
  const head = (tip, from, color) => {
    const dx = tip[0] - from[0], dy = tip[1] - from[1], len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len, l = 3.6 * s, w = 1.7 * s;
    doc.polygon([tip, [tip[0] - ux * l - uy * w, tip[1] - uy * l + ux * w], [tip[0] - ux * l + uy * w, tip[1] - uy * l - ux * w]], color);
  };
  for (const w of map.wires) {
    const style = WIRE[w.level] || WIRE.weak;
    const pts = w.points.map(([x, y]) => [X(x), Y(y)]);
    doc.polyline(pts, { ...style, width: style.width * Math.max(s, 0.7) });
    if (w.end) head(pts[pts.length - 1], pts[pts.length - 2], style.color);
    if (w.start) head(pts[0], pts[1], style.color);
    const color = w.level === "fact" ? BLACK : style.color;
    w.label.lines.forEach((line, i) => text(X(w.label.x), Y(w.label.y + i * m.lh), line, color, w.label.anchor));
  }

  /* The windows: name, role and share, and the share as a bar, the cluster's in black. */
  for (const b of map.boxes) {
    const zero = b.kind === "zero";
    const strong = b.kind === "clu" || b.kind === "fund";
    doc.strokeRect(X(b.x), Y(b.y + b.h), b.w * s, b.h * s,
      { color: zero ? GRAY : strong ? BLACK : [0.55, 0.56, 0.56], width: b.kind === "fund" ? 1.1 : strong ? 0.7 : 0.5, ...(zero ? { dash: [1.5, 1.5] } : {}) });
    const base = b.y + m.padY + m.size * 0.8;
    text(X(b.x + m.padX), Y(base), b.name, zero || b.kind === "known" ? GRAY : BLACK);
    if (b.role) text(X(b.x + m.padX), Y(base + m.lh), b.role, GRAY);
    text(X(b.x + b.w - m.padX), Y(base + m.lh), b.pct, zero ? GRAY : BLACK, "end");
    if (b.bar > 0) {
      const ink = b.kind === "clu" ? BLACK : b.kind === "known" ? [0.72, 0.73, 0.73] : GRAY;
      doc.rect(X(b.x + 1), Y(b.y + b.h - 1), Math.max(1, (b.w - 2) * b.bar * s), m.bar * s, ink);
    }
  }
  doc.y = oy - map.height * s - 6;

  /* The key: only the levels this map draws. */
  const levels = MAP_LEVELS.filter(l => map.wires.some(w => w.level === l));
  if (levels.length) {
    let x = doc.margin;
    const y = doc.y - 4;
    for (const l of levels) {
      doc.polyline([[x, y + 2.4], [x + 16, y + 2.4]], WIRE[l]);
      doc.textAt(x + 20, y, l, { size: 7.5, color: GRAY });
      x += 20 + l.length * 4.5 + 16;
    }
    doc.y = y - 12;
  }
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
  doc.line(x0, base, x0 + (WINDOW_DAYS + 1) * P, base, LIGHT, 0.5);
  for (const d of [1, 7, 30]) doc.line(x0 + d * P + 1, base, x0 + d * P + 1, base - 2.5, GRAY, 0.5);
  for (const c of columns) doc.rect(x0 + c.x, base, c.w, c.h, c.permille === top ? BLACK : GRAY);
  lines.forEach((line, i) => doc.textAt(textX, doc.y - 10 - i * 11, line, { size: 8, color: GRAY }));
  doc.y -= height;
}
