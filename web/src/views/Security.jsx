import { St, Evs } from "../components/ui.jsx";

export function Security({ d }) {
  return (
    <>
      <div className="mod-head"><h3>Token security</h3></div>
      <p className="mod-sub">Properties and permissions of the mint, with the result, what it means and where it was read from.</p>
      <div className="legend">
        <span><St kind="detected" /> issue found</span>
        <span><St kind="context" /> needs context</span>
        <span><St kind="clear" /> checked, no issue</span>
        <span><St kind="unverified" /> could not check</span>
      </div>
      <div className="checks">
        {d.checks.map(c => (
          <div className="check" key={c.name}>
            <div><St kind={c.state} /></div>
            <div>
              <h4>{c.name} <span className="res">· {c.result}</span></h4>
              <p className="exp">{c.text}</p>
              <p className="src">source: {c.source}<Evs ids={c.ev} /></p>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
