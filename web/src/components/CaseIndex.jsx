/* The case index: where the reader is in the thread and what state each node is in. One line per node,
   typed by what it is ([ANS] the answer, [INV] the investigation behind it, [ACT] the tools), numbered
   like a catalog, named by the hash it lives at, its status a glyph in a 1ch cell. Inversion marks
   only where you are. One Tab stop: arrows, Home and End move inside it. On a phone it folds into one
   line (the current node, its glyph, ‹ ›) that opens the whole list over the module. */
import { Fragment, useEffect, useRef, useState } from "react";
import { GLYPH, NODES } from "../lib/nodes.js";

/** A node's status as a glyph; a screen reader hears the status's name. */
function Glyph({ status }) {
  if (!GLYPH[status]) return <span className="glyph" aria-hidden="true" />;
  return <span className="glyph" role="img" aria-label={status} data-status={status}>{GLYPH[status]}</span>;
}

const LAST = NODES.length - 1;
const MOVE = { ArrowDown: at => at + 1, ArrowUp: at => at - 1, Home: () => 0, End: () => LAST };

/**
 * @param {{ app: { caseId: string, current: string | null, statuses: Record<string, string> },
 *           onGo: (id: string, history: "push" | "replace", options?: { stay?: boolean }) => void }} props
 */
export function CaseIndex({ app, onGo, fold }) {
  const links = useRef({});
  const navRef = useRef(null);
  const [open, setOpen] = useState(false);
  const at = NODES.findIndex(n => n.id === app.current);
  const node = NODES[at] ?? null;

  /* The unfolded list (a phone) is a sheet over the module: a new node, the prompt or a sheet opening
     (fold), a tap outside it or Escape fold it again. Escape is caught before the stage's keys, so it
     closes this and nothing under it. */
  useEffect(() => { setOpen(false); }, [app.current, fold]);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = e => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
    };
    const onDown = e => { if (!navRef.current?.contains(e.target)) setOpen(false); };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  /* Arrows walk the index: the URL follows without a history entry per step, and focus stays here. */
  function onKeyDown(e) {
    const move = MOVE[e.key];
    if (!move || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const n = NODES[Math.max(0, Math.min(LAST, move(at)))];
    if (n.id !== app.current) onGo(n.id, "replace", { stay: true });
    links.current[n.id]?.focus();
  }

  /** A node picked by click or Enter: a decision, so Back returns to the node before it. A click with a
      modifier is the browser's (a new tab to read two nodes side by side): the href already names it. */
  function pick(e, id) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (e.button ?? 0) !== 0) return;
    e.preventDefault();
    if (app.caseError) return;
    setOpen(false);
    onGo(id, "push");
  }

  const walk = d => onGo(NODES[at + d].id, "replace", { stay: true });

  return (
    <nav className={open ? "index open" : "index"} id="case-index" ref={navRef} aria-labelledby="index-title">
      <h2 className="region-head" id="index-title">Index</h2>
      <div className="index-line">
        <button className="cmd" type="button" aria-expanded={open} aria-controls="index-list" onClick={() => setOpen(o => !o)}>
          {open ? "[-]" : "[+]"}<span className="sr-only"> index</span>
        </button>
        <span className="index-cur">{node ? <><span className="n">{node.num ? `${node.num}.` : ""}</span><span className="name">{node.id}</span></> : null}</span>
        {node ? <Glyph status={app.statuses[node.id]} /> : null}
        <span className="index-steps">
          <button className="cmd" type="button" aria-label="Previous node" disabled={at <= 0} onClick={() => walk(-1)}>‹</button>
          <button className="cmd" type="button" aria-label="Next node" disabled={at === -1 || at >= LAST} onClick={() => walk(1)}>›</button>
        </span>
      </div>
      <ol className="index-list" id="index-list" onKeyDown={onKeyDown}>
        {NODES.map((n, i) => {
          const on = n.id === app.current;
          return (
            <Fragment key={n.id}>
              {/* The guide line between the investigation and the tools. */}
              {n.kind === "ACT" && NODES[i - 1].kind !== "ACT" ? <li className="index-guide" aria-hidden="true">│</li> : null}
              <li>
                <a href={`?case=${encodeURIComponent(app.caseId)}#${n.id}`} id={`node-${n.id}`} ref={el => { links.current[n.id] = el; }}
                  aria-current={on ? "page" : undefined} aria-disabled={app.caseError ? "true" : undefined} tabIndex={on || (at === -1 && i === 0) ? 0 : -1} data-kind={n.kind}
                  onClick={e => pick(e, n.id)}>
                  <span className="tree" aria-hidden="true">{i === LAST ? "└" : "├"}</span>
                  <span className="kind" aria-hidden="true">{`[${n.kind}]`}</span>
                  <span className="n">{n.num ? `${n.num}.` : ""}</span>
                  <span className="name">{n.id}</span>
                  <Glyph status={app.statuses[n.id]} />
                </a>
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
