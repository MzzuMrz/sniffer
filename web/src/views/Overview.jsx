import { KV, GapList, Tag, joined } from "../components/ui.jsx";
import { solscanToken } from "../lib/explorer.js";

export function Overview({ d, app }) {
  /* The token on Solscan, for a real case (the example's mint is fictional). */
  const mint = d.token.find(r => r.k === "Mint")?.v;
  const onSolscan = app && !app.demo ? solscanToken(mint) : null;
  return (
    <>
      {/* The bar already names the token: here, what kind of token it is. */}
      <div className="mod-head">{joined(d.chips.map(c => <Tag key={c}>{c}</Tag>))}</div>
      <p className="mod-sub">Token overview. {d.intro}</p>
      <div className="grid2">
        <div className="panel">
          <span className="label">Token</span><KV rows={d.token} />
          {onSolscan ? <p className="explorer-token"><a href={onSolscan} id="token-on-solscan" target="_blank" rel="noopener noreferrer">View the token on Solscan ↗</a></p> : null}
        </div>
        <div className="panel">
          {/* What the case found is the answer, 01. summary; it is not repeated here. */}
          <p className="mod-sub to-answer">
            {"What the case found, each finding with its level and evidence, is the answer: "}
            <a className="link" href="#summary">→ 01. summary</a>
          </p>
          <span className="label">Still to check</span><GapList items={d.gaps} />
        </div>
      </div>
    </>
  );
}
