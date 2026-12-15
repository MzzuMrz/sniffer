/* The stage's one prompt, at its foot as a MUD keeps it. At rest it is the shell's line, sniffer:case$
   with the cursor, and the way to use it (/ analyze another token): a click or / opens it in place.
   Open, the contract is typed after the same $, and its sheet opens over the stage, above the line. */
import { useEffect, useRef, useState } from "react";
import { A, LIVE } from "../contract.js";
import { InvestigateError, RecentCases } from "./Landing.jsx";
import { useInvestigate } from "../hooks/useInvestigate.js";
import { track } from "../lib/track.js";
import { Key } from "./ui.jsx";

/** True the first time the prompt line shows in this browser session; storage may be gone, so it guards. */
function firstArrival() {
  try {
    if (sessionStorage.getItem("sniffer.prompt-typed")) return false;
    sessionStorage.setItem("sniffer.prompt-typed", "1");
  } catch { /* no storage: type it every time rather than never */ }
  return true;
}

const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");

/** The shell's prompt: the host and the case, as a terminal names where you are. Drawn, not read. */
export function Ps1({ where, cursor = false }) {
  return (
    <span className="ps1" aria-hidden="true">
      <span className="host"><span className="who">sniffer</span>:</span><span className="where">{where}</span>${cursor ? <i className="cur" /> : null}
    </span>
  );
}

/** What the signed-in wallet may do, or what works without one, as the API says it (C28). */
function allowanceLine(app) {
  if (!LIVE) return "This demo opens the fictional $GRAIN case.";
  const { me, quota } = app;
  const over = quota && (!quota.open || quota.left === 0);
  if (me.wallet) {
    const may = me.admin
      ? "admin, no limits"
      : me.freeUsed
        ? "free analysis used; reopening an analyzed token is still free"
        : me.eligible === false
          ? "this wallet cannot take a free analysis: it needs a transaction from before the free week; reopening an analyzed token is free"
          : over
            ? "the free analyses are taken; reopening an analyzed token is still free"
            : `1 free analysis${quota ? ` (${quota.left} of ${quota.total} left this week)` : ""}`;
    return `Signed in as ${short(me.wallet)} · ${may}. A wallet signs a message, never a transaction.`;
  }
  return "Connect a wallet to use the mint evaluator.";
}

/**
 * The prompt at rest: one command, the whole shell line. It says what it does, so the cursor is not a
 * promise the line cannot keep.
 * @param {{ where: string, promptRef: { current: HTMLButtonElement | null }, onOpen: () => void }} props
 */
export function PromptLine({ where, promptRef, onOpen }) {
  const typed = useRetype();
  return (
    <button className={`cmd prompt-btn${typed ? ` typing${typed === 1 ? " arrive" : ""}` : ""}`} id="prompt-btn" type="button" ref={promptRef} onClick={onOpen}>
      <Ps1 where={where} cursor />
      <span className="prompt-hint" key={typed}>
        <Key>/</Key><span className="word"> analyze another token</span><span className="short" aria-hidden="true">analyze</span>
      </span>
    </button>
  );
}

/* When the shell types the way to the next token again: at the moments a reader has stopped reading. */
const IDLE_MS = 45_000;    /* nothing touched for this long: the eye has drifted */
const AWAY_MS = 15_000;    /* back from another tab after at least this long */
const GAP_MS = 60_000;     /* never twice within a minute */

/**
 * The prompt's cue: the shell types its hint once on the session's first case (1), and again (2, 3, …)
 * when the reader reaches the end of a node, comes back to the tab, or leaves the page untouched. Never
 * while something is being typed or a sheet is open, never twice within a minute, never with reduced motion.
 * @returns {number} 0 for no cue yet; otherwise the cue's count, which restarts the typing.
 */
function useRetype() {
  const [n, setN] = useState(() => (firstArrival() ? 1 : 0));
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    let last = Date.now(), idle = 0, hiddenAt = 0, atEnd = false;
    /* True when the shell typed; false when something open, focused or too recent held it back. */
    const cue = () => {
      const busy = document.activeElement?.matches?.("input, textarea, select") || document.querySelector(".motd-sheet, .prompt-sheet");
      if (busy || Date.now() - last < GAP_MS) return false;
      last = Date.now();
      setN(k => Math.max(k, 1) + 1);
      return true;
    };
    /* One cue per idle stretch: held back, it tries again once the minute has passed. */
    const onIdle = () => { if (!cue()) idle = setTimeout(onIdle, Math.max(1000, GAP_MS - (Date.now() - last))); };
    const rearm = () => { clearTimeout(idle); idle = setTimeout(onIdle, IDLE_MS); };
    const onScroll = e => {
      rearm();
      const el = e.target;
      if (el?.id !== "module") return;
      /* The end of a node that had something to scroll: the reader finished it. */
      const end = el.scrollHeight > el.clientHeight + 80 && el.scrollTop + el.clientHeight >= el.scrollHeight - 24;
      if (end && !atEnd) cue();
      atEnd = end;
    };
    const onVis = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt >= AWAY_MS) setTimeout(cue, 700);
      rearm();
    };
    const opts = { capture: true, passive: true };
    const acts = ["pointerdown", "keydown", "wheel", "pointermove"];
    acts.forEach(a => window.addEventListener(a, rearm, opts));
    document.addEventListener("scroll", onScroll, opts);
    document.addEventListener("visibilitychange", onVis);
    rearm();
    return () => {
      clearTimeout(idle);
      acts.forEach(a => window.removeEventListener(a, rearm, opts));
      document.removeEventListener("scroll", onScroll, opts);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  return n;
}

/**
 * The contract prompt, open: empty every time (an Enter never rebuilds a case by accident), Enter asks
 * for the case, Escape closes it. Its sheet: what went wrong and the one action that helps, what the
 * wallet may do, the last case, the cases analyzed recently.
 * @param {{ app: object, onInvestigate: (mint: string) => Promise<{ ok: boolean, error: object | null }>,
 *           onClose: () => void, onCopyMint: () => void }} props
 */
export function Prompt({ app, onInvestigate, onClose, onCopyMint }) {
  const input = useRef(null);
  /* Any way the case opens (Enter, try again, sign in and continue) closes the prompt: it did its job. */
  const ask = async mint => {
    const res = await onInvestigate(mint);
    if (res.ok) onClose();
    return res;
  };
  const inv = useInvestigate({ app, onInvestigate: ask });
  useEffect(() => { input.current?.focus(); }, []);

  function submit(e) {
    e.preventDefault();
    /* The prompt took the desk's place; the event keeps the name it had. */
    track("contract_submitted", { from: "desk" });
    inv.run(input.current.value);
  }

  return (
    <>
      <form className="prompt-form" id="ca-form" autoComplete="off" onSubmit={submit}>
        <Ps1 where={app.caseId} />
        <label htmlFor="ca" className="sr-only">Contract address</label>
        <input id="ca" name="ca" ref={input} onChange={inv.clearError} spellCheck={false}
          placeholder={LIVE ? "paste a contract: base58, 32 to 44 characters (pump.fun mints end in pump)" : A.mint} />
        <button className="cmd" type="submit" disabled={inv.busy}>{inv.busy ? "starting…" : <><Key>enter</Key><span className="word"> {LIVE ? "investigate" : "run example"}</span><span className="short" aria-hidden="true">{LIVE ? "investigate" : "run example"}</span></>}</button>
        <button className="cmd" type="button" onClick={onClose}><Key>esc</Key><span className="short" aria-hidden="true">close</span><span className="sr-only"> close the prompt</span></button>
      </form>
      <div className="sheet prompt-sheet" id="prompt-sheet">
        <InvestigateError inv={inv} app={app} id="ca" input={input} />
        <p className="fine">{allowanceLine(app)}</p>
        {LIVE ? <p className="fine"><a href="./#archive">Search the public archive</a></p> : null}
        {/* A phone has no room for the mint in the bar: it is copied from here. */}
        {app.mint ? <p className="fine narrow-only"><button className="cmd" type="button" onClick={onCopyMint}>{`copy this case's mint ${short(app.mint)}`}</button></p> : null}
        {app.lastCase ? <p className="fine" id="last-case"><a href={`?case=${encodeURIComponent(app.lastCase)}`}>{`Back to the last case you opened (${app.lastCase}) →`}</a></p> : null}
        <RecentCases where="desk" limit={8} />
        <p className="fine">Sniffer does not give financial advice or trading recommendations.</p>
      </div>
    </>
  );
}
