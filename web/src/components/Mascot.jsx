/* The build's mascot: a detective kitten with a magnifier, following the paw prints of a little cat.
   Three moods follow the build: waiting in line (it waits, tail going), working (the magnifier sweeps
   the trail, the little cat tiptoes ahead) and done (both sit; the case is found). Line art in the
   page's colors; no motion when the reader asked for less. */

/** @param {{ mood: "waiting" | "working" | "done" }} props */
export function Mascot({ mood }) {
  return (
    <svg className={`mascot ${mood}`} viewBox="0 0 170 96" role="img"
      aria-label={mood === "done" ? "The detective cat found the case" : mood === "waiting" ? "The detective cat waits its turn" : "The detective cat follows the trail"}>
      {/* the trail */}
      <g className="prints">
        {[88, 104, 120, 136].map((x, i) => (
          <g key={x} transform={`translate(${x} ${i % 2 ? 84 : 88})`} style={{ animationDelay: `${i * 0.35}s` }}>
            <ellipse cx="0" cy="2.2" rx="2.2" ry="1.8" />
            <circle cx="-2.4" cy="-1.2" r="0.9" /><circle cx="0" cy="-2.1" r="0.9" /><circle cx="2.4" cy="-1.2" r="0.9" />
          </g>
        ))}
      </g>

      {/* the little cat it is following */}
      <g className="suspect">
        <path className="tail" d="M146 78 q10 -2 9 -12" />
        <ellipse className="fill" cx="140" cy="80" rx="9" ry="6" />
        <circle className="fill" cx="131" cy="72" r="6" />
        <path className="fill" d="M126.5 69 l0.5 -6 4 4 z M131.5 67 l3.5 -5 1.5 6 z" />
        <circle className="eye" cx="129" cy="72" r="1" />
      </g>

      {/* the detective */}
      <g className="detective">
        <path className="tail" d="M22 86 q-14 -4 -10 -18" />
        <rect className="coat" x="25" y="62" width="30" height="26" rx="11" />
        <path className="line" d="M40 64 v22 M33 64 l7 8 7 -8" />
        <path className="ear" d="M25 39 l1 -15 11 9 z M55 39 l-1 -15 -11 9 z" />
        <circle className="head" cx="40" cy="48" r="17" />
        <rect className="hat" x="29" y="20" width="22" height="11" rx="3" />
        <path className="brim" d="M24 31.5 h32" />
        <path className="band" d="M29 27.5 h22" />
        <g className="eyes">
          <circle className="white" cx="33.5" cy="47" r="4" /><circle className="white" cx="46.5" cy="47" r="4" />
          <circle className="pupil" cx="34.5" cy="47.5" r="1.8" /><circle className="pupil" cx="47.5" cy="47.5" r="1.8" />
        </g>
        <path className="line" d="M38.5 53 h3 l-1.5 2 z M40 55 q-2.5 3 -5 0.5 M40 55 q2.5 3 5 0.5" />
        <path className="line whisker" d="M22 51 l9 1 M22 55 l9 -0.5 M58 51 l-9 1 M58 55 l-9 -0.5" />
        <g className="magnifier">
          <path className="handle" d="M53 72 l12 -11" />
          <circle className="lens" cx="71" cy="54" r="9" />
          <path className="glint" d="M66 51 q2 -4 6 -4" />
        </g>
      </g>

      {mood === "waiting" ? <text className="zz" x="62" y="22">…</text> : null}
      {mood === "done" ? <path className="check" d="M100 40 l6 6 12 -14" /> : null}
    </svg>
  );
}
