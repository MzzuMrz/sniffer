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

/** The static mark in the footer. */
export function FootMark() {
  return <pre id="foot-mark" aria-hidden="true">{MARK.join("\n")}</pre>;
}

/* Hero mark: real ASCII text on an integer pixel grid. Characters resolve from noise, then the brackets
   fill with the case's addresses, streaming row by row; the square stays solid because it is the evidence.
   It redraws at 15 fps straight into the <pre>, outside React: the text is built from constants only. */
const NOISE = "+/:.#=*%";
const TAPE = "5Lf1qK8vR3mXwT7pZcN2hJ6bYdE4sGa9F3D3a9WkP7tQ2xVn5RbM8cL4yH6jZu7e2c9cTe3NqB5vK8wX2mR7pL4hY6dZs4b7W7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump";
const SQ = { r0: 11, r1: 19, c0: 15, c1: 26 };
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const CELLS = [];
for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
  const ch = MARK[r][c] || " ";
  const inSq = r >= SQ.r0 && r <= SQ.r1 && c >= SQ.c0 && c <= SQ.c1;
  CELLS.push({ r, c, ch, i: r * COLS + c, solid: ch === "#" && !inSq });
}

function ledger(cell, t) {
  if (!cell.solid) return [cell.ch, ""];
  const dir = cell.r % 2 ? 1 : -1, speed = 3 + (cell.r % 3), step = Math.floor(t * speed);
  const k = cell.c + cell.r * 11 + step * dir;
  return [TAPE[((k % TAPE.length) + TAPE.length) % TAPE.length], hash(cell.r, step + cell.c * dir) < 0.12 ? "g" : ""];
}

function glyph(cell, t, reduce) {
  if (cell.ch === " ") return [" ", ""];
  if (reduce) return [cell.ch, ""];
  const at = 0.15 + hash(cell.i, 1) * 1.1;
  if (t >= at) return ledger(cell, t);
  return [NOISE[Math.floor(hash(cell.i, Math.floor(t * 18)) * NOISE.length)], t > at - 0.35 ? "g" : "d"];
}

function frameHTML(t, reduce) {
  let html = "";
  for (let r = 0; r < ROWS; r++) {
    let tone = null, run = "";
    const flush = () => { if (run) html += tone ? `<span class="${tone}">${run}</span>` : run; run = ""; };
    for (let c = 0; c < COLS; c++) {
      const [g, tn] = glyph(CELLS[r * COLS + c], t, reduce);
      if (tn !== tone) { flush(); tone = tn; }
      run += g;
    }
    flush();
    if (r < ROWS - 1) html += "\n";
  }
  return html;
}

export function HeroMark() {
  const ref = useRef(null);

  useEffect(() => {
    const pre = ref.current;
    const reduce = prefersReducedMotion();
    let start = performance.now(), last = 0, raf = 0, alive = true;
    const render = now => { pre.innerHTML = frameHTML((now - start) / 1000, reduce); };

    /* JetBrains Mono advances 0.6em, so font sizes in steps of 5px give whole-pixel cells. */
    function fit() {
      const box = pre.parentElement, cs = getComputedStyle(box);
      const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      let fs = 20;
      while (fs > 5 && COLS * fs * 0.6 > avail) fs -= 5;
      pre.style.fontSize = fs + "px";
      pre.style.lineHeight = Math.round(fs * 0.6 / 0.6875) + "px";
    }
    function loop(now) {
      if (now - last > 1000 / 15) { render(now); last = now; }   // 15 fps reads as typed text, not video
      raf = requestAnimationFrame(loop);
    }
    const replay = () => { start = performance.now(); };
    const onResize = () => { fit(); render(performance.now()); };

    pre.addEventListener("click", replay);
    window.addEventListener("resize", onResize);
    fit(); render(performance.now() + 99999);
    (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => {
      if (!alive) return;
      fit();
      start = performance.now();
      if (reduce) render(start); else raf = requestAnimationFrame(loop);
    });

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      pre.removeEventListener("click", replay);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return <pre id="mark" ref={ref} role="img" aria-label="Threadline mark: two interlocking brackets around a square, drawn in ASCII characters" />;
}
