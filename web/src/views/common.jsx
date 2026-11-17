import { St, GapList, Evs } from "../components/ui.jsx";

/**
 * A module that is still building, or failed: its name, its status and, while it builds, a dotted
 * skeleton. A failed one offers to read the case again where the API can (`onRebuild`, C30).
 */
export function BuildingView({ mod, status, message, onRebuild, note }) {
  if (status === "failed") {
    return (
      <>
        <div className="mod-head"><h3>{mod.name}</h3><St kind="unverified">failed</St></div>
        <p className="mod-sub">This module could not be read on this attempt. The other modules are not affected; reading the case again retries it.</p>
        {message ? <p className="mod-sub">{message}</p> : null}
        {onRebuild ? <button className="btn ghost small" type="button" id="rebuild-btn" onClick={onRebuild}>Read this case again</button> : null}
        {note ? <p className="mod-sub" id="rebuild-note" role="status">{note}</p> : null}
      </>
    );
  }
  const what = status === "queued" ? "is waiting for a worker" : "is reading its sources";
  return (
    <>
      <div className="mod-head"><h3>{mod.name}</h3><St kind="unverified">{status}</St></div>
      <p className="mod-sub">This module {what}. The other modules keep loading, and this one opens on its own when it is ready.</p>
      <div className="skel" aria-hidden="true">
        {["72%", "54%", "80%", "38%", "66%"].map(width => <i key={width} style={{ width }} />)}
      </div>
    </>
  );
}

/**
 * When the module was read, from which sources, and its status. The route that served it is shown in
 * the example case, which demonstrates the contract; in a real case it stays out of sight
 * (`data-route`): it is the API's business, not the reader's.
 */
export function ReadAtFooter({ meta, status, showRoute }) {
  const when = meta.read_at.slice(0, 16).replace("T", " ") + " UTC";
  return (
    <div className="read-at" data-route={meta.route}>
      <span>read {when}</span>
      {meta.sources.length ? <span>sources: {meta.sources.join(", ")}</span> : null}
      <span>status: {status}</span>
      {showRoute ? <code>{meta.route}</code> : null}
    </div>
  );
}

/** A partial module says so up front and lists what it could not read (or where that list is). */
export function PartialBanner({ d, moduleId, onPick }) {
  const gaps = (d.gaps || []).filter(g => g.tag === "partial");
  /* Only overview, social and summary carry their gaps in the contract; the summary lists every module's. */
  const elsewhere = !Array.isArray(d.gaps) && moduleId !== "summary";
  return (
    <div className="partial">
      <St kind="unverified">partial</St>
      <span>Part of this module could not be read. What is shown is complete as far as it goes; the missing part is listed{elsewhere ? " in the summary, under Still to check" : ""}.</span>
      {elsewhere && onPick ? <button className="btn ghost small" type="button" onClick={() => onPick("summary")}>See what is missing</button> : <GapList items={gaps} />}
    </div>
  );
}

/* Views that already list their gaps. */
const LISTS_OWN_GAPS = new Set(["overview", "summary"]);

/** What a module could not verify, when its view does not list it already: open gaps never stay hidden. */
export function OpenGaps({ d, moduleId }) {
  if (LISTS_OWN_GAPS.has(moduleId)) return null;
  const open = (d.gaps || []).filter(g => g.tag !== "partial");
  if (!open.length) return null;
  return (
    <div className="panel" style={{ marginTop: "22px" }}>
      <span className="label">Still to check</span>
      <GapList items={open} />
    </div>
  );
}

/** Verified / indications / hypotheses columns, shared by the summary and the shared view. */
export function SummaryBlocks({ blocks, withWhy }) {
  return (
    <div className="sum-cols">
      {blocks.map(b => (
        <div className="panel" key={b.title}>
          <span className="label"><St kind={b.level} /> {b.title}</span>
          {b.items.map(i => (
            <div className="sum-item" key={i.text}>
              {i.text}<Evs ids={i.ev} />
              {withWhy && i.why ? <p className="why2">{i.why}</p> : null}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
