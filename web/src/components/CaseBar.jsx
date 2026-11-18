/* The case bar: the case's identity, once. Line 1: the wordmark, the ticker and the token's name, the
   mint (click or y copies it), the prompt for another token (/), the case's actions as commands with
   their key, and the wallet. Line 2, the meta line: the case, when the API read it, the network, demo
   or live. The prompt opens in line 1's place and its sheet opens over the stage: nothing moves. */
import { Fragment, useEffect, useRef } from "react";
import { LIVE } from "../contract.js";
import { WalletControl } from "./Wallet.jsx";
import { InvestigateError, RecentCases } from "./Landing.jsx";
import { useInvestigate } from "../hooks/useInvestigate.js";
import { track } from "../lib/track.js";

const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");
const minute = iso => iso.slice(0, 16).replace("T", " ");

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
 * The contract prompt: empty every time (an Enter never rebuilds a case by accident), Enter asks for
 * the case, Escape closes it. Its sheet: what went wrong and the one action that helps, what the
 * wallet may do, the last case, the cases analyzed recently.
 */
function Prompt({ app, onInvestigate, onClose, onCopyMint }) {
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
        <span className="prompt" aria-hidden="true">&gt;</span>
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

/**
 * @param {{ app: object, tour: object, reading: boolean, prompt: boolean, promptRef: { current: HTMLButtonElement | null },
 *           onPrompt: () => void, onClosePrompt: () => void,
 *           onInvestigate: (mint: string) => Promise<{ ok: boolean, error: object | null }>,
 *           watchLabel: string,
 *           actions: { copyMint: () => void, watch: () => void, exportPdf: () => void, tour: () => void } }} props
 */
export function CaseBar({ app, tour, reading, prompt, promptRef, onPrompt, onClosePrompt, onInvestigate, watchLabel, actions }) {
  /* The read date keeps its width while the case is read: the same characters, dotted, so nothing after
     it moves and nothing looks missing. A case that could not be opened is not called live, nor given a
     network: it is named as it was typed, and said to be unavailable. */
  const id = <>Case <span className="raw">{app.caseId}</span></>;
  const meta = app.caseError
    ? [[id, "case"], ["Not available", "state"]]
    : [
      [id, "case"],
      [reading ? "Read ····-··-·· ··:·· UTC" : app.readAt ? `Read ${minute(app.readAt)} UTC` : "", "read"],
      ["Solana mainnet", "net"],
      [app.demo ? "Demo" : "Live", "mode"]
    ].filter(([m, cls]) => m || cls === "read");

  return (
    <header className="bar" id="case-bar">
      {/* The identity, as bokuwatetsuo heads its page: the ticker over a teal band, then the mint. */}
      <div className="id-row">
        <h1 className="ticker">
          {/* "…" is the sign for not read yet; a case that does not exist gets a dash, never a wait. */}
          {app.token
            ? <><b>{app.token.symbol || app.token.name}</b>{app.token.symbol ? <span className="bar-name">{` ${app.token.name}`}</span> : null}</>
            : app.caseError
              ? <><span aria-hidden="true">—</span><span className="sr-only">No token</span></>
              : <><span aria-hidden="true">…</span><span className="sr-only">Token not read yet</span></>}
        </h1>
        {app.mint ? (
          <button className="cmd mint" id="app-ca" type="button" title={`${app.mint} · y copies it`} onClick={actions.copyMint}>
            <span className="sr-only">Copy the mint </span>{short(app.mint)}
          </button>
        ) : null}
      </div>
      {/* The commands, as a MUD lists what you can type: the key in brackets, the word after it. */}
      <div className={prompt ? "bar-line prompting" : "bar-line"}>
        {prompt ? <Prompt app={app} onInvestigate={onInvestigate} onClose={onClosePrompt} onCopyMint={actions.copyMint} /> : (
          <>
            <button className="cmd" id="prompt-btn" type="button" ref={promptRef} onClick={onPrompt}>
              <span className="key">[/]</span><span className="word"> analyze another token</span><span className="short" aria-hidden="true">analyze</span>
            </button>
            {/* Nothing to watch, export or tour in a case that could not be opened. */}
            {app.caseError ? null : <div className="bar-acts" role="group" aria-label="Case actions">
              <button className="cmd" id="watch-btn" type="button" aria-pressed={app.watching} disabled={!app.watchTarget} onClick={actions.watch}>
                <span className="key">[w]</span><span className="word">{` watch ${watchLabel}`}</span><span className="short" aria-hidden="true">watch</span>
                <span className="state" aria-hidden="true">{app.watching ? " · on" : " · off"}</span>
              </button>
              <button className="cmd" id="export-btn" type="button" disabled={app.report.busy || Boolean(app.caseError)} onClick={actions.exportPdf}
                title="Download this case as a PDF, with its evidence">
                <span className="key">[x]</span><span className="word">{app.report.busy ? " preparing pdf…" : " export pdf"}</span><span className="short" aria-hidden="true">pdf</span>
              </button>
              {/* The tour walks the example case; a real case is read, not toured. */}
              {app.demo ? (
                <button className="cmd" id="tour-btn" type="button" aria-pressed={tour.on && !tour.paused} onClick={actions.tour}>
                  <span className="key">[t]</span><span className="word"> tour</span><span className="short" aria-hidden="true">tour</span>
                </button>
              ) : null}
            </div>}
            <WalletControl app={app} />
          </>
        )}
      </div>
      <p className="bar-meta" id="case-meta">
        {/* Each item stays whole; a narrow screen wraps between them, never inside a date. */}
        {meta.map(([m, cls], i) => <Fragment key={cls}>{i ? " · " : null}<span className={cls}>{m}</span></Fragment>)}
      </p>
    </header>
  );
}
