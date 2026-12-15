/* The stage: an open case file on a fixed desk. It fills the viewport and never scrolls as a page; five
   zones each do one job under a head that says it: the case bar (identity), the index (where you are),
   the module (question, then answer: the only zone that scrolls), the evidence (the proof, on demand)
   and the MOTD (what is happening). Read in that order. The frame never moves on its own: a build
   changes glyphs and one line of text. Cut marks at the grid's corners; the solid bracket is the evidence's. */
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { VIEWS, BuildingView, ModuleGaps, Skeleton, gapsOf } from "../views/index.js";
import { NODES, inIndexTerms, nodeLabel, nodeOf } from "../lib/nodes.js";
import { readStored, writeStored } from "../lib/env.js";
import { track } from "../lib/track.js";
import { useStageKeys } from "../hooks/useStageKeys.js";
import { ErrorBoundary } from "./ErrorBoundary.jsx";
import { LINE, useEvidence } from "./Evidence.jsx";
import { CaseBar } from "./CaseBar.jsx";
import { CaseIndex } from "./CaseIndex.jsx";
import { WalletControl } from "./Wallet.jsx";
import { Motd } from "./Motd.jsx";
import { Logotype } from "./Logotype.jsx";
import { SNIFF_SECONDS, startSniff } from "../lib/sniff.js";
import { SniffNose } from "./SniffNose.jsx";
import { Thread } from "./Thread.jsx";
import { Crop } from "./ui.jsx";
import { BANNER } from "../lib/banners.js";

/* "off" when the reader turned single-key shortcuts off (WCAG 2.1.4); a convenience, never needed. */
const KEYS_KEY = "tl-keys";
/* A node counts as opened once the reader stops on it, not when j walks past it. */
const OPENED_MS = 400;
/* The evidence column's width and whether it is folded: the reader's, kept across cases. */
const ROOM_KEY = "tl-room";
const ROOM_MIN = 280;
const ROOM_DEFAULT = 420;
const ROOM_FOLDED = 36;
const readRoom = () => {
  try { const v = JSON.parse(readStored(ROOM_KEY) || "null"); if (v && Number.isFinite(v.w)) return { w: v.w, folded: Boolean(v.folded) }; } catch { /* bad value */ }
  return { w: ROOM_DEFAULT, folded: false };
};
const minute = iso => (typeof iso === "string" ? iso.slice(0, 16).replace("T", " ") : "");
const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");

/**
 * Under the module's head: its sources, its read date only where it differs from the case's, and its
 * state when it is not simply read. A partial read says how much is missing and points down to it.
 */
function ModuleMeta({ app, node, view }) {
  const parts = [];
  if (view?.meta) {
    /* The summary's source names modules by the contract's numbers: said in the index's, or the thread lies. */
    /* CoinGecko's data is attributed with its own words and a link, next to the module that shows it (its terms 4.3; ADR 0037). */
    const listed = (view.meta.sources || []).filter(id => id !== "coingecko");
    if (listed.length) parts.push(["sources", <><span className="meta-word">Sources </span>{listed.map(inIndexTerms).join(", ")}</>]);
    if (view.meta.sources?.includes("coingecko")) {
      parts.push(["coingecko", <><a className="meta-link" href="https://www.coingecko.com/?utm_source=sniffer&utm_medium=referral" target="_blank" rel="noopener noreferrer">Powered by CoinGecko</a> · Data by Coingecko API</>]);
    }
    if (view.meta.read_at && minute(view.meta.read_at) !== minute(app.readAt)) parts.push(["read", `Read ${minute(view.meta.read_at)} UTC`]);
  }
  const state = view && !view.building ? view.status : app.statuses[node.id];
  let tail = null;
  if (state === "partial" && view && !view.building) {
    const g = gapsOf(view);
    const where = g.notRead ? `${g.notRead} not read` : g.elsewhere ? "listed in the summary" : "";
    tail = (
      <span>
        {/* The index's glyph already says "partial": the meta line says how much, and where it is. */}
        {parts.length > 0 ? " · " : null}
        {g.block
          ? <button className="meta-link" type="button" onClick={() => document.getElementById("module-gaps")?.focus()}>{`${where} ↓`}</button>
          : where || "partial"}
      </span>
    );
  } else if (state === "building" || state === "queued" || state === "failed") {
    tail = <span>{parts.length ? " · " : null}{state}</span>;
  }
  return (
    <p className="module-meta" id="module-meta">
      {parts.map(([key, p], i) => <Fragment key={key}>{i ? " · " : null}<span>{p}</span></Fragment>)}
      {tail}
    </p>
  );
}

/** How many findings the answer files, in all its blocks. */
const findingsIn = summary => (summary?.blocks || []).reduce((n, b) => n + (b.items?.length || 0), 0);

/**
 * The answer's banner inside a reticle (kry.pt's sight): corners, a field of dots, and at the bottom what
 * is true of the answer and nowhere else on screen: where it comes from (the module's meta line, so the
 * sources are said once) and how many findings it files. The banner and the count are art.
 */
function Reticle({ view, bannerRef, children }) {
  const findings = view && !view.building && view.data ? findingsIn(view.data) : 0;
  return (
    <div className="reticle">
      <span className="rc tl" aria-hidden="true" /><span className="rc tr" aria-hidden="true" />
      <span className="rc bl" aria-hidden="true" /><span className="rc br" aria-hidden="true" />
      <pre className="banner" aria-hidden="true" ref={bannerRef}>{BANNER.summary}</pre>
      {children}
      {findings ? <span className="rt t-br" aria-hidden="true"><b>{findings}</b> {findings === 1 ? "finding" : "findings"}</span> : null}
    </div>
  );
}

/**
 * The room, right of the reading column, only while a thread is pulled: the evidence reads there, beside
 * the line it proves. With none pulled the reading column takes the whole width.
 */
function Room({ slot, folded, onFold }) {
  return (
    <section className="room" aria-label="Evidence" data-folded={folded ? "" : undefined}>
      <button className="room-fold" type="button" onClick={onFold} aria-expanded={!folded}
        aria-label={folded ? "Expand the evidence column" : "Fold the evidence column"} title={folded ? "expand" : "fold"}>
        {folded ? "◂" : "▸"}
      </button>
      <h2 className="mud room-head">evidence</h2>
      <div className="evidence" ref={slot} />
    </section>
  );
}

/** The seam between the reading column and the room: drag it (or use the arrow keys) to size the room. */
function RoomGrip({ stageRef, width, onSize }) {
  const limit = () => Math.max(ROOM_MIN, Math.min(900, (stageRef.current?.clientWidth || 1200) - 210 - 320));
  const drag = e => {
    if (e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    document.body.classList.add("resizing");
    const move = ev => {
      const r = stageRef.current.getBoundingClientRect();
      onSize(Math.max(ROOM_MIN, Math.min(limit(), r.right - ev.clientX - 30)));
    };
    const stop = () => {
      document.body.classList.remove("resizing");
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", stop);
      el.removeEventListener("pointercancel", stop);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", stop);
    el.addEventListener("pointercancel", stop);
  };
  const key = e => {
    const d = e.key === "ArrowLeft" ? 24 : e.key === "ArrowRight" ? -24 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    onSize(Math.max(ROOM_MIN, Math.min(limit(), width + d)));
  };
  return (
    <div className="room-grip" role="separator" aria-orientation="vertical" aria-label="Resize the evidence column"
      aria-valuemin={ROOM_MIN} aria-valuenow={Math.round(width)} tabIndex={0} onPointerDown={drag} onKeyDown={key}
      onDoubleClick={() => onSize(ROOM_DEFAULT)} />
  );
}

/** A case that could not be opened (an unknown id in the URL, the API down): what happened, and a way out. */
function CaseError({ app }) {
  return (
    <div role="alert">
      <p className="mod-sub">{app.caseError}</p>
      <p className="mod-sub">Press / to paste a contract, or open the example case.</p>
      {/* ?case=0142, not "./": the landing's first screen is the gate. */}
      <a className="btn ghost small" href="?case=0142">Open the example case</a>
    </div>
  );
}

/* Keyed by module and status: a new module or status is a new view; a refresh after an action keeps the
   DOM, focus included. Until the node's own payload arrives, a skeleton (never the last node's content). */
function ModuleView({ app, view, onPick }) {
  if (app.caseError) return <CaseError app={app} />;
  if (!view) return <Skeleton />;
  if (view.building) {
    return <BuildingView key={`${view.id}:${view.building}`} status={view.building} message={view.message}
      onRebuild={app.canRebuild && !app.demo ? app.rebuild : null} note={app.rebuildNote} />;
  }
  const View = VIEWS[view.id];
  return (
    <Fragment key={`${view.id}:${view.status}`}>
      <View d={view.data} ctx={view.ctx} app={app} />
      <ModuleGaps view={view} onPick={onPick} />
    </Fragment>
  );
}

/**
 * @param {{ app: ReturnType<import("../hooks/useCaseApp.js").useCaseApp>,
 *           onPick: (moduleId: string, history: "push" | "replace") => void,
 *           onInvestigate: (mint: string) => Promise<{ ok: boolean, error: object | null }> }} props
 */
export function CaseApp({ app, onPick, onInvestigate, onHome }) {
  /* Over the name, the logo sniffs itself for 3 s: its stripes go to the thread's cyan and flare with each
     sniff, a small nose beside it sniffs it, and a sniffing sound plays (lib/sniff.js; no sound from the keyboard's focus, only the light). */
  const homeLink = useRef(null);
  const stopSound = useRef(null);
  const sniffTimer = useRef(0);
  const [sniffing, setSniffing] = useState(false);
  const sniffOff = useCallback(() => {
    clearTimeout(sniffTimer.current);
    homeLink.current?.classList.remove("sniffing");
    setSniffing(false);
    stopSound.current?.();
    stopSound.current = null;
  }, []);
  const sniffOn = useCallback((quiet = false) => {
    sniffOff();
    const el = homeLink.current;
    if (!el) return;
    void el.getBoundingClientRect();   /* restart the animation */
    el.classList.add("sniffing");
    setSniffing(true);
    if (!quiet) stopSound.current = startSniff();
    sniffTimer.current = setTimeout(sniffOff, SNIFF_SECONDS * 1000);
  }, [sniffOff]);
  useEffect(() => sniffOff, [sniffOff]);
  const evidence = useEvidence();
  const headRef = useRef(null);
  const scrollRef = useRef(null);
  const viewRef = useRef(null);
  const promptRef = useRef(null);
  /* What had focus before a sheet or the prompt opened: it gets focus back when they close. */
  const opener = useRef(null);
  const [prompt, setPrompt] = useState(false);
  const [sheet, setSheet] = useState(null);
  /* The result of the reader's last action, until the next one. Each line is numbered: an answer that
     arrives late (a watch, an export) only lands if nothing was said after its own first line. */
  const [notice, setNoticeNow] = useState("");
  const said = useRef(0);
  const setNotice = useCallback(text => { said.current += 1; setNoticeNow(text); return said.current; }, []);
  const sayLater = (at, text) => { if (said.current === at) setNotice(text); };
  const [keysOn, setKeysOn] = useState(() => readStored(KEYS_KEY) !== "off");
  /* Bumped when the prompt or a sheet opens: the phone's unfolded index gives way to them. */
  const [fold, setFold] = useState(0);
  /* A watch on its way: a second press waits for the first answer instead of racing it. */
  const watchBusy = useRef(false);

  const node = nodeOf(app.current);
  const at = NODES.findIndex(n => n.id === app.current);
  const view = app.view && app.view.id === app.current ? app.view : null;
  const reading = Boolean(app.build && !app.build.doneAt);
  const watchLabel = app.token?.symbol || (app.demo ? "$GRAIN" : short(app.watchTarget));
  /* Narrow, the evidence is a dialog over the stage: while it is open, the stage's keys stay out of it. */
  const evidenceModal = Boolean(evidence.shownId && !evidence.docked);

  /* A new node starts at its top, and the last action's line gives way. Evidence open on the node left
     behind proves a line that is no longer on screen: it closes. */
  const { close: closeEvidence } = evidence;
  const shownRef = useRef(evidence.shownId);
  shownRef.current = evidence.shownId;
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setNotice("");
    if (shownRef.current) closeEvidence();
  }, [app.current, closeEvidence]);

  /* Back, Forward or an edited hash moved the node: focus goes to its head. */
  useEffect(() => {
    const toHead = () => headRef.current?.focus({ preventScroll: true });
    window.addEventListener("hashchange", toHead);
    return () => window.removeEventListener("hashchange", toHead);
  }, []);

  /* module_opened: where the reader stops, not every node walked past, nor the node a case opens on
     (case_opened counts that). */
  const first = useRef(true);
  useEffect(() => {
    if (!app.current) return undefined;
    if (first.current) { first.current = false; return undefined; }
    const id = app.current;
    const timer = setTimeout(() => track("module_opened", { module: id }), OPENED_MS);
    return () => clearTimeout(timer);
  }, [app.current]);

  /** Opens a node by the reader's hand. Focus goes to the module's head, unless the reader walks the index. */
  const go = useCallback((id, how, { stay = false } = {}) => {
    onPick(id, how);
    if (!stay) headRef.current?.focus({ preventScroll: true });
  }, [onPick]);

  /** j / k: the next or previous node, without wrapping; inside the index, focus moves along. */
  const walk = d => {
    if (noCase()) return;
    const n = NODES[at + d];
    if (!n) return;
    const inIndex = Boolean(document.activeElement?.closest?.("#case-index"));
    go(n.id, "replace", { stay: inIndex });
    if (inIndex) document.getElementById(`node-${n.id}`)?.focus();
  };

  /* A key that cannot act says so on the MOTD's line: silence reads as a broken key. */
  const noCase = () => {
    if (!app.caseError) return false;
    setNotice("NO CASE OPEN · / PASTES A CONTRACT");
    return true;
  };

  const openSheet = name => {
    if (sheet === name) { closeSheet(); return; }
    if (!sheet) opener.current = document.activeElement;
    setFold(f => f + 1);
    setSheet(name);
  };
  const closeSheet = () => {
    setSheet(null);
    if (opener.current?.isConnected) opener.current.focus();
  };
  const openPrompt = () => {
    opener.current = document.activeElement;
    setSheet(null);
    setFold(f => f + 1);
    setPrompt(true);
  };
  const closePrompt = () => {
    setPrompt(false);
    /* The open prompt replaced its line at rest: focus goes back to that command once it is there again. */
    requestAnimationFrame(() => (opener.current?.isConnected ? opener.current : promptRef.current)?.focus());
  };

  /* ---- the case's actions: each one reports in the MOTD ---------------------------------------- */
  const copyMint = async () => {
    if (!app.mint) return;
    try {
      await navigator.clipboard.writeText(app.mint);
      setNotice(`COPIED · ${short(app.mint)}`);
    } catch {
      /* The clipboard is blocked: the whole mint goes on the line, where it can be selected. */
      setNotice(`COPY BLOCKED · ${app.mint}`);
    }
  };
  const watch = async () => {
    if (!app.watchTarget || watchBusy.current) return;
    watchBusy.current = true;
    const at = said.current;
    try {
      const res = await app.toggleWatch();
      sayLater(at, res.ok ? `${res.watching ? "WATCHING" : "NOT WATCHING"} ${watchLabel}` : `WATCH FAILED · ${res.error}`);
    } finally {
      watchBusy.current = false;
    }
  };
  const exportPdf = async format => {
    if (app.report.busy || app.caseError) return;
    const at = setNotice("PREPARING PDF…");
    const res = await app.exportReport(format);
    sayLater(at, res.ok ? `PDF SAVED · ${res.file}` : `EXPORT FAILED · ${res.error}`);
  };

  /**
   * e: the evidence of the line in focus, or the module's first; focus goes to the evidence. From inside
   * the open evidence, e goes back to the line it proves (claim ↔ proof), leaving the evidence open.
   */
  const openEvidence = () => {
    const root = viewRef.current;
    if (!root) return;
    const active = document.activeElement;
    if (evidence.shownId && active?.closest?.("#drawer")) {
      root.querySelector(`[data-ev-origin] button.ev[data-ev="${evidence.shownId}"]`)?.focus();
      return;
    }
    const inside = active && root.contains(active);
    const ev = (inside && active.matches("button.ev") ? active : null)
      || (inside ? active.closest(LINE)?.querySelector("button.ev") : null)
      || root.querySelector("button.ev");
    if (ev) evidence.open(ev.dataset.ev, ev);
    else setNotice(node ? `NO EVIDENCE IN ${nodeLabel(node).toUpperCase()}` : "NO EVIDENCE HERE");
  };

  /* [ and ] walk the module's evidence; with none open, ] opens the first and [ the last. */
  const stepEvidence = d => {
    if (evidence.shownId) { evidence.step(d, viewRef.current); return; }
    const ids = viewRef.current ? [...viewRef.current.querySelectorAll("button.ev")] : [];
    const ev = d > 0 ? ids[0] : ids[ids.length - 1];
    if (ev) evidence.open(ev.dataset.ev, ev);
    else setNotice(node ? `NO EVIDENCE IN ${nodeLabel(node).toUpperCase()}` : "NO EVIDENCE HERE");
  };

  const setKeys = on => {
    setKeysOn(on);
    writeStored(KEYS_KEY, on ? "on" : "off");
  };

  const jump = id => { if (!noCase()) go(id, "push"); };
  const numbered = Object.fromEntries(NODES.filter(n => n.num).map(n => [String(Number(n.num)), () => jump(n.id)]));
  const stageKeys = {
    j: () => walk(1),
    k: () => walk(-1),
    g: () => jump(NODES[0].id),
    G: () => jump(NODES[NODES.length - 1].id),
    ...numbered,
    e: openEvidence,
    "[": () => stepEvidence(-1),
    "]": () => stepEvidence(1),
    "/": openPrompt,
    "?": () => openSheet("keys"),
    l: () => openSheet("log"),
    y: copyMint,
    w: watch,
    x: () => document.getElementById("export-btn")?.click()
  };
  /* The evidence as a dialog keeps the stage still under it: only stepping through the evidence works,
     and any other key says so instead of doing nothing. */
  const held = () => setNotice("EVIDENCE OPEN · ESC CLOSES IT · [ ] STEP");
  const keys = evidenceModal
    ? { ...Object.fromEntries(Object.keys(stageKeys).map(k => [k, held])), "[": stageKeys["["], "]": stageKeys["]"] }
    : stageKeys;
  useStageKeys(keys, {
    enabled: keysOn,
    /* Escape closes what is on top: a sheet, the prompt, the evidence, then the last action's line. */
    onEscape: () => {
      if (sheet) closeSheet();
      else if (prompt) closePrompt();
      else if (evidence.shownId) evidence.close();
      else if (notice) setNotice("");
      else return false;
      return true;
    }
  });

  const head = app.caseError ? "Case not available" : node ? `${node.num ? `${node.num}. ` : ""}${node.name}` : "Opening the case";
  /* What a screen reader hears when a module opens: its name, not the whole module again. */
  const opened = view && !view.building ? `${view.mod.name} loaded` : view?.building ? `${view.mod.name}: ${view.building}` : "";

  /* The answer's banner is its title while it is on screen: the head says the same name, so it steps
     back until the banner scrolls away, then holds the place at the top. Never hidden from the keyboard
     or a screen reader (opacity, not visibility). */
  const bannerRef = useRef(null);
  const [bannerShown, setBannerShown] = useState(false);
  const withBanner = node?.id === "summary" && !app.caseError;
  useEffect(() => {
    const el = bannerRef.current;
    if (!withBanner || !el || typeof IntersectionObserver !== "function") { setBannerShown(false); return undefined; }
    const seen = new IntersectionObserver(([entry]) => setBannerShown(entry.intersectionRatio > 0.4),
      { root: scrollRef.current, threshold: [0, 0.4, 1] });
    seen.observe(el);
    return () => seen.disconnect();
  }, [withBanner, app.current]);

  const docked = Boolean(evidence.docked && evidence.shownId);
  const stageRef = useRef(null);
  const [room, setRoom] = useState(readRoom);
  const saveRoom = next => { setRoom(next); writeStored(ROOM_KEY, JSON.stringify(next)); };
  /* Evidence asked for while the room is folded opens it: a click on a proof must show the proof. */
  useEffect(() => {
    if (docked && evidence.shownId && room.folded) saveRoom({ ...room, folded: false });
  }, [evidence.shownId]); // eslint-disable-line react-hooks/exhaustive-deps
  const roomFolded = docked && room.folded;
  return (
    <div className="stage tube" id="app" ref={stageRef} data-evidence={docked ? "open" : undefined}
      data-room={roomFolded ? "folded" : undefined}
      style={{ "--room-w": `${roomFolded ? ROOM_FOLDED : room.w}px` }}
      data-case-error={app.caseError ? "" : undefined}>
      <a className="skip" href="#module-title" onClick={e => { e.preventDefault(); headRef.current?.focus(); }}>Skip to module</a>
      <Crop />
      <Thread stageRef={stageRef} />
      <aside className="side" aria-label="Case index">
        {/* The name goes home: the gate, without reloading the page (the music keeps playing). */}
        <div className="brandmark">
          <a className="brand-home" href="/" aria-label="Sniffer: back to the home page" title="home" ref={homeLink}
            onPointerEnter={e => { if (e.pointerType === "mouse") sniffOn(); }} onPointerLeave={sniffOff}
            onFocus={e => { if (e.target.matches(":focus-visible")) sniffOn(true); }} onBlur={sniffOff}
            onClick={e => { sniffOff(); if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); onHome(); }}>
            <Logotype className="logo wm" />
            <SniffNose active={sniffing} />
          </a>
        </div>
        <CaseIndex app={app} onGo={go} fold={fold} />
        <WalletControl app={app} />
      </aside>
      <div className="col">
        <CaseBar app={app} reading={reading} watchLabel={watchLabel} actions={{ copyMint, watch, exportPdf }} />
        <main className="module" id="module" ref={scrollRef} aria-labelledby="module-title" data-node={node?.id}
          data-banner-shown={bannerShown ? "" : undefined}>
          <h2 className="region-head" id="module-title" tabIndex={-1} ref={headRef}>{head}</h2>
          {/* The node's name as a MUD prints a room's: art, read by nobody (the head above says it). */}
          {/* The answer gets the room's name in art, in its reticle, with its meta line as a tag; the other
              nodes only their head, so nothing crowds the top. */}
          {withBanner ? <Reticle view={view} bannerRef={bannerRef}><ModuleMeta app={app} node={node} view={view} /></Reticle> : null}
          {/* No case: an empty meta line all the same, so what follows keeps the head's rhythm. */}
          {withBanner ? null : app.caseError ? <p className="module-meta" aria-hidden="true" /> : node ? <ModuleMeta app={app} node={node} view={view} /> : null}
          {node && !app.caseError ? <p className="module-q">{node.answers}</p> : null}
          <div className="module-view" id="app-main" ref={viewRef} data-route={view?.meta?.route}>
            <ErrorBoundary resetKey={`${app.caseId}:${app.current ?? ""}`}>
              <ModuleView app={app} view={view} onPick={jump} />
            </ErrorBoundary>
          </div>
          <p className="sr-only" id="module-status" aria-live="polite">{opened}</p>
        </main>
      </div>
      {docked && !roomFolded ? <RoomGrip stageRef={stageRef} width={room.w} onSize={w => saveRoom({ ...room, w })} /> : null}
      <Room slot={evidence.setSlot} folded={roomFolded} onFold={() => saveRoom({ ...room, folded: !room.folded })} />
      <Motd app={app} notice={notice} sheet={sheet} onSheet={openSheet} onCloseSheet={closeSheet} keysOn={keysOn} onKeysOn={setKeys}
        prompt={{ open: prompt, ref: promptRef, onOpen: openPrompt, onClose: closePrompt, onInvestigate, onCopyMint: copyMint }} />
    </div>
  );
}
