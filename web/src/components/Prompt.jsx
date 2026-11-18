/* The stage's one prompt, at its foot as a MUD keeps it. At rest it is the shell's line, threadline:case$
   with the cursor, and the way to use it ([/] analyze another token): a click or / opens it in place.
   Open, the contract is typed after the same $, and its sheet opens over the stage, above the line. */
import { useEffect, useRef } from "react";
import { LIVE } from "../contract.js";
import { InvestigateError, RecentCases } from "./Landing.jsx";
import { useInvestigate } from "../hooks/useInvestigate.js";
import { track } from "../lib/track.js";

const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");

/** The shell's prompt: the host and the case, as a terminal names where you are. Drawn, not read. */
export function Ps1({ where, cursor = false }) {
  return (
    <span className="ps1" aria-hidden="true">
      <span className="host"><span className="who">threadline</span>:</span><span className="where">{where}</span>${cursor ? <i className="cur" /> : null}
    </span>
  );
}

/** What the signed-in wallet may do, or what works without one, as the API says it (C28). */
function allowanceLine(app) {
  if (!LIVE) return "No wallet connection. Public data only. This page is a mockup that runs on one fictional token: any valid address builds case 0142.";
  const { me, quota } = app;
  const over = quota && (!quota.open || quota.left === 0);
  if (me.wallet) {
    const may = me.admin
      ? "admin, no limits"
      : me.freeUsed
        ? "free analysis used; reopening an analyzed token is still free"
        : me.eligible === false
          ? "this wallet has no earlier transaction, so it cannot take a free analysis; reopening an analyzed token is free"
          : over
            ? "the free analyses are taken; reopening an analyzed token is still free"
            : `1 free analysis${quota ? ` (${quota.left} of ${quota.total} left this week)` : ""}`;
    return `Signed in as ${short(me.wallet)} · ${may}. A wallet signs a message, never a transaction.`;
  }
  return "Public data only. Reopening an analyzed token is free; a new analysis needs a wallet that signs a message, never a transaction.";
}

/**
 * The prompt at rest: one command, the whole shell line. It says what it does, so the cursor is not a
 * promise the line cannot keep.
 * @param {{ where: string, promptRef: { current: HTMLButtonElement | null }, onOpen: () => void }} props
 */
export function PromptLine({ where, promptRef, onOpen }) {
  return (
    <button className="cmd prompt-btn" id="prompt-btn" type="button" ref={promptRef} onClick={onOpen}>
      <Ps1 where={where} cursor />
      <span className="prompt-hint">
        <span className="key">[/]</span><span className="word"> analyze another token</span><span className="short" aria-hidden="true">analyze</span>
      </span>
    </button>
  );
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
        <input id="ca" name="ca" ref={input} spellCheck={false} placeholder="paste a contract: base58, 32 to 44 characters (pump.fun mints end in pump)" />
        <button className="cmd" type="submit" disabled={inv.busy}>{inv.busy ? "starting…" : <>[enter]<span className="word"> investigate</span></>}</button>
        <button className="cmd" type="button" onClick={onClose}>[esc]<span className="sr-only"> close the prompt</span></button>
      </form>
      <div className="sheet prompt-sheet" id="prompt-sheet">
        <InvestigateError inv={inv} id="ca" />
        <p className="fine">{allowanceLine(app)}</p>
        {/* A phone has no room for the mint in the bar: it is copied from here. */}
        {app.mint ? <p className="fine narrow-only"><button className="cmd" type="button" onClick={onCopyMint}>{`copy this case's mint ${short(app.mint)}`}</button></p> : null}
        {app.lastCase ? <p className="fine" id="last-case"><a href={`?case=${encodeURIComponent(app.lastCase)}`}>{`Back to the last case you opened (${app.lastCase}) →`}</a></p> : null}
        <RecentCases where="desk" limit={8} />
        <p className="fine">Threadline does not give financial advice or trading recommendations.</p>
      </div>
    </>
  );
}
