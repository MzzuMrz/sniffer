import { St, KV, FindingList } from "../components/ui.jsx";

export function Deployer({ d }) {
  return (
    <>
      <div className="mod-head"><h3>Deployer <span className="muted addr">{d.address}</span></h3></div>
      <p className="mod-sub">The address that signed GRAIN's creation. Launch count and activity are shown as facts; any indicator lists its criterion.</p>
      <div className="grid2">
        <div className="panel"><span className="label">Profile</span><KV rows={d.profile} /></div>
        <div className="panel">
          <span className="label">Pattern across launches</span>
          <p style={{ fontSize: "var(--step--1)" }}>{d.pattern.text}</p>
          <p className="muted" style={{ fontSize: "var(--step--1)", marginTop: "10px" }}>{d.pattern.criterion}</p>
          <div style={{ marginTop: "14px" }}><St kind={d.pattern.level} /></div>
        </div>
      </div>
      <div className="panel" style={{ marginTop: "22px" }}>
        <span className="label">Tokens created by this address</span>
        <div className="table-scroll">
          <table className="term">
            <thead><tr><th>Token</th><th>Created</th><th>Peak mcap</th><th>Now</th><th>Dev allocation</th><th>Promoted by</th></tr></thead>
            <tbody>
              {d.launches.map(l => (
                <tr key={l.token}>
                  <td className="k">{l.current ? <b>{l.token}</b> : l.token}</td>
                  <td className="k">{l.created}</td>
                  <td>{l.peak}</td>
                  <td>{l.now}</td>
                  <td>{l.dev}</td>
                  <td className={l.by ? "k" : "k muted"}>{l.by || "no linked account"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="src dim" style={{ fontSize: ".75rem", marginTop: "10px" }}>{d.attribution}</p>
      </div>
      <div className="panel" style={{ marginTop: "22px" }}>
        <span className="label">Documented connections</span><FindingList items={d.connections} />
      </div>
    </>
  );
}
