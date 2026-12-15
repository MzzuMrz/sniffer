/* The case bar: the case's identity, once. Line 1: the ticker and the token's name, then the mint under its
   word (click or y copies it). Then the case's actions as commands with their key drawn as a key. (The
   wallet is the reader's, not the case's: it sits at the foot of the side column, Wallet.jsx.) Line 3,
   the meta line: the case, when the API read it, the network, demo or live. Another token is asked for
   at the stage's foot, in its one prompt (Prompt.jsx). */
import { Fragment, useRef } from "react";
import { Key } from "./ui.jsx";

const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");
const minute = iso => iso.slice(0, 16).replace("T", " ");

/**
 * @param {{ app: object, reading: boolean, watchLabel: string,
 *           actions: { copyMint: () => void, watch: () => void, exportPdf: () => void } }} props
 */
export function CaseBar({ app, reading, watchLabel, actions }) {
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

  const reportDialog = useRef(null);
  const showReport = () => {
    const dialog = reportDialog.current;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute("open", "");
  };
  const closeReport = () => {
    const dialog = reportDialog.current;
    if (dialog.close) dialog.close();
    else dialog.removeAttribute("open");
  };
  return (
    <header className="bar" id="case-bar">
      {/* The identity, as bokuwatetsuo heads its page: the ticker over a teal band, then the mint. */}
      <div className="id-row">
        <h1 className="ticker">
          {/* "…" is the sign for not read yet; a case that does not exist gets a dash, never a wait. */}
          {app.token
            ? <><b>{app.token.symbol || app.token.name}</b>{app.token.symbol && app.token.symbol !== `$${app.token.name}` ? <span className="bar-name">{` ${app.token.name}`}</span> : null}</>
            : app.caseError
              ? <><span aria-hidden="true">—</span><span className="sr-only">No token</span></>
              : <><span aria-hidden="true">…</span><span className="sr-only">Token not read yet</span></>}
        </h1>
        {app.mint ? (
          <button className="cmd mint" id="app-ca" type="button" title={`${app.mint} · y copies it`} onClick={actions.copyMint}>
            <span className="sr-only">Copy the </span><span className="mint-word">mint </span><span className="mint-addr">{short(app.mint)}</span><Key>y</Key>
          </button>
        ) : null}
      </div>
      {/* The commands, as a MUD lists what you can type: the key, the word after it. The token is the
          ticker just above: watch says it only to a screen reader. */}
      <div className="bar-line">
        {/* Nothing to watch or export in a case that could not be opened. */}
        {app.caseError ? null : <div className="bar-acts" role="group" aria-label="Case actions">
          <button className="cmd" id="watch-btn" type="button" aria-pressed={app.watching} disabled={!app.watchTarget} onClick={actions.watch}
            title={app.watching
              ? "Watching this token: an alert lands in Watchlists when its linked wallets' share of the supply moves by more than 0.5%. Click (or w) to stop."
              : "Watch this token: get an alert in Watchlists when its linked wallets' share of the supply moves by more than 0.5%."}>
            <Key>w</Key><span className="word"> watch<span className="sr-only">{` ${watchLabel}`}</span></span><span className="short" aria-hidden="true">watch</span>
            <span className="state" aria-hidden="true">{app.watching ? " · on" : " · off"}</span>
          </button>
          <button className="cmd" id="export-btn" type="button" disabled={app.report.busy || Boolean(app.caseError)}
            aria-haspopup="dialog" onClick={showReport} title="Choose a PDF format">
            <Key>x</Key><span className="word">{app.report.busy ? " preparing pdf…" : " export PDF"}</span><span className="short" aria-hidden="true">pdf</span>
          </button>
          <dialog className="report-dialog" ref={reportDialog} aria-labelledby="report-dialog-title"
            onKeyDown={event => {
              event.stopPropagation();
              if (event.key === "Escape" && !reportDialog.current.close) closeReport();
            }}>
            <div className="report-dialog-head">
              <h2 id="report-dialog-title">Export report</h2>
              <button className="cmd" type="button" onClick={closeReport}>Close</button>
            </div>
            <p>Both formats use this case’s recorded build.</p>
            {[
              ["executive", "Executive report", "4–6 A4 pages", "Principal findings, markets, creator activity, funding and coverage."],
              ["forensic", "Forensic report", "About 10 to 100+ A4 pages", "All research modules, linked evidence, transaction registers and exact data."],
            ].map(([format, title, estimate, description]) => (
              <button key={format} className="report-choice" type="button" onClick={() => {
                closeReport();
                actions.exportPdf(format);
              }}>
                <strong>{title}</strong><span>{estimate}</span><small>{description}</small>
              </button>
            ))}
          </dialog>
        </div>}
      </div>
      <p className="bar-meta" id="case-meta">
        {/* Each item stays whole; a narrow screen wraps between them, never inside a date. */}
        {meta.map(([m, cls], i) => <Fragment key={cls}>{i ? " · " : null}<span className={cls}>{m}</span></Fragment>)}
      </p>
    </header>
  );
}
