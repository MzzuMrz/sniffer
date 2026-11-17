import { St, KV, FindingList, GapList, joined } from "../components/ui.jsx";
import { solscanToken } from "../lib/explorer.js";

export function Overview({ d, app }) {
  /* The token on Solscan, for a real case (the example's mint is fictional). */
  const mint = d.token.find(r => r.k === "Mint")?.v;
  const onSolscan = app && !app.demo ? solscanToken(mint) : null;
  return (
    <>
      <div className="mod-head">
        <h3>{d.name} <span className="muted">{d.symbol}</span></h3>
        {joined(d.chips.map(c => <St key={c} kind="clear">{c}</St>))}
      </div>
      <p className="mod-sub">Token overview. {d.intro}</p>
      <div className="grid2">
        <div className="panel">
          <span className="label">Token</span><KV rows={d.token} />
          {onSolscan ? <p className="explorer-token"><a href={onSolscan} id="token-on-solscan" target="_blank" rel="noopener noreferrer">View the token on Solscan ↗</a></p> : null}
        </div>
        <div className="panel">
          <span className="label">Findings so far</span><FindingList items={d.findings} />
          <hr className="dots" style={{ margin: "20px 0 16px" }} />
          <span className="label">Pending</span><GapList items={d.gaps} />
        </div>
      </div>
    </>
  );
}
