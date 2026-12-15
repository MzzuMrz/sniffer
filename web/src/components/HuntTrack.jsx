import { useEffect, useRef, useState } from "react";
import { CELL_H, blockPaths, gridOf } from "../lib/blockart.js";
import { prefersReducedMotion } from "../lib/env.js";
import { CAT } from "./cat-frames.js";

const linesOf = frame => frame.map(row => CAT.lines[row]);

function pose(lines, offset) {
  const cell = gridOf(lines, CAT.cols);
  return blockPaths((row, col) => cell(row, col + offset), CAT.rows, CAT.cols);
}

/* The sitting cat looking back over its shoulder: its head (rows 4 to 8) mirrored around the ears. */
const HEAD = { top: 4, bottom: 8, left: 12, right: 28 };
function lookingBack(lines) {
  return lines.map((line, row) => {
    if (row < HEAD.top || row > HEAD.bottom) return line;
    const cells = [...line.padEnd(CAT.cols, " ")];
    const head = cells.slice(HEAD.left, HEAD.right + 1).reverse();
    return [...cells.slice(0, HEAD.left), ...head, ...cells.slice(HEAD.right + 1)].join("");
  });
}

const SITTING = pose(linesOf(CAT.escape.frames[8]), -4);
const LOOKING_BACK = pose(lookingBack(linesOf(CAT.escape.frames[8])), -4);
const LEANING = pose(linesOf(CAT.escape.frames[9]), -3);
/* Take out the horizontal drift in the walk cycle. The track controls the cat's position. */
const WALK = CAT.search.frames.slice(0, 4).map((frame, i) => pose(linesOf(frame), i));
const GET_UP = [LEANING, ...WALK];
const SIT_DOWN = [WALK[0], LEANING, SITTING];
const FRAME_MS = 70;
/* The trail moves all the time instead of jumping between states: it follows what is done for real (the
   share of sections that ended) or, while nothing new ends, what the time so far suggests, slowing down
   as it nears CAP. Only a summary that is ready takes it to the end. */
const START = 0.08, CAP = 0.9, CREEP_MS = 25_000, FOLLOW_MS = 350;
/* The cat does not glide with the trail: it walks to one of these stops, sits, and waits for the next. */
const STOPS = 6, LAST_ADVANCE = 56, ENDED_ADVANCE = 43;
/* Reduced motion: no creeping, one place for each state. */
const STILL = { queued: 0, reading: 0.43, results: 0.68, ready: 1, ended: 0 };

/**
 * How full the trail should be, 0 to 1.
 * @param {string} phase    queued, reading, results, ready or ended
 * @param {number} done     share of the case's sections that ended, 0 to 1
 * @param {number} elapsed  ms since the analysis left the queue
 */
export function trailTarget(phase, done, elapsed) {
  if (phase === "ready") return 1;
  if (phase !== "reading" && phase !== "results") return 0;
  const span = CAP - START;
  const byTime = START + span * (1 - Math.exp(-Math.max(0, elapsed) / CREEP_MS));
  const byWork = START + span * Math.min(1, Math.max(0, done));
  return Math.max(byTime, byWork);
}

const advanceOf = stop => (stop === "ended" ? ENDED_ADVANCE : (stop * LAST_ADVANCE) / STOPS);
const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());
const nextFrame = typeof requestAnimationFrame === "function" ? requestAnimationFrame : fn => setTimeout(fn, 50);
const dropFrame = typeof cancelAnimationFrame === "function" ? cancelAnimationFrame : clearTimeout;

/* Lost: how long the waiting cat looks ahead, then back, and again; uneven, like someone looking for the way. */
const LOOK_MS = [1500, 700, 500, 900, 1300, 450];

/** The hunt illustrates real case states. The status line below the scene announces them. */
export function HuntTrack({ phase, done = 0 }) {
  const [frame, setFrame] = useState(SITTING);
  const [stop, setStop] = useState(0);
  const svg = useRef(null);
  const state = useRef({ phase, done });
  const wake = useRef(() => undefined);
  const timer = useRef(null);
  const look = useRef(0);
  const pending = phase === "queued" || phase === "reading" || phase === "results";
  const seated = frame === SITTING || frame === LOOKING_BACK;
  const wondering = pending && seated;

  useEffect(() => () => clearTimeout(timer.current), []);

  /* The trail: written to the track on every frame, easing toward its target. It rests once it has arrived
     in a state that does not move (waiting in line, ready, ended) and wakes when the state changes. */
  useEffect(() => {
    const still = prefersReducedMotion();
    let shown = 0, started = null, last = null, handle = null, at = 0;
    const draw = () => {
      handle = null;
      const t = now();
      const { phase: p, done: d } = state.current;
      const moving = p === "reading" || p === "results";
      if (moving && started === null) started = t;
      let target = still ? STILL[p] ?? 0 : trailTarget(p, d, started === null ? 0 : t - started);
      if (moving) target = Math.max(target, shown);
      if (still) shown = target;
      else if (last !== null) shown += (target - shown) * (1 - Math.exp(-(t - last) / FOLLOW_MS));
      if (Math.abs(target - shown) < 0.001) shown = target;
      last = t;
      svg.current?.style.setProperty("--fill", shown.toFixed(4));
      const next = p === "ready" ? STOPS : p === "ended" ? "ended" : Math.min(STOPS - 1, Math.floor(shown * STOPS + 1e-6));
      if (next !== at) setStop(at = next);
      if (!still && (moving || shown !== target)) handle = nextFrame(draw);
      else last = null;
    };
    wake.current = () => { if (handle === null) handle = nextFrame(draw); };
    draw();
    return () => { if (handle !== null) dropFrame(handle); wake.current = () => undefined; };
  }, []);

  useEffect(() => {
    state.current = { phase, done };
    wake.current();
  }, [phase, done]);

  /* While it waits, the cat looks one way and the other. Reduced motion keeps it still. */
  useEffect(() => {
    if (!wondering || prefersReducedMotion()) {
      look.current = 0;
      return undefined;
    }
    const id = setTimeout(() => {
      look.current += 1;
      setFrame(current => (current === SITTING ? LOOKING_BACK : current === LOOKING_BACK ? SITTING : current));
    }, LOOK_MS[look.current % LOOK_MS.length]);
    return () => clearTimeout(id);
  }, [wondering, frame]);

  function play(frames, repeatFrom = frames.length) {
    clearTimeout(timer.current);
    let i = 0;
    const draw = () => {
      setFrame(frames[i++]);
      if (i === frames.length) i = repeatFrom;
      if (i < frames.length) timer.current = setTimeout(draw, FRAME_MS);
    };
    draw();
  }

  function startWalking(event) {
    if (event.target !== event.currentTarget) return;
    if (seated) play(GET_UP, 1);
    else play(WALK, 0);
  }

  function stopWalking(event) {
    if (event.target === event.currentTarget) play(SIT_DOWN);
  }

  return (
    <svg id="gate-hunt-track" className="hunt-track" data-phase={phase} viewBox="0 0 480 132" aria-hidden="true"
      ref={svg} style={{ "--advance": `${advanceOf(stop)}%` }}>
      <path className="hunt-rail" d="M4 108H476V112H480V124H476V128H4V124H0V112H4Z" />
      <path className="hunt-rail-marks" d="M4 118H476" strokeDasharray="3 9" />
      <rect className="hunt-trail" x="4" y="112" width="472" height="12" />
      <path className="hunt-rail-marks" d="M4 122H476" strokeDasharray="2 10" />
      <g className="hunt-cat" onTransitionRun={startWalking} onTransitionEnd={stopWalking} onTransitionCancel={stopWalking}>
        <g transform={`translate(0 108) scale(.38) translate(0 ${-CAT.rows * CELL_H})`}>
          <path d={frame.solid} fill="currentColor" />
          <path d={frame.shade} className="hunt-cat-shade" />
        </g>
        <path className="hunt-question" data-visible={wondering} fill="currentColor" transform="translate(100 3) scale(2.5)"
          d="M1 0H5V1H6V3H5V4H4V5H2V3H4V1H2V2H0V1H1ZM2 6H4V7H2Z" />
        {/* A drop of sweat that runs down behind its head. The group places it; the animation moves the path. */}
        <g transform="translate(38 9) scale(2)">
          <path className="hunt-drop" data-visible={wondering} fill="currentColor" d="M1 0H2V2H3V5H2V6H1V5H0V2H1Z" />
        </g>
      </g>
      <g className="hunt-mouse" transform="translate(393 49) scale(2.45)">
        {/* Tail, back ear and silhouette. */}
        <path className="hunt-mouse-shade" d="M9 23H4V22H1V20H0V18H2V20H5V21H9ZM16 6V3H17V2H20V3H21V7H19V9H16Z" />
        <path d="M7 24V23H5V20H6V16H7V13H8V10H9V8H10V4H11V2H15V3H16V5H17V8H18V10H20V12H21V13H24V15H22V17H19V19H17V21H18V24Z" />
        <path className="hunt-mouse-shade" d="M11 4H14V5H15V8H12V7H11ZM15 18H17V21H15ZM8 22H13V24H8Z" />
        <path className="hunt-mouse-eye" d="M18 11H20V13H18Z" />
        {/* A cheese wedge, with rind and holes picked out on its face. */}
        <path className="hunt-cheese" d="M22 19H23V17H25V16H27V14H29V15H31V16H32V17H33V24H22Z" />
        <path className="hunt-cheese-rind" d="M22 19H33V24H22Z" />
        <path className="hunt-cheese-hole" d="M25 20H27V22H25ZM30 21H32V23H30ZM28 16H30V18H28Z" />
        <path className="hunt-mouse-paw" d="M18 17H21V18H23V20H20V19H18Z" />
        <path className="hunt-crumbs" d="M25 12H26V13H25ZM23 10H24V11H23Z" />
      </g>
    </svg>
  );
}
