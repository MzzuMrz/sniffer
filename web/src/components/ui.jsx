/* Small pieces every module reuses. Text from payloads goes in as text: React escapes it, so nothing a
   person typed (notes, watch targets) can become markup. */
import { Fragment } from "react";
import { useEvidence } from "./Evidence.jsx";
import { GLOSSARY } from "../lib/glossary.js";

/**
 * A state, in its vocabulary's own shape: an evidence level as the thread's line (fact, indication,
 * hypothesis, weak) or a check's result as a checkbox (detected, context, clear, unverified). The word
 * always says it; shape and color only repeat it.
 */
export function St({ kind, children }) {
  return <span className={`st ${kind}`}>{children || kind}</span>;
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
export function Evs({ ids }) {
  if (!ids || !ids.length) return null;
  return ids.map(id => <Fragment key={id}>{" "}<Ev id={id} /></Fragment>);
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
            {r.code ? <code>{r.v}</code> : r.addr ? <span className="addr">{r.v}</span> : r.v}
            <Evs ids={r.ev} />
            {r.note ? <small>{r.note}<Evs ids={r.noteEv} /></small> : null}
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
      {items.map(f => <li key={f.text}><St kind={f.level} /><span>{f.text}<Evs ids={f.ev} /></span></li>)}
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
            <span>{about ? <span className="dim">{`${about} · `}</span> : null}{g.text}<Evs ids={g.ev} /></span>
          </li>
        );
      })}
    </ul>
  );
}
