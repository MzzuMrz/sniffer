import { T } from "../components/Addr.jsx";
import { Fragment } from "react";
import { Evs } from "../components/ui.jsx";
import { CreatorSolLedger } from "../components/CreatorAccounting.jsx";

/* 06. funding, on screen: the trace, each hop with when, from where to where, how much, its kind and its
   evidence, and who each side is. A hop's note is in the detailed PDF (step 9). */

/* A hop's kind in the funding trace's own shape: an arrow per kind of move (see .hop-kind). */
const tagClass = t => (t === "swap" ? "swap" : t === "liquidity" ? "liq" : t === "end" ? "end" : "transfer");

function Side({ addr, note }) {
  return <><T>{addr}</T>{note ? <> <span className="dim">({note})</span></> : null}</>;
}

function Hop({ h }) {
  return (
    <div className={`hop ${h.tags.includes("end") ? "end" : ""}`}>
      <span className="when">{h.when}</span>
      <span className="path"><Side addr={h.from} note={h.fromNote} /> <span className="arrow">{"->"}</span> <Side addr={h.to} note={h.toNote} /></span>
      <span className="amt">{h.amount}</span>
      <span className="meta">
        {h.tags.map(t => <span key={t} className={`hop-kind ${tagClass(t)}`}>{t === "end" ? "visibility ends" : t}</span>)}
        <Evs ids={h.ev} />
      </span>
    </div>
  );
}

export function Funding({ d }) {
  return (
    <>
      <CreatorSolLedger ledger={d.sol_ledger} />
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
