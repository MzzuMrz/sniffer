import { useRef, useState } from "react";
import { St, GapList, Evs } from "../components/ui.jsx";
import { CopyButton } from "../components/CopyButton.jsx";
import { SummaryBlocks } from "./common.jsx";

/* What people with the link see. Built only from GET /cases/{id}/share, which never carries notes. */
function ShareView({ s, onClose }) {
  const linkRef = useRef(null);
  return (
    <>
      <div className="share-banner">
        <span>This is what people with the link see: findings, gaps, sources and read dates. Your notes stay out.</span>
        <button className="btn ghost small" type="button" id="share-close" onClick={onClose}>Back to the case</button>
      </div>
      <div className="mod-head"><h3>Case {s.case_id} · findings</h3><St kind="clear">shared view</St></div>
      {s.readAt ? <p className="mod-sub">Read {s.readAt.slice(0, 16).replace("T", " ")} UTC.</p> : null}
      <div className="copy-row" style={{ margin: "6px 0 22px" }}>
        <code id="share-link" ref={linkRef}>{s.link}</code>
        <CopyButton target={linkRef} className="btn ghost" id="copy-btn">Copy</CopyButton>
      </div>
      <SummaryBlocks blocks={s.blocks} />
      <div className="panel" style={{ marginTop: "22px" }}><span className="label">Still to check</span><GapList items={s.gaps} /></div>
      <p className="note">Sources: {s.sources.join(" · ")}. Every figure carries the date it was read.</p>
    </>
  );
}

export function Cases({ d, ctx, app }) {
  const { share, compare, error, draftNote } = app.cases;
  const [saving, setSaving] = useState(false);
  if (share) return <ShareView s={share} onClose={app.closeShare} />;

  const { notes, snapshots } = ctx;
  const snap = snapshots.find(s => s.id === compare) || snapshots[0];

  async function snapshot() {
    setSaving(true);
    try {
      await app.takeSnapshot();
    } finally {
      setSaving(false);
    }
  }
  function saveNote(e) {
    e.preventDefault();
    app.addNote(draftNote);
  }

  return (
    <>
      <div className="mod-head"><h3>Saved investigations</h3></div>
      <p className="mod-sub">Each case keeps its notes, its evidence and the date every figure was read, so historical and current data never mix.</p>
      <div className="toolbar">
        <span className="grow">{`Case ${app.caseId} is open.`}</span>
        <button className="btn ghost small" type="button" id="snap-btn" disabled={saving} onClick={snapshot}>{saving ? "Saving…" : "Take snapshot"}</button>
        <button className="btn small" type="button" id="share-btn" onClick={app.openShare}>Preview shared view</button>
        <button className="btn ghost small" type="button" id="export-cases-btn" disabled={app.report.busy} onClick={app.exportReport}>{app.report.busy ? "Preparing PDF…" : "Export PDF"}</button>
      </div>
      {d.cases.length === 0 ? <p className="dim" id="no-saved-cases" style={{ fontSize: ".75rem" }}>No list of saved cases yet: snapshots and notes below are kept for this case.</p> : <div className="table-scroll">
        <table className="term">
          <thead><tr><th>Case</th><th>Subject</th><th>Opened</th><th>Last consulted</th><th>Evidence</th><th>Status</th></tr></thead>
          <tbody>
            {d.cases.map(c => (
              <tr key={c.id}>
                <td className="k">{c.current ? <b>{c.id}</b> : c.id}</td>
                <td className="k">{c.subject}</td>
                <td className="k">{c.opened}</td>
                <td className="k">{c.last}</td>
                <td>{c.current ? `${c.evidence} · ${notes.length} notes` : c.evidence}</td>
                <td><St kind={c.status === "open" ? "context" : "clear"}>{c.status}</St></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
      <div className="grid2" style={{ marginTop: "22px" }}>
        <div className="panel">
          {/* The current values are those of the case's latest read (a rebuild reads them again), not a live feed. */}
          <span className="label">{`Case ${app.caseId} · snapshot vs ${app.demo ? "live" : "latest read"}`}</span>
          {snap ? <>
          <div className="row-form" style={{ marginBottom: "12px" }}>
            <select className="field" id="snap-pick" aria-label="Snapshot to compare" value={snap.id} onChange={e => app.setCompare(e.target.value)}>
              {snapshots.map(s => <option key={s.id} value={s.id}>{`${s.at} · ${s.by}`}</option>)}
            </select>
          </div>
          <div className="table-scroll">
            <table className="term">
              <thead><tr><th>Field</th><th>{snap.at} (snapshot)</th><th>{app.demo ? "Live" : "Latest read"}</th></tr></thead>
              <tbody>
                {Object.keys(d.live).map(k => (
                  <tr key={k}>
                    <td className="k">{k}</td>
                    <td>{snap.values[k]}</td>
                    <td>{d.live[k] === snap.values[k] ? d.live[k] : <b>{d.live[k]}</b>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="dim" style={{ fontSize: ".75rem", marginTop: "8px" }}>Values that changed since the snapshot are in bold.</p>
          </> : <p className="dim" id="no-snapshots" style={{ fontSize: ".75rem" }}>No snapshot yet. Take one to freeze today's values and compare them later.</p>}
        </div>
        <div className="panel">
          <span className="label">Notes · private</span>
          <ul className="list">
            {notes.map((n, i) => <li key={`${i} ${n.at}`}><span className="dim">{n.at.slice(5, 10)}</span><span>{n.text}<Evs ids={n.ev} /></span></li>)}
          </ul>
          <form id="note-form" style={{ display: "grid", gap: "8px", marginTop: "16px" }} autoComplete="off" onSubmit={saveNote}>
            <label htmlFor="note-text" className="dim" style={{ fontSize: ".75rem" }}>New note, only you see it</label>
            <textarea className="field" id="note-text" maxLength={1000} placeholder="What did you just find?"
              value={draftNote} onChange={e => app.setDraftNote(e.target.value)} />
            <button className="btn small" type="submit" style={{ justifySelf: "start" }}>Save note</button>
          </form>
          {error ? <p className="ca-error" role="alert">{error}</p> : null}
        </div>
      </div>
    </>
  );
}
