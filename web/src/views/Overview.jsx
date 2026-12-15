/* 02. overview, on screen: what the token is, in the rows that answer it. Its network, launchpad, volume
   and public links, and what is still to check (the answer lists it), are in the detailed PDF (step 9). */
import { Spark } from "../components/Spark.jsx";
import { KV } from "../components/ui.jsx";
import { printableMetadata } from "../lib/token-identity.js";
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
        {d.identity && <details className="token-metadata">
          <summary>Onchain metadata</summary>
          <p>Name <bdi>{printableMetadata(d.identity.name) || "(empty)"}</bdi> · symbol <bdi>{printableMetadata(d.identity.symbol) || "(empty)"}</bdi></p>
          <p className="dim">{d.identity.source} · slot {d.identity.slot} · read {d.identity.read_at}</p>
          {d.identity.invalid_utf8 && <p className="dim">The account contains invalid UTF-8. The decoded text includes replacement code points.</p>}
        </details>}
        {d.market_chart && <div className="overview-market-chart">
          <span className="label">Market trajectory · first 30 days</span>
          <Spark chart={d.market_chart} />
          {d.market_chart.pool_url && <a href={d.market_chart.pool_url} target="_blank" rel="noopener noreferrer">GeckoTerminal pool ↗</a>}
        </div>}
        {onSolscan ? <p className="explorer-token"><a href={onSolscan} id="token-on-solscan" target="_blank" rel="noopener noreferrer">View the token on Solscan ↗</a></p> : null}
      </div>
    </>
  );
}
