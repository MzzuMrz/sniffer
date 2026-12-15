/* Evidence: the proof behind a line. Any evidence id on the page opens it; it reads the evidence through
   the API and gives back a citation that names the case and the date the case was read.
   On the stage, 1100 px and wider, it is a zone of the grid (the stage hands it a slot): the line it
   proves stays on screen, marked. Narrower, or on the gate, it is a dialog over the page that keeps
   focus inside until it closes. It is the only place that carries the mark's solid bracket. */
import { T } from "./Addr.jsx";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../contract.js";
import { CopyButton } from "./CopyButton.jsx";
import { solscanTx } from "../lib/explorer.js";
import { useMedia } from "../hooks/useMedia.js";

const EvidenceContext = createContext({ open() {}, close() {}, step() {}, setSlot() {}, shownId: null, docked: false });

/**
 * @returns {{ open: (evidenceId: string, returnFocusTo?: HTMLElement) => Promise<void>, close: () => void,
 *             step: (dir: 1 | -1, root: HTMLElement | null) => void, setSlot: (el: HTMLElement | null) => void,
 *             shownId: string | null, docked: boolean }}
 */
export const useEvidence = () => useContext(EvidenceContext);

/* The line an evidence id proves: the closest block that reads as one statement. */
export const LINE = "li, dd, tr, .sum-item, .hop, .tl-row, .check, p";
const lineOf = el => (el && el.isConnected ? el.closest(LINE) || el.parentElement : null);

export function EvidenceProvider({ caseId, buildId, children }) {
  const [shown, setShown] = useState(null);
  const request = useRef(0);
  useEffect(() => { request.current++; setShown(null); }, [caseId, buildId]);
  /* The stage's evidence column, while the stage is on screen. */
  const [slot, setSlot] = useState(null);
  const wide = useMedia("(min-width: 1100px)");
  const docked = Boolean(slot) && wide;
  const returnTo = useRef(null);
  const marked = useRef(null);

  /* The line being proved keeps a mark (an attribute and a hairline, never inversion) while its evidence is open. */
  const pulled = useRef(null);
  const mark = useCallback(el => {
    marked.current?.removeAttribute("data-ev-origin");
    marked.current = lineOf(el);
    marked.current?.setAttribute("data-ev-origin", "");
    /* The id you pulled lights up: the thread in your hand. */
    pulled.current?.removeAttribute("data-pulled");
    pulled.current = el && el.matches?.("button.ev") ? el : null;
    pulled.current?.setAttribute("data-pulled", "");
  }, []);

  /* The drawer opens at once, says it is reading, then shows the evidence or why it could not: a tap on an
     evidence id never looks like nothing happened. */
  const open = useCallback(async (evId, from) => {
    returnTo.current = from || null;
    mark(from);
    setShown({ id: evId, state: "loading" });
    const generation = ++request.current;
    const res = await api.getEvidence(caseId, evId, { buildId });
    if (generation !== request.current) return;
    setShown(s => (s && s.id === evId ? (res.ok ? { id: evId, state: "ready", e: res.data, meta: res.meta } : { id: evId, state: "error", message: res.error.message }) : s));
  }, [caseId, buildId, mark]);

  const close = useCallback(() => {
    request.current++;
    setShown(null);
    mark(null);
    const el = returnTo.current;
    returnTo.current = null;
    if (el && el.isConnected) el.focus();
  }, [mark]);

  /** The previous or next evidence id inside `root` (the open module), from the one shown; no wrap. */
  const step = useCallback((dir, root) => {
    const ids = root ? [...root.querySelectorAll("button.ev")].filter(el => !el.closest("details:not([open])")) : [];
    if (!ids.length) return;
    const at = ids.indexOf(returnTo.current);
    const next = at === -1 ? ids[dir > 0 ? 0 : ids.length - 1] : ids[at + dir];
    if (next) open(next.dataset.ev, next);
  }, [open]);

  /* Docked, the module narrows to make room: the marked line is brought back into view after the reflow. */
  useEffect(() => {
    if (docked && shown) marked.current?.scrollIntoView({ block: "nearest" });
  }, [docked, shown]);

  const value = useMemo(() => ({ open, close, step, setSlot, shownId: shown?.id ?? null, docked }), [open, close, step, shown, docked]);
  const target = docked ? slot : typeof document === "object" ? document.body : null;

  return (
    <EvidenceContext.Provider value={value}>
      {children}
      {shown && target && createPortal(
        <Region key={shown.id} shown={shown} caseId={caseId} modal={!docked} ownEscape={!slot} onClose={close} />,
        target,
      )}
    </EvidenceContext.Provider>
  );
}

const FOCUSABLE = "a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])";

/**
 * The region around the evidence: its inverted head (`EVIDENCE E-05 · TRANSACTION`) and the esc key.
 * As a dialog it traps focus; on the stage, Escape belongs to the stage's keys (`ownEscape` off).
 */
function Region({ shown, caseId, modal, ownEscape, onClose }) {
  const closeRef = useRef(null);
  const boxRef = useRef(null);
  useEffect(() => { closeRef.current?.focus(); }, []);

  useEffect(() => {
    const onKey = ev => {
      if (ownEscape && ev.key === "Escape") onClose();
      /* On the stage, c copies the open evidence's citation (never while typing, never with a modifier). */
      if (!ownEscape && ev.key === "c" && !ev.metaKey && !ev.ctrlKey && !ev.altKey && !ev.repeat
        && !(ev.target instanceof Element && ev.target.closest("input, textarea, select"))) {
        document.getElementById("cite-copy")?.click();
      }
      if (!modal || ev.key !== "Tab" || !boxRef.current) return;
      /* A dialog keeps focus inside: Tab from the last control goes to the first, and back. */
      const items = [...boxRef.current.querySelectorAll(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      const inside = boxRef.current.contains(document.activeElement);
      if (ev.shiftKey && (document.activeElement === first || !inside)) { ev.preventDefault(); last.focus(); }
      else if (!ev.shiftKey && (document.activeElement === last || !inside)) { ev.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [modal, ownEscape, onClose]);

  const e = shown.state === "ready" ? shown.e : null;
  const kind = e ? (e.kind === "tx" ? " · transaction" : " · social capture") : "";
  return (
    <>
      {modal ? <div className="drawer-back" id="drawer-back" onClick={onClose} /> : null}
      <aside className="drawer bracketed" id="drawer" ref={boxRef} aria-labelledby="drawer-title"
        role={modal ? "dialog" : undefined} aria-modal={modal ? "true" : undefined} aria-busy={shown.state === "loading"}
        data-route={shown.meta?.route}>
        <div className="region-head drawer-head">
          {/* "Evidence" is the room's head already: said to screen readers, not shown twice. */}
          <h2 id="drawer-title"><span className="drawer-word">Evidence </span>{`${shown.id}${kind}`}</h2>
          <button className="cmd" type="button" id="drawer-close" ref={closeRef} onClick={onClose}>
            {/* The Key of ui.jsx, written out: ui.jsx imports this file. A phone has no keys: it reads the word. */}
            <kbd className="key">esc</kbd><span className="short" aria-hidden="true">close</span><span className="sr-only"> close the evidence</span>
          </button>
        </div>
        {e ? <Body e={e} meta={shown.meta} caseId={caseId} />
          : shown.state === "error"
            ? <p className="ca-error" role="alert" id="drawer-error">{`This evidence could not be read: ${shown.message}`}</p>
            : <p className="dim" id="drawer-loading">Reading the evidence…</p>}
      </aside>
    </>
  );
}

const shortSig = s => `${s.slice(0, 4)}…${s.slice(-4)}`;

/**
 * Each transaction of the evidence, one click away on Solscan (C02). Not for the example case: its
 * signatures are fictional and would open nothing.
 */
function ExplorerLinks({ e, caseId }) {
  if (caseId === api.DEMO_CASE || !Array.isArray(e.signatures)) return null;
  const links = [...new Set(e.signatures)].map(s => [s, solscanTx(s)]).filter(([, href]) => href !== null);
  if (links.length === 0) return null;
  return (
    <div className="explorer" id="drawer-explorer">
      <span className="label">Verify it yourself</span>
      <ul className="list">
        {links.map(([s, href]) => (
          <li key={s}><a href={href} target="_blank" rel="noopener noreferrer">{`${shortSig(s)} on Solscan`}</a></li>
        ))}
      </ul>
    </div>
  );
}

function Body({ e, meta, caseId }) {
  const citeRef = useRef(null);
  const tx = e.kind === "tx";
  const citation = `${e.id} · ${e.at} UTC · ${e.text} · ${tx ? "tx " : ""}${e.ref} · case ${caseId}, read ${meta.read_at.slice(0, 10)}`;
  return (
    <>
      {/* The proof reads as a file in a console (board p.4): its name, then numbered lines, each one
          a line of the record. */}
      <div className="console" id="drawer-entry">
        <p className="console-file" aria-hidden="true"><span>▾</span><b>{`${e.id}.${tx ? "tx" : "capture"}`}</b><span className="meter">■■■■</span><span>4 lines</span></p>
        <ol className="console-lines">
          <li><span><span className="k">when</span> <time dateTime={e.at}>{`${e.at} UTC`}</time></span></li>
          <li><span><span className="k">what</span> <T>{e.text}</T></span></li>
          <li><span><span className="k">{tx ? "tx" : "capture"}</span> <code>{e.ref}</code></span></li>
          <li><span><span className="k">cited in</span> {e.cited_in.join(" · ") || "no module yet"}</span></li>
        </ol>
      </div>
      <ExplorerLinks e={e} caseId={caseId} />
      {/* The citation, folded to one dim line and a command: what you paste into your notes or your piece. */}
      <div className="cite-line">
        <p className="cite" id="cite-text" ref={citeRef}>{citation}</p>
        <CopyButton target={citeRef} className="cmd" id="cite-copy"><kbd className="key">c</kbd> copy citation</CopyButton>
      </div>
    </>
  );
}
