/* The case shell's state. Talks only to `api` (mock-api.js): module status from the status stream,
   loading the current module with whatever extra endpoints its view needs, and the actions behind
   notes, snapshots, the shared view, watches and alerts. */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, A, MODULES, WATCH_RULES } from "../contract.js";
import { readStored, utcMinute, writeStored } from "../lib/env.js";

const CASE_ID = api.DEMO_CASE;
const STORAGE_KEY = "tl-mod";
const isModule = id => MODULES.some(m => m.id === id);
const isOpen = s => s === "ready" || s === "partial";

/* Extra state a view needs from its own endpoints. */
async function loadContext(id, d, linkId) {
  if (id === "holders") {
    const res = await api.getLink(CASE_ID, linkId);
    return { link: res.ok ? res.data : d.links[0], linkRoute: res.meta.route };
  }
  if (id === "watchlists") {
    const [w, a] = await Promise.all([api.listWatches(), api.listAlerts()]);
    return { watches: w.data, alerts: a.data };
  }
  if (id === "cases") {
    const [n, s] = await Promise.all([api.listNotes(CASE_ID), api.listSnapshots(CASE_ID)]);
    return { notes: n.data, snapshots: s.data };
  }
  return {};
}

/**
 * @param {{ onDeepLink?: () => void }} options  called once the module named in the URL hash has rendered
 */
export function useCaseApp({ onDeepLink } = {}) {
  const [statuses, setStatuses] = useState({});
  const [current, setCurrent] = useState(null);
  const [nonce, setNonce] = useState(0);
  const [view, setView] = useState(null);
  const [linkId, setLinkId] = useState("f-subj");
  const [cases, setCases] = useState({ compare: "", share: null, error: "", draftNote: "" });
  const [watch, setWatch] = useState({ kind: "token", rule: WATCH_RULES.token[0], draftTarget: "", error: "" });
  const [watching, setWatching] = useState(false);
  const [mintLabel, setMintLabel] = useState(A.mint);
  const [statusLine, setStatusLine] = useState("Case read 2026-10-19 14:22 UTC · Solana mainnet · served by the mock API");
  const [spin, setSpin] = useState(0);

  const currentRef = useRef(null);
  const deepLink = useRef({ pending: false, fn: onDeepLink });
  useEffect(() => { deepLink.current.fn = onDeepLink; }, [onDeepLink]);

  /** Opens a module (unknown ids fall back to the overview) and reads it again from the API. */
  const show = useCallback(id => {
    const next = isModule(id) ? id : "overview";
    currentRef.current = next;
    setCurrent(next);
    setNonce(n => n + 1);
  }, []);

  /** Reads a module again after an action changed its data, unless the reader has moved on. */
  const refresh = useCallback(id => {
    if (currentRef.current === id) setNonce(n => n + 1);
  }, []);

  /* ---- module status ---------------------------------------------------------------------------- */
  useEffect(() => api.onStatus(e => {
    setStatuses(e.modules);
    if (Object.values(e.modules).every(isOpen)) setStatusLine(`Case built ${utcMinute()} UTC · Solana mainnet`);
  }), []);

  const building = Object.values(statuses).includes("building");
  useEffect(() => {
    if (!building) return undefined;
    const timer = setInterval(() => setSpin(s => s + 1), 140);
    return () => clearInterval(timer);
  }, [building]);

  /* ---- loading the current module -------------------------------------------------------------- */
  const status = current ? statuses[current] || "ready" : null;
  const holdersLink = current === "holders" ? linkId : null;

  useEffect(() => {
    if (!current) return undefined;
    let stale = false;                                    // a newer pick wins the race
    const mod = MODULES.find(m => m.id === current);
    if (!isOpen(status)) {
      setView({ id: current, mod, building: status });
      return undefined;
    }
    (async () => {
      const res = await api.getModule(CASE_ID, current);
      if (stale) return;
      if (!res.ok) {
        setView({ id: current, mod, building: res.error.code === "module_building" ? "building" : "failed" });
        return;
      }
      const ctx = await loadContext(current, res.data, holdersLink);
      if (stale) return;
      setView({ id: current, mod, status, data: res.data, meta: res.meta, ctx });
    })();
    return () => { stale = true; };
  }, [current, status, nonce, holdersLink]);

  useEffect(() => { if (current) writeStored(STORAGE_KEY, current); }, [current]);

  useEffect(() => {
    if (view && deepLink.current.pending) {
      deepLink.current.pending = false;
      deepLink.current.fn?.();
    }
  }, [view]);

  /* ---- watch button in the app bar -------------------------------------------------------------- */
  const syncWatch = useCallback(async () => {
    const res = await api.listWatches();
    setWatching(res.data.some(w => w.kind === "token" && w.target === "$GRAIN"));
  }, []);

  const toggleWatch = useCallback(async () => {
    const res = await api.listWatches();
    const mine = res.data.filter(w => w.kind === "token" && w.target === "$GRAIN");
    if (mine.length) await Promise.all(mine.map(w => api.deleteWatch(w.id)));
    else await api.createWatch({ kind: "token", target: "$GRAIN", rule: WATCH_RULES.token[0] });
    await syncWatch();
    refresh("watchlists");
  }, [syncWatch, refresh]);

  /* ---- boot: reopen the cached demo case, then the module from #hash or the last one viewed ------- */
  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await api.getCase(CASE_ID);
      if (!alive) return;
      setStatuses(res.data.modules);
      syncWatch();
      const fromHash = location.hash.slice(1);
      const linked = isModule(fromHash);
      deepLink.current.pending = linked;
      show(linked ? fromHash : readStored(STORAGE_KEY) || "overview");
    })();
    return () => { alive = false; };
  }, [show, syncWatch]);

  /* ---- new case from the hero form -------------------------------------------------------------- */
  const investigate = useCallback(async mint => {
    const res = await api.createCase(mint);
    if (res.ok) {
      setMintLabel(res.data.demo ? `${res.data.mint}  ·  demo builds case 0142 for any valid mint` : res.data.mint);
      setStatusLine("Building the case · modules open as they finish");
      show("overview");
    }
    return res;
  }, [show]);

  /* ---- holders ---------------------------------------------------------------------------------- */
  const selectLink = useCallback(id => setLinkId(id), []);

  /* ---- watchlists ------------------------------------------------------------------------------- */
  const setWatchKind = useCallback(kind => setWatch(w => ({ ...w, kind, rule: WATCH_RULES[kind][0], error: "" })), []);
  const setWatchRule = useCallback(rule => setWatch(w => ({ ...w, rule })), []);
  const setWatchTarget = useCallback(draftTarget => setWatch(w => ({ ...w, draftTarget })), []);

  const addWatch = useCallback(async ({ kind, target, rule }) => {
    const res = await api.createWatch({ kind, target, rule });
    setWatch(w => (res.ok ? { ...w, error: "", draftTarget: "", rule: WATCH_RULES[w.kind][0] } : { ...w, error: res.error.message }));
    syncWatch();
    refresh("watchlists");
  }, [syncWatch, refresh]);

  const removeWatch = useCallback(async id => {
    const res = await api.deleteWatch(id);
    setWatch(w => ({ ...w, error: res.ok ? "" : res.error.message }));
    syncWatch();
    refresh("watchlists");
  }, [syncWatch, refresh]);

  const markAlertsSeen = useCallback(async () => {
    await api.markAlertsSeen();
    refresh("watchlists");
  }, [refresh]);

  /* ---- saved investigations --------------------------------------------------------------------- */
  const setCompare = useCallback(compare => setCases(c => ({ ...c, compare })), []);
  const setDraftNote = useCallback(draftNote => setCases(c => ({ ...c, draftNote })), []);

  const addNote = useCallback(async text => {
    const res = await api.addNote(CASE_ID, text);
    setCases(c => ({ ...c, error: res.ok ? "" : res.error.message, draftNote: res.ok ? "" : c.draftNote }));
    refresh("cases");
  }, [refresh]);

  const takeSnapshot = useCallback(async () => {
    const res = await api.takeSnapshot(CASE_ID);
    setCases(c => ({ ...c, compare: res.data.id, error: "" }));
    refresh("cases");
  }, [refresh]);

  const openShare = useCallback(async () => {
    const res = await api.getShare(CASE_ID);
    setCases(c => ({ ...c, share: res.data }));
  }, []);

  const closeShare = useCallback(() => setCases(c => ({ ...c, share: null })), []);

  return {
    caseId: CASE_ID, statuses, spin, current, view, show,
    mintLabel, statusLine, investigate,
    watching, toggleWatch,
    selectLink,
    watch, setWatchKind, setWatchRule, setWatchTarget, addWatch, removeWatch, markAlertsSeen,
    cases, setCompare, setDraftNote, addNote, takeSnapshot, openShare, closeShare
  };
}
