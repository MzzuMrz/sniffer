import { Fragment } from "react";
import { Evs } from "../components/ui.jsx";

const tagClass = t => (t === "swap" ? "swap" : t === "liquidity" ? "liq" : t === "end" ? "end" : "");

function Side({ addr, note }) {
  return <>{addr}{note ? <> <span className="dim">({note})</span></> : null}</>;
}

function Hop({ h }) {
  return (
    <div className={`hop ${h.tags.includes("end") ? "end" : ""}`}>
      <span className="when">{h.when}</span>
      <span className="path"><Side addr={h.from} note={h.fromNote} /> <span className="arrow">{"->"}</span> <Side addr={h.to} note={h.toNote} /></span>
      <span className="amt">{h.amount}</span>
      <span className="meta">
        {h.tags.map(t => <span key={t} className={`tag ${tagClass(t)}`}>{t === "end" ? "visibility ends" : t}</span>)}
        <Evs ids={h.ev} />
        {h.note ? <span>{h.note}</span> : null}
      </span>
    </div>
  );
}

export function Funding({ d }) {
  return (
    <>
      <div className="mod-head"><h3>Funding trace</h3></div>
      <p className="mod-sub">The money behind the launch, from its first labeled source to where it leaves view. Transfers, swaps and liquidity moves are tagged separately.</p>
      <div className="legend">
        <span><span className="tag">transfer</span> SOL or token moved</span>
        <span><span className="tag swap">swap</span> traded on a pool</span>
        <span><span className="tag liq">liquidity</span> added or removed</span>
        <span><span className="tag end">visibility ends</span> trace stops</span>
      </div>
      <div className="trace">
        {d.groups.map(g => (
          <Fragment key={g.label}>
            <div className="trace-group label">{g.label}</div>
            {g.hops.map(h => <Hop key={`${h.when} ${h.from} ${h.to}`} h={h} />)}
          </Fragment>
        ))}
      </div>
    </>
  );
}
