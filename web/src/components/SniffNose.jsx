/* The small cat nose beside the logo that sniffs it (CaseApp.jsx's home link): at rest it is hidden; over the name
   it appears and, on the same six beats as the sound (lib/sniff.js), lifts, opens its nostrils and spreads its
   whiskers. Frames go straight into the SVG, outside React. */
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/env.js";
import { CELL_H, CELL_W, blockPaths, gridOf } from "../lib/blockart.js";
import { SNIFF_BEATS, SNIFF_SECONDS } from "../lib/sniff.js";
import { NOSE, NOSE_COLS } from "./nose-frames.js";

const ROWS = NOSE[0].length;
const PATHS = NOSE.map(lines => blockPaths(gridOf(lines, NOSE_COLS), ROWS, NOSE_COLS));
/* Inside a beat the nose lifts at once and settles back: lifted, lifted, lifted, halfway, halfway, at rest. */
const PHASE = [1, 1, 1, 2, 2, 0];

/** Which frame at `t` seconds into the sniffing. */
function frameAt(t) {
  for (const [at, len] of SNIFF_BEATS) {
    if (t >= at && t < at + len) return PHASE[Math.min(PHASE.length - 1, Math.floor(((t - at) / len) * PHASE.length))];
  }
  return 0;
}

export function SniffNose({ active }) {
  const svg = useRef(null);
  useEffect(() => {
    const [solid, shade] = svg.current.querySelectorAll("path");
    const draw = i => { solid.setAttribute("d", PATHS[i].solid); shade.setAttribute("d", PATHS[i].shade); };
    draw(0);
    if (!active) return undefined;
    if (prefersReducedMotion()) { draw(1); return undefined; }
    const t0 = performance.now();
    let last = -1;
    const timer = setInterval(() => {
      const t = (performance.now() - t0) / 1000;
      const i = t > SNIFF_SECONDS ? 0 : frameAt(t);
      if (i !== last) { draw(i); last = i; }
    }, 30);
    return () => clearInterval(timer);
  }, [active]);
  return (
    <svg ref={svg} className={active ? "sniff-nose on" : "sniff-nose"} viewBox={`0 0 ${NOSE_COLS * CELL_W} ${ROWS * CELL_H}`}
      fill="currentColor" aria-hidden="true">
      <path className="solid" shapeRendering="crispEdges" />
      <path className="shade" />
    </svg>
  );
}
