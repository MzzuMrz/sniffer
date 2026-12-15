/* The Long Tail film and its teaser, drawn with Sniffer's own art (the logotype, the cat, the MUD heads) over
   signed-out captures of the deployed case. One page, two kinds: ?kind=film | teaser. render-film.mjs steps it
   through window.renderAt(t) and reads window.SCENES and window.SFX to place the voice and the sound.
   Nothing here animates by itself: every frame is a function of t, so a render is repeatable. */
import { CELL_W, CELL_H, blockPaths, gridOf } from "/web/src/lib/blockart.js";
import { CAT } from "/web/src/components/cat-frames.js";
import { LOGO } from "/gen/logo.js";

const KIND = new URLSearchParams(location.search).get("kind") || "film";
const BAR = 2;          // the bed runs at 120 BPM, and every cut falls on a bar
const FPS = 30;
const OUT = "/output/long-tail/";
const CAP = await (await fetch(`${OUT}capture.json`)).json();
const STUDY = (await (await fetch("/web/public/proof/study.json")).json()).picture.launchpads[0];
const stage = document.getElementById("stage");

/* ---------- small helpers ---------- */
const SVG_TAGS = new Set(["svg", "path"]);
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
const glide = x => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; };
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
function seeded(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const short = address => `${address.slice(0, 4)}…${address.slice(-4)}`;
const thousands = n => Math.round(n).toLocaleString("en-US");
/** Puts a node at x, y in the tube, optionally with a width. */
function put(node, x, y, w) {
  Object.assign(node.style, { left: `${x}px`, top: `${y}px` }, w == null ? {} : { width: `${w}px` });
  return node;
}
/** A value that travels between keys {at, to, move}: it holds, then eases into each key and arrives at `at`. */
function track(keys, t) {
  let value = keys[0].to;
  for (let i = 1; i < keys.length; i++) {
    const { at, to, move = 1.6 } = keys[i];
    const p = glide((t - (at - move)) / move);
    value = value.map((v, k) => v + (to[k] - v) * p);
  }
  return value;
}

/* ---------- block art (CP437 drawn as VGA pixels, as in the app) ---------- */
function blockArt(rows, cols, cls) {
  const solid = h("path", { "shape-rendering": "crispEdges" });
  const shade = h("path", {});
  const el = h("svg", { class: `blk ${cls}`, viewBox: `0 0 ${cols * CELL_W} ${rows * CELL_H}`, fill: "currentColor" }, solid, shade);
  let last = "";
  return {
    el,
    draw(charAt) {
      const p = blockPaths(charAt, rows, cols);
      const key = `${p.solid}|${p.shade}`;
      if (key === last) return;
      solid.setAttribute("d", p.solid);
      shade.setAttribute("d", p.shade);
      last = key;
    }
  };
}
/* The logotype's entrance: each cell flickers through ░▒▓ and lands on its block, top rows first
   (Logotype.jsx, the same hash and timing). */
const L_ROWS = LOGO.length;
const L_COLS = Math.max(...LOGO.map(l => [...l].length));
const L_GRID = LOGO.map(l => [...l.padEnd(L_COLS, " ")]);
const RAMP = "░▒▓", ASSEMBLE_S = 1.9;
function logo() {
  const art = blockArt(L_ROWS, L_COLS, "logo");
  return {
    el: art.el,
    at(t, dur = ASSEMBLE_S) {
      const tt = t * (ASSEMBLE_S / dur);
      art.draw((r, c) => {
        const ch = L_GRID[r][c];
        if (ch === " " || tt >= ASSEMBLE_S) return ch;
        const at = 0.1 + (r / L_ROWS) * 0.7 + hash(r, c) * 0.6;
        if (tt < at - 0.35) return " ";
        return tt < at ? RAMP[Math.floor(hash(c, r + Math.floor(tt * 18)) * RAMP.length)] : ch;
      });
    }
  };
}
/* The gate's cat (cat-frames.js). idle: it watches a sleeper that turns out to be bait; escape: it looks up
   with a "!"; search: it walks with its nose down. */
function catIndex(anim, t, loop = true) {
  const ms = CAT[anim].ms;
  const total = ms.reduce((a, x) => a + x, 0);
  let x = Math.max(0, t) * 1000;
  if (loop) x %= total;
  for (let i = 0; i < ms.length; i++) {
    if (x < ms[i]) return i;
    x -= ms[i];
  }
  return ms.length - 1;
}
function cat() {
  const art = blockArt(CAT.rows, CAT.cols, "cat");
  return {
    el: art.el,
    show(anim, i) { art.draw(gridOf(CAT[anim].frames[i].map(j => CAT.lines[j]), CAT.cols)); }
  };
}
const mud = text => h("p", { class: "mud" }, h("span", { class: "mk", text: "-=( " }), text, h("span", { class: "mk", text: " )=-" }));

/* ---------- the camera over a capture ---------- */
/** A window onto a capture. look([cx, cy, zoom]) centres it on a point of the capture, in the capture's CSS
    pixels; light(box) dims everything but one recorded element. */
function camera(file, w, hgt, x, y, vw, vh) {
  const spot = h("div", { class: "spot" }, ["r1", "r2", "r3", "r4"].map(c => h("i", { class: c })));
  const world = h("div", { class: "world" }, h("img", { src: OUT + file, style: { width: `${w}px`, height: `${hgt}px` } }), spot);
  const sheen = h("div", { class: "sheen" });
  const el = put(h("div", { class: "cam", style: { height: `${vh}px` } }, world, sheen), x, y, vw);
  const side = x + vw / 2 > 960 ? -1 : 1;   // a screen on the left turns toward the middle, and one on the right too
  return {
    el,
    look([cx, cy, z]) {
      world.style.transform = `translate(${vw / 2 - cx * z}px, ${vh / 2 - cy * z}px) scale(${z})`;
      const e = glide(LT / 1.1);
      const ry = side * ((1 - e) * 26 + 5.5 - 2.5 * ease(LT / 24) + 1.4 * Math.sin(LT * 0.55));
      const rx = (1 - e) * -9 + 1.6 + 0.9 * Math.sin(LT * 0.41 + 1);
      const tz = (1 - e) * -520 + 6 * Math.sin(LT * 0.3);
      el.style.transform = `perspective(2200px) translateX(${(1 - e) * -side * 140}px) translateZ(${tz.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
      el.style.opacity = String(ease(LT / 0.5));
      sheen.style.transform = `translateX(${(-0.7 + 2.4 * ease((LT - 0.35) / 1.3)) * vw}px) skewX(-18deg)`;
    },
    light(box, alpha = 1, pad = 8) {
      const a = clamp01(alpha);
      spot.style.opacity = box ? String(a) : "0";
      spot.style.setProperty("--o", `${(10 + (1 - glide(a)) * 90).toFixed(1)}px`);
      if (box) Object.assign(spot.style, { left: `${box.x - pad}px`, top: `${box.y - pad}px`, width: `${box.width + 2 * pad}px`, height: `${box.height + 2 * pad}px` });
    }
  };
}

/* ---------- scenes ---------- */
const CASE_CHIP = `real case · signed out · read ${CAP.readAt.slice(0, 10)} ${CAP.readAt.slice(11, 16)} UTC`;
const TRIAL_CHIP = "historical trial · snapshot 2026-12-03 16:27 UTC";
const scenes = [];
const DECODE = ["num", "big", "mk-num"];
/** A scene lasts a whole number of bars. `build` lays it out and may return draw(t) for what moves; `vo` is
    what the narrator says over it, a sentence per entry. */
function scene(name, bars, cmd, build, { chip = CASE_CHIP, vo = [] } = {}) {
  const el = h("div", { class: `scene s-${name}` });
  const lines = [], fx = [];
  const draw = build({
    el,
    add(...nodes) { el.append(...nodes.flat(Infinity)); },
    /** A line that types itself in, `at` seconds into the scene. Returns when it ends. */
    type(node, text, at, cps = 34, hold = 0.5) {
      lines.push({ node, text, at, cps, hold });
      fx.push({ at, kind: "type", n: text.length, cps });
      return at + text.length / cps;
    },
    /** A sound that lands with something on screen. */
    hit(at, kind = "hit") { fx.push({ at, kind }); }
  }) || (() => {});
  scenes.push({
    name, bars, cmd, chip, vo, el, fx,
    update(t) {
      for (const { node, text, at, cps, hold } of lines) {
        const lt = t - at;
        const n = lt <= 0 ? 0 : Math.min(text.length, Math.floor(lt * cps));
        if (DECODE.some(c => node.classList.contains(c))) {
          // a figure: all of it is there at once, as noise that settles left to right
          node.textContent = lt <= 0 ? "" : text.slice(0, n) + noise(text.slice(n, n + 6), t, at * 7);
          continue;
        }
        const cursor = lt > 0 && lt < text.length / cps + hold;
        node.textContent = text.slice(0, n) + (cursor ? "█" : "");
      }
      el.querySelectorAll(":scope > .mud, :scope > .tag").forEach((node, i) => slideIn(node, t - 0.15 - i * 0.12));
      draw(t);
    }
  });
}
const on = (node, shown) => { node.style.opacity = shown ? "1" : "0"; };
/** Brings a node in over `dur` seconds from `dt` = 0: it rises, sharpens out of a blur and fades up. */
function reveal(node, dt, dur = 0.45) {
  const p = clamp01(dt / dur);
  node.style.opacity = String(ease(p));
  node.style.translate = p >= 1 ? "" : `0 ${(1 - glide(p)) * 26}px`;
  node.style.filter = p >= 1 || p <= 0 ? "" : `blur(${((1 - p) * 8).toFixed(2)}px)`;
}
/** The same from the left, for headings. */
function slideIn(node, dt, dur = 0.5) {
  const p = clamp01(dt / dur);
  node.style.opacity = String(ease(p));
  node.style.translate = p >= 1 ? "" : `${(1 - glide(p)) * -60}px 0`;
  node.style.filter = p >= 1 || p <= 0 ? "" : `blur(${((1 - p) * 10).toFixed(2)}px)`;
}
const GLYPHS = "░▒▓█#$%&@0123456789ABCDEF<>/\\=+*";
/** Characters that have not landed yet, as noise: the figure decodes rather than types. */
const noise = (text, t, salt) => [...text].map((ch, i) => (ch === " " || ch === "\n" ? ch : GLYPHS[Math.floor(hash(i + salt, Math.floor(t * 24)) * GLYPHS.length)])).join("");
let LT = 0;

/* The launches whose rows show an allocation-sized sale, with their place in the tall capture. */
const SALES = CAP.launches.map(launch => {
  const seconds = /launch to allocation-sized sales: (\d+) s/.exec(launch.dev);
  const row = CAP.rows.find(r => r.text.includes(launch.dev) && r.text.includes(launch.created) && r.text.trimStart().startsWith(launch.token));
  return seconds && row ? { launch, row, seconds: Number(seconds[1]) } : null;
}).filter(Boolean);
const market = token => CAP.launches.find(l => l.token === token && l.chart);

/** The gate's furniture: the cat on its ground, as the landing shows it. */
function gateCat(S, x = 1168, y = 215, w = 610) {
  const c = cat();
  const ground = put(h("div", { class: "rule" }), 60, y + (w / CAT.cols) * (CELL_H / CELL_W) * CAT.rows + 12, 1768);
  S.add(put(c.el, x, y, w), ground);
  return { cat: c, ground };
}

function buildFilm() {
  scene("gate", 6, "cat case.txt", S => {
    const l1 = put(h("p", { class: "big" }), 110, 170), l2 = put(h("p", { class: "big" }), 110, 310);
    const { cat: c, ground } = gateCat(S);
    const m1 = put(h("p", { class: "meta" }), 110, 690), m2 = put(h("p", { class: "meta" }), 110, 730);
    const q1 = put(h("p", { class: "q" }), 110, 800), q2 = put(h("p", { class: "q" }), 110, 850);
    S.add(l1, l2, m1, m2, q1, q2);
    S.type(l1, "the token is new", 1.0, 14);
    S.type(l2, "the creator isn't", 4.0, 14);
    S.hit(4.0);
    S.type(m1, `mint ${short(CAP.mint)} · created 2026-12-06 22:32 UTC`, 2.2, 46);
    S.type(m2, "creator DGjv…4Qtr · 15 earlier launches on record", 5.3, 46);
    const end = S.type(q1, "What happened to this creator's previous launches,", 7.3, 42, 0.1);
    S.type(q2, "and how can I verify it?", end + 0.1, 42, 3);
    return t => {
      ground.style.clipPath = `inset(-4px ${(1 - ease(t / 1.2)) * 100}% -4px 0)`;
      if (t < 4) c.show("idle", catIndex("idle", t));
      else c.show("escape", Math.min(5, catIndex("escape", t - 4, false)));
    };
  }, { vo: [
    "This token launched on December 6.",
    "The address that created it already had 15 launches on record.",
    "What happened to those, and how can you verify it?",
  ] });

  scene("case", 5, `open case ${CAP.caseId}`, S => {
    const cam = camera("01-token.png", 1440, 900, 60, 84, 1190, 866);
    const a = put(h("p", { class: "say" }), 1300, 176, 528), b = put(h("p", { class: "say" }), 1300, 320, 528);
    const facts = [["mint", short(CAP.mint)], ["created", "2026-12-06 22:32 UTC"], ["read", "2026-12-13 23:33 UTC"], ["session", "not signed in"]]
      .map(([k, v], i) => put(h("p", { class: "kv" }, `${k.padEnd(9)}`, h("b", { text: v })), 1300, 500 + i * 42));
    S.add(cam.el, put(mud("THE CASE"), 1300, 96), a, b, facts);
    S.type(a, "A research tool for people who write about Solana launches.", 0.8, 36);
    S.type(b, "One public case holds the answer. It opens without a wallet.", 5.2, 36);
    facts.forEach((_, i) => S.hit(6.6 + i * 0.5, "tick"));
    return t => {
      cam.look(track([{ to: [720, 450, 0.826] }, { at: 5.6, to: [790, 410, 1.3], move: 2.8 }, { at: 10, to: [790, 440, 1.36], move: 4 }], t));
      cam.light({ x: 340, y: 376, width: 760, height: 68 }, (t - 5.2) / 0.4);
      facts.forEach((p, i) => reveal(p, t - (6.6 + i * 0.5)));
    };
  }, { vo: [
    "Sniffer is a research tool for people who write about Solana launches.",
    "One public case holds the answer, and it opens without a wallet.",
  ] });

  scene("pattern", 10, "cd 05.deployer", S => {
    const cam = camera("02-deployer.png", 1440, 900, 60, 84, 1190, 866);
    const box = CAP.boxes["02-deployer.png"];
    const panel = { x: box.pattern.x - 18, y: box.pattern.y - 56, width: box.pattern.width + 36, height: box.level.y + box.level.height - box.pattern.y + 76 };
    const num = put(h("p", { class: "num", style: { fontSize: "170px" } }), 1300, 170);
    const lbl = put(h("p", { class: "lbl" }), 1300, 330, 528);
    const lvl = put(h("p", { class: "lvl", text: "━ ━  indication" }), 1300, 478);
    const a = put(h("p", { class: "say" }), 1300, 560, 528), b = put(h("p", { class: "say" }), 1300, 610, 528);
    const src = put(h("p", { class: "note", text: "Solana · each launch is a pump.fun create\ninstruction signed by DGjv…4Qtr · via Helius" }), 1300, 892, 528);
    S.add(cam.el, put(mud("05. DEPLOYER"), 1300, 96), num, lbl, lvl, a, b, src);
    S.type(num, "8 of 15", 5.4, 10);
    S.hit(5.4);
    S.type(lbl, "earlier launches where the creator address sold its entire allocation within 24 hours", 6.6, 30);
    S.hit(11.9, "tick");
    S.type(a, "It describes past behaviour.", 13.9, 34);
    S.type(b, "It says nothing about intent.", 15.6, 34, 3);
    return t => {
      const cx = panel.x + panel.width / 2, cy = panel.y + panel.height / 2;
      cam.look(track([{ to: [720, 450, 0.826] }, { at: 5.0, to: [cx - 60, cy, 1.6], move: 2.6 }, { at: 18, to: [cx - 40, cy + 6, 1.72], move: 11 }], t));
      cam.light(panel, (t - 4.6) / 0.4, 0);
      reveal(lvl, t - (11.9));
      reveal(src, t - (1.5));
    };
  }, { vo: [
    "Solana instructions tie every launch to the same creator address.",
    "In 8 of 15 earlier launches, that address sold its entire allocation within 24 hours.",
    "Sniffer labels this an indication.",
    "It describes past behaviour, and says nothing about intent.",
  ] });

  scene("rollcall", 7, "ls earlier-launches --sales", S => {
    const cam = camera("07-launches.png", 1440, 1700, 60, 84, 1190, 866);
    const at = k => 1.2 + k * 1.25;
    const num = put(h("p", { class: "num" }), 1300, 170);
    const lbl = put(h("p", { class: "lbl", text: "launch → allocation-sized sales" }), 1300, 392, 528);
    const who = put(h("p", { class: "kv" }), 1300, 440);
    const cells = put(h("div", { class: "cells" }, SALES.map(() => h("i"))), 1300, 540);
    const tally = put(h("p", { class: "kv" }), 1300, 604);
    const all = put(h("p", { class: "say" }), 1300, 690, 528);
    const src = put(h("p", { class: "note", text: "Solana · read from each launch's swaps: “sold\n100% of allocation size in observed swaps”" }), 1300, 892, 528);
    S.add(cam.el, put(mud("EARLIER LAUNCHES"), 1300, 96), num, lbl, who, cells, tally, all, src);
    SALES.forEach((_, k) => S.hit(at(k), "tick"));
    const fastest = Math.min(...SALES.map(s => s.seconds)), slowest = Math.max(...SALES.map(s => s.seconds));
    S.type(all, `All ${SALES.length === 8 ? "eight" : SALES.length}: ${fastest} to ${slowest} seconds after launch.`, at(SALES.length - 1) + 1.65, 34, 3);
    const middle = row => row.y + row.height / 2;
    const keys = [{ to: [860, middle(SALES[0].row) + 150, 1.0] }, ...SALES.map((s, k) => ({ at: at(k), to: [860, middle(s.row) + 30, 1.12], move: 0.55 }))];
    return t => {
      let k = -1;
      SALES.forEach((_, i) => { if (t >= at(i) - 0.12) k = i; });
      cam.look(track(keys, t));
      cam.light(k < 0 ? null : SALES[k].row, (t - (at(Math.max(k, 0)) - 0.12)) / 0.2, 2);
      const fresh = k >= 0 && t - at(k) < 0.07;
      num.textContent = k < 0 ? "" : `${SALES[k].seconds} s`;
      num.style.color = fresh ? "var(--cyan)" : "";
      who.textContent = k < 0 ? "" : `${SALES[k].launch.token}  ·  launched ${SALES[k].launch.created}`;
      [...cells.children].forEach((cell, i) => cell.classList.toggle("on", i <= k));
      tally.textContent = k < 0 ? "" : `${k + 1} of ${SALES.length}  ·  ${SALES.length} of ${CAP.launches.length - 1} earlier launches`;
      on(lbl, k >= 0);
    };
  }, { vo: [
    "The rows are more specific.",
    "In all eight, sales the size of the creator's allocation came within seconds of launch.",
    "The fastest took 10 seconds. The slowest, 56.",
  ] });

  scene("markets", 12, "diff \":3\" Ike --markets", S => {
    const a = put(h("p", { class: "say" }), 60, 88), b = put(h("p", { class: "say teal" }), 60, 128);
    const tag = put(h("span", { class: "tag", text: "built during Long Tail" }), 1560, 96);
    const foot = put(h("p", { class: "note", text: "each column: that day's high as a share of the estimated peak · first 30 days · estimated peak = highest observed daily high × mint supply at the read\nData by Coingecko API · On-chain market data provided by GeckoTerminal · read 2026-12-13 23:33 UTC" }), 60, 896, 1768);
    const panel = (token, x, shown, grow, land, marked) => {
      const m = market(token), sale = SALES.find(s => s.launch === m);
      const head = h("p", { class: "mk-head" }), sub = h("p", { class: "mk-sub" });
      const chart = h("div", { class: "chart" }, h("i", { class: "top" }), h("span", { class: "toplbl", text: "estimated peak = 100%" }));
      const cols = m.chart.points.filter(([day]) => day <= 30).map(([day, permille]) => {
        const col = h("i", { class: "col", style: { left: `${10 + day * 27}px` } });
        chart.append(col);
        return { col, day, height: Math.max(3, permille / 1000 * 260) };
      });
      for (const day of [1, 7, 30]) chart.append(h("span", { class: "tick", style: { left: `${18 + day * 27}px` }, text: day === 1 ? "day 1" : String(day) }));
      const late = m.chart.peak_day > 30;
      const mark = h("span", { class: "mark", style: late ? { right: "10px", top: "64px", textAlign: "right" } : { left: "44px", top: "64px" },
        text: late ? `estimated peak ${m.peak}\non day ${m.chart.peak_day}, past this window →` : `← estimated peak ${m.peak}\n   on ${m.chart.peak_day ? `day ${m.chart.peak_day}` : "launch day"}` });
      chart.append(mark);
      const num = h("p", { class: "mk-num" }), lbl = h("p", { class: "mk-lbl", text: `last active day after launch\nnow ${m.now} · estimated, at the read` });
      const el = put(h("div", { class: "mk-panel" }, head, sub, chart, num, lbl), x, 190);
      S.add(el);
      S.type(head, `${token}  ·  launched ${m.created}`, shown, 30);
      S.type(sub, `creator's allocation-sized sales: ${sale.seconds} s after launch`, shown + 0.8, 46);
      S.hit(land);
      return t => {
        reveal(chart, t - (shown));
        for (const { col, day, height } of cols) col.style.height = `${height * ease((t - grow - day * 0.07) / 0.3)}px`;
        reveal(mark, t - (marked));
        num.textContent = t >= land ? `${m.chart.last_active_day} days` : "";
        num.style.color = t >= land && t - land < 0.07 ? "var(--cyan)" : "";
        reveal(lbl, t - (land + 0.4));
      };
    };
    S.add(a, b, tag, foot);
    S.type(a, "On Solana alone, these two launches look alike.", 0.5, 40);
    S.type(b, "CoinGecko's pool history tells them apart.", 4.0, 40);
    const left = panel(":3", 60, 1.8, 5.6, 10.3, 13.3), right = panel("Ike", 978, 2.4, 6.2, 18.6, 20.2);
    S.hit(5.6, "tick");
    S.hit(13.3, "tick");
    S.hit(20.2, "tick");
    return t => {
      left(t);
      right(t);
      reveal(tag, t - (5.6));
      reveal(foot, t - (6.4));
    };
  }, { vo: [
    "On Solana alone, these two launches look alike.",
    "CoinGecko's pool history, added for Long Tail, tells them apart.",
    "One market was still active 41 days after launch, with an estimated peak of $2.07M.",
    "The other had its last active day 9 days in, and an estimated peak of $39K.",
  ] });

  scene("track", 9, "stat track-record", S => {
    const cam = camera("02b-track-record.png", 1440, 900, 1240, 170, 588, 640);
    const rows = CAP.boxes["02b-track-record.png"];
    const lit = { x: rows.best.x - 10, y: rows.best.y - 8, width: 490, height: rows.after30.y + rows.after30.height - rows.best.y + 16 };
    const stat = (y, figure, label, total, alive, from) => {
      const n = put(h("p", { class: "mid" }), 60, y), l = put(h("p", { class: "lbl", text: label }), 330, y + 18);
      const cells = put(h("div", { class: "cells" }, Array.from({ length: total }, () => h("i"))), 60, y + 84);
      S.add(n, l, cells);
      S.type(n, figure, from, 14);
      for (let i = 0; i < alive; i++) S.hit(from + 0.7 + i * 0.13, "tick");
      return t => {
        reveal(l, t - (from + 0.5));
        // the empty cells are there from the start, one per launch counted; they fill when the figure is said
        [...cells.children].forEach((cell, i) => { reveal(cell, t - (0.5 + i * 0.04)); cell.classList.toggle("on", i < alive && t >= from + 0.7 + i * 0.13); });
      };
    };
    const seven = stat(180, "10 of 14", "earlier launches still trading after 7 days", 14, 10, 2.6);
    const thirty = stat(350, "4 of 11", "earlier launches still trading after 30 days", 11, 4, 6.0);
    const note = put(h("p", { class: "note", text: "still trading = at least one observed day at or after the threshold with volume ≥ 1% of the busiest\nobserved day · this does not prove uninterrupted trading · data provided by CoinGecko" }), 60, 500, 1130);
    const m = market(":3");
    const X0 = 60, X1 = 1130, peakX = X0 + (X1 - X0) * m.chart.peak_day / m.chart.last_active_day;
    const title = put(h("p", { class: "kv" }, h("b", { text: ":3" }), "  ·  the best estimated peak among the earlier launches"), 60, 590);
    const line = put(h("div", { class: "tl" }), X0, 716, X1 - X0);
    const nodes = [[X0, "", 8.8], [peakX, "peak", 10.2], [X1, "", 10.8]].map(([x, cls, at]) => ({ at, el: put(h("div", { class: `tl-node ${cls}` }), x, 716) }));
    const texts = [
      [X0, 650, `launch ${m.created}`, 8.8], [X0, 736, "+15 s  allocation-sized sales", 9.2],
      [peakX - 150, 650, `estimated peak ${m.peak}  ·  2026-11-18`, 10.2], [X1 - 250, 736, "last active 2026-11-27", 10.8]
    ].map(([x, y, text, at]) => ({ at, el: put(h("p", { class: "tl-text" }, h("b", { text })), x, y) }));
    const a = put(h("p", { class: "say" }), 60, 820), b = put(h("p", { class: "say teal" }), 60, 866);
    S.add(cam.el, put(mud("MARKET TRACK RECORD"), 60, 96), put(h("span", { class: "tag", text: "built during Long Tail" }), 600, 100),
      note, title, line, nodes.map(n => n.el), texts.map(x => x.el), a, b);
    S.hit(10.2);
    S.type(a, "The best peak came a month after the creator's observed sales.", 10.9, 40);
    S.type(b, "That is why the label says indication.", 13.3, 40, 3);
    return t => {
      cam.look([590, 535, 1.15]);
      cam.light(lit, (t - 0.6) / 0.4, 0);
      seven(t);
      thirty(t);
      reveal(note, t - (7.4));
      reveal(title, t - (8.4));
      line.style.transform = `scaleX(${ease((t - 8.8) / 2)})`;
      for (const x of [...nodes, ...texts]) reveal(x.el, t - (x.at));
    };
  }, { vo: [
    "Across this creator's earlier launches, 10 of 14 were still trading after 7 days, and 4 of 11 after 30.",
    "The best estimated peak came a month after the creator's observed sales.",
    "That is why the label says indication.",
  ] });

  scene("evidence", 10, "pull E-63", S => {
    const cam = camera("04-evidence.png", 1440, 900, 60, 84, 1190, 866);
    const box = CAP.boxes["04-evidence.png"];
    const row = { x: box.cite.x - 150, y: box.cite.y - 34, width: 370, height: 68 };
    const lines = ["▾ E-63.tx", " 1 + when  2026-12-06 22:16 UTC", " 2 + what  EHmZ…MtkS → DGjv…4Qtr", " 3 +       8.03574656 SOL", ` 4 + tx    ${short(CAP.signature)}`]
      .map((text, i) => ({ text, el: put(h("p", { class: `file ${i ? "gray" : ""}` }), 1300, 430 + i * 40) }));
    const num = put(h("p", { class: "num", style: { fontSize: "150px" } }), 1300, 170);
    const lbl = put(h("p", { class: "lbl", text: "8.03574656 SOL reached the creator\naddress 16 min before launch" }), 1300, 308, 528);
    const lvl = put(h("p", { class: "lvl", text: "━━━  fact · E-63" }), 1300, 390);
    const verify = put(h("p", { class: "verify", text: "VERIFY IT YOURSELF" }), 1300, 652);
    const link = put(h("p", { class: "link" }), 1300, 712);
    const a = put(h("p", { class: "say" }), 1300, 790, 528), b = put(h("p", { class: "say gray" }), 1300, 840, 528);
    S.add(cam.el, put(mud("EVIDENCE"), 1300, 96), num, lbl, lines.map(l => l.el), lvl, verify, link, a, b);
    S.type(num, "8.04 SOL", 4.6, 12);
    S.hit(4.6);
    S.hit(6.2, "tick");
    let at = 8.6;
    for (const l of lines) at = S.type(l.el, l.text, at, 60, 0.05) + 0.12;
    S.hit(11.6);
    S.type(link, `solscan.io/tx/${short(CAP.signature)} ↗`, 12.0, 40);
    S.type(a, "A transfer proves funds moved.", 13.3, 34);
    S.type(b, "It doesn't tell you who is behind the address.", 15.3, 34, 3);
    return t => {
      const d = box.drawer;
      cam.look(track([{ to: [540, 470, 1.5] }, { at: 7.6, to: [548, 462, 1.6], move: 7 }, { at: 9.8, to: [1090, d.y + d.height / 2, 1.66], move: 1.7 }, { at: 20, to: [1096, d.y + d.height / 2 + 14, 1.74], move: 10 }], t));
      cam.light(t < 8.2 ? row : d, t < 8.2 ? (t - 0.6) / 0.3 : (t - 8.2) / 0.3, t < 8.2 ? 0 : 4);
      reveal(lbl, t - (5.4));
      reveal(lvl, t - (6.2));
      reveal(verify, t - (11.6));
    };
  }, { vo: [
    "Now check a claim.",
    "16 minutes before this token launched, about 8.04 SOL reached the creator's address.",
    "E-63 opens that transaction, and its signature links to Solscan.",
    "A transfer proves funds moved.",
    "It doesn't tell you who is behind the address.",
  ] });

  scene("report", 6, "export --pdf forensic", S => {
    const page = (file, x, y, tilt, from) => {
      const el = put(h("div", { class: "page" }, h("img", { src: OUT + file })), x, y, 590);
      S.add(el);
      S.hit(from + 0.5, "tick");
      return t => { el.style.transform = `translateY(${(1 - glide((t - from) / 0.9)) * 1000}px) rotate(${tilt}deg)`; };
    };
    const cover = page("05-report-cover.png", 70, 150, -2.5, 1.4), evidence = page("05-report-evidence.png", 610, 215, 2, 2.2);
    const bar = put(h("p", { class: "kv" }), 1300, 176);
    const n1 = put(h("p", { class: "num", style: { fontSize: "210px" } }), 1300, 250), l1 = put(h("p", { class: "lbl", text: "pages" }), 1300, 430);
    const n2 = put(h("p", { class: "num", style: { fontSize: "210px" } }), 1300, 510), l2 = put(h("p", { class: "lbl", text: "cited records, with explorer links\nback to their sources" }), 1300, 690, 528);
    const src = put(h("p", { class: "note", text: "exported from the public case on 2026-12-15" }), 1300, 906);
    S.add(put(mud("FORENSIC REPORT"), 1300, 96), bar, n1, l1, n2, l2, src);
    S.hit(4.6);
    S.hit(6.4);
    return t => {
      cover(t);
      evidence(t);
      const p = clamp01((t - 0.5) / 2.2);
      bar.textContent = t < 0.5 ? "" : `preparing pdf… ${"█".repeat(Math.floor(p * 12)).padEnd(12, "░")}${p >= 1 ? " done" : ""}`;
      n1.textContent = t >= 4.6 ? thousands(92 * ease((t - 4.6) / 0.6)) : "";
      n2.textContent = t >= 6.4 ? thousands(386 * ease((t - 6.4) / 0.8)) : "";
      reveal(l1, t - (5.0));
      reveal(l2, t - (7.2));
    };
  }, { vo: [
    "The case also leaves the browser.",
    "This export runs to 92 pages and 386 cited records, with explorer links back to their sources.",
  ] });

  scene("study", 15, "cat proof/study.json", S => {
    const COLS = 105, PITCH = 10, N = STUDY.launched;
    const field = put(h("canvas", { class: "field", width: COLS * PITCH, height: Math.ceil(N / COLS) * PITCH }), 60, 170);
    const ctx = field.getContext("2d");
    // Which launches were followed is fixed by a seed, so every render lights the same ones.
    const rnd = seeded(142), order = Array.from({ length: N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const followed = new Set(order.slice(0, STUDY.followed)), untraded = new Set(order.slice(STUDY.traded, STUDY.followed));
    const one = order.slice(0, STUDY.traded).find(i => i % COLS > 30 && i % COLS < 75 && i / COLS > 18 && i / COLS < 40);
    const d7 = STUDY.trading_traded.d7;
    const n1 = put(h("p", { class: "num", style: { fontSize: "150px" } }), 1190, 150);
    const l1 = put(h("p", { class: "lbl", text: "pump.fun launches counted on Solana" }), 1190, 280, 640);
    const s1 = put(h("p", { class: "note", text: "4 counted hours · 2026-11-20 00:00–04:00 UTC\nlaunches nobody traded are included" }), 1190, 318, 640);
    const n2 = put(h("p", { class: "num", style: { fontSize: "110px" } }), 1190, 420);
    const l2 = put(h("p", { class: "lbl" }), 1190, 518, 640);
    const n3 = put(h("p", { class: "num cyan", style: { fontSize: "170px" } }), 1190, 600);
    const l3 = put(h("p", { class: "lbl", text: "showed qualifying activity on or after day 7" }), 1190, 746, 640);
    const s3 = put(h("p", { class: "note", text: `${d7.pct}% · 95% interval ${d7.low}–${d7.high}% · sampled launches with observed trading` }), 1190, 784, 640);
    const foot = put(h("p", { class: "say gray" }), 60, 880);
    S.add(field, put(mud("LAUNCH SURVIVAL STUDY"), 60, 96), put(h("span", { class: "tag", text: "built during Long Tail" }), 640, 100), n1, l1, s1, n2, l2, n3, l3, s3, foot);
    const PICK = 8.2, CULL = 9.6, WIN = 13.6;
    S.hit(PICK);
    S.hit(CULL, "tick");
    S.hit(WIN);
    S.type(foot, "A dated trial, not a launchpad-wide result. Solana counts the launches. CoinGecko follows their markets.", 20.6, 44, 3);
    return t => {
      const shown = Math.floor(N * ease((t - 2.0) / 4.6));
      const pick = ease((t - PICK) / 0.6), cull = ease((t - CULL) / 0.6), win = t >= WIN;
      ctx.clearRect(0, 0, field.width, field.height);
      for (let i = 0; i < shown; i++) {
        const x = (i % COLS) * PITCH, y = Math.floor(i / COLS) * PITCH;
        const kept = followed.has(i);
        let alpha = kept ? 0.5 + 0.5 * pick : 0.5 - 0.36 * pick;
        if (kept && untraded.has(i)) alpha -= 0.5 * cull;
        ctx.fillStyle = win && i === one ? "#00ffff" : `rgb(244 245 244 / ${alpha})`;
        const size = kept && pick > 0 ? 6 + 2 * pick : 6;
        ctx.fillRect(x + (PITCH - size) / 2, y + (PITCH - size) / 2, size, size);
      }
      if (win) {
        const x = (one % COLS) * PITCH + PITCH / 2, y = Math.floor(one / COLS) * PITCH + PITCH / 2, r = 16 + 5 * Math.sin((t - WIN) * 5);
        ctx.strokeStyle = "#00ffff";
        ctx.lineWidth = 2;
        ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
      }
      n1.textContent = t >= 2.0 ? thousands(shown) : "";
      reveal(l1, t - (3.2));
      reveal(s1, t - (6.6));
      n2.textContent = t < PICK ? "" : t < CULL ? thousands(STUDY.followed) : `${STUDY.followed} → ${STUDY.traded}`;
      l2.textContent = t < PICK ? "" : t < CULL ? "followed: 1 launch in 40, chosen by mint hash" : "followed → with observed trading (CoinGecko)";
      n3.textContent = win ? `${d7.count} of ${d7.told}` : "";
      reveal(l3, t - (WIN + 2.6));
      reveal(s3, t - (WIN + 3.6));
    };
  }, { chip: TRIAL_CHIP, vo: [
    "The same split scales to a cohort.",
    "Solana counts the pump.fun launches, including the ones nobody traded.",
    "CoinGecko follows their markets.",
    "In a four-hour trial from November 20, 1 of 150 sampled launches with observed trading showed qualifying activity on or after day 7.",
    "That is a dated trial, not a launchpad-wide result.",
  ] });

  closing(6, true);
}

/** The close: the logotype assembles beside the cat, then the line, where to go and the credits. */
function closing(bars, credits) {
  scene("close", bars, "exit", S => {
    const mark = logo();
    const { cat: c, ground } = gateCat(S);
    const line = put(h("p", { class: "mid" }), 110, 690);
    const cta = put(h("p", { class: "cta" }, h("span", { class: "btn" }, "sniffer.mmrzz.com/?case=ifcred9501am", h("span", { text: "→" }))), 110, 782);
    const go = put(h("p", { class: "meta" }), 910, 792);
    const roll = put(h("p", { class: "credits", text: credits
      ? "Built during Long Tail: creator market track record · launch survival study\nData by Coingecko API · On-chain market data provided by GeckoTerminal · Solana reads through Helius · github.com/MzzuMrz/sniffer"
      : `real case · read ${CAP.readAt.slice(0, 10)} 23:33 UTC · Solana reads through Helius · market data by Coingecko API` }), 110, 872);
    S.add(put(mark.el, 110, 150, 960), line, cta, go, roll);
    S.hit(0.2);
    S.type(line, "the token is new. the creator isn't.", 1.0, 18);
    S.hit(3.4);
    S.type(go, "Open the case. Check our work.", 3.7, 30, 9);
    return t => {
      mark.at(t - 0.2, 1.5);
      ground.style.clipPath = "";
      c.show("escape", 5);
      reveal(cta, t - (3.4));
      reveal(roll, t - (5.6));
    };
  }, { vo: credits ? ["The token is new. The creator isn't.", "Open the case, and check our work."] : [] });
}

function buildTeaser() {
  scene("bait", 4, "cat cat.txt", S => {
    const { cat: c, ground } = gateCat(S, 130, 200, 700);
    const a = put(h("p", { class: "big", style: { fontSize: "92px" } }), 930, 330), b = put(h("p", { class: "big", style: { fontSize: "92px" } }), 930, 440);
    S.add(a, b);
    S.type(a, "every token looks new", 1.6, 16);
    S.type(b, "some creators aren't", 4.4, 16, 3);
    S.hit(4.4);
    return t => {
      ground.style.clipPath = `inset(-4px ${(1 - ease(t / 1.2)) * 100}% -4px 0)`;
      if (t < 4.4) c.show("idle", catIndex("idle", t));
      else c.show("escape", Math.min(5, catIndex("escape", t - 4.4, false)));
    };
  });
  scene("contract", 4, `sniff ${short(CAP.mint)}`, S => {
    const { cat: c } = gateCat(S, 130, 200, 700);
    const ask = put(h("p", { class: "mid" }), 930, 220), mint = put(h("p", { class: "mid teal" }), 930, 290);
    const fastest = Math.min(...SALES.map(s => s.seconds));
    const rows = [`case ${CAP.caseId} · read ${CAP.readAt.slice(0, 10)}`, "├─ creator ············ 15 earlier launches", `├─ sold all in 24 h ··· ${SALES.length} of ${CAP.launches.length - 1}`,
      `├─ fastest sale ······· ${fastest} s after launch`, "└─ every claim has its transaction"].map((text, i) => ({ text, el: put(h("p", { class: "tree" }), 930, 400 + i * 52) }));
    S.add(ask, mint, rows.map(r => r.el));
    S.type(ask, "what is your contract:", 0.4, 26);
    S.type(mint, `${CAP.mint.slice(0, 8)} ··· ${CAP.mint.slice(-8)}`, 1.4, 28);
    rows.forEach((r, i) => S.type(r.el, r.text, 2.6 + i * 0.9, 44, i === rows.length - 1 ? 3 : 0.1));
    return t => c.show("search", catIndex("search", t));
  });
  scene("levels", 4, "cat findings.txt", S => {
    const block = (y, level, text, from) => {
      const l = put(h("p", { class: "lvl", text: level }), 150, y), p = put(h("p", { class: "say", style: { fontSize: "34px" } }), 150, y + 40, 1600);
      S.add(l, p);
      S.hit(from, "tick");
      S.type(p, text, from + 0.15, 52);
      return t => reveal(l, t - (from));
    };
    const fact = block(190, "━━━  fact  [E-63]", "8.03574656 SOL reached the creator address 16 minutes before launch", 0.4);
    const sign = block(340, "━ ━  indication", "in 8 of 15 earlier launches it sold its entire allocation within 24 hours", 2.4);
    const a = put(h("p", { class: "big", style: { fontSize: "100px" } }), 150, 560), b = put(h("p", { class: "big dim", style: { fontSize: "100px" } }), 150, 690);
    S.add(a, b);
    S.type(a, "facts  indications  hypotheses", 4.4, 30);
    S.type(b, "no verdicts  no buy signals", 6.0, 30, 3);
    return t => { fact(t); sign(t); };
  });
  closing(3, false);
}

/* ---------- the tube, what stays on screen, and the clock ---------- */
const tube = h("div", { class: "tube" });
const wired = h("canvas", { class: "wired", width: 1888, height: 1048 });
const wipe = h("canvas", { class: "wipe", width: 1888, height: 1048 });
const grain = h("canvas", { class: "grain", width: 472, height: 262 });
const flash = h("div", { class: "flash" });
const timecode = h("p", { class: "hud hud-tc" });
const chip = h("p", { class: "hud hud-r" });
const command = h("span", { class: "cmd" });
const layer = h("p", { class: "hud hud-layer" });
(KIND === "teaser" ? buildTeaser : buildFilm)();
tube.append(wired, ...scenes.map(s => s.el), wipe, grain, flash, timecode,
  h("p", { class: "hud hud-l" }, h("b", { text: "sniffer" }), "  /  long tail"), chip,
  h("p", { class: "hud hud-rule", text: `${"-".repeat(150)}<read-only>-<public data>-<no advice>---` }),
  h("p", { class: "hud hud-ps1" }, h("span", { class: "who", text: "sniffer" }), `:${KIND === "teaser" ? "~" : CAP.caseId}$ `, command),
  layer);
stage.append(tube, h("div", { class: "crop" }, ["c1", "c2", "c3", "c4"].map(c => h("i", { class: c }))));

let clock = 0;
for (const s of scenes) {
  s.from = clock;
  clock += s.bars * BAR;
  s.to = clock;
}
const DURATION = clock;
window.DURATION = DURATION;
window.SCENES = scenes.map(({ name, from, to, vo }) => ({ name, from, to, vo }));
window.SFX = scenes.flatMap(s => [
  ...(s.from > 0 ? [{ t: s.from, kind: "cut" }] : []),
  { t: s.from + 0.12, kind: "type", n: s.cmd.length, cps: 26 },
  ...s.fx.map(({ at, ...rest }) => ({ t: s.from + at, ...rest }))
]).sort((a, b) => a.t - b.t);

/* The wired: columns of hex that fall slowly behind everything, and a band of signal that rolls down. */
const WCOL = 30, WROW = 30;
function drawWired(t) {
  const g = wired.getContext("2d");
  g.clearRect(0, 0, wired.width, wired.height);
  g.font = "22px VT323";
  g.textBaseline = "top";
  for (let c = 0; c < wired.width / WCOL; c++) {
    if (hash(c, 3) > 0.34) continue;
    const speed = 22 + hash(c, 5) * 60, head = (t * speed / WROW + hash(c, 7) * 60) % 60, len = 6 + Math.floor(hash(c, 9) * 14);
    for (let r = 0; r < wired.height / WROW + 1; r++) {
      const behind = (head - r + 60) % 60;
      if (behind > len) continue;
      const a = behind < 1 ? 0.2 : 0.075 * (1 - behind / len);
      g.fillStyle = behind < 1 ? `rgb(111 211 199 / ${a})` : `rgb(244 245 244 / ${a})`;
      g.fillText("0123456789abcdef"[Math.floor(hash(c * 31 + r, Math.floor(t * 6 + c)) * 16)], c * WCOL + 6, r * WROW);
    }
  }
  const band = ((t / 7) % 1) * (wired.height + 400) - 200;
  const grad = g.createLinearGradient(0, band - 120, 0, band + 120);
  grad.addColorStop(0, "rgb(111 211 199 / 0)");
  grad.addColorStop(0.5, "rgb(111 211 199 / 0.035)");
  grad.addColorStop(1, "rgb(111 211 199 / 0)");
  g.fillStyle = grad;
  g.fillRect(0, band - 120, wired.width, 240);
}
/* Film grain: a fresh field every frame, from the frame number, so a render is repeatable. */
const grainData = grain.getContext("2d").createImageData(grain.width, grain.height);
function drawGrain(frame) {
  let seed = (frame * 2654435761) >>> 0 || 1;
  const d = grainData.data;
  for (let i = 0; i < d.length; i += 4) {
    seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0;
    const v = seed & 255;
    d[i] = d[i + 1] = d[i + 2] = 255;
    d[i + 3] = v > 236 ? 7 + (v & 7) : 0;          // sparse specks, not a veil
  }
  grain.getContext("2d").putImageData(grainData, 0, 0);
}
/* The cut: the old picture breaks into blocks with a teal edge (the logotype's ░▒▓█), the new one comes
   out of them. It straddles the bar, so the cut itself stays on the beat. */
const CELL = 48, WIPE = 0.3;
function drawWipe(t) {
  const g = wipe.getContext("2d");
  const cut = scenes.slice(1).map(s => s.from).find(c => Math.abs(t - c) < WIPE + 0.02);
  g.clearRect(0, 0, wipe.width, wipe.height);
  if (cut == null) return;
  const cols = Math.ceil(wipe.width / CELL), rows = Math.ceil(wipe.height / CELL);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const phi = 0.7 * (c / cols) + 0.3 * hash(c, r * 3 + cut);
    const level = t < cut ? clamp01((t - (cut - WIPE + phi * 0.2)) / 0.1) : 1 - clamp01((t - (cut + phi * 0.2)) / 0.1);
    if (level <= 0) continue;
    const step = Math.ceil(level * 4) / 4;            // ░ ▒ ▓ █
    g.fillStyle = `rgb(0 0 0 / ${step})`;
    g.fillRect(c * CELL, r * CELL, CELL, CELL);
    if (step < 1) {
      g.fillStyle = `rgb(111 211 199 / ${0.55 * (1 - Math.abs(2 * step - 1))})`;
      const inset = CELL * (1 - step) / 2;
      g.fillRect(c * CELL + inset, r * CELL + inset, CELL - 2 * inset, CELL - 2 * inset);
    }
  }
}
const pad2 = n => String(Math.floor(n)).padStart(2, "0");

window.renderAt = t => {
  const cur = Math.max(0, scenes.findIndex(s => t < s.to));
  const s = scenes[t >= DURATION ? scenes.length - 1 : cur], lt = t - s.from;
  for (const other of scenes) other.el.style.display = other === s ? "" : "none";
  LT = lt;
  s.update(lt);
  const typedCommand = s.cmd.slice(0, Math.max(0, Math.floor((lt - 0.12) * 26)));
  command.textContent = typedCommand + (typedCommand.length < s.cmd.length || Math.floor(t * 2.2) % 2 === 0 ? "█" : " ");
  chip.textContent = s.chip;
  layer.replaceChildren("layer ", h("b", { text: `${String(scenes.indexOf(s) + 1).padStart(2, "0")}/${String(scenes.length).padStart(2, "0")}` }), `  ·  ${s.name}`);
  // What lands, lands hard: the screen shakes, a flash, and the big type splits into red and cyan for a moment.
  const frame = Math.round(t * FPS);
  const last = s.fx.filter(f => (f.kind === "hit" || f.kind === "tick") && f.at <= lt).pop();
  const dt = last ? lt - last.at : 9;
  const hard = last?.kind === "hit";
  const amp = hard ? 11 * (1 - clamp01(dt / 0.35)) ** 2 : 2.5 * (1 - clamp01(dt / 0.12));
  const zoom = hard ? 1 + 0.012 * (1 - clamp01(dt / 0.3)) ** 2 : 1;
  tube.style.transform = amp > 0.05 ? `translate(${((hash(frame, 1) - 0.5) * 2 * amp).toFixed(1)}px, ${((hash(frame, 2) - 0.5) * 2 * amp).toFixed(1)}px) scale(${zoom.toFixed(4)})` : "";
  flash.style.opacity = hard ? String((0.16 * (1 - clamp01(dt / 0.16))).toFixed(3)) : "0";
  const split = hard ? 9 * (1 - clamp01(dt / 0.3)) : 0;
  tube.style.setProperty("--ca", `${split.toFixed(1)}px`);
  tube.style.setProperty("--caa", split > 0.1 ? "0.75" : "0");
  tube.style.opacity = String(Math.min(clamp01(t / 0.5), clamp01((DURATION - t) / 0.9)));
  drawWired(t);
  drawGrain(frame);
  drawWipe(t);
  timecode.replaceChildren("● ", h("b", { text: `${pad2(t / 60)}:${pad2(t % 60)}:${pad2((t * FPS) % FPS)}` }), `  /  ${pad2(DURATION / 60)}:${pad2(DURATION % 60)}:00`);
};

window.ready = (async () => {
  await document.fonts.ready;
  await Promise.all(["VT323", "JBM"].map(f => document.fonts.load(`40px "${f}"`)));
  await Promise.all([...document.images].map(image => image.decode()));
  window.renderAt(0);
  return { kind: KIND, duration: DURATION };
})();
