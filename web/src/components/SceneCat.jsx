/* The gate's idle cat watches a sleeper that jumps up on a thread: it was bait.
   Frames are written into the SVG's paths. Reduced motion uses the first frame. */
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "../lib/env.js";
import { CELL_H, CELL_W, blockPaths, gridOf } from "../lib/blockart.js";
import { CAT } from "./cat-frames.js";
import "./scene-cat.css";

const VIEWBOX = `0 0 ${CAT.cols * CELL_W} ${CAT.rows * CELL_H}`;
const pathsOf = i => blockPaths(gridOf(CAT.idle.frames[i].map(j => CAT.lines[j]), CAT.cols), CAT.rows, CAT.cols);

export function SceneCat({ id }) {
  const svg = useRef(null);

  useEffect(() => {
    const [solid, shade] = svg.current.querySelectorAll("path");
    let i = 0, timer = 0;
    const motion = !prefersReducedMotion();
    const tick = () => {
      const p = pathsOf(i);
      solid.setAttribute("d", p.solid);
      shade.setAttribute("d", p.shade);
      if (motion) {
        timer = setTimeout(tick, CAT.idle.ms[i]);
        i = (i + 1) % CAT.idle.frames.length;
      }
    };
    tick();
    return () => clearTimeout(timer);
  }, []);

  return (
    <figure className="ascii-cat scene-cat" id={id}>
      <svg ref={svg} viewBox={VIEWBOX} fill="currentColor" aria-hidden="true">
        <path className="solid" />
        <path className="shade" />
      </svg>
    </figure>
  );
}
