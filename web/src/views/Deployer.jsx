/* 05. deployer, on screen: who it is and what it does across launches, and, when CoinGecko's market
   history was read (C35), each earlier launch's first 30 days as a spark: how high it went, on which days
   it traded, when it stopped. The pattern's criterion, where the attributions come from and the documented
   connections are in the detailed PDF (step 9); so is every launch without a market history. */
import { T } from "../components/Addr.jsx";
import { St, KV } from "../components/ui.jsx";
import { Spark } from "../components/Spark.jsx";
import { CreatorActivity } from "../components/CreatorAccounting.jsx";
import { saleTiming } from "../lib/sale-timing.js";

/** How many launches the screen draws; the rest are in the PDF. */
const SHOWN = 12;

function Launches({ launches }) {
  const earlier = (launches || []).filter(l => !l.current);
  if (earlier.length === 0) return null;
  const shown = [...earlier.filter(l => l.chart), ...earlier.filter(l => !l.chart)].slice(0, SHOWN);
  const rest = earlier.length - shown.length;
  return (
    <div className="panel launches">
      <span className="label">{shown.some(l => l.chart) ? "Earlier launches · first 30 days" : "Earlier launches"}</span>
      {shown.some(l => l.chart) && <p className="dim launches-key">Charts show the first 30 days. Columns show each day&apos;s high against the peak. Ticks mark days 1, 7 and 30.</p>}
      <ul className="launch-list">
        {shown.map(l => (
          <li key={`${l.token}-${l.created}`}>
            <b className="launch-token"><T>{l.token}</T></b>
            <span className="dim launch-date">{l.created}</span>
            <span className="launch-peak">peak <T>{l.peak}</T><br />now <T>{l.now}</T></span>
            {l.chart ? <Spark chart={l.chart} /> : <span />}
            <span className="launch-active muted">{l.active ? <T>{l.active}</T> : null}</span>
            {l.chart?.pool_url ? (
              <a className="launch-pool" href={l.chart.pool_url} target="_blank" rel="noopener noreferrer" aria-label={`${l.token} pool on GeckoTerminal`}>pool ↗</a>
            ) : <span />}
            <span className="launch-sales muted"><T>{saleTiming(l.dev)}</T></span>
          </li>
        ))}
      </ul>
      {rest > 0 ? <p className="dim launches-more">{rest} more {rest === 1 ? "launch" : "launches"} in the detailed PDF.</p> : null}
    </div>
  );
}

export function Deployer({ d }) {
  return (
    <>
      <div className="mod-head"><h3>Deployer <span className="muted addr"><T>{d.address}</T></span></h3></div>
      <div className="grid2">
        <div className="panel"><span className="label">Profile</span><KV rows={d.profile} /></div>
        <div className="panel">
          <span className="label">Pattern across launches</span>
          <p><T>{d.pattern.text}</T></p>
          <div style={{ marginTop: "14px" }}><St kind={d.pattern.level} /></div>
        </div>
      </div>
      <Launches launches={d.launches} />
      <CreatorActivity activity={d.activity} />
    </>
  );
}
