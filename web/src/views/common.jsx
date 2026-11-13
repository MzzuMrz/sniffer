import { St, GapList, Evs } from "../components/ui.jsx";

/** A module that is still building: its name, its status and a dotted skeleton. */
export function BuildingView({ mod, status }) {
  const what = status === "queued" ? "is waiting for a worker" : status === "failed" ? "could not be read on this attempt" : "is reading its sources";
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

/** When the module was read, from which sources, its status and the route that served it. */
export function ReadAtFooter({ meta, status }) {
  const when = meta.read_at.slice(0, 16).replace("T", " ") + " UTC";
  return (
    <div className="read-at">
      <span>read {when}</span>
      {meta.sources.length ? <span>sources: {meta.sources.join(", ")}</span> : null}
      <span>status: {status}</span>
      <code>{meta.route}</code>
    </div>
  );
}

/** A partial module says so up front and lists what it could not read. */
export function PartialBanner({ d }) {
  const gaps = (d.gaps || []).filter(g => g.tag === "partial");
  return (
    <div className="partial">
      <St kind="unverified">partial</St>
      <span>Part of this module could not be read. What is shown is complete as far as it goes; the missing part is listed.</span>
      <GapList items={gaps} />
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
