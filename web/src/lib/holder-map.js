/* The holder map's layout, shared by the screen (SVG) and the report (PDF): one geometry, two inks.
   The payload's x and y are not used. A map placed by coordinates on a fixed canvas reads as a tangle once
   its labels are long; here the links decide the shape:
   - every set of linked wallets is a tree read left to right, from the wallet most links meet (the hub,
     usually the funder), one column per step away from it;
   - a link is a wire drawn as `tree` draws one: out of its wallet, down a trunk, along a branch into the
     next wallet, its reason written on the branch. Wires never cross a window or another branch;
   - a link between two wallets of the same column runs in a bracket at the column's right edge;
   - the cluster's wallets sit together in one frame that carries the cluster's name and share, when the
     payload names one cluster and the frame holds nothing else;
   - the wallets no link reaches are listed under the trees, by share.
   Every size comes from `m`, the medium's metrics, so the same layout holds at 15 px and at 7 pt. */
import { wrap } from "./pdf.js";
import { LINKED_SHARE_MIN } from "./signals.js";

/** The screen's metrics: JetBrains Mono at 15 px draws 9 px a character. */
export const SCREEN = {
  size: 15, cw: 9, lh: 19, padX: 10, padY: 7, bar: 3, trunk: 18, bracket: 10, gap: 1, minGutter: 72,
  labelChars: 16, rowGap: 28, band: 26, looseGap: 16, margin: 12,
};

const PCT = /^\d+(?:\.\d+)?%$/;

/** "5Lf1…a9F3 (funder)" is a name and a role; the share is drawn apart, so "0%" is dropped from the role. */
export function splitLabel(label) {
  const text = String(label ?? "");
  const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(text);
  if (!m || !m[1]) return { name: text, role: "" };
  const role = m[2].split(",").map(s => s.trim()).filter(s => s && !PCT.test(s)).join(", ");
  return { name: m[1], role };
}

/** Which ends of a link carry an arrowhead, from its title: "a -> b" one way, "a <-> b" both, "a · b" none. */
export function heads(link) {
  const t = String(link.title ?? "");
  if (/<->/.test(t)) return "both";
  if (/->/.test(t)) return "one";
  return "none";
}

const share = n => Number(n.pct) || 0;

/**
 * @param {{ nodes: Record<string, object>, links: object[], supply?: object[] }} d  the holders payload
 * @param {typeof SCREEN} m  the medium's metrics
 */
export function layoutHolderMap(d, m = SCREEN) {
  const nodes = d.nodes || {};
  const keys = Object.keys(nodes);
  const links = (d.links || []).filter(e => nodes[e.from] && nodes[e.to] && e.from !== e.to);
  const adj = new Map(keys.map(k => [k, []]));
  for (const e of links) {
    adj.get(e.from).push({ k: e.to, e });
    adj.get(e.to).push({ k: e.from, e });
  }
  const pct = k => share(nodes[k]);
  const isClu = k => nodes[k].kind === "clu";
  const byShare = (a, b) => pct(b) - pct(a) || (a < b ? -1 : a > b ? 1 : 0);
  const near = k => [...new Set(adj.get(k).map(a => a.k))];
  const linked = (a, b) => adj.get(a).some(x => x.k === b);

  /* The sets of linked wallets, the largest first; the wallets no link reaches, by share. */
  const comps = [];
  const seen = new Set();
  for (const k of [...keys].sort(byShare)) {
    if (seen.has(k) || adj.get(k).length === 0) continue;
    const comp = [];
    const queue = [k];
    seen.add(k);
    while (queue.length) {
      const x = queue.shift();
      comp.push(x);
      for (const y of near(x)) if (!seen.has(y)) { seen.add(y); queue.push(y); }
    }
    comps.push(comp);
  }
  comps.sort((a, b) => b.length - a.length || Math.max(...b.map(pct)) - Math.max(...a.map(pct)));
  const loose = keys.filter(k => adj.get(k).length === 0).sort(byShare);

  /* Each set as a tree from its hub: breadth first, so a link spans one column at most. */
  const out = k => links.filter(e => e.from === k).length;
  const depth = new Map();
  const kids = new Map(keys.map(k => [k, []]));
  const via = new Map();
  for (const comp of comps) {
    const root = [...comp].sort((a, b) => near(b).length - near(a).length
      || Number(nodes[b].kind === "fund") - Number(nodes[a].kind === "fund") || out(b) - out(a) || byShare(a, b))[0];
    depth.set(root, 0);
    const queue = [root];
    while (queue.length) {
      const x = queue.shift();
      for (const { k: y, e } of [...adj.get(x)].sort((p, q) => byShare(p.k, q.k))) {
        if (depth.has(y)) continue;
        depth.set(y, depth.get(x) + 1);
        via.set(y, e);
        kids.get(x).push(y);
        queue.push(y);
      }
    }
  }
  /* Siblings: the cluster's wallets first (those whose branch stays in the cluster before the rest), then
     by share; two linked siblings sit next to each other, so their bracket is short and crosses nothing. */
  const pure = k => isClu(k) && kids.get(k).every(pure);
  const rank = k => (isClu(k) ? (pure(k) ? 0 : 1) : 2);
  for (const k of keys) {
    const left = kids.get(k).sort((a, b) => rank(a) - rank(b) || byShare(a, b));
    const ordered = [];
    while (left.length) {
      let cur = left.shift();
      ordered.push(cur);
      for (let i = left.findIndex(s => linked(cur, s)); i >= 0; i = left.findIndex(s => linked(cur, s))) {
        cur = left.splice(i, 1)[0];
        ordered.push(cur);
      }
    }
    kids.set(k, ordered);
  }

  /* Rows: a wallet sits on its first child's row, so the main line of each tree runs straight. */
  const row = new Map();
  const place = (k, r) => {
    row.set(k, r);
    let next = r + 1;
    kids.get(k).forEach((c, i) => { next = place(c, i === 0 ? r : next); });
    return next;
  };

  /* Each link: a branch of its tree, a wire across one column, or a bracket within one. */
  const lines = e => wrap(String(e.type ?? "").toLowerCase(), m.labelChars).filter(Boolean);
  const kindOf = e => {
    if (via.get(e.to) === e) return { kind: "tree", a: e.from, b: e.to };
    if (via.get(e.from) === e) return { kind: "tree", a: e.to, b: e.from };
    const df = depth.get(e.from), dt = depth.get(e.to);
    if (df === dt) return { kind: "same" };
    return df < dt ? { kind: "cross", a: e.from, b: e.to } : { kind: "cross", a: e.to, b: e.from };
  };
  const plan = links.map(e => ({ e, ...kindOf(e), lines: lines(e) }));

  /* Columns: one box width for the whole map; each gutter as wide as the longest reason written in it. */
  const boxW = Math.max(
    13 * m.cw,
    ...keys.map(k => {
      const { name, role } = splitLabel(nodes[k].label);
      return Math.max(name.length, (role ? role.length + 2 : 0) + `${pct(k)}%`.length) * m.cw;
    }),
  ) + 2 * m.padX;
  const boxH = 2 * m.lh + 2 * m.padY + m.bar;
  const cols = Math.max(0, ...[...depth.values()]) + 1;
  const gutter = Array(cols).fill(m.minGutter);
  for (const p of plan) {
    if (p.kind === "same") continue;
    const c = depth.get(p.b);
    const text = Math.max(0, ...p.lines.map(l => l.length)) * m.cw;
    gutter[c] = Math.max(gutter[c], m.trunk + (p.kind === "cross" ? 0 : 8) + text + 3 * m.padX);
  }
  const colX = [0];
  for (let c = 1; c < cols; c++) colX[c] = colX[c - 1] + boxW + gutter[c];

  const pitch = boxH + m.rowGap;
  const box = new Map();
  let y = 0;
  let bottom = 0;
  for (const comp of comps) {
    const root = comp.find(k => depth.get(k) === 0);
    const rows = place(root, 0);
    for (const k of comp) {
      const top = y + row.get(k) * pitch;
      box.set(k, { key: k, x: colX[depth.get(k)], y: top, w: boxW, h: boxH, cy: top + boxH / 2 });
    }
    bottom = y + (rows - 1) * pitch + boxH;
    y = bottom + m.rowGap + m.band;
  }

  /* The wires. A wire ends a hair short of its window, where the arrowhead's tip lands. */
  const right = b => b.x + b.w;
  const wires = plan.map(p => {
    const { e } = p;
    const h = heads(e);
    let pts, hit, label;
    let forward = true;
    if (p.kind === "tree") {
      const P = box.get(p.a), C = box.get(p.b);
      const tx = right(P) + m.trunk;
      pts = P.cy === C.cy ? [[right(P) + m.gap, P.cy], [C.x - m.gap, C.cy]]
        : [[right(P) + m.gap, P.cy], [tx, P.cy], [tx, C.cy], [C.x - m.gap, C.cy]];
      hit = [P.cy === C.cy ? right(P) : tx, C.cy, C.x, C.cy];
      label = { x: tx + 8, y: C.cy - 6 - (p.lines.length - 1) * m.lh, anchor: "start" };
      forward = e.from === p.a;
    } else if (p.kind === "cross") {
      const A = box.get(p.a), B = box.get(p.b);
      const o = m.lh / 2;
      const tx = right(A) + m.bracket;
      pts = [[right(A) + m.gap, A.cy + o], [tx, A.cy + o], [tx, B.cy + o], [B.x - m.gap, B.cy + o]];
      hit = [tx, B.cy + o, B.x, B.cy + o];
      label = { x: B.x - 2 * m.padX, y: B.cy + o + m.lh, anchor: "end" };
      forward = e.from === p.a;
    } else {
      const [A, B] = [box.get(e.from), box.get(e.to)].sort((s, t) => s.cy - t.cy);
      const o = m.lh / 2;
      const xr = right(A) + m.bracket;
      pts = [[right(A) + m.gap, A.cy + o], [xr, A.cy + o], [xr, B.cy - o], [right(B) + m.gap, B.cy - o]];
      hit = [xr, A.cy + o, xr, B.cy - o];
      label = { x: xr + 6, y: (A.cy + B.cy) / 2 - ((p.lines.length - 1) * m.lh) / 2 + m.size * 0.35, anchor: "start" };
      forward = A.key === e.from;
    }
    return {
      id: e.id, level: e.level, link: e, from: e.from, to: e.to, points: pts, hit,
      start: h === "both" || (h === "one" && !forward), end: h === "both" || (h === "one" && forward),
      label: { ...label, lines: p.lines },
    };
  });

  /* The cluster's frame, when the payload names one cluster and nothing else falls inside it. */
  let frame = null;
  const clusters = (d.supply || []).filter(s => s.cls === "clu");
  const members = keys.filter(k => isClu(k) && box.has(k));
  if (clusters.length === 1 && members.length >= 2 && new Set(members.map(k => comps.findIndex(c => c.includes(k)))).size === 1) {
    const pad = m.padX;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const k of members) {
      const b = box.get(k);
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, right(b)); y1 = Math.max(y1, b.y + b.h);
    }
    for (const w of wires) {
      if (!isClu(w.from) || !isClu(w.to)) continue;
      y0 = Math.min(y0, w.label.y - m.size);
    }
    const f = { x: x0 - pad, y: y0 - pad - m.size * 0.4, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad + m.size * 0.4 };
    const inside = [...box.values()].some(b => !isClu(b.key)
      && b.x < f.x + f.w && b.x + b.w > f.x && b.y < f.y + f.h && b.y + b.h > f.y);
    const c = clusters[0];
    /* Red when the answer says it looks off, by the answer's own rule (lib/signals.js): linked wallets
       holding that much of the supply. The map and the answer then name the same thing the same way. */
    if (!inside) frame = { ...f, label: `${c.label} · ${c.pct}%`, off: Number(c.pct) >= LINKED_SHARE_MIN };
  }

  /* The wallets no link reaches: under the trees, as wide as they are, by share. */
  let looseHead = null;
  if (loose.length) {
    const treesW = cols > 0 && comps.length ? colX[cols - 1] + boxW : 0;
    const per = Math.max(1, Math.floor((Math.max(treesW, Math.min(loose.length, 4) * (boxW + m.looseGap) - m.looseGap) + m.looseGap) / (boxW + m.looseGap)));
    const top = comps.length ? y - m.band / 2 : 0;
    looseHead = { x: 0, y: top + m.size };
    loose.forEach((k, i) => {
      const bx = (i % per) * (boxW + m.looseGap);
      const by = top + m.size * 1.6 + Math.floor(i / per) * (boxH + m.looseGap);
      box.set(k, { key: k, x: bx, y: by, w: boxW, h: boxH, cy: by + boxH / 2 });
    });
  }

  /* The boxes' contents: name on the first line, role and share on the second, the share as a bar. */
  const most = Math.max(0, ...keys.map(pct));
  const boxes = [...box.values()].map(b => {
    const n = nodes[b.key];
    const { name, role } = splitLabel(n.label);
    return { ...b, name, role, pct: `${pct(b.key)}%`, kind: n.kind || "", bar: most > 0 ? pct(b.key) / most : 0 };
  });

  /* Bounds: every box, reason, the frame and its name, the list's head. */
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (ax, ay, bx, by) => { x0 = Math.min(x0, ax); y0 = Math.min(y0, ay); x1 = Math.max(x1, bx); y1 = Math.max(y1, by); };
  for (const b of boxes) grow(b.x, b.y, right(b), b.y + b.h);
  for (const w of wires) {
    const len = Math.max(0, ...w.label.lines.map(l => l.length)) * m.cw;
    const lx = w.label.anchor === "end" ? w.label.x - len : w.label.x;
    grow(lx, w.label.y - m.size, lx + len, w.label.y + (w.label.lines.length - 1) * m.lh + m.size * 0.3);
    for (const [px, py] of w.points) grow(px, py, px, py);
  }
  if (frame) grow(frame.x, frame.y - m.size * 0.7, Math.max(frame.x + frame.w, frame.x + 2 * m.padX + frame.label.length * m.cw), frame.y + frame.h);
  if (looseHead) grow(0, looseHead.y - m.size, 0, looseHead.y);
  if (!boxes.length) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
  const M = m.margin;
  return {
    x: x0 - M, y: y0 - M, width: x1 - x0 + 2 * M, height: y1 - y0 + 2 * M,
    boxes, wires, frame, looseHead, metrics: m,
  };
}
