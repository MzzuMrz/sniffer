import { St, KV, FindingList, GapList, joined } from "../components/ui.jsx";

export function Overview({ d }) {
  return (
    <>
      <div className="mod-head">
        <h3>{d.name} <span className="muted">{d.symbol}</span></h3>
        {joined(d.chips.map(c => <St key={c} kind="clear">{c}</St>))}
      </div>
      <p className="mod-sub">Token overview. {d.intro}</p>
      <div className="grid2">
        <div className="panel"><span className="label">Token</span><KV rows={d.token} /></div>
        <div className="panel">
          <span className="label">Findings so far</span><FindingList items={d.findings} />
          <hr className="dots" style={{ margin: "20px 0 16px" }} />
          <span className="label">Pending</span><GapList items={d.gaps} />
        </div>
      </div>
    </>
  );
}
