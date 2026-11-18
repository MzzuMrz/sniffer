/* The thread you pulled, drawn (board p.1, Storyspace's map, whose links carry their reason; and the
   leader lines of the Detroit plate, p.2): while an evidence reads in the room, a cyan line leaves the
   line it proves, crosses the margin and enters the evidence's box. It has its level's shape (solid a
   fact, dashed an indication, dotted a hypothesis) and says what it is on its way: "fact · E-03".
   Drawing only: no pointer, nothing a screen reader hears (the marked line and the box already say it).
   It follows the column's scroll, and steps back while the line it proves is scrolled out of view: a
   thread to nowhere reads as a glitch, and the box's head still names the evidence. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useEvidence } from "./Evidence.jsx";

const LEVELS = ["fact", "indication", "hypothesis", "weak"];
const DASH = { fact: undefined, indication: "7 5", hypothesis: "2 4", weak: "1 6" };
/* Below this run the label has no room along the line. */
const LABEL_MIN = 150;

/** The level of the line an evidence proves: its block's (a summary's panel), or its own level mark. */
function levelOf(line) {
  const block = line.closest("[data-level]")?.dataset.level;
  if (LEVELS.includes(block)) return block;
  const mark = line.querySelector(".st");
  return mark ? LEVELS.find(l => mark.classList.contains(l)) ?? null : null;
}

/** Where the thread runs, in the stage's coordinates, or null when there is nothing to join. */
function measure(stage) {
  const box = stage.querySelector(".room #drawer");
  const column = stage.querySelector("#module");
  const origin = column?.querySelector("[data-ev-origin]");
  if (!box || !column || !origin) return null;
  const pulled = origin.querySelector("button.ev[data-pulled]");
  /* A line inside a framed panel (a key-value table) has the thread leave from the panel's edge, so it
     never starts inside the table or cuts its border. */
  const frame = origin.closest(".panel") ?? origin;
  const s = stage.getBoundingClientRect();
  const o = frame.getBoundingClientRect(), c = column.getBoundingClientRect(), b = box.getBoundingClientRect();
  const at = (pulled ?? origin).getBoundingClientRect();
  /* The column's sticky head covers its first lines: the thread starts under it. */
  const top = c.top - s.top + 40, bottom = c.bottom - s.top - 8;
  const y = at.top + at.height / 2 - s.top;
  const x1 = Math.min(o.right, c.right) - s.left + 5, x2 = b.left - s.left;
  if (x2 - x1 < 8 || y < top || y > bottom) return null;
  return {
    x1, y1: y,
    gx: Math.round((x1 + x2) / 2), x2, y2: b.top - s.top + 19,
    level: levelOf(origin), id: pulled?.dataset.ev ?? null,
  };
}

export function Thread({ stageRef }) {
  const { shownId, docked } = useEvidence();
  const [path, setPath] = useState(null);
  const frame = useRef(0);
  const on = Boolean(shownId && docked);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!on || !stage) { setPath(null); return undefined; }
    const draw = () => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(() => setPath(measure(stage)));
    };
    setPath(measure(stage));
    /* The column and the room scroll under the line; the box grows when the evidence arrives; the window resizes. */
    const column = stage.querySelector("#module");
    const room = stage.querySelector(".room");
    column?.addEventListener("scroll", draw, { passive: true });
    room?.addEventListener("scroll", draw, { passive: true });
    window.addEventListener("resize", draw);
    const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(draw) : null;
    for (const el of [stage, column, room]) if (el && sizes) sizes.observe(el);
    return () => {
      cancelAnimationFrame(frame.current);
      column?.removeEventListener("scroll", draw);
      room?.removeEventListener("scroll", draw);
      window.removeEventListener("resize", draw);
      sizes?.disconnect();
    };
  }, [on, shownId, stageRef]);

  /* The evidence's own text arrives a moment after the box: measure again once it has. */
  useEffect(() => {
    if (!on) return undefined;
    const stage = stageRef.current;
    const t = setTimeout(() => stage && setPath(measure(stage)), 160);
    return () => clearTimeout(t);
  }, [on, shownId, stageRef]);

  if (!path) return null;
  const { x1, y1, gx, x2, y2, level, id } = path;
  const label = [level, id].filter(Boolean).join(" · ");
  const ty = (y1 + y2) / 2;
  return (
    <svg className="thread" aria-hidden="true" data-level={level ?? undefined}>
      <path d={`M${x1} ${y1} H${gx} V${y2} H${x2}`} strokeDasharray={DASH[level]} />
      <circle className="end" cx={x1} cy={y1} r="3.2" />
      <rect className="end" x={x2 - 7} y={y2 - 3} width="6" height="6" />
      {label && Math.abs(y2 - y1) > LABEL_MIN
        ? <text x={gx} y={ty} textAnchor="middle" dominantBaseline="central" transform={`rotate(-90 ${gx} ${ty})`}>{label}</text>
        : null}
    </svg>
  );
}
