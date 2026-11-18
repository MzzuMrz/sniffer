import { useRef, useState } from "react";
import { GapList, Evs, Tag } from "../components/ui.jsx";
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
      <div className="mod-head"><h3>Case {s.case_id} · findings</h3><Tag>shared view</Tag></div>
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

  /* "Where are my notes and snapshots?": this case's notes first (what you found), then its snapshot
     against the latest read (what changed), then every saved case. The PDF is the bar's [x], not here. */
  const table = d.cases.length === 0
    ? <p className="dim" id="no-saved-cases">No list of saved cases yet: the notes and snapshots above are kept for this case.</p>
    : (
      <div className="table-scroll">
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
                <td><Tag on={c.status === "open"}>{c.status}</Tag></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <>
      <p className="mod-sub">Each case keeps its notes, its evidence and the date every figure was read, so what was true then never mixes with what is true now.</p>

      <section className="tool-block" aria-label="Notes">
        <div className="block-head">
          <span className="label">{`Notes · case ${app.caseId} · only you see them`}</span>
          <button className="cmd" type="button" id="share-btn" onClick={app.openShare}>preview what a shared link shows</button>
        </div>
        {notes.length ? (
          <ol className="log notes console-log">
            {notes.map((n, i) => <li key={`${i} ${n.at}`}><time>{n.at.slice(5, 16).replace("T", " ")}</time><span>{n.text}<Evs ids={n.ev} /></span></li>)}
          </ol>
        ) : <p className="dim">No note yet.</p>}
        <form id="note-form" className="note-form" autoComplete="off" onSubmit={saveNote}>
          <label htmlFor="note-text" className="sr-only">New note, only you see it</label>
          {/* Cmd or Ctrl + Enter saves, as in any editor; Enter alone is a new line. */}
          <textarea className="field" id="note-text" maxLength={1000} placeholder="What did you just find? Only you see it. (⌘/Ctrl + Enter saves)"
            onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveNote(e); }}
            value={draftNote} onChange={e => app.setDraftNote(e.target.value)} />
          <button className="btn small" type="submit">Save note</button>
        </form>
        {error ? <p className="ca-error" role="alert">{error}</p> : null}
      </section>

      <section className="tool-block" aria-label="Snapshot">
        <div className="block-head">
          {/* The current values are those of the case's latest read (a rebuild reads them again), not a live feed. */}
          <span className="label">{`Snapshot vs ${app.demo ? "live" : "latest read"}`}</span>
          <button className="cmd" type="button" id="snap-btn" disabled={saving} onClick={snapshot}>{saving ? "Saving…" : "take a snapshot"}</button>
        </div>
        {snap ? <>
          <div className="row-form">
            <select className="field" id="snap-pick" aria-label="Snapshot to compare" value={snap.id} onChange={e => app.setCompare(e.target.value)}>
              {snapshots.map(s => <option key={s.id} value={s.id}>{`${s.at} · ${s.by}`}</option>)}
            </select>
          </div>
          <div className="table-scroll">
            <table className="term">
              <thead><tr><th>Field</th><th>{snap.at} (snapshot)</th><th>{app.demo ? "Live" : "Latest read"}</th></tr></thead>
              <tbody>
                {Object.keys(d.live).map(k => (
                  <tr key={k} data-changed={d.live[k] === snap.values[k] ? undefined : ""}>
                    <td className="k">{k}</td>
                    <td>{snap.values[k]}</td>
                    <td>{d.live[k] === snap.values[k] ? d.live[k] : <b>{d.live[k]}</b>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="dim fine">What changed since the snapshot is in bold.</p>
        </> : <p className="dim" id="no-snapshots">No snapshot yet. Take one to freeze today's values and compare them later.</p>}
      </section>

      <section className="tool-block" aria-label="Saved cases">
        <span className="label">Saved cases</span>
        {table}
      </section>
    </>
  );
}
