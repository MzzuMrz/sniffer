/* The case file: app bar, tour bar, module nav with live status, the current module and the footer. */
import { Fragment, useEffect, useRef, useState } from "react";
import { LEVELS, MODULES } from "../contract.js";
import { prefersReducedMotion } from "../lib/env.js";
import { TOUR_CAPS } from "../hooks/useTour.js";
import { VIEWS, BuildingView, OpenGaps, PartialBanner, ReadAtFooter } from "../views/index.js";
import { Wordmark } from "./Brand.jsx";
import { ErrorBoundary } from "./ErrorBoundary.jsx";
import { WalletControl } from "./Wallet.jsx";
import { BuildLog } from "./BuildLog.jsx";
import { St } from "./ui.jsx";
import { track } from "../lib/track.js";

const SPIN = ["|", "/", "-", "\\"];
const ARROWS = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

const shortAddress = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");

/* The fixture's counters ("1 cluster", "4 alerts") describe case 0142 only; any other case shows its status. */
function statusText(mod, status, spin, reduce, demo) {
  if (status === "ready") return demo ? mod.count : "ready";
  if (status === "building") return `${reduce ? "" : SPIN[spin % SPIN.length] + " "}building`;
  return status;
}

/** The spinner of a building module: its own clock, so only the module list redraws, never the page. */
function useSpin(active, reduce) {
  const [spin, setSpin] = useState(0);
  useEffect(() => {
    if (!active || reduce) return undefined;
    const timer = setInterval(() => setSpin(s => s + 1), 140);
    return () => clearInterval(timer);
  }, [active, reduce]);
  return spin;
}

function ModuleNav({ app, onPick }) {
  const tabs = useRef({});
  const [reduce] = useState(prefersReducedMotion);
  const spin = useSpin(Object.values(app.statuses).includes("building"), reduce);
  const booted = app.current !== null;

  function onKeyDown(e) {
    const d = ARROWS[e.key];
    if (!d) return;
    e.preventDefault();
    const i = MODULES.findIndex(m => m.id === app.current);
    const next = MODULES[(i + d + MODULES.length) % MODULES.length].id;
    onPick(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className="app-nav" id="app-nav" role="tablist" aria-label="Modules" onKeyDown={onKeyDown}>
      {MODULES.map((m, i) => {
        const on = m.id === app.current;
        const status = app.statuses[m.id] || "ready";
        return (
          <button key={m.id} type="button" role="tab" data-mod={m.id} id={`tab-${m.id}`} ref={el => { tabs.current[m.id] = el; }}
            aria-current={booted ? on : undefined} aria-selected={booted ? on : undefined} tabIndex={booted ? (on ? 0 : -1) : undefined}
            onClick={() => onPick(m.id)}>
            <span className="n">{`0${i + 1}`}</span>
            <span>{m.name}</span>
            <span className="c" data-status={status}>{statusText(m, status, spin, reduce, app.demo)}</span>
          </button>
        );
      })}
      <hr className="dots sep" />
      <div className="meta" id="case-meta">
        {`case ${app.caseId}${app.caseInfo?.openedAt ? ` · opened ${app.caseInfo.openedAt.slice(0, 10)}` : ""}`}<br />
        {app.demo ? <>18 evidence items<br /></> : null}
        {app.me.wallet ? `wallet ${shortAddress(app.me.wallet)}` : "no wallet connected"}
      </div>
      <div className="legend-side" aria-label="Evidence levels">
        {LEVELS.map(([k, d]) => <span key={k}><St kind={k} /> {d}</span>)}
      </div>
    </div>
  );
}

function TourBar({ tour }) {
  const step = Math.max(tour.step, 0);
  return (
    <div className="tour" id="tour" hidden={!tour.on}>
      <div className="tour-cap">
        <span className="n" id="tour-n">{`0${step + 1} / 09`}</span>
        <b id="tour-title">{tour.step >= 0 ? TOUR_CAPS[step] : ""}</b>
        <span id="tour-sub">{tour.step >= 0 ? MODULES[step].answers : ""}</span>
      </div>
      <div className="tour-ctl">
        <button className="btn ghost" type="button" id="tour-pause" onClick={tour.pause}>{tour.paused ? "Resume" : "Pause"}</button>
        <button className="btn ghost" type="button" id="tour-mute" onClick={tour.toggleMute}>{tour.muteLabel}</button>
        <button className="btn ghost" type="button" id="tour-stop" onClick={() => tour.stop(false)}>Stop</button>
      </div>
      <div className="tour-prog" id="tour-prog" aria-hidden="true">
        {MODULES.map((m, i) => <i key={m.id}><b ref={el => { tour.progress.current[i] = el; }} /></i>)}
      </div>
    </div>
  );
}

/* Keyed by module and status: switching module or status remounts the view (and replays its entry
   animation); a refresh after an action keeps the DOM, focus included. */
function ModuleView({ view, app, onPick }) {
  if (app.caseError) return <CaseError app={app} />;
  if (!view) return null;
  if (view.building) {
    return <BuildingView key={`${view.id}:${view.building}`} mod={view.mod} status={view.building} message={view.message}
      onRebuild={app.canRebuild && !app.demo ? app.rebuild : null} note={app.rebuildNote} />;
  }
  const View = VIEWS[view.id];
  return (
    <Fragment key={`${view.id}:${view.status}`}>
      {view.status === "partial" ? <PartialBanner d={view.data} moduleId={view.id} onPick={onPick} /> : null}
      <View d={view.data} ctx={view.ctx} app={app} />
      <OpenGaps d={view.data} moduleId={view.id} />
      <ReadAtFooter meta={view.meta} status={view.status} showRoute={app.demo} />
    </Fragment>
  );
}

/** A case that could not be opened (an unknown id in the URL, the API down): what happened, and a way out. */
function CaseError({ app }) {
  return (
    <div role="alert">
      <div className="mod-head"><h3>{`Case ${app.caseId}`}</h3><St kind="unverified">not available</St></div>
      <p className="mod-sub">{app.caseError}</p>
      <p className="mod-sub">Paste a contract above to open its case, or open the example case.</p>
      {/* ?case=0142, not "./": the landing's first screen is the gate. */}
      <a className="btn ghost small" href="?case=0142">Open the example case</a>
    </div>
  );
}


/**
 * @param {{ app: ReturnType<import("../hooks/useCaseApp.js").useCaseApp>,
 *           tour: ReturnType<import("../hooks/useTour.js").useTour>,
 *           appRef: { current: HTMLDivElement | null },
 *           onPick: (moduleId: string) => void }} props
 */
export function CaseApp({ app, tour, appRef, onPick }) {
  const cls = ["app", "bracketed", tour.on && "touring", tour.on && tour.paused && "paused"].filter(Boolean).join(" ");
  const pick = id => { track("module_opened", { module: id }); onPick(id); };
  /* What a screen reader hears when a module opens: its name, not the whole module again. */
  const opened = app.view && !app.view.building ? `${app.view.mod.name} loaded` : app.view?.building ? `${app.view.mod.name}: ${app.view.building}` : "";
  return (
    <div className={cls} id="app" ref={appRef}>
      <div className="app-bar">
        <Wordmark />
        <div className="app-search"><span className="dim">mint</span><code id="app-ca">{app.mintLabel}</code></div>
        <span className="pill solid">{app.demo ? "Demo data" : "Live data"}</span>
        <span className="pill">Solana</span>
        <WalletControl app={app} where="bar" />
        <button className="btn ghost" type="button" id="watch-btn" data-on={app.watching ? "1" : "0"} disabled={!app.watchTarget} onClick={app.toggleWatch}>
          {app.watching ? "[x] Watching" : "[+] Watch token"}
        </button>
        <button className="btn ghost" type="button" id="export-btn" disabled={app.report.busy || Boolean(app.caseError)} onClick={app.exportReport}
          title="Download this case as a PDF, with its evidence">
          {app.report.busy ? "Preparing PDF…" : "Export PDF"}
        </button>
        {/* The tour walks the example case; a real case is read, not toured. */}
        {app.demo ? <button className="btn ghost" type="button" id="tour-btn" onClick={tour.play}>{tour.playLabel}</button> : null}
      </div>
      {app.report.error ? <p className="ca-error" id="export-error" role="alert">{app.report.error}</p> : null}
      <TourBar tour={tour} />
      <BuildLog build={app.build} statuses={app.statuses} />
      <div className="app-body">
        <ModuleNav app={app} onPick={pick} />
        <div className="app-main" id="app-main" role="tabpanel" aria-labelledby={app.current ? `tab-${app.current}` : undefined}>
          <ErrorBoundary resetKey={`${app.caseId}:${app.view?.id ?? ""}`}>
            <ModuleView view={app.view} app={app} onPick={pick} />
          </ErrorBoundary>
        </div>
        <p className="sr-only" id="module-status" aria-live="polite">{opened}</p>
      </div>
      <div className="app-foot">
        <span id="app-status">{app.statusLine}</span>
        <span>{app.demo ? "Illustrative interface · fictional data" : "Public onchain data · every figure carries the date it was read"}</span>
      </div>
    </div>
  );
}
