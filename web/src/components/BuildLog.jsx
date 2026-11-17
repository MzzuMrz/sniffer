/* While a case builds: how long it has been, what is happening in words, a progress bar, and a log of
   every module that started or finished, so a wait never looks like a hang. Folds into one line when
   the case is done. */
import { useEffect, useState } from "react";
import { LIVE, MODULES } from "../contract.js";
import { Mascot } from "./Mascot.jsx";

const TERMINAL = ["ready", "partial", "failed"];
const clock = ms => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const hhmmss = at => new Date(at).toISOString().slice(11, 19);

/** @param {{ build: null | { startedAt: number, lastChangeAt: number, doneAt: number|null, queue: null | { state: string, position: number|null }, entries: { at: number, text: string }[] }, statuses: Record<string, string> }} props */
export function BuildLog({ build, statuses }) {
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(true);
  const running = Boolean(build && !build.doneAt);

  useEffect(() => {
    if (!running) return undefined;
    setOpen(true);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [running, build?.startedAt]);
  useEffect(() => { if (build?.doneAt) setOpen(false); }, [build?.doneAt]);

  if (!build) return null;
  const finished = MODULES.filter(m => TERMINAL.includes(statuses[m.id])).length;
  const waiting = running && build.queue?.state === "waiting";
  const elapsed = clock((build.doneAt ?? now) - build.startedAt);
  const quiet = running ? now - build.lastChangeAt : 0;

  let headline;
  if (!running) headline = build.entries.some(e => e.text.startsWith("Already analyzed")) ? "Opened from the archive" : `Built in ${elapsed}`;
  else if (waiting) headline = `In line · #${build.queue.position ?? "?"}`;
  else headline = `Analyzing · ${finished} of ${MODULES.length} modules done`;

  return (
    <section className={`buildlog${running ? " running" : ""}`} id="build-log">
      <div className="buildlog-top">
        <Mascot mood={running ? (waiting ? "waiting" : "working") : "done"} />
        <div className="buildlog-main">
          <div className="buildlog-head">
            {/* Only the headline is announced: the clock ticks every second and would talk over everything. */}
            <b id="build-state" aria-live="polite">{headline}</b>
            {running ? <span className="buildlog-clock" id="build-clock" aria-label={`elapsed ${elapsed}`}>{elapsed}</span> : null}
          </div>
          {running ? (
            <p className="buildlog-sub">
              {waiting
                ? "5 cases are analyzed at a time. Your place moves up on its own; you can keep this page open or come back to it."
                : `Each module reads its own sources and opens as soon as it is done. ${LIVE ? "Usually 15 to 40 seconds." : "A few seconds."}`}
            </p>
          ) : null}
          <div className="buildlog-bar" aria-hidden="true">
            {MODULES.map(m => <i key={m.id} data-status={statuses[m.id] || "queued"} title={`${m.name}: ${statuses[m.id] || "queued"}`} />)}
          </div>
          {running && quiet > 15000 ? (
            <p className="buildlog-quiet" id="build-quiet">
              No change in the last {Math.floor(quiet / 1000)} s. Still working: tokens with many holders take longer, and a module that cannot finish ends as "failed", it never hangs.
            </p>
          ) : null}
          <button className="buildlog-toggle" type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? "hide log" : "show log"}</button>
        </div>
      </div>
      {open ? (
        <ol className="buildlog-entries" id="build-entries">
          {build.entries.slice(-14).map((e, i) => <li key={`${e.at}-${i}`}><time>{hhmmss(e.at)}</time><span>{e.text}</span></li>)}
        </ol>
      ) : null}
    </section>
  );
}
