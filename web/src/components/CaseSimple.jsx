/* The case in short, above the full case file (web/mockups/case-simple.html, variant 3 "Tabs"): what
   looks off, what looks fine and what we cannot check, each line with its evidence level and the
   evidence behind it; the holder map; and a timeline. Every line leads to the module that holds the
   detail. The lines come from GET /cases/{id}/signals where the API has it (C26), and are derived from
   the modules otherwise (lib/signals.js). */
import { useEffect, useState } from "react";
import { api } from "../contract.js";
import { deriveSignals, readable, SIGNAL_MODULES } from "../lib/signals.js";
import { track } from "../lib/track.js";
import { Graph } from "../views/Holders.jsx";
import { ErrorBoundary } from "./ErrorBoundary.jsx";
import { Evs, St } from "./ui.jsx";

const GROUPS = [["off", "Looks off"], ["ok", "Looks fine"], ["na", "We can't check"]];
const TABS = [["signals", "What we found"], ["map", "Holder map"], ["timeline", "Timeline"]];
const MODULE_NAMES = { security: "Token security", holders: "Holder connections", summary: "Research summary", social: "Social history", funding: "Funding trace", deployer: "Deployer research", overview: "Token overview" };

/** The signals of the open case: the API's (C26) where it answers, derived from the modules otherwise. */
function useSignals(app) {
  const [state, setState] = useState(null);
  const { caseId, statuses } = app;
  const key = SIGNAL_MODULES.map(m => `${m}:${statuses[m] || ""}`).join(",");

  useEffect(() => {
    if (Object.keys(statuses).length === 0) return undefined;
    let alive = true;
    (async () => {
      const open = SIGNAL_MODULES.filter(m => readable(statuses[m]));
      const [read, fromApi] = await Promise.all([
        Promise.all(open.map(m => api.getModule(caseId, m).then(r => [m, r.ok ? r.data : null], () => [m, null]))),
        typeof api.getSignals === "function" ? api.getSignals(caseId).then(r => r, () => null) : Promise.resolve(null),
      ]);
      if (!alive) return;
      const payloads = Object.fromEntries(read.filter(([, d]) => d));
      const derived = deriveSignals(payloads, statuses);
      /* The API's lines (C26) where it has the whole case; the map, the timeline and the findings come from the modules.
         A case built before the API computed lines answers none: then the page derives them, as on the mock. */
      const signals = fromApi && fromApi.ok && fromApi.data.complete && fromApi.data.items.length > 0
        ? { ...derived, gist: fromApi.data.gist, counts: fromApi.data.counts, complete: true, items: fromApi.data.items, more: fromApi.data.more, findings: [], derived: false }
        : derived;
      setState({ caseId, signals, holders: payloads.holders || null });
    })();
    return () => { alive = false; };
    /* Read again when one of the modules it reads changes status (`key`); `statuses` itself is a new object on every event. */
  }, [caseId, key]);

  return state && state.caseId === caseId ? state : null;
}

function Signal({ s, onPick }) {
  const [open, setOpen] = useState(false);
  const hasMore = Boolean(s.why) || (s.ev && s.ev.length > 0);
  return (
    <li className={`sig sig-${s.kind}`} data-signal={s.id}>
      <div className="sig-line">
        <span className={`sq ${s.kind}`} aria-hidden="true" />
        <span className="sig-title">{s.title}</span>
        {s.level ? <St kind={s.level} /> : null}
        {hasMore ? (
          <button className="link sig-more" type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? "hide" : "why"}</button>
        ) : null}
      </div>
      {open ? (
        <div className="sig-why">
          {s.why ? <p>{s.why}<Evs ids={s.ev} /></p> : <p><Evs ids={s.ev} /></p>}
          {s.module ? (
            <button className="link" type="button" onClick={() => { track("signal_opened", { module: s.module }); onPick(s.module); }}>
              {`Go deeper: ${MODULE_NAMES[s.module] || s.module} →`}
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function SignalsPane({ signals, onPick }) {
  const findings = signals.findings || [];
  return (
    <div id="simple-signals">
      {signals.gist ? <p className="gist">{signals.gist}</p> : null}
      {!signals.complete ? <p className="dim simple-note">Still reading this token: lines appear as its modules finish.</p> : null}
      {findings.length > 0 ? (
        <div className="sig-group" id="simple-findings">
          <p className="label">The case file found</p>
          <ul className="list">
            {findings.map(f => <li key={f.text}><St kind={f.level} /><span>{f.text}<Evs ids={f.ev} /></span></li>)}
          </ul>
        </div>
      ) : null}
      {GROUPS.map(([kind, title]) => {
        const items = signals.items.filter(s => s.kind === kind);
        if (items.length === 0) return null;
        return (
          <div className="sig-group" key={kind} data-kind={kind}>
            {/* How many lines, as a small label: a count of lines is not a score. */}
            <p className="label">{`${title} · ${items.length}`}</p>
            <ul className="sigs">{items.map(s => <Signal key={s.id} s={s} onPick={onPick} />)}</ul>
          </div>
        );
      })}
      {signals.more > 0 ? <p className="dim simple-note">{`${signals.more} more in the full case file below.`}</p> : null}
    </div>
  );
}

function MapPane({ holders, onPick }) {
  if (!holders || !holders.nodes || Object.keys(holders.nodes).length === 0) {
    return <p className="dim simple-note">The holder map appears once Holder connections is read.</p>;
  }
  return (
    <div id="simple-map">
      <div className="simple-graph"><Graph d={holders} selected={null} onSelect={() => onPick("holders")} /></div>
      <p className="dim simple-note">Square size follows share of supply; a line is a documented link (solid a fact, dashed an indication, dotted a hypothesis). Select one for its evidence in Holder connections.</p>
    </div>
  );
}

function TimelinePane({ timeline }) {
  if (!timeline || timeline.length === 0) return <p className="dim simple-note">No timeline was read for this case yet.</p>;
  return (
    <ol className="simple-tl" id="simple-timeline">
      {timeline.map((t, i) => (
        <li key={`${t.when}-${i}`} className={t.kind}>
          <span className="when">{t.when}</span>
          <span className={`dot ${t.kind}`} aria-hidden="true" />
          <span className="what">
            {t.kind === "account" ? <span className="dim">account: </span> : null}
            {t.gone ? <s>{t.text}</s> : t.text}
            <Evs ids={t.ev} />
            {t.note ? <small>{t.note}</small> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * @param {{ app: ReturnType<import("../hooks/useCaseApp.js").useCaseApp>, onPick: (moduleId: string) => void }} props
 */
export function CaseSimple({ app, onPick }) {
  const state = useSignals(app);
  const [tab, setTab] = useState("signals");
  if (app.caseError || !state) return null;
  const { signals, holders } = state;
  const select = id => {
    setTab(id);
    track("module_opened", { module: `simple-${id}` });
  };
  const onKeyDown = e => {
    const i = TABS.findIndex(([id]) => id === tab);
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = TABS[(i + d + TABS.length) % TABS.length][0];
    select(next);
    document.getElementById(`simple-tab-${next}`)?.focus();
  };
  return (
    <section className="simple panel" id="case-simple" aria-label="The case in short">
      <div className="simple-tabs" role="tablist" aria-label="The case in short" onKeyDown={onKeyDown}>
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" id={`simple-tab-${id}`} aria-selected={tab === id} tabIndex={tab === id ? 0 : -1}
            aria-controls={`simple-pane-${id}`} onClick={() => select(id)}>
            {label}
          </button>
        ))}
      </div>
      <div className="simple-pane" role="tabpanel" id={`simple-pane-${tab}`} aria-labelledby={`simple-tab-${tab}`}>
        <ErrorBoundary resetKey={`${app.caseId}:${tab}`}>
          {tab === "signals" ? <SignalsPane signals={signals} onPick={onPick} /> : null}
          {tab === "map" ? <MapPane holders={holders} onPick={onPick} /> : null}
          {tab === "timeline" ? <TimelinePane timeline={signals.timeline} /> : null}
        </ErrorBoundary>
      </div>
      <p className="dim simple-foot">Every line comes from the modules below, with the date each was read. No line is a verdict or a buy signal.</p>
    </section>
  );
}
