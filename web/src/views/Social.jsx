/* 07. social, on screen: the account, its names and what it posted against the chain's events. What the
   captures can and cannot show is in the detailed PDF (step 9). */
import { T } from "../components/Addr.jsx";
import { KV, Evs, Tag } from "../components/ui.jsx";

function AccountCell({ r }) {
  return (
    <span className={r.gone ? "so gone" : "so"}>
      <T>{r.account || ""}</T>
      {r.account && !r.accNote ? <Evs ids={r.accEv} /> : null}
      {r.accNote ? <><br /><span className="dim" style={{ fontSize: "15px", textDecoration: "none" }}><T>{r.accNote}</T><Evs ids={r.accEv} /></span></> : null}
    </span>
  );
}

export function Social({ d }) {
  return (
    <>
      <div className="mod-head"><Tag>{d.account_id}</Tag></div>
      <div className="grid2">
        <div className="panel"><span className="label">Account</span><KV rows={d.account} /></div>
        <div className="panel">
          <span className="label">Username history</span>
          <ul className="list">
            {d.handles.map(h => (
              <li key={h.date}><span className="dim">{h.date}</span><span><T>{h.text}</T>{h.chip ? <> <Tag>{h.chip}</Tag></> : null}</span></li>
            ))}
          </ul>
        </div>
      </div>
      <div className="panel" style={{ marginTop: "22px" }}>
        <span className="label">Posts against onchain events</span>
        <div className="tl">
          <div className="tl-row tl-head"><span>UTC</span><span>Onchain</span><span>Account</span></div>
          {d.timeline.map(r => (
            <div className="tl-row" key={r.when}>
              <span className="d">{r.when}</span>
              <span className="on">{r.onchain ? <><T>{r.onchain}</T><Evs ids={r.onEv} /></> : null}</span>
              <AccountCell r={r} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
