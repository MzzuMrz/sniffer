import { useEffect, useRef, useState } from "react";
import { CELL_H, blockPaths, gridOf } from "../lib/blockart.js";
import { CAT } from "./cat-frames.js";

function pose(frame, offset) {
  const cell = gridOf(frame.map(row => CAT.lines[row]), CAT.cols);
  return blockPaths((row, col) => cell(row, col + offset), CAT.rows, CAT.cols);
}

const SITTING = pose(CAT.escape.frames[8], -4);
const LEANING = pose(CAT.escape.frames[9], -3);
/* Take out the horizontal drift in the walk cycle. The track controls the cat's position. */
const WALK = CAT.search.frames.slice(0, 4).map(pose);
const GET_UP = [LEANING, ...WALK];
const SIT_DOWN = [WALK[0], LEANING, SITTING];
const FRAME_MS = 70;

/** The hunt illustrates real case states. The status line below the scene announces them. */
export function HuntTrack({ phase }) {
  const [frame, setFrame] = useState(SITTING);
  const timer = useRef(null);
  const pending = phase === "queued" || phase === "reading" || phase === "results";
  const wondering = pending && frame === SITTING;

  useEffect(() => () => clearTimeout(timer.current), []);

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
    if (frame === SITTING) play(GET_UP, 1);
    else play(WALK, 0);
  }

  function stopWalking(event) {
    if (event.target === event.currentTarget) play(SIT_DOWN);
  }

  return (
    <svg id="gate-hunt-track" className="hunt-track" data-phase={phase} viewBox="0 0 480 132" aria-hidden="true">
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
