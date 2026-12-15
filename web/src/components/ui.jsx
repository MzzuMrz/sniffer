/* Small pieces every module reuses. Text from payloads goes in as text: React escapes it, so nothing a
   person typed (notes, watch targets) can become markup. */
import { T } from "./Addr.jsx";
import { Fragment, useEffect, useRef, useState } from "react";
import { useEvidence } from "./Evidence.jsx";
import { GLOSSARY } from "../lib/glossary.js";
import { evidenceGroups, evidenceLabel, INLINE_EVIDENCE_LIMIT, supportingGroup } from "../lib/evidence-refs.js";

/**
 * A state, in its vocabulary's own shape: an evidence level as the thread's line (fact, indication,
 * hypothesis, weak) or a check's result as a checkbox (detected, context, clear, unverified). The word
 * always says it; shape and color only repeat it.
 */
export function St({ kind, children }) {
  return <span className={`st ${kind}`}>{children || kind}</span>;
}

/** A key the reader can press, drawn as a key. Brackets are the evidence's alone ([E-03]). */
export function Key({ children }) {
  return <kbd className="key">{children}</kbd>;
}

/** A neutral tag (a count, an account id, a status word): plain text, not a state. */
export function Tag({ children, on = false }) {
  return <span className={on ? "tag on" : "tag"}>{children}</span>;
}

/** What is still missing, by kind: a hollow mark, never a state. */
export function Gap({ children }) {
  return <span className="gap">{children}</span>;
}

/** An evidence id that opens the drawer. */
export function Ev({ id }) {
  const { open } = useEvidence();
  return (
    <button type="button" className="ev" data-ev={id} aria-label={`Open evidence ${id}`} onClick={e => open(id, e.currentTarget)}>
      {id}
    </button>
  );
}

/** Evidence ids after a sentence, each preceded by a space. */
function SupportingRecords({ group }) {
  const [open, setOpen] = useState(false);
  const element = useRef(null);
  useEffect(() => {
    if (new URLSearchParams(location.search).get("group") !== group.id ||
      element.current !== document.querySelector(`[data-evidence-group="${group.id}"]`)) return;
    element.current.open = true;
    element.current.querySelector("summary")?.focus({ preventScroll: true });
    element.current.scrollIntoView?.({ block: "center" });
  }, [group.id]);
  return <details className="evidence-range evidence-support" ref={element} data-evidence-group={group.id}
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="ev">{group.label}</summary>
    {open && <span className="evidence-range-items" aria-label={group.id}>
      {group.members.map(id => <Ev key={id} id={id} />)}
    </span>}
  </details>;
}

export function Evs({ ids }) {
  if (new Set(ids).size > INLINE_EVIDENCE_LIMIT) return <>{" "}<SupportingRecords group={supportingGroup(ids)} /></>;
  return evidenceGroups(ids).map(group => (
    <Fragment key={group[0]}>
      {" "}
      {group.length === 1 ? <Ev id={group[0]} /> : (
        <details className="evidence-range">
          <summary className="ev">{evidenceLabel(group)}</summary>
          <span className="evidence-range-items">{group.map(id => <Ev key={id} id={id} />)}</span>
        </details>
      )}
    </Fragment>
  ));
}

/** Interleaves a separator between nodes, like Array.join for elements. */
export const joined = (nodes, sep = " ") => nodes.flatMap((n, i) => (i ? [sep, n] : [n]));

/** Key-value rows: { k, v, code?, addr?, ev?, note?, noteEv? }. */
export function KV({ rows }) {
  return (
    <dl className="kv">
      {rows.map(r => (
        <Fragment key={r.k}>
          {/* A word a reader may not know says what it means on hover, and the keys sheet lists them all. */}
          <dt>{GLOSSARY[r.k] ? <dfn title={GLOSSARY[r.k]}>{r.k}</dfn> : r.k}</dt>
          <dd>
            {r.code ? <code><T>{r.v}</T></code> : r.addr ? <span className="addr"><T>{r.v}</T></span> : <T>{r.v}</T>}
            <Evs ids={r.ev} />
            {r.note ? <small><T>{r.note}</T><Evs ids={r.noteEv} /></small> : null}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

/** Findings with their evidence level. */
export function FindingList({ items }) {
  return (
    <ul className="list">
      {items.map(f => <li key={f.text}><St kind={f.level} /><span><T>{f.text}</T><Evs ids={f.ev} /></span></li>)}
    </ul>
  );
}

/** Gaps: what could not be traced, checked or captured. */
export function GapList({ items }) {
  return (
    <ul className="list">
      {items.map(g => {
        /* Two states only, one name each: still open, or a source that was not read. What it is about
           (a trace, a link, a capture) is said in the line, not in the mark. */
        const notRead = /not read|partial/.test(g.tag || "");
        const about = !notRead && g.tag && g.tag !== "open" ? g.tag : null;
        return (
          <li key={g.text}>
            <Gap>{notRead ? "not read" : "open"}</Gap>
            <span>{about ? <span className="dim">{`${about} · `}</span> : null}<T>{g.text}</T><Evs ids={g.ev} /></span>
          </li>
        );
      })}
    </ul>
  );
}

/** Cut marks and rules at the tube's edge, as on the Detroit plate (board p.2): corners, ticks, two squares. */
export function Crop() {
  return (
    <div className="crop" aria-hidden="true">
      <i className="c1" /><i className="c2" /><i className="c3" /><i className="c4" />
      {[25, 50, 75].map(p => <Fragment key={p}><i className="tk t" style={{ left: `${p}%` }} /><i className="tk b" style={{ left: `${p}%` }} /></Fragment>)}
      <i className="sq" style={{ left: "calc(50% - 20px)" }} /><i className="sq" style={{ left: "calc(50% - 12px)" }} />
    </div>
  );
}
