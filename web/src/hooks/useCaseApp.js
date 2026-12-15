/* The case shell's state. Talks only to `api` (the mock or the real API, contract.js): which case is
   open, module status from the status stream, loading the current module with whatever extra
   endpoints its view needs, the wallet, and the actions behind notes, snapshots, the shared view,
   watches and alerts. Every call can fail: a failure becomes a message, never a blank page.
   The URL is the thread's address: ?case=…#node names what is on screen, once the stage is. */
import { useCallback, useEffect, useRef, useState } from "react";
import { api, A, LIVE, MODULES, WATCH_RULES } from "../contract.js";
import { readStored, writeStored } from "../lib/env.js";
import { firstReadable } from "../lib/nodes.js";
import { eligibleOf, signInWithWallet } from "../lib/wallet.js";
import { tokenIdentity } from "../lib/token-identity.js";
import { track as count } from "../lib/track.js";

const DEMO_CASE = api.DEMO_CASE;
/** The last real case opened in this browser: the desk offers to go back to it (a convenience, never needed). */
const LAST_CASE_KEY = "tl-case";
const isModule = id => MODULES.some(m => m.id === id);
const isOpen = s => s === "ready" || s === "partial";
const minute = iso => (typeof iso === "string" ? iso.slice(0, 16).replace("T", " ") : "");
const listOf = res => (res && res.ok && Array.isArray(res.data) ? res.data : []);
const TERMINAL = ["ready", "partial", "failed"];
const allDone = modules => Object.keys(modules || {}).length > 0 && Object.values(modules).every(s => TERMINAL.includes(s));
const moduleName = id => MODULES.find(m => m.id === id)?.name ?? id;
const seconds = ms => `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)} s`;
const shortMint = m => (m && m.length > 12 ? `${m.slice(0, 4)}…${m.slice(-4)}` : m || "");
/** What a line of the queue says (C21). */
const queueText = q => `Waiting for a free slot · #${q.position ?? "?"} in line (5 cases are analyzed at a time)`;

const buildFromUrl = () => new URLSearchParams(location.search).get("build_id");
const displayedIdentity = (data, mint) => {
  const identity = tokenIdentity(data, mint);
  return { name: identity.webLabel, symbol: identity.webSymbol };
};
/** The case named in the URL (?case=…), or none: the bare address is the home and opens no case. */
const caseFromUrl = () => {
  try {
    return new URLSearchParams(location.search).get("case") || null;
  } catch {
    return null;
  }
};

/** ?view=findings: a shared link that opens on the case's findings (C27). */
const viewFromUrl = () => {
  try {
    return new URLSearchParams(location.search).get("view") || "";
  } catch {
    return "";
  }
};

/** Keeps ?case=… in the URL, so a reload or a shared link opens the same case. */
function rememberCase(id) {
  if (!id) return;
  try {
    const url = new URL(location.href);
    if (url.searchParams.get("case") === id) return;
    url.searchParams.set("case", id);
    url.searchParams.delete("build_id");
    url.searchParams.delete("group");
    history.replaceState(history.state, "", url);
  } catch { /* history unavailable: the case stays open for this visit */ }
}

/**
 * Writes the open node into the hash: pushState for a decision (Back returns to it), replaceState for
 * a walk (j/k, arrows), nothing when the hash already says it.
 */
function writeHash(id, mode) {
  if (mode !== "push" && mode !== "replace") return;
  try {
    if (location.hash === `#${id}`) return;
    const url = new URL(location.href);
    url.hash = id;
    history[mode === "push" ? "pushState" : "replaceState"](history.state, "", url);
  } catch { /* history unavailable: the node still opens */ }
}

/* Extra state a view needs from its own endpoints. */
async function loadContext(caseId, id, d, linkId, options = {}) {
  if (id === "holders") {
    const known = d.links.some(l => l.id === linkId) ? linkId : d.links[0]?.id;
    if (!known) return { link: null, evidence: {}, linkRoute: null };
    const res = options.buildId ? { ok: true, data: d.links.find(l => l.id === known), meta: { route: `GET /cases/${caseId}/links/${known}` } } : await api.getLink(caseId, known);
    const link = res.ok ? res.data : d.links.find(l => l.id === known);
    /* The evidence behind the link, read through the API: the fixture only knows the demo case. */
    const read = await Promise.all((link?.ev || []).map(ev => api.getEvidence(caseId, ev, options)));
    const evidence = Object.fromEntries(read.filter(r => r.ok).map(r => [r.data.id, r.data]));
    return { link, evidence, linkRoute: res.meta.route };
  }
  if (id === "watchlists") {
    const [w, a] = await Promise.all([api.listWatches(), api.listAlerts()]);
    return { watches: listOf(w), alerts: listOf(a), error: !w.ok ? w.error.message : !a.ok ? a.error.message : "" };
  }
  if (id === "cases") {
    const [n, s] = await Promise.all([api.listNotes(caseId), api.listSnapshots(caseId)]);
    return { notes: listOf(n), snapshots: listOf(s) };
  }
  return {};
}

/** Module fetches wait this long: walking past a node with j/k never reads it. */
const SETTLE_MS = 120;

/**
 * @param {{ inStage?: boolean }} options  whether the stage is on screen: only then does the hash follow the node
 */
export function useCaseApp({ inStage = false } = {}) {
  const [caseId, setCaseId] = useState(caseFromUrl);
  const [caseInfo, setCaseInfo] = useState(null);
  const [caseError, setCaseError] = useState("");
  const [statuses, setStatuses] = useState({});
  const [current, setCurrent] = useState(null);
  const [nonce, setNonce] = useState(0);
  const [view, setView] = useState(null);
  const [linkId, setLinkId] = useState("f-subj");
  const [cases, setCases] = useState({ compare: "", share: null, error: "", draftNote: "" });
  const [watch, setWatch] = useState({ kind: "token", rule: WATCH_RULES.token[0], draftTarget: "", error: "" });
  const [watching, setWatching] = useState(false);
  /* The token's name and ticker, from the overview, whichever node opens first. */
  const [token, setToken] = useState(null);
  /* When the API read the case (meta.read_at of GET /cases/{id}): the case's one date. */
  const [readAt, setReadAt] = useState(null);
  const [buildId, setBuildId] = useState(null);
  const [me, setMe] = useState({ wallet: null, freeUsed: false, admin: false, eligible: null, signing: false, error: "" });
  /* The free week as numbers (GET /queue, real API only): how many free analyses are left, and whether it is open. */
  const [quota, setQuota] = useState(null);
  /* The build log: when the case was asked for, every module that started or finished, the queue. */
  const [build, setBuild] = useState(null);
  const lastModules = useRef({});
  /* Whether the PDF is being prepared; how it went is the answer of exportReport. */
  const [report, setReport] = useState({ busy: false });
  const reportSnapshot = useRef(null);
  /* What reading the case again answered (C30): queued, or skipped and from when it can be asked. */
  const [rebuildNote, setRebuildNote] = useState("");

  const demo = caseId === DEMO_CASE;
  const canSignIn = typeof api.authNonce === "function";
  /* Reading a case again: the real API in live mode only (the mock has no rebuild). */
  const canRebuild = LIVE && typeof api.rebuildCase === "function";
  const watchTarget = demo ? "$GRAIN" : caseInfo?.mint ?? "";

  const currentRef = useRef(null);
  const caseRef = useRef(caseId);
  /* The case whose opening node is already decided. Once the reader is on a node of a case, nothing that
     arrives later (a second read of the case, a status, the end of a build) moves them to another. */
  const placedFor = useRef(null);
  const inStageRef = useRef(inStage);
  useEffect(() => { caseRef.current = caseId; }, [caseId]);

  /**
   * Opens a module (unknown ids fall back to the overview) and reads it again from the API.
   * `history`: "push" for a decision, "replace" for a walk, "none" when the URL already moved (Back).
   */
  const show = useCallback((id, { history: mode = "replace" } = {}) => {
    const next = isModule(id) ? id : "overview";
    currentRef.current = next;
    setCurrent(next);
    setNonce(n => n + 1);
    if (inStageRef.current) writeHash(next, mode);
  }, []);

  /* The stage comes on screen: from now on the URL is the thread's address, ?case=…#node (the gate
     never writes one). */
  useEffect(() => {
    inStageRef.current = inStage;
    if (!inStage) return;
    rememberCase(caseRef.current);
    if (currentRef.current) writeHash(currentRef.current, "replace");
  }, [inStage]);

  /* Back, Forward or an edited hash: the node follows the URL. */
  useEffect(() => {
    const follow = () => {
      const id = location.hash.slice(1);
      if (inStageRef.current && isModule(id) && id !== currentRef.current) show(id, { history: "none" });
    };
    window.addEventListener("hashchange", follow);
    window.addEventListener("popstate", follow);
    return () => {
      window.removeEventListener("hashchange", follow);
      window.removeEventListener("popstate", follow);
    };
  }, [show]);

  /** Reads a module again after an action changed its data, unless the reader has moved on. */
  const refresh = useCallback(id => {
    if (currentRef.current === id) setNonce(n => n + 1);
  }, []);

  /* ---- the build log ------------------------------------------------------------------------------ */
  /** Starts a log for the case: asked for now, or opened while it was still building. */
  const startBuild = useCallback((id, mint, data, how) => {
    if (how === "asked") {
      setBuildId(null);
      shownBefore.current.clear();
      api.getCase(id).then(res => { if (res.ok && caseRef.current === id) setBuildId(res.meta?.build_id ?? null); });
    }
    const at = Date.now();
    const entries = [{ at, text: how === "asked" ? `Analysis requested for ${shortMint(mint)}` : "Opened while it is still building" }];
    if (allDone(data.modules)) entries.push({ at, text: "Already analyzed: opened from the archive" });
    else if (data.queue?.state === "waiting") entries.push({ at, text: queueText(data.queue) });
    else entries.push({ at, text: `Started: ${MODULES.length} modules read their sources at the same time` });
    lastModules.current = { ...data.modules };
    setBuild({ caseId: id, startedAt: at, lastChangeAt: at, entries, queue: data.queue ?? null, starts: {}, doneAt: allDone(data.modules) ? at : null });
  }, []);

  /** Logs what changed since the last status: modules that started or finished, the queue, the end. */
  const track = useCallback((id, modules, queue) => {
    const before = lastModules.current;
    lastModules.current = { ...modules };
    setBuild(b => {
      if (!b || b.caseId !== id || b.doneAt) return b;
      const at = Date.now();
      const entries = [...b.entries];
      const starts = { ...b.starts };
      const was = b.queue;
      /* A module at work means the turn came, even before the next poll says so. */
      const moving = Object.values(modules).some(s => s !== "queued");
      let next = queue === undefined ? was : queue;
      if (moving && next?.state === "waiting") next = { ...next, state: "building", position: null };
      if (next && next.state === "waiting" && was?.state === "waiting" && was.position !== next.position) entries.push({ at, text: `Now #${next.position ?? "?"} in line` });
      if (next && next.state === "building" && was?.state === "waiting") entries.push({ at, text: "Your turn: the analysis started" });
      for (const [m, s] of Object.entries(modules)) {
        if (s === before[m]) continue;
        if (s === "building") {
          starts[m] = at;
          entries.push({ at, text: `${moduleName(m)} started` });
        } else if (TERMINAL.includes(s)) {
          const took = seconds(at - (starts[m] ?? b.startedAt));
          entries.push({ at, text: s === "ready" ? `${moduleName(m)} ready (${took})` : s === "partial" ? `${moduleName(m)} ready, with gaps (${took})` : `${moduleName(m)} could not be read (${took})` });
        }
      }
      const changed = entries.length !== b.entries.length;
      const done = allDone(modules);
      if (done) {
        entries.push({ at, text: `Case built in ${seconds(at - b.startedAt)}` });
        count("case_built", { ms: at - b.startedAt });
      }
      return { ...b, entries, starts, queue: next ?? null, lastChangeAt: changed || done ? at : b.lastChangeAt, doneAt: done ? at : null };
    });
  }, []);

  /* While a build runs, ask for the case every 3 s: the queue's place in line, and statuses if the stream is late. */
  const buildCase = build && !build.doneAt ? build.caseId : null;
  useEffect(() => {
    if (!buildCase) return undefined;
    const timer = setInterval(async () => {
      const res = await api.getCase(buildCase);
      if (!res.ok || caseRef.current !== buildCase) return;
      setStatuses(res.data.modules);
      setBuildId(res.meta?.build_id ?? null);
      track(buildCase, res.data.modules, res.data.queue ?? null);
    }, 3000);
    return () => clearInterval(timer);
  }, [buildCase, track]);

  /* ---- module status: only the open case's ------------------------------------------------------ */
  useEffect(() => api.onStatus(e => {
    if (e.case_id && e.case_id !== caseRef.current) return;
    setStatuses(e.modules);
    track(caseRef.current, e.modules);
  }), [track]);

  /* A build that ends: the case's date is the one the API gives it, read again now, never this browser's clock. */
  const builtAt = build?.doneAt ?? null;
  useEffect(() => {
    if (!builtAt) return;
    const id = caseRef.current;
    api.getCase(id).then(res => {
      if (res.ok && caseRef.current === id) { setReadAt(res.meta.read_at ?? null); setBuildId(res.meta.build_id ?? null); }
    });
  }, [builtAt]);

  /* The token's name and ticker for the case bar, as soon as the overview can be read, whichever node is
     open: when the case opens, when a new case is asked for, or halfway through its build. */
  const overviewOpen = isOpen(statuses.overview);
  useEffect(() => {
    if (token || !overviewOpen || caseError) return undefined;
    let stale = false;
    api.getModule(caseId, "overview", { buildId }).then(o => {
      if (!stale && o.ok && caseRef.current === caseId) setToken(displayedIdentity(o.data, caseInfo?.mint));
    });
    return () => { stale = true; };
  }, [caseId, caseError, token, overviewOpen, buildId, caseInfo?.mint]);

  useEffect(() => { setView(null); }, [buildId]);

  /* ---- loading the current module -------------------------------------------------------------- */
  const status = current ? statuses[current] || "ready" : null;
  const holdersLink = current === "holders" ? linkId : null;

  /* What each node showed last, per case, status and link: going back to a node already read paints it
     in the same frame, then reads it again quietly (same key, so the view keeps its DOM and focus). */
  const shownBefore = useRef(new Map());
  useEffect(() => {
    if (!current || caseError) return undefined;
    let stale = false;                                    // a newer pick wins the race
    const mod = MODULES.find(m => m.id === current);
    if (!isOpen(status)) {
      setView({ id: current, mod, building: status });
      return undefined;
    }
    const key = `${caseId}:${buildId ?? ""}:${current}:${status}:${holdersLink ?? ""}`;
    const before = shownBefore.current.get(key);
    if (before) setView(before);
    /* A node the reader only walks past is never read: the fetch waits for the reader to stop. */
    const settle = setTimeout(async () => {
      const res = await api.getModule(caseId, current, { buildId });
      if (stale) return;
      if (!res.ok) {
        const building = res.error.code === "module_building" ? "building" : "failed";
        setView({ id: current, mod, building, message: building === "failed" ? res.error.message : "" });
        return;
      }
      const ctx = await loadContext(caseId, current, res.data, holdersLink, { buildId });
      if (stale) return;
      if (current === "overview") setToken(displayedIdentity(res.data, res.data.token?.find(row => row.k === "Mint")?.v));
      const next = { id: current, mod, status, data: res.data, meta: res.meta, ctx };
      shownBefore.current.set(key, next);
      setView(next);
    }, SETTLE_MS);
    return () => { stale = true; clearTimeout(settle); };
  }, [caseId, caseError, current, status, nonce, holdersLink, buildId]);

  /* The other nodes, read ahead once the open one has painted: moving through the index then paints the
     next node in the same frame, with no blank step between two nodes. One at a time, in index order,
     only what can be read and is not cached yet; a newer case or status list starts over. */
  const warmKey = MODULES.map(m => `${m.id}:${statuses[m.id] || ""}`).join(",");
  useEffect(() => {
    if (!caseId || caseError || !view || view.building) return undefined;
    let stop = false;
    const timer = setTimeout(async () => {
      for (const m of MODULES) {
        if (stop) return;
        const st = statuses[m.id];
        if (!isOpen(st) || m.id === current) continue;
        const link = m.id === "holders" ? linkId : null;
        const key = `${caseId}:${buildId ?? ""}:${m.id}:${st}:${link ?? ""}`;
        if (shownBefore.current.has(key)) continue;
        const res = await api.getModule(caseId, m.id, { buildId }).catch(() => null);
        if (stop || !res?.ok) continue;
        const ctx = await loadContext(caseId, m.id, res.data, link, { buildId }).catch(() => ({}));
        if (stop) return;
        shownBefore.current.set(key, { id: m.id, mod: m, status: st, data: res.data, meta: res.meta, ctx });
      }
    }, 300);
    return () => { stop = true; clearTimeout(timer); };
    /* `statuses` is a new object on every event: warmKey says when a status changed. */
  }, [caseId, caseError, Boolean(view && !view.building), warmKey, linkId, buildId]);

  /* ---- watch button in the app bar -------------------------------------------------------------- */
  const syncWatch = useCallback(async target => {
    const res = await api.listWatches();
    setWatching(listOf(res).some(w => w.kind === "token" && w.target === target));
  }, []);

  /** Watches the case's token, or stops; answers what it did, for the line that reports it. */
  const toggleWatch = useCallback(async () => {
    if (!watchTarget) return { ok: false, watching: false, error: "" };
    const res = await api.listWatches();
    const mine = listOf(res).filter(w => w.kind === "token" && w.target === watchTarget);
    const done = mine.length
      ? await Promise.all(mine.map(w => api.deleteWatch(w.id)))
      : [await api.createWatch({ kind: "token", target: watchTarget, rule: WATCH_RULES.token[0] })];
    if (!mine.length) count("watch_added");
    const failed = done.find(r => !r.ok);
    setWatch(w => ({ ...w, error: failed ? failed.error.message : "" }));
    await syncWatch(watchTarget);
    refresh("watchlists");
    return { ok: !failed, watching: !mine.length, error: failed ? failed.error.message : "" };
  }, [watchTarget, syncWatch, refresh]);

  /* ---- the shared view: what people with the link see ------------------------------------------ */
  const openShare = useCallback(async () => {
    const res = await api.getShare(caseRef.current);
    setCases(c => (res.ok ? { ...c, share: { ...res.data, readAt: res.meta.read_at }, error: "" } : { ...c, error: res.error.message }));
    if (res.ok) count("share_opened");
  }, []);

  /* ---- open a case: its status, its mint, the node from #hash or the first one it can show ------- */
  const openCase = useCallback(async (id, { firstOpen = false } = {}) => {
    const requestedBuild = firstOpen && LIVE ? buildFromUrl() : null;
    const res = await api.getCase(id, { buildId: requestedBuild });
    if (caseRef.current !== id) return res;
    if (!res.ok) {
      setCaseError(res.error.message);
      setStatuses({});
      setView(null);
      setReadAt(null);
      return res;
    }
    setCaseError("");
    if (firstOpen) count("case_opened", { demo: id === DEMO_CASE });
    if (id !== DEMO_CASE) writeStored(LAST_CASE_KEY, id);
    setCaseInfo({ id: res.data.id, mint: res.data.mint });
    setStatuses(res.data.modules);
    setReadAt(res.meta?.read_at ?? null);
    setBuildId(res.meta?.build_id ?? null);
    if (!allDone(res.data.modules)) startBuild(id, res.data.mint, res.data, "opened");
    syncWatch(id === DEMO_CASE ? "$GRAIN" : res.data.mint);
    if (firstOpen && viewFromUrl() === "findings") {
      /* A shared link (?case=…&view=findings, C27): the findings people with the link see. */
      show("cases");
      openShare();
    } else {
      /* The node the URL names, else the first one the case can already show. Never one stored from an earlier
         visit, and never a second time: once the reader is placed on this case, an async answer does not move them. */
      if (placedFor.current !== id || !currentRef.current) {
        const fromHash = firstOpen ? location.hash.slice(1) : "";
        placedFor.current = id;
        show(isModule(fromHash) ? fromHash : firstReadable(res.data.modules));
      }
    }
    return res;
  }, [show, syncWatch, startBuild, openShare]);

  /* Only a case the URL names: the bare address asks the API for no case. */
  useEffect(() => {
    if (caseRef.current) openCase(caseRef.current, { firstOpen: true });
  }, [openCase]);

  /* ---- the wallet (real API only) --------------------------------------------------------------- */
  /** Who is signed in and what the wallet may do, as the API says it now (after a sign-in or an analysis). */
  const readMe = useCallback(async () => {
    if (!canSignIn) return;
    const [res, q] = await Promise.all([api.getMe(), typeof api.getQueue === "function" ? api.getQueue() : null]);
    if (res.ok) setMe(m => ({ ...m, wallet: res.data.wallet, freeUsed: res.data.free_analysis_used, admin: res.data.admin === true, eligible: eligibleOf(res.data) }));
    if (q && q.ok) setQuota({ left: q.data.free_left, total: q.data.free_total, open: q.data.open });
  }, [canSignIn]);

  useEffect(() => { readMe(); }, [readMe]);

  const signIn = useCallback(async () => {
    setMe(m => ({ ...m, signing: true, error: "" }));
    const res = await signInWithWallet(api);
    setMe(m => (res.ok ? { wallet: res.wallet, freeUsed: res.freeUsed, admin: res.admin, eligible: res.eligible, signing: false, error: "" } : { ...m, signing: false, error: res.message }));
    count(res.ok ? "wallet_signed" : "wallet_failed");
    return res;
  }, []);

  const signOut = useCallback(async () => {
    await api.logout();
    setMe({ wallet: null, freeUsed: false, admin: false, eligible: null, signing: false, error: "" });
  }, []);

  /* ---- read the open case again (a module failed, C30) ------------------------------------------- */
  const rebuild = useCallback(async () => {
    const mint = caseInfo?.mint;
    if (!canRebuild || !mint) return;
    setRebuildNote("");
    count("rebuild_requested");
    let res = await api.rebuildCase(mint);
    /* Reading a case again needs a signed-in wallet: sign in, then ask again. */
    if (!res.ok && res.error.code === "unauthenticated" && canSignIn) {
      const signed = await signIn();
      if (!signed.ok) {
        setRebuildNote(signed.message);
        return;
      }
      res = await api.rebuildCase(mint);
    }
    if (!res.ok) {
      setRebuildNote(res.error.message);
      return;
    }
    const outcome = res.data.refresh;
    if (outcome && outcome.state === "skipped") {
      setRebuildNote(outcome.next_at
        ? `This case was read a few minutes ago. It can be read again from ${minute(outcome.next_at)} UTC.`
        : "This case is being read right now: modules open as they finish.");
      return;
    }
    setStatuses(res.data.modules);
    startBuild(caseRef.current, mint, res.data, "asked");
  }, [caseInfo, canRebuild, canSignIn, signIn, startBuild]);

  useEffect(() => { setRebuildNote(""); }, [caseId]);

  /* ---- new case from the hero form -------------------------------------------------------------- */
  const investigate = useCallback(async mint => {
    const res = await api.createCase(mint, { evaluate: true });
    if (!res.ok) return res;
    const id = res.data.case_id;
    setStatuses(res.data.modules);
    setCaseError("");
    startBuild(id, res.data.mint, res.data, "asked");
    /* A new analysis may have spent the wallet's free one: the header says so now, not after a reload. */
    readMe();
    if (id !== caseRef.current) {
      caseRef.current = id;
      setCaseId(id);
      setToken(null);
      setReadAt(null);
      setView(null);
      rememberCase(id);
      if (id !== DEMO_CASE) writeStored(LAST_CASE_KEY, id);
      setCaseInfo({ id, mint: res.data.mint });
      syncWatch(id === DEMO_CASE ? "$GRAIN" : res.data.mint);
    }
    /* Asking for a case is the reader's own move: it places them on the new case's first readable node. */
    placedFor.current = id;
    show(firstReadable(res.data.modules));
    return res;
  }, [show, syncWatch, startBuild, readMe]);

  /* ---- the report as a PDF ---------------------------------------------------------------------- */
  const title = token ? `${token.name} ${token.symbol}`.trim() : "";
  /** Builds and downloads the report; answers how it went, for the line that reports it. */
  const exportReport = useCallback(async format => {
    setReport({ busy: true });
    try {
      const id = caseRef.current;
      const { buildReportPdf, loadReportSnapshot, download } = await import("../lib/report.js");
      const key = `${id}:${buildId ?? ""}`;
      let snapshot = reportSnapshot.current?.key === key ? reportSnapshot.current.snapshot : null;
      if (!snapshot) {
        snapshot = await loadReportSnapshot(api, {
          caseId: id, demo: id === DEMO_CASE, buildId, mint: caseInfo?.mint,
          url: typeof location === "object" ? location.origin : undefined,
        });
        if (buildId || id === DEMO_CASE) reportSnapshot.current = { key, snapshot };
      }
      const { bytes, file } = buildReportPdf(snapshot, format);
      download(bytes, file);
      setReport({ busy: false });
      count("pdf_exported");
      return { ok: true, file, error: "" };
    } catch (error) {
      const message = `The report could not be prepared: ${error instanceof Error ? error.message : String(error)}`;
      setReport({ busy: false });
      return { ok: false, file: "", error: message };
    }
  }, [buildId, caseInfo?.mint]);

  /* ---- holders ---------------------------------------------------------------------------------- */
  const selectLink = useCallback(id => setLinkId(id), []);

  /* ---- watchlists ------------------------------------------------------------------------------- */
  const setWatchKind = useCallback(kind => setWatch(w => ({ ...w, kind, rule: WATCH_RULES[kind][0], error: "" })), []);
  const setWatchRule = useCallback(rule => setWatch(w => ({ ...w, rule })), []);
  const setWatchTarget = useCallback(draftTarget => setWatch(w => ({ ...w, draftTarget })), []);

  const addWatch = useCallback(async ({ kind, target, rule }) => {
    const res = await api.createWatch({ kind, target, rule });
    setWatch(w => (res.ok ? { ...w, error: "", draftTarget: "", rule: WATCH_RULES[w.kind][0] } : { ...w, error: res.error.message }));
    syncWatch(watchTarget);
    refresh("watchlists");
  }, [watchTarget, syncWatch, refresh]);

  const removeWatch = useCallback(async id => {
    const res = await api.deleteWatch(id);
    setWatch(w => ({ ...w, error: res.ok ? "" : res.error.message }));
    syncWatch(watchTarget);
    refresh("watchlists");
  }, [watchTarget, syncWatch, refresh]);

  const markAlertsSeen = useCallback(async () => {
    const res = await api.markAlertsSeen();
    if (!res.ok) setWatch(w => ({ ...w, error: res.error.message }));
    refresh("watchlists");
  }, [refresh]);

  /* ---- saved investigations --------------------------------------------------------------------- */
  const setCompare = useCallback(compare => setCases(c => ({ ...c, compare })), []);
  const setDraftNote = useCallback(draftNote => setCases(c => ({ ...c, draftNote })), []);

  const addNote = useCallback(async text => {
    const res = await api.addNote(caseRef.current, text);
    setCases(c => ({ ...c, error: res.ok ? "" : res.error.message, draftNote: res.ok ? "" : c.draftNote }));
    refresh("cases");
  }, [refresh]);

  const takeSnapshot = useCallback(async () => {
    const res = await api.takeSnapshot(caseRef.current);
    setCases(c => (res.ok ? { ...c, compare: res.data.id, error: "" } : { ...c, error: res.error.message }));
    refresh("cases");
    return res;
  }, [refresh]);

  const closeShare = useCallback(() => setCases(c => ({ ...c, share: null })), []);

  /* Read once per render: the case to go back to, when it is not the one open. */
  const stored = readStored(LAST_CASE_KEY);
  const lastCase = stored && stored !== caseId && stored !== DEMO_CASE ? stored : null;

  /* The demo builds case 0142 for any valid address: its mint is the fixture's, whatever was pasted. */
  const mint = demo ? A.mint : caseInfo?.mint ?? "";

  return {
    lastCase,
    caseId, buildId, caseInfo, caseError, demo, live: LIVE, title, token, mint, readAt, statuses, current, view, show, build,
    investigate,
    me, quota, canSignIn, signIn, signOut,
    canRebuild, rebuild, rebuildNote,
    report, exportReport,
    watching, watchTarget, toggleWatch,
    selectLink,
    watch, setWatchKind, setWatchRule, setWatchTarget, addWatch, removeWatch, markAlertsSeen,
    cases, setCompare, setDraftNote, addNote, takeSnapshot, openShare, closeShare
  };
}
