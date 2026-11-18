/* The gate: the mark assembling, what Threadline is in one line, the contract field (a token already
   analyzed opens without a wallet; a new one asks for it), the example case, and cases analyzed
   recently; below, three findings of the example case, the cluster game and the rules. The contract
   field's error and the recent cases are shared with the stage's prompt (CaseBar). */
import { useEffect, useRef, useState } from "react";
import { A, LIVE, api } from "../contract.js";
import { GateMark, MarkIcon, MudHead, PixelCat, Wordmark } from "./Brand.jsx";
import { Evs, St } from "./ui.jsx";
import { useInvestigate } from "../hooks/useInvestigate.js";
import { coarsePointer, walletDeepLinks } from "../lib/wallet.js";
import { track } from "../lib/track.js";

const SR_ONLY = { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" };
const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** Three findings of the example case, worded as the fixture words them (js/data.js). */
const FINDINGS = [
  { level: "fact", text: "Created on pump.fun on 2026-03-12 at 17:05 UTC, migrated to PumpSwap the next day with its LP burned.", ev: ["E-04", "E-09"] },
  { level: "fact", text: `${A.funder} sent the deployer 24.00 SOL, 18 minutes before launch.`, ev: ["E-03"] },
  { level: "fact", text: "The same wallet funded three wallets that bought 18.4% of supply in the first four minutes.", ev: ["E-05", "E-06", "E-07"] }
];

/** A contract handed over in the URL (?mint=…): a page reopened inside a wallet app picks up where it was. */
function mintFromUrl() {
  try {
    const mint = new URLSearchParams(location.search).get("mint") || "";
    return BASE58.test(mint) ? mint : "";
  } catch {
    return "";
  }
}

/** This page with ?mint= set, so the wallet app's browser opens it with the contract filled in. */
function pageWithMint(mint) {
  try {
    const url = new URL(location.href);
    if (mint && BASE58.test(mint)) url.searchParams.set("mint", mint);
    return url.toString();
  } catch {
    return location.href;
  }
}

/**
 * No wallet in this browser. On a phone: open this page inside Phantom or Solflare, where the wallet can
 * sign. Elsewhere: where to get one.
 * @param {{ message: string, mint?: string }} props
 */
export function NoWalletHelp({ message, mint = "" }) {
  if (!message || !message.startsWith("No Solana wallet")) return null;
  if (coarsePointer()) {
    const links = walletDeepLinks(pageWithMint(mint));
    return (
      <span className="no-wallet"> Open this page in your wallet app: <a href={links.phantom} id="open-in-phantom">Phantom</a> · <a href={links.solflare} id="open-in-solflare">Solflare</a>.</span>
    );
  }
  return <> <a href="https://phantom.app/download" target="_blank" rel="noreferrer">Get Phantom</a></>;
}

/** What went wrong with the wallet, under the control that asked for it. */
function WalletError({ app }) {
  if (!app.me.error) return null;
  return (
    <p className="gate-error" role="alert">
      {app.me.error}
      <NoWalletHelp message={app.me.error} />
    </p>
  );
}

/**
 * What a contract field answered: the error, and the one action that can help.
 * @param {{ inv: ReturnType<typeof useInvestigate>, id: string }} props
 */
export function InvestigateError({ inv, id }) {
  const { error, action, busy } = inv;
  return (
    <>
      <p className="ca-error" id={`${id}-error`} role="alert" hidden={!error}>
        {error ? error.message : ""}
        {error ? <NoWalletHelp message={error.message} mint={inv.lastMint()} /> : null}
      </p>
      {action === "sign-in" ? <button className="btn ghost small" type="button" id={`${id}-signin`} onClick={inv.signInAndRetry}>Connect wallet and continue</button> : null}
      {action === "retry" ? <button className="btn ghost small" type="button" id={`${id}-retry`} disabled={busy} onClick={() => inv.run()}>Try again</button> : null}
    </>
  );
}

/** Cases already analyzed: they open for free, with no wallet (C31). Only where the API lists them. */
export function RecentCases({ where, limit }) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    if (typeof api.listRecentCases !== "function") return undefined;
    let alive = true;
    api.listRecentCases(limit).then(res => { if (alive && res.ok) setItems(res.data); }, () => undefined);
    return () => { alive = false; };
  }, [limit]);
  if (!items || items.length === 0) return null;
  return (
    <div className={`recent recent-${where}`} id={`recent-${where}`}>
      <MudHead>analyzed recently · open for free</MudHead>
      <ul>
        {items.map(c => (
          <li key={c.case_id}>
            <a href={`?case=${encodeURIComponent(c.case_id)}`} onClick={() => track("recent_case_opened", { from: where })}>
              <b>{c.symbol ? `$${c.symbol.replace(/^\$/, "")}` : short(c.mint)}</b>
              {/* The token's own name: third-party text, quoted, never Threadline's words. */}
              {c.name ? <span className="muted">{` “${c.name}”`}</span> : null}
              <span className="dim">{` · read ${c.read_at.slice(0, 10)}${c.status === "partial" ? " · with gaps" : ""}`}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The system's lines under the art, as a MUD prints who is on and how to connect: what is true now. */
function systemLines(app) {
  if (!app.canSignIn) {
    return ["Reading: one fictional token, no live data.", "Any address opens the example case, 0142 · $GRAIN."];
  }
  const week = app.quota ? (app.quota.open ? `Free week: ${app.quota.left} of ${app.quota.total} analyses left.` : "Free week: over.") : null;
  return [
    "Reading: Solana mainnet · pump.fun launches.",
    "A token already analyzed opens for free.",
    "A new one needs a wallet that signs a message, never a transaction.",
    ...(week ? [week] : [])
  ];
}

/**
 * The first screen: the mark, what Threadline is, the contract field, the example case.
 * @param {{ app: object, onInvestigate: (mint: string) => Promise<{ ok: boolean, error: object | null }>,
 *           onEnter: () => void, onConnect: () => void }} props
 */
export function Gate({ app, onInvestigate, onEnter, onConnect }) {
  const [ready, setReady] = useState(false);
  const input = useRef(null);
  const inv = useInvestigate({ app, onInvestigate });
  useEffect(() => { track("gate_viewed"); }, []);

  /* One prompt, and two keys for the other ways in: e the example, c a wallet. Never while typing. */
  useEffect(() => {
    const onKey = e => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      if (e.key === "e") { e.preventDefault(); onEnter(); }
      else if (e.key === "c" && app.canSignIn && !app.me.wallet && !app.me.signing) { e.preventDefault(); onConnect(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onEnter, onConnect, app.canSignIn, app.me.wallet, app.me.signing]);

  function submit(e) {
    e.preventDefault();
    track("contract_submitted", { from: "gate" });
    inv.run(input.current.value);
  }

  return (
    <section className={ready ? "gate ready" : "gate"} aria-label="Threadline">
      <div className="gate-in">
        <GateMark onReady={() => setReady(true)} />
        <h1 className="gate-word"><Wordmark /></h1>
        <MudHead>Solana · pump.fun · research, not trading</MudHead>
        <p className="gate-line">Paste a contract. Threadline puts the token, its holders, its deployer and the accounts linked to it into one case file, with the evidence behind every connection.</p>
        {/* What is true now, as a MUD's login screen says who is on and how to connect. */}
        <ul className="gate-sys" id="gate-sys">{systemLines(app).map(l => <li key={l}>{l}</li>)}</ul>
        <div className="gate-act">
          <form className="ca-form gate-form" id="gate-form" autoComplete="off" onSubmit={submit}>
            <label htmlFor="gate-ca" className="gate-ask">Paste a contract:</label>
            {/* Live: empty (or the contract a wallet app reopened the page with). The mockup keeps the example filled in. */}
            <input id="gate-ca" name="ca" spellCheck={false} ref={input} defaultValue={LIVE ? mintFromUrl() : A.mint}
              placeholder={LIVE ? "Paste a pump.fun contract (it ends in pump)" : undefined} />
            <button className="btn" type="submit" disabled={inv.busy}>{inv.busy ? "Starting…" : "Investigate"}</button>
          </form>
          <InvestigateError inv={inv} id="gate-ca" />
          <div className="gate-alt">
            <button className="cmd" type="button" id="enter-example" onClick={onEnter}>[e] see the example case</button>
            {app.canSignIn && !app.me.wallet ? (
              <button className="cmd" type="button" id="gate-connect" disabled={app.me.signing} onClick={onConnect}>
                {app.me.signing ? "check your wallet…" : "[c] connect a wallet first"}
              </button>
            ) : null}
          </div>
          <WalletError app={app} />
          <RecentCases where="gate" limit={5} />
          {/* The terminal's cat, as in the case: its prompt, one line, the cat holding the thread. */}
          <figure className="room-cat gate-cat">
            <p className="ps1" aria-hidden="true"><span className="who">threadline</span>:<span className="where">~</span>$ cat cat.ans</p>
            <div className="cat-say">
              <figcaption>Paste a contract and I'll pull the threads. Every line comes with the transaction behind it.</figcaption>
              <PixelCat size={4} />
            </div>
          </figure>
        </div>
      </div>
      <a className="gate-down reveal" href="#findings">what it does<span aria-hidden="true">↓</span></a>
    </section>
  );
}

/** Three findings of the example case, each with its level and the evidence behind it. */
export function Findings({ onEnter }) {
  return (
    <section className="quiet" id="findings">
      <div className="wrap">
        <MudHead>example · case 0142 · $GRAIN (fictional)</MudHead>
        <h2>Three findings, each with the transaction behind it.</h2>
        <ol className="findings">
          {FINDINGS.map((f, i) => (
            <li key={f.text}>
              <span className="n">{`0${i + 1}`}</span>
              <p>{f.text}</p>
              <span className="lv"><St kind={f.level} /><Evs ids={f.ev} /></span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Principles() {
  return (
    <section className="quiet" id="principles">
      <div className="wrap">
        <MudHead>rules</MudHead>
        <h2>Research tools are easy to over-read. These four hold everywhere.</h2>
        <div className="principles">
          <div><b>Every link has a reason.</b><p>A connection names its type (transfer, shared funding, timing) and the transactions behind it. Shared funding alone does not mean shared ownership.</p></div>
          <div><b>Facts, indications, hypotheses.</b><p>Findings are labelled by how well they are supported, and each one lists the explanations it has not ruled out.</p></div>
          <div><b>Gaps stay visible.</b><p>Where a trace leaves the chain, a check cannot run or an archive has no capture, the case file says so.</p></div>
          <div><b>No verdicts, no buy signals.</b><p>No safety score stands in for the evidence. Provider scores keep their source and say what they measure.</p></div>
        </div>
      </div>
    </section>
  );
}

/* What changed for the people who read cases, newest first (caitsith's and bokuwatetsuo's update log):
   dated, one line each, said in their words. */
const CHANGELOG = [
  ["2026/11/18", "A case reads like a MUD's room: one prompt, a banner for each node, the evidence beside the line it proves, and the terminal's cat."],
  ["2026/11/17", "Each finding carries its level as the thread's line, each check as [!] [~] [·] [?]. The summary is the case's answer."],
  ["2026/11/17", "Verify it yourself: every transaction of an evidence opens on Solscan."],
  ["2026/11/17", "An address seen in an earlier case is remembered, and the new case says so."]
];

export function Changelog() {
  return (
    <section className="quiet" id="changelog">
      <div className="wrap">
        <MudHead>recent updates</MudHead>
        <ul className="update-log">
          {CHANGELOG.map(([date, text]) => <li key={`${date} ${text}`}><b>{`${date}:`}</b> {text}</li>)}
        </ul>
      </div>
    </section>
  );
}

export function SiteFooter() {
  return (
    <footer>
      <div className="wrap">
        <MarkIcon />
        <p className="tag-line">threadline · onchain research, in one place</p>
        <p className="legal">{LIVE
          ? "Data read from Solana mainnet and public sources; every figure shows when it was read. Case 0142 ($GRAIN) is a fictional demo. Threadline does not give financial advice or trading recommendations."
          : "Product mockup. No live integrations. All tokens, addresses, accounts, amounts and dates are fictional. Threadline does not give financial advice or trading recommendations."}</p>
      </div>
    </footer>
  );
}
