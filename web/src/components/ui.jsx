/* Small pieces every module reuses. Text from payloads goes in as text: React escapes it, so nothing a
   person typed (notes, watch targets) can become markup. */
import { Fragment } from "react";
import { useEvidence } from "./Evidence.jsx";

/** A state marker: evidence level, check state or tag. Shape and text carry the meaning, never color alone. */
export function St({ kind, children }) {
  return <span className={`st ${kind}`}>{children || kind}</span>;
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
          <dt>{r.k}</dt>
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
      {items.map(g => <li key={g.text}><St kind="unverified">{g.tag}</St><span>{g.text}<Evs ids={g.ev} /></span></li>)}
    </ul>
  );
}
