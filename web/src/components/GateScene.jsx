/* The gate's art as the 3Kingdoms login screen draws it (board p.3): one scene across the tube, the mark
   on the left and the cat on the right, a sparse sky of . * : between them, a ground line whose o's are
   nodes on a thread, and the MUD's rule under it. All of it is drawing: what Sniffer is and is not is said
   in words once, under the scene and at the page's foot (step 8). */
import { useLayoutEffect, useRef } from "react";

/** JetBrains Mono advances 0.6em: the sky's cell at 15px, and its line. */
const CELL = 9, LINE = 18;

/** A fixed sequence, so the sky and the ground are the same on every visit. */
function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** The sky, cell by cell, empty around the figures (a margin of two cells, one line). */
function sky(cols, rows, keep) {
  const rnd = seeded(142);
  const free = (c, r) => !keep.some(k => c >= k.l && c <= k.r && r >= k.t && r <= k.b);
  let out = "";
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = rnd();
      out += !free(c, r) ? " " : v < 0.004 ? "*" : v < 0.02 ? "." : v < 0.023 ? ":" : " ";
    }
    if (r < rows - 1) out += "\n";
  }
  return out;
}

/* The ground: an underscore line with its posts, and under it the thread with its nodes. */
const GROUND_TOP = `_______.____|${"_".repeat(420)}`;
const GROUND_LOW = (() => {
  const rnd = seeded(7);
  let line = "\\__o";
  while (line.length < 420) line += rnd() < 0.07 ? (rnd() < 0.35 ? "oo" : "o") : "_";
  return line;
})();

/**
 * @param {{ children: React.ReactNode }} props  the mark, the name and the cat, placed by the stylesheet
 */
export function SceneArt({ children }) {
  const art = useRef(null);
  const stars = useRef(null);

  /* The sky is drawn after the figures land and again whenever the art changes size (the mark refits
     once its font has loaded, and on every resize). Straight into the <pre>: constants only. */
  useLayoutEffect(() => {
    const box = art.current, pre = stars.current;
    if (!box || !pre) return undefined;
    let frame = 0;
    const draw = () => {
      const a = box.getBoundingClientRect();
      if (!a.width) return;
      const keep = [...box.querySelectorAll("#mark, .ascii-cat pre, .ascii-cat svg, .ascii-cat figcaption")].map(n => n.getBoundingClientRect())
        .filter(r => r.width > 0)
        .map(r => ({ l: (r.left - a.left) / CELL - 2, r: (r.right - a.left) / CELL + 2, t: (r.top - a.top) / LINE - 1, b: (r.bottom - a.top) / LINE + 1 }));
      pre.textContent = sky(Math.floor(a.width / CELL), Math.ceil(a.height / LINE), keep);
    };
    const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); };
    draw();
    const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(later) : null;
    if (sizes) {
      sizes.observe(box);
      const mark = box.querySelector("#mark");
      if (mark) sizes.observe(mark);
    }
    document.fonts?.ready?.then(later);
    return () => { cancelAnimationFrame(frame); sizes?.disconnect(); };
  }, []);

  return (
    <div className="scene-art" ref={art}>
      <pre className="stars" ref={stars} aria-hidden="true" />
      {children}
    </div>
  );
}

/** The ground under the scene, and the MUD's rule under it. */
export function SceneGround() {
  return (
    <div className="scene-ground" aria-hidden="true">
      <p><span className="run">{GROUND_TOP}</span><span>{".______.. . ..  ."}</span></p>
      <p><span className="run">{GROUND_LOW}</span><span>{"o,.. . ..   ."}</span></p>
      <p className="rule"><span className="run" /></p>
    </div>
  );
}
