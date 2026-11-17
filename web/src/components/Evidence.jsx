/* Evidence drawer. Any evidence id on the page opens it; it reads the evidence through the API and
   gives back a citation that names the case and the date the case was read. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../contract.js";
import { CopyButton } from "./CopyButton.jsx";

const EvidenceContext = createContext({ open() {} });

/** @returns {{ open: (evidenceId: string, returnFocusTo?: HTMLElement) => Promise<void> }} */
export const useEvidence = () => useContext(EvidenceContext);

export function EvidenceProvider({ caseId, children }) {
  const [shown, setShown] = useState(null);
  const returnTo = useRef(null);

  const open = useCallback(async (evId, from) => {
    const res = await api.getEvidence(caseId, evId);
    if (!res.ok) return;
    returnTo.current = from || null;
    setShown({ e: res.data, meta: res.meta });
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
      {shown && createPortal(<Drawer key={shown.e.id} {...shown} caseId={caseId} onClose={close} />, document.body)}
    </EvidenceContext.Provider>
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
        <span className="label">Citation</span>
        <div className="cite" id="cite-text" ref={citeRef}>{citation}</div>
        <CopyButton target={citeRef} className="btn ghost small" id="cite-copy" style={{ justifySelf: "start" }}>Copy citation</CopyButton>
        {/* The example case shows the route it was read from (it demonstrates the contract); a real case does not. */}
        {caseId === api.DEMO_CASE ? <p className="dim" style={{ fontSize: ".7rem" }}><code>{meta.route}</code></p> : null}
      </aside>
    </>
  );
}
