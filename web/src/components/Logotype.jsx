/* The logotype: "sniffer" in CP437 block characters, drawn by hand in the manner of a 1997 ANSI "info"
   screen. Full blocks and half blocks for the letters, the ▒ stripes on each stem's left edge, the i's
   dot as a shaded sphere, one crossbar for the ff, a ▀▄ notch where the n and i feet meet.
   LOGO is the source of truth: real text, 10 rows of 75 columns. The page draws it as VGA pixels
   (an 8×16 cell) in an SVG, so the stripes look the same in every font and at every size. */
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/env.js";
import { CELL_H, CELL_W, blockPaths } from "../lib/blockart.js";

export const LOGO = [
  "                        ▄▄▄▄        ▄▄█████▄ ▄▄█████▄",
  "                      ▄▒█████▄     ▒███  ███▒███  ███",
  "                      ▀▒█████▀     ████   ▀ ████   ▀",
  "                        ▀▀▀▀       ████     ████",
  " ▄▄██████▄  ██████████▄▄ ██████   █████████████████   ▄▄█████▄▄  █████▄███▄",
  "▒███    ▀██  ▒████▀▀█████  ▒███    ▒███     ▒███     ▒███   ▀███  ▒███▀▀███",
  "▀█████▄▄▄▄   ▒███    ▒███  ████    ████     ████     ███████████  ▒███",
  " ▀▀▀▀█████▄  ████    ████  ████    ████     ████     ▒███         ████",
  "██▄    ████  ▒███    ▒███  ▒███    ████     ████     ▀███▄  ▄██   ████",
  " ▀██████▀▀  ██████  ████▀▄███████ ███████  ███████    ▀▀██████▀  ███████"
];
const ROWS = LOGO.length;
const COLS = Math.max(...LOGO.map(l => [...l].length));
const GRID = LOGO.map(l => [...l.padEnd(COLS, " ")]);
export const LOGO_VIEWBOX = `0 0 ${COLS * CELL_W} ${ROWS * CELL_H}`;

/** The two paths of a frame (lib/blockart.js): the solid blocks and the stripes. */
export const logoPaths = (charAt = (r, c) => GRID[r][c]) => blockPaths(charAt, ROWS, COLS);

const FINAL = logoPaths();

/** The logotype, still: the case's head, the menu, the footer. */
export function Logotype({ className = "logo" }) {
  return (
    <svg className={className} viewBox={LOGO_VIEWBOX} fill="currentColor" role="img" aria-label="Sniffer">
      <path className="solid" d={FINAL.solid} shapeRendering="crispEdges" />
      <path className="shade" d={FINAL.shade} />
    </svg>
  );
}

/* The gate's entrance: each cell starts empty, flickers through the tramas and lands on its block, top
   rows first. It writes the two paths straight into the SVG at 24 fps, outside React. */
const RAMP = "░▒▓";
const ASSEMBLE_S = 1.9;
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

function assembling(t) {
  return (r, c) => {
    const ch = GRID[r][c];
    if (ch === " ") return " ";
    const at = 0.1 + (r / ROWS) * 0.7 + hash(r, c) * 0.6;
    if (t < at - 0.35) return " ";
    if (t < at) return RAMP[Math.floor(hash(c, r + Math.floor(t * 18)) * RAMP.length)];
    return ch;
  };
}

/**
 * The logotype assembling, as the gate's art. A click plays it again.
 * @param {{ onReady?: () => void, className?: string, id?: string }} props  onReady: called once it has
 *   landed (at once with reduced motion)
 */
export function GateLogotype({ onReady, className = "logo gate-logo", id }) {
  const ref = useRef(null);
  const ready = useRef(onReady);
  useEffect(() => { ready.current = onReady; }, [onReady]);

  useEffect(() => {
    const svg = ref.current;
    const [solid, shade] = svg.querySelectorAll("path");
    const draw = p => { solid.setAttribute("d", p.solid); shade.setAttribute("d", p.shade); };
    const still = prefersReducedMotion() || typeof requestAnimationFrame !== "function";
    let raf = 0, alive = true;

    function land() { draw(FINAL); ready.current?.(); }
    function play() {
      cancelAnimationFrame(raf);
      const start = performance.now();
      let last = 0;
      const loop = now => {
        const t = (now - start) / 1000;
        if (t >= ASSEMBLE_S) { land(); return; }
        if (now - last > 1000 / 24) { draw(logoPaths(assembling(t))); last = now; }
        raf = requestAnimationFrame(loop);
      };
      draw({ solid: "", shade: "" });
      raf = requestAnimationFrame(loop);
    }

    if (still) {
      land();
    } else {
      svg.addEventListener("click", play);
      (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => { if (alive) play(); });
    }
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      svg.removeEventListener("click", play);
    };
  }, []);

  return (
    <svg ref={ref} id={id} className={className} viewBox={LOGO_VIEWBOX} fill="currentColor" role="img" aria-label="Sniffer">
      <path className="solid" shapeRendering="crispEdges" />
      <path className="shade" />
    </svg>
  );
}
