/* Evidence drawer. Any evidence id on the page opens it; it reads the evidence through the API and
   gives back a citation that names the case and the date the case was read. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../contract.js";
import { CopyButton } from "./CopyButton.jsx";
import { solscanTx } from "../lib/explorer.js";

const EvidenceContext = createContext({ open() {} });

/** @returns {{ open: (evidenceId: string, returnFocusTo?: HTMLElement) => Promise<void> }} */
export const useEvidence = () => useContext(EvidenceContext);

export function EvidenceProvider({ caseId, children }) {
  const [shown, setShown] = useState(null);
  const returnTo = useRef(null);

  /* The drawer opens at once, says it is reading, then shows the evidence or why it could not: a tap on an
     evidence id never looks like nothing happened. */
  const open = useCallback(async (evId, from) => {
    returnTo.current = from || null;
    setShown({ id: evId, state: "loading" });
    const res = await api.getEvidence(caseId, evId);
    setShown(s => (s && s.id === evId ? (res.ok ? { id: evId, state: "ready", e: res.data, meta: res.meta } : { id: evId, state: "error", message: res.error.message }) : s));
  }, [caseId]);

  const close = useCallback(() => {
    setShown(null);
    const el = returnTo.current;
    returnTo.current = null;
    if (el && el.isConnected) el.focus();
  }, []);

  const value = useMemo(() => ({ open }), [open]);

  return (
    <EvidenceContext.Provider value={value}>
      {children}
      {shown && createPortal(
        shown.state === "ready"
          ? <Drawer key={shown.id} e={shown.e} meta={shown.meta} caseId={caseId} onClose={close} />
          : <DrawerNotice key={`${shown.id}:${shown.state}`} id={shown.id} message={shown.state === "error" ? shown.message : ""} onClose={close} />,
        document.body,
      )}
    </EvidenceContext.Provider>
  );
}

const shortSig = s => `${s.slice(0, 4)}…${s.slice(-4)}`;

/**
 * Each transaction of the evidence, one click away on Solscan (C02). Not for the example case: its
 * signatures are fictional and would open nothing.
 */
function ExplorerLinks({ e, caseId }) {
  if (caseId === api.DEMO_CASE || !Array.isArray(e.signatures)) return null;
  const links = e.signatures.map(s => [s, solscanTx(s)]).filter(([, href]) => href !== null);
  if (links.length === 0) return null;
  return (
    <div className="explorer" id="drawer-explorer">
      <span className="label">Verify it yourself</span>
      <ul className="list">
        {links.map(([s, href]) => (
          <li key={s}><a href={href} target="_blank" rel="noopener noreferrer">{`${shortSig(s)} on Solscan ↗`}</a></li>
        ))}
      </ul>
    </div>
  );
}

/** The drawer while it reads the evidence, or when it could not. */
function DrawerNotice({ id, message, onClose }) {
  const closeRef = useRef(null);
  useEffect(() => { closeRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = ev => { if (ev.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className="drawer-back" id="drawer-back" onClick={onClose} />
      <aside className="drawer" id="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" aria-busy={!message}>
        <div className="top">
          <span className="label">Evidence</span>
          <button className="btn ghost small" type="button" id="drawer-close" ref={closeRef} onClick={onClose}>Close</button>
        </div>
        <h4 id="drawer-title">{id}</h4>
        {message
          ? <p className="ca-error" role="alert" id="drawer-error">{`This evidence could not be read: ${message}`}</p>
          : <p className="dim" role="status" id="drawer-loading">Reading the evidence…</p>}
      </aside>
    </>
  );
}

function Drawer({ e, meta, caseId, onClose }) {
  const closeRef = useRef(null);
  const citeRef = useRef(null);

  useEffect(() => { closeRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = ev => { if (ev.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const tx = e.kind === "tx";
  const citation = `${e.id} · ${e.at} UTC · ${e.text} · ${tx ? "tx " : ""}${e.ref} · case ${caseId}, read ${meta.read_at.slice(0, 10)}`;

  return (
    <>
      <div className="drawer-back" id="drawer-back" onClick={onClose} />
      <aside className="drawer" id="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" data-route={meta.route}>
        <div className="top">
          <span className="label">Evidence · {tx ? "transaction" : "social capture"}</span>
          <button className="btn ghost small" type="button" id="drawer-close" ref={closeRef} onClick={onClose}>Close</button>
        </div>
        <h4 id="drawer-title">{e.id}</h4>
        <dl className="kv">
          <dt>When</dt><dd>{e.at} UTC</dd>
          <dt>What</dt><dd>{e.text}</dd>
          <dt>{tx ? "Transaction" : "Capture"}</dt><dd><code>{e.ref}</code></dd>
          <dt>Cited in</dt><dd>{e.cited_in.join(" · ") || "no module yet"}</dd>
        </dl>
        <ExplorerLinks e={e} caseId={caseId} />
        <span className="label">Citation</span>
        <div className="cite" id="cite-text" ref={citeRef}>{citation}</div>
        <CopyButton target={citeRef} className="btn ghost small" id="cite-copy" style={{ justifySelf: "start" }}>Copy citation</CopyButton>
        {/* The example case shows the route it was read from (it demonstrates the contract); a real case does not. */}
        {caseId === api.DEMO_CASE ? <p className="dim" style={{ fontSize: ".7rem" }}><code>{meta.route}</code></p> : null}
      </aside>
    </>
  );
}
