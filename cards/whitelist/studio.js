/* The whitelist studio: Sniffer's own art (the logotype, the cat, the sky, the ground, the MUD heads) laid out
   for X. One page, many kinds: ?kind=…&w=…&h=…&url=…  render.mjs screenshots the stills and steps the video
   through window.renderAt(t). The block art comes straight from the app: web/src/lib/blockart.js, the cat's
   frames, the nose's frames and the logotype's LOGO (served by render.mjs from Logotype.jsx). */
import { CELL_W, CELL_H, blockPaths, gridOf } from "/web/src/lib/blockart.js";
import { CAT } from "/web/src/components/cat-frames.js";
import { NOSE, NOSE_COLS } from "/web/src/components/nose-frames.js";
import { LOGO } from "/gen/logo.js";

const Q = new URLSearchParams(location.search);
const KIND = Q.get("kind") || "post-announce";
const W = Number(Q.get("w") || 1920), H = Number(Q.get("h") || 1080);
const FMT = W / H > 2 ? "band" : W / H > 1.2 ? "wide" : W / H < 0.95 ? "tall" : "square";
const CTA = Q.get("url") || "sniffer.mmrzz.com";

const stage = document.getElementById("stage");
stage.style.width = `${W}px`;
stage.style.height = `${H}px`;
document.body.classList.add(`k-${KIND.replace(/-(wide|tall)$/, "")}`, `f-${FMT}`);

/* ---------- small helpers ---------- */
const SVG_TAGS = new Set(["svg", "path", "g", "rect", "text", "tspan", "line"]);
function h(tag, props = {}, ...kids) {
  const el = SVG_TAGS.has(tag) ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null) continue;
    if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k === "text") el.textContent = v;
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
const clamp01 = x => Math.max(0, Math.min(1, x));
const ease = x => { x = clamp01(x); return x * x * (3 - 2 * x); };
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
/** The first n characters of a line being typed, and the cursor while it types. */
function typed(text, t, cps = 38) {
  if (t <= 0) return "";
  const n = Math.floor(t * cps);
  return n >= text.length ? text : text.slice(0, n);
}
/* The score's grid (score.py): 170 BPM, drum & bass, cuts on the bar. */
const BPM = 170;
const BAR = 4 * 60 / BPM;

/* ---------- block art (CP437 drawn as VGA pixels, as in the app) ---------- */
function blockArt(rows, cols, cls) {
  const solid = h("path", { class: "solid", "shape-rendering": "crispEdges" });
  const shade = h("path", { class: "shade" });
  const el = h("svg", { class: `blk ${cls}`, viewBox: `0 0 ${cols * CELL_W} ${rows * CELL_H}`, fill: "currentColor", "aria-hidden": "true" }, solid, shade);
  let last = "";
  return {
    el,
    draw(charAt) {
      const p = blockPaths(charAt, rows, cols);
      const key = p.solid + "|" + p.shade;
      if (key === last) return;
      solid.setAttribute("d", p.solid);
      shade.setAttribute("d", p.shade);
      last = key;
    }
  };
}

/* The logotype and its entrance: each cell flickers through ░▒▓ and lands on its block, top rows first
   (Logotype.jsx, the same hash and timing). */
const L_ROWS = LOGO.length;
const L_COLS = Math.max(...LOGO.map(l => [...l].length));
const L_GRID = LOGO.map(l => [...l.padEnd(L_COLS, " ")]);
const RAMP = "░▒▓", ASSEMBLE_S = 1.9;
function logoAt(t, dur = ASSEMBLE_S) {
  const tt = t * (ASSEMBLE_S / dur);
  return (r, c) => {
    const ch = L_GRID[r][c];
    if (ch === " " || tt >= ASSEMBLE_S) return ch;
    const at = 0.1 + (r / L_ROWS) * 0.7 + hash(r, c) * 0.6;
    if (tt < at - 0.35) return " ";
    if (tt < at) return RAMP[Math.floor(hash(c, r + Math.floor(tt * 18)) * RAMP.length)];
    return ch;
  };
}
function logo(cls = "") {
  const art = blockArt(L_ROWS, L_COLS, `logo ${cls}`);
  return { el: art.el, at(t, dur) { art.draw(t == null ? (r, c) => L_GRID[r][c] : logoAt(t, dur)); } };
}
/** One letter of the logotype, cut out of it: the s is rows 4–9, columns 0–11. */
function logoCut(r0, r1, c0, c1, cls) {
  const lines = L_GRID.slice(r0, r1).map(row => row.slice(c0, c1).join(""));
  const art = blockArt(lines.length, c1 - c0, cls);
  art.draw(gridOf(lines, c1 - c0));
  return art.el;
}

/* The gate's cat (cat-frames.js). idle: it watches the sleeper that turns out to be bait; escape: it looks
   up with a "!"; search: it walks with its nose down. */
function catIndex(anim, t, loop = true) {
  const ms = CAT[anim].ms;
  const total = ms.reduce((a, x) => a + x, 0);
  let x = t * 1000;
  if (loop) x = ((x % total) + total) % total;
  for (let i = 0; i < ms.length; i++) {
    if (x < ms[i]) return i;
    x -= ms[i];
  }
  return ms.length - 1;
}
function cat(cls = "", c0 = 0, cols = CAT.cols) {
  const art = blockArt(CAT.rows, cols, `cat ${cls}`);
  return {
    el: art.el,
    show(anim, i) {
      const lines = CAT[anim].frames[i].map(j => [...CAT.lines[j]].slice(c0, c0 + cols).join(""));
      art.draw(gridOf(lines, cols));
    }
  };
}
function nose(cls = "") {
  const art = blockArt(NOSE[0].length, NOSE_COLS, `nose ${cls}`);
  return { el: art.el, show(i) { art.draw(gridOf(NOSE[i], NOSE_COLS)); } };
}

/* ---------- the scene's furniture ---------- */
/* The sky: . * : in the frame's gray, seeded so it is the same in every render, empty around the figures
   (GateScene.jsx). In the video a few stars twinkle. */
class Sky {
  constructor(parent, seed = 142, density = 1) {
    this.pre = h("pre", { class: "stars", "aria-hidden": "true" });
    parent.prepend(this.pre);
    Object.assign(this, { parent, seed, density, grid: [] });
  }
  layout(keepEls) {
    const probe = h("span", { text: "MMMMMMMMMM" });
    this.pre.textContent = "";
    this.pre.append(probe);
    const cw = probe.getBoundingClientRect().width / 10;
    const lh = parseFloat(getComputedStyle(this.pre).lineHeight);
    probe.remove();
    const a = this.parent.getBoundingClientRect();
    const cols = Math.floor(a.width / cw), rows = Math.ceil(a.height / lh);
    const keep = keepEls.filter(Boolean).map(n => n.getBoundingClientRect()).filter(r => r.width > 0)
      .map(r => ({ l: (r.left - a.left) / cw - 2, r: (r.right - a.left) / cw + 2, t: (r.top - a.top) / lh - 1, b: (r.bottom - a.top) / lh + 1 }));
    const rnd = seeded(this.seed), d = this.density;
    this.grid = [];
    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        const v = rnd();
        const free = !keep.some(k => c >= k.l && c <= k.r && r >= k.t && r <= k.b);
        row.push(!free ? " " : v < 0.004 * d ? "*" : v < 0.02 * d ? "." : v < 0.023 * d ? ":" : " ");
      }
      this.grid.push(row);
    }
    this.draw(null);
  }
  draw(t) {
    const f = t == null ? -1 : Math.floor(t * 3);
    this.pre.textContent = this.grid.map((row, r) => row.map((ch, c) => {
      if (ch === " " || f < 0) return ch;
      const v = hash(c * 3.1 + f * 0.37, r * 7.7 + f);
      if (ch === "*") return v < 0.1 ? "+" : v < 0.16 ? "." : "*";
      if (ch === ".") return v < 0.05 ? " " : ".";
      return ch;
    }).join("")).join("\n");
  }
}

/** The ground: an underscore line with its posts, the thread with its nodes, and the MUD's rule. */
function ground() {
  const rnd = seeded(7);
  let low = "\\__o";
  while (low.length < 420) low += rnd() < 0.07 ? (rnd() < 0.35 ? "oo" : "o") : "_";
  const el = h("div", { class: "ground", "aria-hidden": "true" },
    h("p", {}, h("span", { class: "run", text: `_______.____|${"_".repeat(420)}` }), h("span", { text: ".______.. . ..  ." })),
    h("p", {}, h("span", { class: "run", text: low }), h("span", { text: "o,.. . ..   ." })),
    h("p", { class: "rule" }, h("span", { class: "run", text: "-".repeat(420) })));
  return { el, reveal(p) { el.style.clipPath = p >= 1 ? "" : `inset(0 ${(1 - clamp01(p)) * 100}% 0 0)`; } };
}

/** The tube's crop marks: four corners and ticks at the quarters, as on the gate. */
function crop() {
  return h("div", { class: "crop", "aria-hidden": "true" },
    ["c1", "c2", "c3", "c4"].map(c => h("i", { class: c })),
    [25, 50, 75].map(x => [h("i", { class: "tk t", style: { left: `${x}%` } }), h("i", { class: "tk b", style: { left: `${x}%` } })]));
}

/** A head as a MUD prints it: -=( WORD )=-. The marks in teal, the word in white. */
const mud = (text, cls = "") => h("p", { class: `mud ${cls}` }, h("span", { class: "mk", text: "-=( " }), text, h("span", { class: "mk", text: " )=-" }));
const ctaButton = (cls = "") => h("p", { class: `cta ${cls}` }, h("span", { class: "btn" }, h("span", { text: CTA }), h("span", { class: "arr", text: "→" })));
/* The voice: short, a little cryptic, never a sales line. What Sniffer does is said by the art and the evidence. */
const CALL = "Leave your scent.";
const OUT = "The cat's out of the bag.";
/* The line: the whole of it on the header and in the video's opening, one sentence leading each post, and a
   close cousin in the other slots, so no two images say the same thing. */
const LINE = ["Trust no rat.", "Sniff every wallet.", "Follow the cheese.", "Verify onchain."];
const PITCH = [`${LINE[0]} ${LINE[1]}`, `${LINE[2]} ${LINE[3]}`];
const COUSIN = { scent: "every wallet leaves a scent", lie: ["Rats lie.", "Wallets don't."] };

/* ---------- the case: a real, public one on the live site (ifcred9501am, $👍), as it read on 2026-12-13.
   Every line is the case's own wording, with its level and evidence ids. ---------- */
const CASE = { token: "$👍", mint: "28XczUtv3RQzVoK55Vnhyceg9URVpTAeqz9RjUfmpump", deployer: "DGjv…4Qtr", funder: "EHmZ…MtkS", read: "2026-12-13" };
const FINDINGS = [
  { n: "01.", level: "fact", text: "Created on pump.fun on 2026-12-06 at 22:32 UTC; migrated to PumpSwap at 23:32.", ev: "[E-65] [E-143]" },
  { n: "02.", level: "fact", text: `${CASE.funder} sent the deployer 8.04 SOL, 16 minutes before launch.`, ev: "[E-63]" },
  { n: "03.", level: "indication", text: "In 8 of its 15 earlier launches, the deployer sold its entire allocation within 24 hours.", ev: "▸ 33 records" }
];
const RULES = ["No sniff without a source.", "A hunch is called a hunch.", "The gaps stay on the page.", "We don't call rugs.", "We show the claw marks."];
const RULES_STILL = [LINE[3], "No sniff without a source.", "A hunch is called a hunch.", "We don't call rugs.", "We show the claw marks."];
/* Eight of the deployer's fifteen earlier launches, from the case's deployer module and its facts. */
const TRACK = [
  { token: "bunnyJAM", date: "2024-11-09", head: "its first launch · now $2.4K", lines: ["creator sold >99.99% of its initial buy", "within about 1 min"], ev: "[E-04] [E-05]" },
  { token: ":3", date: "2026-10-17", head: "peak $2.07M · traded 41 days", lines: ["creator sold 124.32% of its initial buy", "within about 22.3 h"], ev: "[E-18]…[E-25]" },
  { token: "Ike", date: "2026-10-20", head: "peak $39K · traded 9 days", lines: ["creator sold 100% of its initial buy", "within 17 s"], ev: "[E-26]…[E-28]" },
  { token: "WIZARDS", date: "2026-10-21", head: "peak $6.4K · traded 22 days", lines: ["creator sold 100% of its initial buy", "within 19 s"], ev: "[E-29]…[E-31]" },
  { token: "XD", date: "2026-10-18", head: "peak $56.3K · traded 31 days", lines: ["now $55.2K"] },
  { token: "cabal", date: "2026-10-22", head: "peak $6.9K · traded 27 days", lines: ["now $1.9K"] },
  { token: ":)", date: "2026-11-21", head: "peak $66.2K · traded 1 day", lines: ["now $27.7K"] },
  { token: ":P", date: "2026-11-21", head: "peak $4.5K · launch day only", lines: ["now $35.35"] }
];

/* ---------- blocks: each returns its element and an update(t) for the video (t = null: the final state) ---------- */

/** The gate: the logotype, the cat with its bait, the sky between them, the ground under them. */
function gateBlock({ catAnim = "idle", catFrame = 0 } = {}) {
  const el = h("div", { class: "gate" });
  const art = h("div", { class: "art" });
  const mark = logo("gate-logo");
  const c = cat("gate-cat");
  const g = ground();
  art.append(mark.el, c.el);
  el.append(art, g.el);
  const sky = new Sky(el);
  mark.at(null);
  c.show(catAnim, catFrame);
  return {
    el, sky, mark, cat: c, ground: g,
    layout(extra = []) { sky.layout([mark.el, c.el, g.el, ...extra]); }
  };
}

/** The case's findings, and the thread they draw between the wallets. */
function findingsBlock(title) {
  const el = h("div", { class: "findings" });
  const head = h("div", { class: "fhead" },
    mud(`LIVE CASE · ${CASE.token} · PUMP.FUN`),
    h("h2", { text: title }));
  const items = FINDINGS.map(f => {
    const text = h("span", { class: "ftext" });
    const level = h("p", { class: `level l-${f.level}` }, h("span", { class: f.level === "fact" ? "rule-solid" : "rule-dash" }), ` ${f.level} `, h("span", { class: "ev", text: f.ev }));
    const li = h("li", {}, h("span", { class: "fn", text: f.n }), h("div", {}, h("p", {}, text), level));
    return { li, text, level, full: f.text };
  });
  const list = h("ol", { class: "flist" }, items.map(i => i.li));
  const graph = threadGraph();
  el.append(h("div", { class: "fcol" }, head, list), graph.el);
  return {
    el,
    update(t) {
      // t from the first finding; one finding every bar and a half
      const at = [0, 1.5 * BAR, 3 * BAR];
      items.forEach((it, k) => {
        const lt = t == null ? 99 : t - at[k];
        it.li.style.opacity = lt < 0 ? 0 : 1;
        it.text.textContent = t == null ? it.full : typed(it.full, lt, 70);
        it.level.style.opacity = t == null ? 1 : clamp01((lt - it.full.length / 70 - 0.1) / 0.15);
      });
      graph.update(t == null ? null : t, at);
    }
  };
}

/** The thread: who funded the deployer, what it created, and what its earlier launches show. A fact is a solid
    teal line, an indication a dashed amber one, as the app draws them. */
function threadGraph() {
  const N = {
    funder: { x: 380, y: 70, label: CASE.funder, sub: "funder" },
    dep: { x: 380, y: 290, label: CASE.deployer, sub: "deployer" },
    tok: { x: 175, y: 520, label: CASE.token, sub: "created 2026-12-06" },
    past: { x: 585, y: 520, label: "15 earlier", sub: "launches since 2024" }
  };
  const BW = 230, BH = 70;
  const svg = h("svg", { class: "thread", viewBox: "0 0 760 620", "aria-hidden": "true" });
  const edge = (a, z, label, ev, step, lx, ly, level = "fact", anchor = "start") => {
    const A = N[a], Z = N[z];
    const y0 = A.y + BH / 2, y1 = Z.y - BH / 2;
    const my = (y0 + y1) / 2;
    const d = `M${A.x} ${y0} C${A.x} ${my} ${Z.x} ${my} ${Z.x} ${y1}`;
    const p = h("path", { class: `edge e-${level}`, d, pathLength: level === "fact" ? "1" : null });
    const t = h("text", { class: "elabel", x: lx, y: ly, "text-anchor": anchor }, h("tspan", { text: label }), h("tspan", { class: "ev", dx: "8", text: ev }));
    svg.append(p, t);
    return { step, p, t };
  };
  const box = (k, step) => {
    const n = N[k];
    const g = h("g", { class: `node n-${k}` },
      h("rect", { x: n.x - BW / 2, y: n.y - BH / 2, width: BW, height: BH }),
      h("text", { x: n.x, y: n.y - 4, "text-anchor": "middle", class: "nlabel", text: n.label }),
      h("text", { x: n.x, y: n.y + 22, "text-anchor": "middle", class: "nsub", text: n.sub }));
    return { step, g };
  };
  const edges = [
    edge("dep", "tok", "created · bought 20.1%", "E-65", 0, 175, 592, "fact", "middle"),
    edge("funder", "dep", "8.04 SOL · 16 min before launch", "E-63", 1, N.dep.x + 14, 182),
    edge("dep", "past", "8 of 15 sold out < 24 h", "", 2, 585, 592, "indication", "middle")
  ];
  const boxes = [box("dep", 0), box("tok", 0), box("funder", 1), box("past", 2)];
  boxes.forEach(x => svg.append(x.g));
  return {
    el: svg,
    update(t, at) {
      const local = step => (t == null ? 99 : t - at[step]);
      for (const x of boxes) x.g.style.opacity = clamp01(local(x.step) / 0.2);
      for (const e of edges) {
        const p = ease((local(e.step) - 0.25) / 0.7);
        if (e.p.classList.contains("e-fact")) e.p.style.strokeDashoffset = String(1 - p);
        else e.p.style.opacity = String(p);
        e.t.style.opacity = clamp01((local(e.step) - 0.8) / 0.25);
      }
    }
  };
}

function rulesBlock(rules = RULES) {
  const lines = rules.map(r => h("li", { text: r }));
  const el = h("div", { class: "rules" }, mud("HOUSE RULES"), h("ul", {}, lines));
  return { el, update(t) { lines.forEach((li, k) => { li.style.opacity = t == null ? 1 : clamp01((t - 0.3 - k * BAR / 3) / 0.12); }); } };
}

/** The terminal: the whitelist's status as the shell prints it. */
function terminalBlock() {
  const cmd = "whitelist --status";
  const rows = [
    { k: "whitelist", v: "open", cls: "v-open" },
    { k: "join at", v: CTA, cls: "v-link" },
  ];
  const cmdText = h("span", { class: "cmd" });
  const cursor = h("span", { class: "cursor", text: "▌" });
  const ps1 = h("p", { class: "ps1" }, h("span", { class: "who", text: "sniffer" }), ":", h("span", { class: "where", text: "~" }), "$ ", cmdText);
  const lines = rows.map(r => h("p", { class: "tline" }, h("span", { class: "dim", text: "› " }), h("span", { text: r.k }), h("span", { class: "leader" }), h("span", { class: r.cls, text: r.v })));
  const last = h("p", { class: "tline tlast" }, h("span", { class: "dim", text: "› " }), h("span", { text: OUT.toLowerCase() }));
  const sheet = h("div", { class: "sheet" }, ps1, lines, last);
  const el = h("div", { class: "terminal" }, mud("WHITELIST"), sheet);
  return {
    el,
    update(t) {
      const T = t == null ? 99 : t;
      cmdText.textContent = t == null ? cmd : typed(cmd, T - 0.2, 20);
      const blink = Math.floor(T * 2.2) % 2 === 0;
      lines.forEach((l, k) => { l.style.opacity = T >= 1.4 + k * 0.5 ? 1 : 0; });
      last.style.opacity = T >= 2.4 ? 1 : 0;
      const where = T < 2.4 ? ps1 : last;
      if (cursor.parentNode !== where) where.append(cursor);
      cursor.style.opacity = t == null || blink ? 1 : 0;
    }
  };
}

/** The gate's prompt: the question, the mint going in, the case being read. */
function promptBlock() {
  const MINT = CASE.mint;
  const input = h("span", { class: "field" });
  const btn = h("span", { class: "btn" }, "Investigate", h("span", { class: "arr", text: "→" }));
  const steps = ["sniffing the deployer", "following the cheese", "counting the dev's nine lives", "smelling the first buyers"];
  const log = steps.map(s => h("p", { class: "tline" }, h("span", { class: "dim", text: "› " }), h("span", { text: s }), h("span", { class: "leader" }), h("span", { class: "ok", text: "sniffed ✓" })));
  const el = h("div", { class: "prompt" },
    h("p", { class: "ask", text: "What is your contract:" }),
    h("div", { class: "act" }, input, btn),
    h("div", { class: "log" }, log));
  return {
    el,
    update(t) {
      const typedMint = typed(MINT, t - 0.25, 34);
      input.textContent = typedMint || "Paste a Solana token mint";
      input.classList.toggle("empty", !typedMint);
      btn.classList.toggle("down", t > 1.9 && t < 2.08);
      log.forEach((l, k) => {
        const lt = t - (2.3 + k * 0.55);
        l.style.opacity = lt < 0 ? 0 : 1;
        l.lastChild.style.opacity = lt > 0.35 ? 1 : 0;
      });
    }
  };
}

function trackBlock(title) {
  const cards = TRACK.map(l => h("div", { class: "wcard" },
    h("p", { class: "top" }, h("span", { class: "who", text: l.token }), h("span", { class: "pick", text: l.date })),
    h("p", { class: "pct", text: l.head }),
    h("ul", {}, l.lines.map(c => h("li", { text: c }))),
    l.ev ? h("p", { class: "wev" }, h("span", { class: "rule-solid" }), " fact ", h("span", { class: "ev", text: l.ev })) : null));
  return h("div", { class: "spot" },
    h("div", { class: "shead" }, mud(`TRACK RECORD · ${CASE.token}`), h("h2", { text: title }),
      h("p", { class: "lead" }, h("span", { class: "u", text: CASE.deployer }), ` created ${CASE.token} after 15 launches of its own. In 8 of them, it sold its entire allocation within 24 hours. Eight of the fifteen:`)),
    h("div", { class: "grid" }, cards),
    h("p", { class: "snote", text: `indication: each launch had its own market; a fast exit in one does not set the next · market figures by CoinGecko, read ${CASE.read}` }));
}

/** The foot of a post: the s, the name, the line, and where to join. */
function footBlock(text = "whitelist open") {
  return h("div", { class: "foot" },
    h("p", { class: "brand" }, logoCut(4, 10, 0, 11, "mk-s"), h("span", { text: "sniffer" }), h("span", { class: "dim", text: " · the nose knows" })),
    h("p", { class: "go" }, h("span", { class: "dim", text: `${text} → ` }), h("span", { class: "link", text: CTA })));
}

/* ---------- the kinds ---------- */
const tube = h("div", { class: "tube" });
const BUILD = {
  "pfp-cat"() {
    const c = cat("pfp-art", 0, 26);
    c.show("escape", 5);
    const box = h("div", { class: "pfp" }, c.el, h("div", { class: "pfp-ground", text: "_".repeat(40) }));
    stage.append(box);
    const sky = new Sky(box, 311, 1.6);
    return () => sky.layout([c.el]);
  },
  "pfp-s"() {
    const s = logoCut(4, 10, 0, 11, "pfp-art");
    const box = h("div", { class: "pfp" }, s);
    stage.append(box);
    const sky = new Sky(box, 142, 1.6);
    return () => sky.layout([s]);
  },
  "pfp-nose"() {
    const n = nose("pfp-art");
    n.show(1);
    const box = h("div", { class: "pfp" }, n.el);
    stage.append(box);
    const sky = new Sky(box, 77, 1.6);
    return () => sky.layout([n.el]);
  },
  banner() {
    const gate = gateBlock();
    const copy = h("div", { class: "band-copy" }, h("p", { class: "pitch" }, `${LINE[0]} ${LINE[1]}`, h("br"), `${LINE[2]} ${LINE[3]}`));
    stage.append(h("div", { class: "band" }, gate.el, copy));
    return () => gate.layout([copy]);
  },
  "banner-wl"() {
    const gate = gateBlock();
    const copy = h("div", { class: "band-copy" }, mud("WHITELIST OPEN"), h("p", { class: "go" }, h("span", { class: "dim", text: `${COUSIN.scent} → ` }), h("span", { class: "link", text: CTA })));
    stage.append(h("div", { class: "band" }, gate.el, copy));
    return () => gate.layout([copy]);
  },
  "post-announce"() {
    const gate = gateBlock();
    stage.append(tube);
    tube.append(gate.el, h("div", { class: "copy" },
      h("div", { class: "lhs" }, mud("WHITELIST OPEN"), h("h1", { class: "solo", text: LINE[0] })),
      h("div", { class: "rhs" }, h("p", { class: "pitch" }, COUSIN.lie[0], h("br"), COUSIN.lie[1]), ctaButton())), crop());
    return () => gate.layout([tube.querySelector(".copy")]);
  },
  "post-findings"() {
    const f = findingsBlock(LINE[2]);
    f.update(null);
    stage.append(tube);
    tube.append(f.el, footBlock(), crop());
    return () => {};
  },
  "post-rules"() {
    const r = rulesBlock(RULES_STILL);
    r.update(null);
    const c = cat("rules-cat", 0, 26);
    c.show("escape", 5);
    const g = ground();
    stage.append(tube);
    const scene = h("div", { class: "rscene" }, r.el, c.el, g.el);
    tube.append(scene, footBlock(), crop());
    const sky = new Sky(scene, 9);
    return () => sky.layout([r.el, c.el, g.el]);
  },
  "post-spot"() {
    stage.append(tube);
    tube.append(trackBlock(LINE[1]), footBlock("open the case · whitelist open"), crop());
    return () => {};
  },
  video() { return buildVideo(); }
};

/* ---------- the video: 23 bars of the score (170 BPM, ~32.5 s), hard cuts on the bar ----------
   bar  0  the gate: the logotype assembles, the cat watches its bait, the pitch types in (pads, keys, the lead)
   bar  4  the break drops in: the prompt, the case's mint, the case being read
   bar  8  the findings, one every bar and a half; the thread draws between the wallets
   bar 13  the rules
   bar 16  the whitelist, in the shell; the cat looks up
   bar 19  the drums leave and the chords come home: the logotype, WHITELIST OPEN, where to join */
const DURATION = 23 * BAR;
window.BPM = BPM;
window.BEAT_SPANS = [[4 * BAR, 19 * BAR]];
function buildVideo() {
  stage.append(tube);

  const s1 = h("div", { class: "scene s1" });
  const gate = gateBlock();
  const l1 = h("span"), l2 = h("span");
  s1.append(gate.el, h("p", { class: "pitch" }, l1, h("br"), l2));

  const s2 = h("div", { class: "scene s2" });
  const head2 = logo("head-logo");
  head2.at(null);
  const pr = promptBlock();
  const c2 = cat("walk-cat");
  const g2 = ground();
  s2.append(head2.el, pr.el, c2.el, g2.el);
  const sky2 = new Sky(s2, 21);

  const s3 = h("div", { class: "scene s3" });
  const fb = findingsBlock(LINE[2]);
  s3.append(fb.el);

  const s4 = h("div", { class: "scene s4" });
  const rb = rulesBlock();
  const c4 = cat("rules-cat");
  const g4 = ground();
  s4.append(rb.el, c4.el, g4.el);
  const sky4 = new Sky(s4, 9);

  const s5 = h("div", { class: "scene s5" });
  const tb = terminalBlock();
  const c5 = cat("term-cat", 0, 26);
  const g5 = ground();
  s5.append(tb.el, c5.el, g5.el);
  const sky5 = new Sky(s5, 57);

  const s6 = h("div", { class: "scene s6" });
  const endLogo = logo("end-logo");
  const endCat = cat("end-cat", 0, 26);
  const g6 = ground();
  const endCopy = h("div", { class: "end-copy" }, mud("WHITELIST OPEN"), h("h1", { text: CALL }), ctaButton());
  const endFoot = h("p", { class: "end-foot", text: "the nose knows · no verdicts, no signals" });
  s6.append(endLogo.el, endCat.el, g6.el, endCopy, endFoot);
  const sky6 = new Sky(s6, 142);

  tube.append(s1, s2, s3, s4, s5, s6, crop());
  const scenes = [
    { el: s1, from: 0 }, { el: s2, from: 4 * BAR }, { el: s3, from: 8 * BAR },
    { el: s4, from: 13 * BAR }, { el: s5, from: 16 * BAR }, { el: s6, from: 19 * BAR }
  ];
  window.CUTS = scenes.slice(1).map(s => s.from);

  const layout = () => {
    // each sky is laid out with its own scene showing
    const skies = [[s1, () => gate.layout()], [s2, () => { c2.show("search", 0); sky2.layout([head2.el, pr.el, c2.el, g2.el]); }],
      [s4, () => { c4.show("idle", 0); sky4.layout([rb.el, c4.el, g4.el]); }],
      [s5, () => { c5.show("escape", 5); sky5.layout([tb.el, c5.el, g5.el]); }],
      [s6, () => { endLogo.at(null); endCat.show("escape", 5); sky6.layout([endLogo.el, endCat.el, g6.el, endCopy, endFoot]); }]];
    for (const [el, fn] of skies) {
      scenes.forEach(s => { s.el.style.display = s.el === el ? "" : "none"; });
      fn();
    }
  };

  window.renderAt = t => {
    let cur = 0;
    scenes.forEach((s, i) => { if (t >= s.from) cur = i; });
    scenes.forEach((s, i) => { s.el.style.display = i === cur ? "" : "none"; });
    const since = t - scenes[cur].from;
    tube.style.opacity = String(Math.min(clamp01(t / 0.6), 1 - clamp01((t - (DURATION - 0.9)) / 0.9)));

    if (cur === 0) {
      gate.sky.draw(t);
      gate.mark.at(Math.max(0, t - 0.6));
      gate.cat.show("idle", catIndex("idle", t));
      gate.ground.reveal(ease((t - 0.2) / 1.4));
      const pt = t - 2.4;
      l1.textContent = typed(PITCH[0], pt, 34);
      l2.textContent = typed(PITCH[1], pt - PITCH[0].length / 34 - 0.15, 34);
    } else if (cur === 1) {
      sky2.draw(t);
      pr.update(since);
      c2.show("search", catIndex("search", since));
    } else if (cur === 2) {
      fb.update(since);
    } else if (cur === 3) {
      sky4.draw(t);
      rb.update(since);
      c4.show("idle", catIndex("idle", since + 2));
    } else if (cur === 4) {
      sky5.draw(t);
      tb.update(since);
      // the cat looks up ("!") as the line opens: the escape's first six frames, held on the "!"
      const look = since - 2.2;
      c5.show("escape", look < 0 ? 0 : Math.min(5, catIndex("escape", look, false)));
    } else {
      sky6.draw(t);
      endLogo.at(since, 1.1);
      endCat.show("escape", 5);
      [0.8, 1.3, 1.8].forEach((k, i) => { endCopy.children[i].style.opacity = since >= k ? 1 : 0; });
      endFoot.style.opacity = clamp01((since - 2.6) / 0.4);
    }
  };
  window.DURATION = DURATION;
  return () => { layout(); window.renderAt(0); };
}

/* ---------- go ---------- */
const kind = KIND.replace(/-(wide|tall)$/, "");
const layoutFn = BUILD[kind]();
window.ready = (async () => {
  await document.fonts.ready;
  await Promise.all(["VT323", "JBM"].map(f => document.fonts.load(`40px "${f}"`)));
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  layoutFn();
  return { kind, fmt: FMT };
})();
