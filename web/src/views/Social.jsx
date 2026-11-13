import { St, KV, Evs } from "../components/ui.jsx";

function AccountCell({ r }) {
  return (
    <span className={r.gone ? "so gone" : "so"}>
      {r.account || ""}
      {r.account && !r.accNote ? <Evs ids={r.accEv} /> : null}
      {r.accNote ? <><br /><span className="dim" style={{ fontSize: ".75rem", textDecoration: "none" }}>{r.accNote}<Evs ids={r.accEv} /></span></> : null}
    </span>
  );
}

export function Social({ d }) {
  return (
    <>
      <div className="mod-head"><h3>Social history</h3><St kind="clear">{d.account_id}</St></div>
      <p className="mod-sub">Public accounts tied to the token by evidence, with what they changed and said. History covers only what was captured.</p>
      <div className="grid2">
        <div className="panel"><span className="label">Account</span><KV rows={d.account} /></div>
        <div className="panel">
          <span className="label">Username history</span>
          <ul className="list">
            {d.handles.map(h => (
              <li key={h.date}><span className="dim">{h.date}</span><span>{h.text}{h.chip ? <> <St kind="context">{h.chip}</St></> : null}</span></li>
            ))}
          </ul>
          <p className="muted" style={{ fontSize: ".75rem", marginTop: "14px" }}>Dates are the first capture showing each change. The real change may have happened earlier.</p>
        </div>
      </div>
      <div className="panel" style={{ marginTop: "22px" }}>
        <span className="label">Posts against onchain events</span>
        <div className="tl">
          <div className="tl-row tl-head"><span>UTC</span><span>Onchain</span><span>Account</span></div>
          {d.timeline.map(r => (
            <div className="tl-row" key={r.when}>
              <span className="d">{r.when}</span>
              <span className="on">{r.onchain ? <>{r.onchain}<Evs ids={r.onEv} /></> : null}</span>
              <AccountCell r={r} />
            </div>
          ))}
        </div>
      </div>
      <p className="note">{d.note}</p>
    </>
  );
}
