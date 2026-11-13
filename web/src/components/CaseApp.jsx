/* The case file: app bar, tour bar, module nav with live status, the current module and the footer. */
import { Fragment, useRef, useState } from "react";
import { LEVELS, MODULES } from "../contract.js";
import { prefersReducedMotion } from "../lib/env.js";
import { TOUR_CAPS } from "../hooks/useTour.js";
import { VIEWS, BuildingView, PartialBanner, ReadAtFooter } from "../views/index.js";
import { Wordmark } from "./Brand.jsx";
import { St } from "./ui.jsx";

const SPIN = ["|", "/", "-", "\\"];
const ARROWS = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

function statusText(mod, status, spin, reduce) {
  if (status === "ready") return mod.count;
  if (status === "building") return `${reduce ? "" : SPIN[spin % SPIN.length] + " "}building`;
  return status;
}

function ModuleNav({ app, onPick }) {
  const tabs = useRef({});
  const [reduce] = useState(prefersReducedMotion);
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
            <span className="c" data-status={status}>{statusText(m, status, app.spin, reduce)}</span>
          </button>
        );
      })}
      <hr className="dots sep" />
      <div className="meta" id="case-meta">case 0142 · opened 2026-03-14<br />18 evidence items<br />no wallet connected</div>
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
function ModuleView({ view, app }) {
  if (!view) return null;
  if (view.building) return <BuildingView key={`${view.id}:${view.building}`} mod={view.mod} status={view.building} />;
  const View = VIEWS[view.id];
  return (
    <Fragment key={`${view.id}:${view.status}`}>
      {view.status === "partial" ? <PartialBanner d={view.data} /> : null}
      <View d={view.data} ctx={view.ctx} app={app} />
      <ReadAtFooter meta={view.meta} status={view.status} />
    </Fragment>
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
  return (
    <div className={cls} id="app" ref={appRef}>
      <div className="app-bar">
        <Wordmark />
        <div className="app-search"><span className="dim">mint</span><code id="app-ca">{app.mintLabel}</code></div>
        <span className="pill solid">Demo data</span>
        <span className="pill">Solana</span>
        <button className="btn ghost" type="button" id="watch-btn" data-on={app.watching ? "1" : "0"} onClick={app.toggleWatch}>
          {app.watching ? "[x] Watching" : "[+] Watch token"}
        </button>
        <button className="btn" type="button" id="tour-btn" onClick={tour.play}>{tour.playLabel}</button>
      </div>
      <TourBar tour={tour} />
      <div className="app-body">
        <ModuleNav app={app} onPick={onPick} />
        <div className="app-main" id="app-main" role="tabpanel" aria-live="polite" aria-labelledby={app.current ? `tab-${app.current}` : undefined}>
          <ModuleView view={app.view} app={app} />
        </div>
      </div>
      <div className="app-foot">
        <span id="app-status">{app.statusLine}</span>
        <span>Illustrative interface · fictional data</span>
      </div>
    </div>
  );
}
