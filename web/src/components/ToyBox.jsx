/* An easter egg on the stage: a toy box, folded into a word at the bottom right. Open it and drag a toy onto
   the page; the cat walks in from the side with room and plays:
     tuna   it eats, sits a while, and walks out (the can is gone);
     yarn   it swipes, the ball rolls, it follows, three times; then it sits and goes;
     box    it climbs in and sits there, blinking, then goes;
     laser  while you drag the dot it chases it; let go and it looks for it, then goes.
   Click the cat and it starts ("!") and bolts off the nearer edge.
   A toy on the page can be dragged again. Everything stays on screen: a toy is put down where the cat fits
   whole, and the cat is never drawn past an edge except while it walks in or out.
   The cat and the toys are the logotype's block art (toy-frames.js, lib/blockart.js). The cat is written
   straight into its SVG outside React (position and two paths, ~12 fps); React holds the toy and the menu.
   With less motion asked for, the cat appears at the toy, sits, and is gone. */
import { useCallback, useEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "../lib/env.js";
import { CELL_H, CELL_W, blockPaths, gridOf } from "../lib/blockart.js";
import { TOYS } from "./toy-frames.js";
import "./toy-box.css";

const KINDS = [
  { id: "tuna", name: "a can of tuna" },
  { id: "yarn", name: "a ball of yarn" },
  { id: "box", name: "a box" },
  { id: "laser", name: "a laser pointer" }
];
const MARGIN = 8;
const STEP_MS = 80;

/* Sizes depend on the screen: the cat is smaller on a phone. */
const scaleNow = () => (typeof innerWidth === "number" && innerWidth < 640 ? 0.22 : 0.3);
/* The toys are drawn finer (more pixels) and a little larger than the cat: a box it fits in. */
const TOY_RATIO = 1.15;
const toyCols = kind => Math.max(...TOYS.toys[kind].map(l => [...l].length));
const toySize = (kind, s) => ({ w: toyCols(kind) * CELL_W * s * TOY_RATIO, h: TOYS.toys[kind].length * CELL_H * s * TOY_RATIO });
const catSize = s => ({ w: TOYS.cols * CELL_W * s, h: TOYS.rows * CELL_H * s });

const pathCache = new Map();
function catPaths(side, kind, i) {
  const key = `${side}.${kind}.${i}`;
  if (!pathCache.has(key)) pathCache.set(key, blockPaths(gridOf(TOYS[side][kind][i], TOYS.cols), TOYS.rows, TOYS.cols));
  return pathCache.get(key);
}
const TOY_PATHS = Object.fromEntries(Object.keys(TOYS.toys).map(k => [k, blockPaths(gridOf(TOYS.toys[k], toyCols(k)), TOYS.toys[k].length, toyCols(k))]));
/* The middle of the sitting cat, per side, in cells: where a box's middle goes. */
const SIT_MID = Object.fromEntries(["right", "left"].map(side => {
  const lit = TOYS[side].sit[0].flatMap(l => [...l].flatMap((ch, i) => (ch !== " " ? [i] : [])));
  return [side, (Math.min(...lit) + Math.max(...lit) + 1) / 2];
}));

function ToyArt({ kind, s, style, className, onPointerDown, label }) {
  const { w, h } = toySize(kind, s);
  const p = TOY_PATHS[kind];
  return (
    <svg className={className} viewBox={`0 0 ${toyCols(kind) * CELL_W} ${TOYS.toys[kind].length * CELL_H}`} width={w} height={h}
      fill="currentColor" style={style} onPointerDown={onPointerDown}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" })}>
      <path d={p.solid} shapeRendering="crispEdges" />
      <path d={p.shade} />
    </svg>
  );
}

export function ToyBox() {
  const [open, setOpen] = useState(false);
  const [drag, setDrag] = useState(null);       // { kind, x, y }: a toy in the hand
  const [toy, setToy] = useState(null);         // { kind, x, y }: on the page; x its middle, y its bottom
  const [job, setJob] = useState(null);         // { n, type: "visit" | "chase" | "lost" }
  const [s, setS] = useState(scaleNow);
  const cat = useRef(null);
  const hand = useRef(null);                    // the pointer while dragging (the laser's dot)
  const toyRef = useRef(null);
  const pos = useRef({ x: 0, y: 0, side: "right", shown: false, mark: false });
  const mark = useRef(null);
  useEffect(() => { toyRef.current = toy; }, [toy]);
  useEffect(() => {
    const onResize = () => setS(scaleNow());
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);

  /* Where a toy may be put down: inside the screen, with room above it for the cat. */
  const clampToy = useCallback((kind, x, y) => {
    const t = toySize(kind, s), c = catSize(s);
    return {
      x: Math.min(Math.max(x, MARGIN + t.w / 2), innerWidth - MARGIN - t.w / 2),
      y: Math.min(Math.max(y + t.h / 2, MARGIN + c.h), innerHeight - MARGIN)
    };
  }, [s]);

  const startDrag = useCallback((kind, e) => {
    e.preventDefault();
    hand.current = { x: e.clientX, y: e.clientY };
    setDrag({ kind, x: e.clientX, y: e.clientY });
    setJob(kind === "laser" ? { n: Date.now(), type: "chase" } : null);
  }, []);

  /* A toy from the page goes back in the hand. */
  const pickUp = useCallback((kind, e) => { setToy(null); startDrag(kind, e); }, [startDrag]);

  /* Keyboard: a toy chosen with Enter is put down mid-screen. */
  const placeCentre = useCallback(kind => {
    if (kind === "laser") return;
    setToy({ kind, ...clampToy(kind, innerWidth / 2, innerHeight * 0.6) });
    setJob({ n: Date.now(), type: "visit" });
  }, [clampToy]);

  useEffect(() => {
    if (!drag) return undefined;
    const kind = drag.kind;
    const move = e => { hand.current = { x: e.clientX, y: e.clientY }; setDrag(d => (d ? { ...d, x: e.clientX, y: e.clientY } : d)); };
    const up = e => {
      setDrag(null);
      if (kind === "laser") { hand.current = null; setJob({ n: Date.now(), type: "lost" }); return; }
      setToy({ kind, ...clampToy(kind, e.clientX, e.clientY) });
      setJob({ n: Date.now(), type: "visit" });
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up, { once: true });
    addEventListener("pointercancel", up, { once: true });
    return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); };
  }, [drag?.kind, clampToy]);

  /* ---- the cat ----------------------------------------------------------------------------------- */
  useEffect(() => {
    const el = cat.current;
    if (!el || !job) return undefined;
    const [solidP, shadeP] = el.querySelectorAll("path");
    const C = catSize(s), unit = CELL_W * s;
    const P = pos.current;
    let timer = 0, alive = true;
    const later = (ms, fn) => { timer = setTimeout(() => { if (alive) fn(); }, ms); };
    const draw = (kind, i) => {
      const p = catPaths(P.side, kind, i);
      solidP.setAttribute("d", p.solid); shadeP.setAttribute("d", p.shade);
      el.style.transform = `translate(${Math.round(P.x)}px, ${Math.round(P.y)}px)`;
      el.style.visibility = P.shown ? "visible" : "hidden";
      const m = mark.current;
      if (m) {
        m.style.visibility = P.shown && P.mark ? "visible" : "hidden";
        const mx = P.side === "right" ? P.x + frontOf("right", "walk") - 9 * unit : P.x + frontOf("left", "walk") + 6 * unit;
        m.style.transform = `translate(${Math.round(mx)}px, ${Math.round(P.y - 6)}px)`;
      }
    };
    const clampX = x => Math.min(Math.max(x, 0), innerWidth - C.w);
    const frontOf = (side, kind) => TOYS.front[side][kind] * unit;
    /* The sprite's left so that its front (nose or paw) is at `tx`, facing `side`, kept on screen. */
    const leftFor = (side, kind, tx) => clampX(tx - frontOf(side, kind));
    /* Which way to face toward a point at `tx`: from where the cat is, or, coming in, from the side with room. */
    const approach = tx => {
      if (P.shown) return tx >= P.x + C.w / 2 ? "right" : "left";
      const roomLeft = tx - frontOf("right", "walk"), roomRight = innerWidth - (tx + (C.w - frontOf("left", "walk")));
      const near = tx < innerWidth / 2 ? "right" : "left";
      if (near === "right" && roomLeft >= 0) return "right";
      if (near === "left" && roomRight >= 0) return "left";
      return roomLeft >= roomRight ? "right" : "left";
    };
    const enter = (side, y) => {
      if (P.shown) return;
      P.side = side; P.x = side === "right" ? -C.w : innerWidth; P.y = y; P.shown = true;
    };
    /* Walk until the front is at `tx` and the paws at `ground`. */
    const walkTo = (tx, ground, then, speed = 210) => {
      const side = approach(tx);
      enter(side, ground - C.h);
      P.side = side;
      const goal = leftFor(side, "walk", tx), goalY = ground - C.h;
      let i = 0, last = performance.now();
      const step = () => {
        const now = performance.now(), d = speed * ((now - last) / 1000);
        last = now;
        const dx = goal - P.x, dy = goalY - P.y, dist = Math.hypot(dx, dy);
        if (dist <= d) { P.x = goal; P.y = goalY; draw("walk", i % 8); then(); return; }
        P.x += (dx / dist) * d; P.y += (dy / dist) * d;
        draw("walk", i % 8); i += 1;
        later(STEP_MS, step);
      };
      step();
    };
    /* The toy goes when the cat does: it fades, then it is gone. */
    const fadeToy = () => {
      setToy(v => (v ? { ...v, fading: true } : v));
      setTimeout(() => setToy(v => (v && v.fading ? null : v)), 700);
    };
    const leave = (speed = 170, every = STEP_MS) => {
      fadeToy();
      const side = P.x + C.w / 2 < innerWidth / 2 ? "left" : "right";
      P.side = side;
      const goal = side === "left" ? -C.w - 4 : innerWidth + 4;
      let i = 0, last = performance.now();
      const step = () => {
        const now = performance.now(), d = speed * ((now - last) / 1000);
        last = now;
        P.x += side === "left" ? -d : d;
        draw("walk", i % 8); i += 1;
        if ((side === "left" && P.x <= goal) || (side === "right" && P.x >= goal)) { P.shown = false; P.mark = false; draw("walk", 0); setJob(null); return; }
        later(every, step);
      };
      step();
    };
    const sit = (ms, then, look = false) => {
      const t0 = performance.now();
      const rest = () => {
        const t = performance.now() - t0;
        const blink = t % 1700 > 1550;
        draw("sit", blink ? 1 : look && t % 2600 < 1100 ? 2 : 0);
        if (t > ms) { then(); return; }
        later(120, rest);
      };
      rest();
    };
    const play = (frames, ms, then) => {
      let i = 0;
      const next = () => { draw("play", frames[i]); i += 1; if (i >= frames.length) { later(ms, then); return; } later(ms, next); };
      next();
    };

    const t = toyRef.current;
    if (job.type === "visit" && t) {
      const ts = toySize(t.kind, s);
      if (prefersReducedMotion()) {
        P.side = t.x < innerWidth / 2 ? "right" : "left"; P.shown = true;
        P.x = leftFor(P.side, "sit", P.side === "right" ? t.x - ts.w / 2 : t.x + ts.w / 2); P.y = t.y - C.h;
        draw("sit", 0);
        later(4000, () => { P.shown = false; draw("sit", 0); if (t.kind === "tuna") setToy(null); setJob(null); });
        return () => { alive = false; clearTimeout(timer); };
      }
      const nearEdge = () => (approach(t.x) === "right" ? t.x - ts.w / 2 + 2 : t.x + ts.w / 2 - 2);
      if (t.kind === "tuna") {
        walkTo(nearEdge(), t.y, () => {
          const t0 = performance.now(), seq = [0, 1, 0, 2];
          let i = 0;
          const bite = () => {
            P.x = leftFor(P.side, "eat", P.side === "right" ? t.x - ts.w / 2 + 2 : t.x + ts.w / 2 - 2);
            draw("eat", seq[i % 4]); i += 1;
            if (performance.now() - t0 > 3000) {
              fadeToy();
              P.x = leftFor(P.side, "sit", P.side === "right" ? t.x : t.x);
              sit(3600, leave);
              return;
            }
            later(260, bite);
          };
          bite();
        });
      } else if (t.kind === "yarn") {
        let rounds = 0;
        const bat = () => {
          const cur = toyRef.current;
          if (!cur) return;
          const cs = toySize("yarn", s);
          walkTo(approach(cur.x) === "right" ? cur.x - cs.w / 2 : cur.x + cs.w / 2, cur.y, () => {
            P.x = leftFor(P.side, "play", P.side === "right" ? cur.x - cs.w / 2 + 4 : cur.x + cs.w / 2 - 4);
            play([0, 1, 2, 3, 1], 130, () => {
              /* the ball rolls away from the paw, and stays on screen */
              const dir = P.side === "right" ? 1 : -1;
              const from = cur.x, to = Math.min(Math.max(from + dir * (70 + Math.random() * 60), MARGIN + cs.w / 2), innerWidth - MARGIN - cs.w / 2);
              let k = 0;
              const roll = () => {
                k += 1;
                setToy(v => (v ? { ...v, x: from + (to - from) * Math.min(1, k / 6) } : v));
                if (k < 6) { later(60, roll); return; }
                rounds += 1;
                if (rounds < 3) later(200, bat);
                else { draw("sit", 0); sit(2400, leave); }
              };
              roll();
            });
          });
        };
        bat();
      } else if (t.kind === "box") {
        walkTo(nearEdge(), t.y, () => {
          /* in: the sitting cat's middle over the box's middle, its paws a little inside */
          P.x = clampX(t.x - SIT_MID[P.side] * unit);
          P.y = t.y - C.h - ts.h * 0.22;   /* its paws down inside, behind the box's front */
          sit(6000, () => { P.y = t.y - C.h; leave(); }, true);
        });
      }
    } else if (job.type === "chase") {
      const chase = () => {
        const dot = hand.current;
        if (!dot) return;
        const ground = Math.min(Math.max(dot.y + 6, MARGIN + C.h), innerHeight - MARGIN);
        const side = approach(dot.x);
        enter(side, ground - C.h);
        const front = P.x + frontOf(P.side, "walk");
        const gap = dot.x - front;
        if (Math.abs(gap) < 20 && Math.abs(ground - C.h - P.y) < 20) {
          P.x = leftFor(P.side, "play", dot.x);
          draw("play", [1, 2, 3][Math.floor(performance.now() / 120) % 3]);
        } else {
          const dir = dot.x >= P.x + C.w / 2 ? "right" : "left";
          P.side = dir;
          const goal = leftFor(dir, "walk", dot.x), goalY = ground - C.h;
          const dx = goal - P.x, dy = goalY - P.y, dist = Math.hypot(dx, dy), d = 240 * STEP_MS / 1000;
          if (dist > 0) { P.x += (dx / dist) * Math.min(d, dist); P.y += (dy / dist) * Math.min(d, dist); }
          draw("walk", Math.floor(performance.now() / STEP_MS) % 8);
        }
        later(STEP_MS, chase);
      };
      if (prefersReducedMotion()) return () => { alive = false; clearTimeout(timer); };
      chase();
    } else if (job.type === "scare") {
      /* Clicked: a start ("!"), then it bolts for the nearer edge, legs a blur. */
      if (!P.shown) { setJob(null); return undefined; }
      P.mark = true;
      draw("play", 0);
      later(prefersReducedMotion() ? 0 : 260, () => {
        later(450, () => { P.mark = false; });
        leave(prefersReducedMotion() ? 4000 : 560, 45);
      });
    } else if (job.type === "lost") {
      if (!P.shown) { setJob(null); return undefined; }
      P.x = clampX(P.x);
      sit(2600, leave, true);
    } else {
      setJob(null);
    }
    return () => { alive = false; clearTimeout(timer); };
  }, [job, s]);

  const dragging = drag && drag.kind !== "laser";
  return (
    <div className={drag ? "toybox-layer dragging" : "toybox-layer"}>
      {toy ? (
        <ToyArt kind={toy.kind} s={s} className={`toy-on-page toy-${toy.kind}${toy.fading ? " fading" : ""}`}
          style={{ transform: `translate(${toy.x - toySize(toy.kind, s).w / 2}px, ${toy.y - toySize(toy.kind, s).h}px)` }}
          onPointerDown={e => pickUp(toy.kind, e)} label={`${KINDS.find(k => k.id === toy.kind).name}: drag it somewhere else`} />
      ) : null}
      <svg ref={cat} className="toy-cat" viewBox={`0 0 ${TOYS.cols * CELL_W} ${TOYS.rows * CELL_H}`}
        width={catSize(s).w} height={catSize(s).h} fill="currentColor" aria-hidden="true" style={{ visibility: "hidden" }}
        onPointerDown={e => { e.preventDefault(); setJob({ n: Date.now(), type: "scare" }); }}>
        <path className="solid" shapeRendering="crispEdges" />
        <path className="shade" />
      </svg>
      <span ref={mark} className="scare-mark" aria-hidden="true" style={{ visibility: "hidden" }} />
      {dragging ? (
        <ToyArt kind={drag.kind} s={s} className="toy-in-hand"
          style={{ transform: `translate(${drag.x - toySize(drag.kind, s).w / 2}px, ${drag.y - toySize(drag.kind, s).h / 2}px)` }} />
      ) : null}
      {drag && drag.kind === "laser" ? (
        <span className="laser-dot" style={{ transform: `translate(${drag.x - 4}px, ${drag.y - 4}px)` }} aria-hidden="true" />
      ) : null}
      <div className="toybox" data-open={open || undefined}>
        <button type="button" className="toybox-toggle" aria-expanded={open} aria-controls="toybox-tray"
          onClick={() => setOpen(o => !o)} title="toys for the cat">{open ? "toys ◂" : "toys ▸"}</button>
        {open ? (
          <ul className="toybox-tray" id="toybox-tray">
            {KINDS.map(k => (
              <li key={k.id}>
                <button type="button" className="toy-pick" title={`${k.name}: drag it onto the page`}
                  aria-label={`${k.name}: drag it onto the page, or press Enter`}
                  onPointerDown={e => startDrag(k.id, e)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); placeCentre(k.id); } }}>
                  <ToyArt kind={k.id} s={0.15} />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
