/* Launchpad survival (ADR 0038, C34): how long Solana launches keep trading, by launchpad. Public: no
   wallet. Every figure carries how many it is told over, its 95% interval, its source and when it was read;
   below 30 told it says "too few". A figure opens the tokens behind it, each with its pool on GeckoTerminal
   and, when there is one, its case. The words are the study's: a token "stopped trading", never a verdict. */
import { useMemo, useState } from "react";
import { MarkIcon, MudHead } from "../components/Brand.jsx";
import { Spark } from "../components/Spark.jsx";
import { STUDY_AVAILABLE, useStudyPicture, useStudyTokens } from "../hooks/useStudy.js";
import { curveRuns, dayOf, intervalText, MIN_TOLD, pctText, permalink, rateText, stepPath, toldText, usdShort, WINDOW_DAYS } from "../lib/survival.js";

const DAY_MS = 86_400_000;
const BUCKETS = { "0": "no earlier launch", "1-9": "1 to 9 earlier launches", "10+": "10 or more earlier launches" };
const OUTCOME_WORDS = { d1: "qualifying volume on or after day 1", d7: "qualifying volume on or after day 7", d30: "qualifying volume on or after day 30", faded7: "no qualifying volume observed on or after day 7" };
const CG_LINK = "https://www.coingecko.com/en/api?utm_source=sniffer&utm_medium=referral";
const GT_LINK = "https://www.geckoterminal.com/?utm_source=sniffer&utm_medium=referral";

const fmt = n => (n === null || n === undefined ? "—" : Number(n).toLocaleString("en-US"));
const daysFrom = (from, to) => (from && to ? Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / DAY_MS)) : null);

/** CoinGecko's attribution, linked, next to its data (its terms 4.3). */
function PoweredBy() {
  return <><a className="study-attr" href={CG_LINK} target="_blank" rel="noopener noreferrer">Powered by CoinGecko</a> · Data by Coingecko API</>;
}

/** A share with its interval, and a way into the tokens it counts. */
function RateCell({ rate, onOpen, label }) {
  const pct = pctText(rate);
  const body = pct === null
    ? <span className="dim">too few <small>({fmt(rate?.told)})</small></span>
    : <><b>{pct}</b><small className="dim"> {intervalText(rate)}</small></>;
  if (!onOpen || !rate || rate.told === 0) return <span>{body}</span>;
  return <button type="button" className="cmd study-open" onClick={onOpen} aria-label={`${label}: ${rateText(rate)}, ${toldText(rate)}. Show the tokens`}>{body}</button>;
}

/** The headline: pump.fun's share qualifying volume on or after day 7, on the base the reader picked. */
function Headline({ pad, base, picture }) {
  if (!pad) return null;
  const rate = base === "traded" ? pad.trading_traded.d7 : pad.trading.d7;
  const pct = pctText(rate);
  const who = base === "traded" ? `${pad.label} tokens that traded at all` : `${pad.label} launches followed`;
  return (
    <div className="study-hero">
      <p className="study-hero-n">{pct ?? "too few"}</p>
      <p className="study-hero-what">of {who} had qualifying volume on or after day 7 in the observed window.</p>
      <p className="dim study-hero-how">
        {pct ? <>95% interval {intervalText(rate)} · </> : null}
        {fmt(rate.told)} tokens launched {dayOf(pad.cohort_from)} to {dayOf(pad.cohort_to)}
        {pad.launched !== null ? <>, a {pad.sample_permille / 10}% sample of {fmt(pad.launched)} counted on chain</> : null}
        {" · "}read {dayOf(pad.read_from)} to {dayOf(pad.read_to)} · picture of {dayOf(picture.taken_at)} · <PoweredBy />
      </p>
    </div>
  );
}

/** One launchpad's curve, with the others faint behind it; hovering or arrow keys move the day read out. */
function CurvePanel({ pad, others, onOpen }) {
  const W = 300, H = 120, L = 34, B = 24, R = 46, T = 8;
  const runs = useMemo(() => curveRuns(pad.curve), [pad.curve]);
  const ghosts = useMemo(() => others.map(o => ({ id: o.id, d: stepPath(curveRuns(o.curve), { width: W, height: H }) })), [others]);
  const drawable = runs.flat();
  const [day, setDay] = useState(7);
  const at = drawable.find(p => p.day === day) || null;
  const last = drawable[drawable.length - 1];
  const x = d => L + (d / WINDOW_DAYS) * W;
  const y = share => T + H - share * H;
  /* The pointer's x, in the plot's own units, snapped to the nearest day. */
  const pick = e => {
    const box = e.currentTarget.getBoundingClientRect();
    if (!box.width) return;
    const px = ((e.clientX - box.left) / box.width) * (L + W + R) - L;
    setDay(Math.max(0, Math.min(WINDOW_DAYS, Math.round((px / W) * WINDOW_DAYS))));
  };
  const summary = ["d1", "d7", "d30"].map(k => `day ${k.slice(1)} ${rateText(pad.trading_traded[k])}`).join(", ");
  return (
    <figure className="study-curve" id={`lp-${pad.id}`}>
      <figcaption>
        <span><b>{pad.label}</b> <span className="dim">· {fmt(pad.traded)} that traded</span></span>
        <span className="study-readout" aria-live="polite">
          {at ? <>day {at.day} · <b>{Math.round(at.share * 1000) / 10}%</b> with later qualifying volume · {fmt(at.count)} of {fmt(at.told)}</> : <span className="dim">day {day} · too few old enough yet</span>}
        </span>
      </figcaption>
      {drawable.length === 0 ? <p className="dim">Too few tokens old enough to draw (fewer than {MIN_TOLD} on every day).</p> : (
        <svg viewBox={`0 0 ${L + W + R} ${T + H + B}`} className="study-plot" role="img" tabIndex={0}
          aria-label={`${pad.label}, share with qualifying volume on or after each day since launch, of tokens that traded: ${summary}`}
          onPointerMove={pick}
          onKeyDown={e => {
            if (e.key === "ArrowRight") { e.preventDefault(); setDay(d => Math.min(WINDOW_DAYS, d + 1)); }
            if (e.key === "ArrowLeft") { e.preventDefault(); setDay(d => Math.max(0, d - 1)); }
          }}>
          {[0, 0.5, 1].map(s => (
            <g key={s}>
              <line className="study-grid" x1={L} x2={L + W} y1={y(s)} y2={y(s)} />
              <text className="study-tick" x={L - 6} y={y(s) + 4} textAnchor="end">{s * 100}%</text>
            </g>
          ))}
          {[0, 7, 14, 21, 30].map(d => <text key={d} className="study-tick" x={x(d)} y={T + H + 18} textAnchor="middle">{d}</text>)}
          <text className="study-tick" x={L + W + R} y={T + H + 18} textAnchor="end">days</text>
          <g transform={`translate(${L} ${T})`}>
            {ghosts.map(g => <path key={g.id} className="study-ghost" d={g.d} />)}
            <path className="study-line" d={stepPath(runs, { width: W, height: H })} />
          </g>
          <line className="study-cross" x1={x(day) + 0.5} x2={x(day) + 0.5} y1={T} y2={T + H} />
          {at ? <circle className="study-dot" cx={x(at.day)} cy={y(at.share)} r="4" /> : null}
          {last ? <text className="study-end" x={x(Math.min(WINDOW_DAYS, last.day + 1)) + 4} y={y(last.share) + 4}>{Math.round(last.share * 1000) / 10}%</text> : null}
        </svg>
      )}
      <details className="study-table-view">
        <summary>as a table</summary>
        <table>
          <thead><tr><th>day</th><th>old enough</th><th>later qualifying volume</th><th>share</th></tr></thead>
          <tbody>{pad.curve.filter(p => p.told > 0).map(p => (
            <tr key={p.day}><td>{p.day}</td><td>{fmt(p.told)}</td><td>{fmt(p.count)}</td><td>{p.told >= MIN_TOLD ? `${Math.round((p.count / p.told) * 1000) / 10}%` : "too few"}</td></tr>
          ))}</tbody>
        </table>
      </details>
      <button type="button" className="cmd study-more" onClick={() => onOpen({ launchpad: pad.id })}>its tokens →</button>
    </figure>
  );
}

function LaunchpadTable({ pads, base, onOpen }) {
  const rates = pad => (base === "traded" ? pad.trading_traded : pad.trading);
  return (
    <div className="study-scroll">
      <table className="study-table">
        <thead>
          <tr>
            <th scope="col">Launchpad</th>
            <th scope="col" className="num" title="pump.fun: every create counted on chain in the cohort's hours">Launched</th>
            <th scope="col" className="num">Followed</th>
            <th scope="col" className="num" title="CoinGecko lists a pool of it">Listed</th>
            <th scope="col" className="num" title="At least one day of real trading">Traded</th>
            <th scope="col">Graduated</th>
            <th scope="col">Day 1</th>
            <th scope="col">Day 7</th>
            <th scope="col">Day 30</th>
            <th scope="col" className="num">Median peak</th>
          </tr>
        </thead>
        <tbody>
          {pads.map(pad => (
            <tr key={pad.id}>
              <th scope="row"><a href={`#lp-${pad.id}`}>{pad.label}</a>{pad.cohort === "listed" ? <small className="dim"> · as CoinGecko lists them</small> : null}</th>
              <td className="num" data-label="Launched">{fmt(pad.launched)}</td>
              <td className="num" data-label="Followed">{fmt(pad.followed)}</td>
              <td className="num" data-label="Listed">{fmt(pad.listed)}</td>
              <td className="num" data-label="Traded">{fmt(pad.traded)}</td>
              <td data-label="Graduated"><RateCell rate={pad.graduated} label={`${pad.label} graduated`} /></td>
              {["d1", "d7", "d30"].map(k => (
                <td key={k} data-label={`Day ${k.slice(1)}`}><RateCell rate={rates(pad)[k]} label={`${pad.label} ${OUTCOME_WORDS[k]}`} onOpen={() => onOpen({ launchpad: pad.id, outcome: k })} /></td>
              ))}
              <td className="num" data-label="Median peak">{usdShort(pad.peak.median_usd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** pump.fun by how many tokens the same wallet launched in the 7 days before: bars of day 7, with intervals. */
function Deployers({ rows, onOpen }) {
  if (!rows || rows.every(r => r.followed === 0)) return null;
  return (
    <section className="study-section" aria-labelledby="study-deployers">
      <MudHead as="h2" id="study-deployers">who launches them · pump.fun</MudHead>
      <p className="study-lede">Qualifying volume on or after day 7, by how many tokens the creator&apos;s wallet launched in the 7 days before. Of every followed launch. A new wallet is not a new person.</p>
      <ul className="study-bars">
        {rows.map(r => {
          const rate = r.trading.d7;
          const pct = rate.pct;
          return (
            <li key={r.bucket}>
              <span className="study-bar-name">{BUCKETS[r.bucket]} <small className="dim">· {fmt(r.followed)}</small></span>
              <span className="study-bar-track" aria-hidden="true">
                {pct !== null ? <>
                  <span className="study-bar" style={{ width: `${pct}%` }} />
                  <span className="study-whisker" style={{ left: `${rate.low}%`, width: `${Math.max(0.5, rate.high - rate.low)}%` }} />
                </> : null}
              </span>
              <RateCell rate={rate} label={`${BUCKETS[r.bucket]}, qualifying volume on or after day 7`} onOpen={() => onOpen({ launchpad: "pump.fun", deployers: r.bucket })} />
              <span className="dim study-bar-rest">day 1 {pctText(r.trading.d1) ?? "too few"} · day 30 {pctText(r.trading.d30) ?? "too few"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** pump.fun's day-7 share by the week its tokens launched (of those that traded). */
function Weeks({ weeks }) {
  const pump = (weeks || []).filter(w => w.launchpad === "pump.fun");
  if (pump.length < 2) return null;
  return (
    <section className="study-section" aria-labelledby="study-weeks">
      <MudHead as="h2" id="study-weeks">by launch week · pump.fun</MudHead>
      <p className="study-lede">Qualifying volume on or after day 7, of the tokens that traded, by the week (from Monday, UTC) they launched.</p>
      <ol className="study-weeks">
        {pump.map(w => (
          <li key={w.week} title={`week of ${w.week}: ${rateText(w.d7)} ${toldText(w.d7)}`}>
            <span className="study-week-col" aria-hidden="true"><span style={{ height: `${w.d7.pct ?? 0}%` }} /></span>
            <b>{pctText(w.d7) ?? "too few"}</b>
            <small className="dim">{w.week.slice(5)}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

function TokenRow({ t }) {
  const chart = { window_days: WINDOW_DAYS, points: t.path, peak_day: daysFrom(t.created_at, t.peak_at), last_active_day: daysFrom(t.created_at, t.last_active_at), pool_url: t.pool_url, read_at: t.read_at };
  const label = t.symbol ? `$${t.symbol.replace(/^\$/, "")}` : `${t.mint.slice(0, 4)}…${t.mint.slice(-4)}`;
  const status = t.state === "unlisted" ? "not listed by CoinGecko"
    : t.trading.d30 ? "qualifying volume on or after day 30"
      : t.trading.d7 ? "qualifying volume on or after day 7"
        : chart.last_active_day === null ? "no day of real trading"
          : `last active on day ${chart.last_active_day}`;
  return (
    <li>
      <span className="study-token-name"><b>{label}</b>{t.name ? <span className="muted">{` “${t.name}”`}</span> : null}</span>
      <span className="dim">{t.launchpad} · {dayOf(t.created_at)}</span>
      <span>peak {usdShort(t.peak_usd)}</span>
      {t.path.length ? <Spark chart={chart} /> : <span className="dim">no candles</span>}
      <span className="muted">{status}</span>
      <span className="study-token-links">
        {t.pool_url ? <a href={t.pool_url} target="_blank" rel="noopener noreferrer">pool ↗</a> : null}
        {t.case_id ? <a href={`./?case=${encodeURIComponent(t.case_id)}`}>open case</a> : <a href={`./?mint=${encodeURIComponent(t.mint)}`}>investigate</a>}
      </span>
    </li>
  );
}

function Tokens({ filter, onClear }) {
  const { items, state, more } = useStudyTokens(filter);
  if (!filter) return null;
  const said = [filter.launchpad, filter.outcome ? OUTCOME_WORDS[filter.outcome] : null, filter.deployers ? BUCKETS[filter.deployers] : null].filter(Boolean).join(" · ");
  return (
    <section className="study-section" id="study-tokens" aria-labelledby="study-tokens-head">
      <MudHead as="h2" id="study-tokens-head">the tokens</MudHead>
      <p className="study-lede">{said || "every followed token"}, newest first. <button type="button" className="cmd" onClick={onClear}>close</button></p>
      {state === "error" ? <p className="dim">The tokens could not be read.</p> : null}
      {state !== "error" && items.length === 0 && state === "ready" ? <p className="dim">None.</p> : null}
      <ul className="study-tokens">{items.map(t => <TokenRow key={t.mint} t={t} />)}</ul>
      {more ? <button type="button" className="cmd" onClick={more} disabled={state === "loading"}>{state === "loading" ? "reading…" : "more →"}</button> : null}
      <p className="dim study-source">Pools and candles: <a href={GT_LINK} target="_blank" rel="noopener noreferrer">On-chain data provided by GeckoTerminal</a> · <PoweredBy /></p>
    </section>
  );
}

function Method({ method, permille }) {
  const oneIn = permille ? Math.round(1000 / permille) : 40;
  return (
    <section className="study-section study-method" aria-labelledby="study-method">
      <MudHead as="h2" id="study-method">how it is counted</MudHead>
      <ul>
        <li><b>pump.fun is counted on chain.</b> Every token it creates passes through its mint authority; Sniffer reads that account&apos;s whole history (Helius), hour by hour, so the denominator includes tokens no market ever listed.</li>
        <li><b>A fixed sample is followed.</b> 1 in {oneIn} pump.fun launches, chosen by a hash of the mint (the same token is always in or out). Other launchpads are taken as CoinGecko lists them while young, so their base is the tokens that got a pool.</li>
        <li><b>Activity on or after day N</b> means at least one observed day with volume reaching {method?.active_volume_pct ?? 1}% of its busiest observed day at or after that threshold. It does not establish uninterrupted trading. Hourly candles are assigned by their start time to 24-hour windows from creation; a boundary can differ by up to one hour. A token younger than N days at its read is excluded for day N.</li>
        <li><b>Two bases.</b> Every followed launch, and only those that traded at all. The curves use the second base. Different listing and sampling coverage still limit comparisons between launchpads.</li>
        <li><b>Intervals.</b> Every share has its 95% Wilson interval; below {method?.min_told ?? MIN_TOLD} tokens it says &quot;too few&quot;.</li>
        <li><b>Graduated</b>: pump.fun tokens with a canonical PumpSwap pool listed; others, as CoinGecko reports their launchpad completed.</li>
        <li><b>Sources.</b> Markets from CoinGecko&apos;s onchain API (pools, hourly candles, launchpad details), read at 1, 7 and 30 days after launch; launches and creators from Solana. Only derived figures are kept: raw answers are deleted within 24 hours. Each picture is kept as it was, by day.</li>
        <li>This describes tokens, not the people behind them, and it is no advice to trade anything.</li>
      </ul>
    </section>
  );
}

export function StudyPage() {
  const homeHref = location.pathname.endsWith("/") ? "../" : "./";
  const at = useMemo(() => {
    try { return new URLSearchParams(location.search).get("at") || ""; } catch { return ""; }
  }, []);
  const { state, picture, message } = useStudyPicture(at);
  const [base, setBase] = useState("traded");
  const [filter, setFilter] = useState(null);
  /* After "copy": true, or the link itself when the clipboard refused it (shown to copy by hand). */
  const [copied, setCopied] = useState(null);
  const open = f => {
    setFilter(f);
    requestAnimationFrame(() => document.getElementById("study-tokens")?.scrollIntoView({ block: "start" }));
  };
  const pads = picture?.launchpads || [];
  const pump = pads.find(p => p.id === "pump.fun") || pads[0];
  const copy = async () => {
    const link = permalink(picture.taken_at);
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(link); }
  };

  return (
    <main className="study-page" id="top">
      <header className="study-top">
        <a href={homeHref} className="study-home" aria-label="Sniffer, home"><MarkIcon /><span>sniffer</span></a>
        <MudHead as="h1">launchpad survival</MudHead>
        <p className="study-lede">How long Solana launches keep trading, by launchpad. Launches counted on chain, markets followed with CoinGecko&apos;s onchain data. No wallet needed.</p>
      </header>

      {state === "unavailable" ? <div className="study-note"><p>This static preview has no study API.</p><p><a href={`${homeHref}#proof`}>See the real historical run, its underlying tokens and reproduction steps.</a></p></div> : null}
      {state === "loading" ? <p className="study-note dim" role="status">Reading the latest picture…</p> : null}
      {state === "none" ? <div className="study-note"><p>{message || "The study has no picture yet."}{at ? <> <a href="launchpads">See the latest.</a></> : null}</p><p><a href={`${homeHref}#proof`}>See the real historical run, its underlying tokens and reproduction steps.</a></p></div> : null}
      {state === "error" ? <p className="study-note">{message || "The study could not be read."}</p> : null}

      {state === "ready" && picture ? (
        <>
          <div className="study-filters" role="group" aria-label="Count over">
            <span className="dim">count over</span>
            <button type="button" className="cmd" aria-pressed={base === "traded"} onClick={() => setBase("traded")}>tokens that traded</button>
            <button type="button" className="cmd" aria-pressed={base === "all"} onClick={() => setBase("all")}>every followed launch</button>
            <span className="study-share">
              <button type="button" className="cmd" onClick={copy}>{copied === true ? "link copied" : "copy a link to this picture"}</button>
              {typeof copied === "string" ? <input className="study-link" readOnly value={copied} aria-label="Link to this picture" onFocus={e => e.currentTarget.select()} /> : null}
            </span>
          </div>

          <Headline pad={pump} base={base} picture={picture} />

          <section className="study-section" aria-labelledby="study-curves">
            <MudHead as="h2" id="study-curves">observed activity, by day</MudHead>
            <p className="study-lede">Share of traded tokens with qualifying volume on or after each day in the observed window. Faint lines: the other launchpads.</p>
            <div className="study-curves">
              {pads.map(pad => <CurvePanel key={pad.id} pad={pad} others={pads.filter(o => o.id !== pad.id)} onOpen={open} />)}
            </div>
          </section>

          <section className="study-section" aria-labelledby="study-table">
            <MudHead as="h2" id="study-table">by launchpad</MudHead>
            <p className="study-lede">Day 1, 7 and 30: {base === "traded" ? "of the tokens that traded" : "of every followed launch"}, with the 95% interval. A share opens its tokens.</p>
            <LaunchpadTable pads={pads} base={base} onOpen={open} />
          </section>

          <Deployers rows={picture.deployers} onOpen={open} />
          <Weeks weeks={picture.weeks} />
          <Tokens filter={filter} onClear={() => setFilter(null)} />
          <Method method={picture.method} permille={pump?.id === "pump.fun" ? pump.sample_permille : null} />
          <p className="dim study-source">Picture of {picture.taken_at.replace("T", " ").replace("Z", " UTC")} · method {picture.method.version} · <a href={picture.attribution.url} target="_blank" rel="noopener noreferrer">{picture.attribution.text}</a></p>
        </>
      ) : null}
      {!STUDY_AVAILABLE || state !== "ready" ? <Method method={null} /> : null}
    </main>
  );
}
