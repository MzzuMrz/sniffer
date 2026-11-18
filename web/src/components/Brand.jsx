/* Brand: the ASCII mark (same grid as the video and logo exports), the pixel wordmark and the 16 px icon. */
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/env.js";

export const MARK = ["############################+:", "###########################+:/", "##########################+:/.", "#########################+:/.", "########################++/.", "#######+                              ./:+", "#######+:                            ./:+#", "#######+:                           ./:+##", "#######+:                         ./:++###", "#######+:                        ./:+#####", "#######+:                        /++######", "#######+:      +::::::::::+      ::#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "######++/      +::::::::::+      :+#######", "#####+:/.                        :+#######", "###++:/.                         :+#######", "##+:/.                           :+#######", "#+:/.                            :+#######", "+:/.                              +#######", "              ./++########################", "             ./:+#########################", "            ./:+##########################", "            /:+###########################", "            :+############################"];
const COLS = 42, ROWS = 30;

const PIXEL = {
  t: [".....", ".#...", ".#...", "####.", ".#...", ".#...", ".#...", ".#...", ".#..#", "..##."],
  h: ["#....", "#....", "#....", "#.##.", "##..#", "#...#", "#...#", "#...#", "#...#", "#...#"],
  r: [".....", ".....", ".....", "#.##.", "##..#", "#....", "#....", "#....", "#....", "#...."],
  e: [".....", ".....", ".....", ".###.", "#...#", "#...#", "#####", "#....", "#...#", ".###."],
  a: [".....", ".....", ".....", ".###.", "....#", ".####", "#...#", "#...#", "#..##", ".##.#"],
  d: ["....#", "....#", "....#", ".##.#", "#..##", "#...#", "#...#", "#...#", "#..##", ".##.#"],
  l: [".##..", "..#..", "..#..", "..#..", "..#..", "..#..", "..#..", "..#..", "..#..", "...##"],
  i: ["..#..", ".....", ".....", ".##..", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  n: [".....", ".....", ".....", "#.##.", "##..#", "#...#", "#...#", "#...#", "#...#", "#...#"]
};

export const ICON_PATH = "M0 0h11v1h-11zM0 1h10v1h-10zM0 2h9v1h-9zM0 3h3v1h-3zM0 4h3v1h-3zM15 4h1v1h-1zM0 5h3v1h-3zM14 5h2v1h-2zM0 6h3v1h-3zM6 6h4v1h-4zM13 6h3v1h-3zM0 7h3v1h-3zM6 7h4v1h-4zM13 7h3v1h-3zM0 8h3v1h-3zM6 8h4v1h-4zM13 8h3v1h-3zM0 9h3v1h-3zM6 9h4v1h-4zM13 9h3v1h-3zM0 10h2v1h-2zM13 10h3v1h-3zM0 11h1v1h-1zM13 11h3v1h-3zM13 12h3v1h-3zM7 13h9v1h-9zM6 14h10v1h-10zM6 15h10v1h-10z";

/** The 16 px brackets-and-square icon. */
export function MarkIcon() {
  return (
    <svg className="mk" viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <path d={ICON_PATH} />
    </svg>
  );
}

const WORD = "threadline", ADVANCE = 7, GAP = 0.1;
const WORDMARK_CELLS = [...WORD].flatMap((ch, li) =>
  PIXEL[ch].flatMap((row, r) => [...row].flatMap((v, c) => (v === "#" ? [{ x: li * ADVANCE + c, y: r }] : []))));

/** "threadline" drawn on the pixel grid. */
export function Wordmark() {
  return (
    <svg className="wm" viewBox={`0 0 ${WORD.length * ADVANCE - 2} 10`} fill="currentColor" role="img" aria-label="threadline">
      {WORDMARK_CELLS.map(({ x, y }) => <rect key={`${x}.${y}`} x={x} y={y} width={1 - GAP} height={1 - GAP} />)}
    </svg>
  );
}

/* The mark in #, compact (the MUD's emblem): the stage's corner, where the eye starts. */
export const EMBLEM = [
  "#####################+:/.     '",
  "####################+:/.    '/+",
  "###################+:/.  '/:+##",
  "######+:.              '/:+####",
  "######+:   +:::::::+   :+######",
  "######+:   :#######:   :+######",
  "######+:   :#######:   :+######",
  "######+:   +:::::::+   :+######",
  "####+:/.              ':+######",
  "##+:/.  '/:+###################",
  "+/.    '/:+####################",
  ".     '/:+#####################"
].join("\n");

/* The cat lives in the terminal (board p.5 and p.6): ANSI block pixels, holding the thread in cyan.
   . empty, W white, L lilac, D outline, K eye, P pink, C the thread. */
const CAT = [
  "......DD..........DD..............",
  ".....DPWD........DWPD.............",
  ".....DPPWD......DWPPD.............",
  "....DWPPWWDDDDDDWWPPWD............",
  "....DWWWWWWWWWWWWWWWWD............",
  "...DWWWWWWWWWWWWWWWWWWD...........",
  "...DWWWKWWWWWWWWKWWWWWD.......DD..",
  "...DWWKWKWWWWWWKWKWWWWD......DWWD.",
  "..DWWWWWWWWWWWWWWWWWWWWD.....DWWD.",
  "..DWPPWWWWWPWWWWWWPPWWWD.....DLWD.",
  "...DWWWWWWKWKWWWWWWWWWD......DLLD.",
  "....DWWWWWWWWWWWWWWWWD.......DWLD.",
  ".....DDWWWWWWWWWWWWDD........DWWD.",
  "......DWWWWWWWWWWWWWLLD......DLLD.",
  ".....DWWWWWWWWWWWWWLLLLD.....DLWD.",
  "....DWWWWWWWWWWWWWWWLLLLD....DWWD.",
  "..DDDDWWWWWWWWWWWWWWWLLWWD...DWLD.",
  "..DWWWWWWWWWWWWWWWWWWWWWWD...DLLD.",
  "..CDDDDDDDWWWWWWWWWLLLLWWWD..DWWD.",
  ".C.......DWWWWWWWWWWLLWWWWWD.DWLD.",
  "..C......DWWWDWWWWWWWWWWLLWWWWD...",
  ".C.......DWWWDWWWWWWWWWWLLWWD.....",
  "C.......DDDDDDDDDDDDDDDDDD........"
];
const CAT_INK = { W: "#f3f0e8", L: "#a99ad8", D: "#5a4f86", K: "#141019", P: "#ff8aa5", C: "#00ffff" };
const CAT_CELLS = CAT.flatMap((row, y) => [...row].flatMap((c, x) => (CAT_INK[c] ? [{ x, y, fill: CAT_INK[c] }] : [])));

/** The terminal's cat, in block pixels. Drawn, never read: what it says is text beside it. */
export function PixelCat({ size = 4 }) {
  const w = CAT[0].length, h = CAT.length;
  return (
    <svg className="pixel-cat" width={w * size} height={h * size} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" aria-hidden="true">
      {CAT_CELLS.map(({ x, y, fill }) => <rect key={`${x}.${y}`} x={x} y={y} width="1.02" height="1.02" fill={fill} />)}
    </svg>
  );
}

/** A section's head as a MUD prints it: -=( RULES )=-. The marks are drawn, the word is read. */
export function MudHead({ children, as: Tag = "p", id }) {
  return <Tag className="mud" id={id}>{children}</Tag>;
}

/** The static mark in the footer. */
export function FootMark() {
  return <pre id="foot-mark" aria-hidden="true">{MARK.join("\n")}</pre>;
}

/* Gate mark: real ASCII text on an integer pixel grid, built only from the logo's own characters. Each
   cell starts empty, flickers through the logo's ramp and lands on its glyph, top rows first. It draws
   straight into the <pre> at 24 fps, outside React: the text comes from constants only. */
const RAMP = ".:/+";
const ASSEMBLE_S = 1.9;
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const tone = ch => (ch === "#" || ch === " " ? "" : ch === "+" ? "g" : "d");
const finalChar = (r, c) => MARK[r][c] || " ";
const blank = () => " ";

/** The glyph of each cell t seconds into the entrance. */
function assembling(t) {
  return (r, c) => {
    const ch = finalChar(r, c);
    if (ch === " ") return " ";
    const at = 0.1 + (r / ROWS) * 0.7 + hash(r, c) * 0.6;
    if (t < at - 0.35) return " ";
    if (t < at) return RAMP[Math.floor(hash(c, r + Math.floor(t * 18)) * RAMP.length)];
    return ch;
  };
}

function frameHTML(charAt) {
  let html = "";
  for (let r = 0; r < ROWS; r++) {
    let cur = null, run = "";
    const flush = () => { if (run) html += cur ? `<span class="${cur}">${run}</span>` : run; run = ""; };
    for (let c = 0; c < COLS; c++) {
      const ch = charAt(r, c), t = tone(ch);
      if (t !== cur) { flush(); cur = t; }
      run += ch;
    }
    flush();
    if (r < ROWS - 1) html += "\n";
  }
  return html;
}

/**
 * @param {{ max?: number, onReady?: () => void }} props  max: largest font size in px (a multiple of 5);
 *   onReady: called once the mark has landed (at once with reduced motion)
 */
export function GateMark({ max = 20, onReady }) {
  const ref = useRef(null);
  const ready = useRef(onReady);
  useEffect(() => { ready.current = onReady; }, [onReady]);

  useEffect(() => {
    const pre = ref.current;
    const still = prefersReducedMotion() || typeof requestAnimationFrame !== "function";
    let start = 0, last = 0, raf = 0, done = false, alive = true;

    /* JetBrains Mono advances 0.6em, so font sizes in steps of 5px give whole-pixel cells. */
    function fit() {
      const box = pre.parentElement, cs = getComputedStyle(box);
      const inner = box.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
      const avail = Math.min(inner, window.innerWidth - 32);
      const lineOf = fs => Math.round(fs * 0.6 / 0.6875);
      /* Wide enough for the viewport, and at most a third of its height: on a MUD's login screen the art
         sits over the prompt, and the prompt (and the cat) stay on the first screen. */
      let fs = max;
      while (fs > 5 && (COLS * fs * 0.6 > avail || ROWS * lineOf(fs) > window.innerHeight * 0.32)) fs -= 5;
      pre.style.fontSize = fs + "px";
      pre.style.lineHeight = lineOf(fs) + "px";
    }
    function land() {
      done = true;
      pre.innerHTML = frameHTML(finalChar);
      ready.current?.();
    }
    function loop(now) {
      const t = (now - start) / 1000;
      if (t >= ASSEMBLE_S) { land(); return; }
      if (now - last > 1000 / 24) { pre.innerHTML = frameHTML(assembling(t)); last = now; }
      raf = requestAnimationFrame(loop);
    }
    function play() {
      cancelAnimationFrame(raf);
      done = false;
      start = performance.now();
      raf = requestAnimationFrame(loop);
    }
    const onResize = () => { fit(); if (done) pre.innerHTML = frameHTML(finalChar); };

    window.addEventListener("resize", onResize);
    fit();
    if (still) {
      land();
    } else {
      pre.innerHTML = frameHTML(blank);
      pre.addEventListener("click", play);
      (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => {
        if (!alive) return;
        fit();
        play();
      });
    }
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      pre.removeEventListener("click", play);
      window.removeEventListener("resize", onResize);
    };
  }, [max]);

  return <pre id="mark" ref={ref} role="img" aria-label="Threadline mark: two interlocking brackets around a square, drawn in ASCII characters" />;
}
