/* The case report as a PDF: the detailed version of the case. The screen keeps what answers each node's
   question (step 9); this keeps everything the case says: the answer's checks and timeline, every row,
   every launch, every note, and the evidence by id. Read through the API, with Sniffer's mark on every
   page and its name in the file's metadata. Nothing is added that the case does not say. */
import { layoutHolderMap } from "./holder-map.js";
import { PdfDoc } from "./pdf.js";
import { deriveSignals } from "./signals.js";
import { renderReport } from "./report-layout.js";

const BLACK = [0.06, 0.06, 0.06];
const GRAY = [0.42, 0.43, 0.43];
const LIGHT = [0.85, 0.86, 0.86];
/* The screen's two warnings, darkened for paper: amber not proven yet, red looks off. */
const AMBER = [0.72, 0.48, 0.02];
const RED = [0.78, 0.18, 0.13];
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
  const buildId = kase.meta?.build_id;
  const options = buildId ? { buildId } : {};
  const missing = [];
  const sameBuild = res => {
    if (res.ok && buildId && res.meta?.build_id !== buildId) throw new Error("The report received data from another build. Export again once the case has finished.");
    return res;
  };
  const modules = {};
  for (const m of ["overview", "summary", "holders", "security", "deployer", "funding", "social"]) {
    const res = sameBuild(await api.getModule(c.caseId, m, options));
    if (res.ok) modules[m] = { data: res.data, meta: res.meta };
    else missing.push(`Module ${m}: ${res.error?.message || "unavailable"}`);
  }
  /* The answer's checks: the API's lines where it has the whole case (C26), derived from the modules
     otherwise, as on the screen. */
  const payloads = Object.fromEntries(Object.entries(modules).map(([m, v]) => [m, v.data]));
  let signals = deriveSignals(payloads, kase.data.modules || {});
  if (typeof api.getSignals === "function") {
    const res = await api.getSignals(c.caseId, options).then(sameBuild);
    if (res?.ok && res.data.complete && res.data.items.length > 0) signals = { ...signals, items: res.data.items };
  }

  const ids = [...citedIds([...Object.values(modules).map(m => m.data), signals.items])];
  const evidence = [];
  for (const id of ids) {
    const res = sameBuild(await api.getEvidence(c.caseId, id, { ...options, waitForRateLimit: true }));
    if (!res.ok) throw new Error(`Evidence ${id} could not be read: ${res.error?.message || "unavailable"}`);
    if (res.data?.id !== id) throw new Error(`Evidence ${id} returned a different ID`);
    const record = res.data;
    const signatures = new Set(record.signatures);
    if (record.movements?.some(move => !signatures.has(move.signature))) {
      throw new Error(`Evidence ${id} contains a movement from an uncited transaction`);
    }
    evidence.push(record);
  }
  /* Listed by id, as the lines cite them: E-01 to E-16, then S-01. */
  evidence.sort((a, b) => a.id.localeCompare(b.id, "en", { numeric: true }));


  const ov = modules.overview?.data;
  const symbol = ov?.symbol || "";
  const name = ov?.name || c.title || "";
  const mint = kase.data.mint || c.mint || "";
  const generated = new Date().toISOString();
  /* Where the case opens, with every piece of evidence one click away: on the cover and in each footer. */
  let publicBase = import.meta.env?.VITE_SITE_URL || c.url || "";
  try {
    const parsed = new URL(publicBase);
    if (!/^https?:$/.test(parsed.protocol) || /^(localhost|127\.|0\.|\[::1\]|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(parsed.hostname)) publicBase = "";
  } catch { publicBase = ""; }
  const caseUrl = publicBase ? `${publicBase.replace(/\/+$/, "")}/?case=${encodeURIComponent(c.caseId)}` : "";

  const doc = new PdfDoc({
    title: `Sniffer case ${c.caseId}${symbol ? ` · ${symbol}` : ""}`,
    author: "Sniffer",
    subject: `Sniffer onchain research case file${name ? ` for ${name}` : ""}. Evidence-backed; no verdicts, no trading advice.`,
    keywords: ["Sniffer", "Solana", `case ${c.caseId}`, mint].filter(Boolean),
    creator: `Sniffer${publicBase ? ` (${publicBase})` : ""}`,
    producer: "Sniffer report",
    font: "sans", evidenceLinks: true, margin: 44, top: 78, bottom: 62,
  });

  const bytes = renderReport(doc, { c, kase, modules, signals, evidence, missing, buildId, caseUrl, generated, name, symbol, mint, drawHolderMap });
  const file = `sniffer-case-${c.caseId}${symbol ? `-${symbol.replace(/[^A-Za-z0-9]/g, "")}` : ""}.pdf`;
  return { bytes, file, attachments: doc.attachments };
}

/* The holder map on paper: the screen's layout (lib/holder-map.js) at Courier 9 pt, in ink. A level is the
   wire's shape, as on the screen: fact solid black, indication dashed, hypothesis dotted, weak sparse and
   light. Wider or taller than the room left, it is drawn smaller, never cut. */
const PAPER = {
  size: 9, cw: 9 * 0.6, lh: 11, padX: 4, padY: 2.6, bar: 1.6, trunk: 8, bracket: 5, gap: 0.4, minGutter: 34,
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
  // Long custody descriptions belong in the account register, not inside a graph node.
  const nodes = Object.fromEntries(Object.entries(h.nodes).map(([key, node]) => {
    const custody = h.custody?.find(c => key === `${c.token_account.slice(0, 4)}…${c.token_account.slice(-4)}`);
    return [key, { ...node, label: node.label.replace(/, <0\.01%/, ""), ...(custody ? { label: `${key} (${custody.category})` } : {}) }];
  }));
  const map = layoutHolderMap({ ...h, nodes }, PAPER);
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
    doc.textAt(anchor === "end" ? x - t.length * cw : x, y, t, { size, color, font: "mono" });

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
    text(X(b.x + b.w - m.padX), Y(base + m.lh), h.nodes[b.key]?.label?.includes("<0.01%") ? "<0.01%" : b.pct, zero ? GRAY : BLACK, "end");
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

// Shared with the offline proof sheet.
export { drawLaunchSpark } from "./report-layout.js";
