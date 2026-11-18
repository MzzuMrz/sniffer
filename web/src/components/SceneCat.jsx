/* The gate's cat, in the logotype's block art (cat-frames.js), and the gate's loader.
   idle: it watches a sleeper and reaches for it; the sleeper jumps up on a thread that was there all along:
   it was bait. hunt: a case was asked for, so the bait is yanked out of sight and the cat sniffs the ground
   one way and the other until the case's summary is ready (App.jsx decides when).
   Frames are written straight into the SVG's two paths, outside React: the data are constants. With less
   motion asked for, one still frame per mode. */
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/env.js";
import { CELL_H, CELL_W, blockPaths, gridOf } from "../lib/blockart.js";
import { CAT } from "./cat-frames.js";
import "./scene-cat.css";

const VIEWBOX = `0 0 ${CAT.cols * CELL_W} ${CAT.rows * CELL_H}`;
const pathsOf = (seq, i) => blockPaths(gridOf(CAT[seq].frames[i].map(j => CAT.lines[j]), CAT.cols), CAT.rows, CAT.cols);
/* The still frames: sitting by the sleeper; walking, nose low. */
const STILL = { idle: ["idle", 0], hunt: ["search", 0] };

/**
 * @param {{ mode?: "idle" | "hunt", says?: string, id?: string }} props
 */
export function SceneCat({ mode = "idle", says, id }) {
  const svg = useRef(null);

  useEffect(() => {
    const [solid, shade] = svg.current.querySelectorAll("path");
    const draw = (seq, i) => { const p = pathsOf(seq, i); solid.setAttribute("d", p.solid); shade.setAttribute("d", p.shade); };
    if (prefersReducedMotion()) { draw(...STILL[mode]); return undefined; }
    /* idle loops; hunt plays the escape once, then loops the search */
    let seq = mode === "hunt" ? "escape" : "idle", i = 0, timer = 0;
    const tick = () => {
      draw(seq, i);
      const ms = CAT[seq].ms[i];
      i += 1;
      if (i >= CAT[seq].frames.length) { i = 0; if (seq === "escape") seq = "search"; }
      timer = setTimeout(tick, ms);
    };
    tick();
    return () => clearTimeout(timer);
  }, [mode]);

  return (
    <figure className="ascii-cat scene-cat" id={id} data-mode={mode}>
      <svg ref={svg} viewBox={VIEWBOX} fill="currentColor" aria-hidden="true">
        <path className="solid" />
        <path className="shade" />
      </svg>
      {says ? <figcaption>{says}</figcaption> : null}
    </figure>
  );
}
