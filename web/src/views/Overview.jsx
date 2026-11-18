/* 02. overview, on screen: what the token is, in the rows that answer it. Its network, launchpad, volume
   and public links, and what is still to check (the answer lists it), are in the detailed PDF (step 9). */
import { KV } from "../components/ui.jsx";
import { solscanToken } from "../lib/explorer.js";

/** Rows the detailed PDF keeps and the screen leaves out. */
const DETAIL_ROWS = ["Network", "Launchpad", "Volume 24h", "Public links"];

export function Overview({ d, app }) {
  /* The token on Solscan, for a real case (the example's mint is fictional). */
  const mint = d.token.find(r => r.k === "Mint")?.v;
  const onSolscan = app && !app.demo ? solscanToken(mint) : null;
  return (
    <>
      <div className="panel overview-token">
        <span className="label">Token</span><KV rows={d.token.filter(r => !DETAIL_ROWS.includes(r.k))} />
        {onSolscan ? <p className="explorer-token"><a href={onSolscan} id="token-on-solscan" target="_blank" rel="noopener noreferrer">View the token on Solscan ↗</a></p> : null}
      </div>
    </>
  );
}
