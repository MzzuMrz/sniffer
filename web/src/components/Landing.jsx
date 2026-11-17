/* The two stages of the page. The gate: the mark assembling, what Threadline is in one line, the contract
   field (a token already analyzed opens without a wallet; a new one asks for it), the example case, and
   cases analyzed recently; below, three findings of the example case, the cluster game and the rules.
   The workspace header and desk: who is signed in, what they may do, and the contract prompt. */
import { useEffect, useRef, useState } from "react";
import { A, LIVE, api } from "../contract.js";
import { FootMark, GateMark, MarkIcon, Wordmark } from "./Brand.jsx";
import { WalletControl } from "./Wallet.jsx";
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
function InvestigateError({ inv, id }) {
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
      <span className="label">Analyzed recently · open for free</span>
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

/** What a new analysis needs, said on the gate before anyone asks. */
function gateFine(app) {
  if (!app.canSignIn) return "This page runs on one fictional token, with no live data: any address opens the example case.";
  const left = app.quota ? ` Free week: ${app.quota.open ? `${app.quota.left} of ${app.quota.total} analyses left` : "over"}.` : "";
  return `A token already analyzed opens for free. A new one needs a wallet that signs a message, never a transaction.${left}`;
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
        <p className="label gate-kicker">Solana · pump.fun · research, not trading</p>
        <p className="gate-line">Paste a contract. Threadline puts the token, its holders, its deployer and the accounts linked to it into one case file, with the evidence behind every connection.</p>
        <div className="gate-act">
          <form className="ca-form gate-form" id="gate-form" autoComplete="off" onSubmit={submit}>
            <span className="prompt" aria-hidden="true">&gt;</span>
            <label htmlFor="gate-ca" style={SR_ONLY}>Contract address</label>
            {/* Live: empty (or the contract a wallet app reopened the page with). The mockup keeps the example filled in. */}
            <input id="gate-ca" name="ca" spellCheck={false} ref={input} defaultValue={LIVE ? mintFromUrl() : A.mint}
              placeholder={LIVE ? "Paste a pump.fun contract (it ends in pump)" : undefined} />
            <button className="btn" type="submit" disabled={inv.busy}>{inv.busy ? "Starting…" : "Investigate"}</button>
          </form>
          <InvestigateError inv={inv} id="gate-ca" />
          <div className="gate-alt">
            <button className="btn ghost" type="button" id="enter-example" onClick={onEnter}>[ see an example case ]</button>
            {app.canSignIn && !app.me.wallet ? (
              <button className="link" type="button" id="gate-connect" disabled={app.me.signing} onClick={onConnect}>
                {app.me.signing ? "check your wallet…" : "or connect a wallet first"}
              </button>
            ) : null}
          </div>
          <WalletError app={app} />
          <p className="fine">{gateFine(app)}</p>
          <RecentCases where="gate" limit={5} />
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
        <p className="label">Example · case 0142 · $GRAIN (fictional)</p>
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
        <button className="link more" type="button" onClick={onEnter}>Open the full case file →</button>
      </div>
    </section>
  );
}

export function Principles() {
  return (
    <section className="quiet" id="principles">
      <div className="wrap">
        <p className="label">Rules</p>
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

/** The last call on the gate page: the small mark, back to the contract field, or the example. */
export function Closing({ onEnter }) {
  return (
    <section className="closing">
      <div className="wrap">
        <FootMark />
        <p>Paste a contract, get the case file.</p>
        <a className="btn big" href="#top" id="closing-enter" onClick={() => setTimeout(() => document.getElementById("gate-ca")?.focus(), 0)}>[ paste a contract ]</a>
        <button className="link" type="button" id="closing-example" onClick={onEnter}>or see an example case</button>
      </div>
    </section>
  );
}

/** The workspace header: the brand, where things are, and the wallet. */
export function SiteHeader({ app }) {
  return (
    <header className="nav">
      <div className="wrap">
        <a href="#top" className="brand" aria-label="Threadline home"><MarkIcon /><Wordmark /></a>
        <nav aria-label="Sections">
          <a href="#demo">Case</a>
        </nav>
        {app.canSignIn ? <WalletControl app={app} where="header" /> : <span className="pill">Demo data</span>}
      </div>
    </header>
  );
}

/** What the signed-in wallet may do, or what works without one, as the API says it (C28). */
function allowanceLine(app) {
  if (!LIVE) return "No wallet connection. Public data only. This page is a mockup that runs on one fictional token.";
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
 * The workspace desk: the contract prompt inside the mark's brackets. With a real case open it is the
 * way to the next token; the cases analyzed recently are one click away.
 * @param {{ app: object, onInvestigate: (mint: string) => Promise<{ ok: boolean, error: { code: string, message: string } | null }> }} props
 */
export function Desk({ app, onInvestigate }) {
  const input = useRef(null);
  const inv = useInvestigate({ app, onInvestigate });

  function submit(e) {
    e.preventDefault();
    track("contract_submitted", { from: "desk" });
    inv.run(input.current.value);
  }

  return (
    <section className="desk">
      <div className="wrap">
        <h2>{app.demo ? "Which token are we reading?" : "Analyze another token"}</h2>
        <div className="desk-box bracketed">
          <form className="ca-form" id="ca-form" autoComplete="off" onSubmit={submit}>
            <span className="prompt" aria-hidden="true">&gt;</span>
            <label htmlFor="ca" className="sr" style={SR_ONLY}>Contract address</label>
            {/* Live: empty, so nobody analyzes the fictional demo token by accident. The mockup keeps it filled in. */}
            <input id="ca" name="ca" spellCheck={false} defaultValue={LIVE ? "" : A.mint} ref={input}
              placeholder={LIVE ? "Paste a pump.fun contract (it ends in pump)" : undefined} />
            <button className="btn" type="submit" disabled={inv.busy}>{inv.busy ? "Starting…" : "Investigate"}</button>
          </form>
        </div>
        <InvestigateError inv={inv} id="ca" />
        <p className="fine">{allowanceLine(app)}</p>
        {app.lastCase ? <p className="fine" id="last-case"><a href={`?case=${encodeURIComponent(app.lastCase)}`}>{`Back to the last case you opened (${app.lastCase}) →`}</a></p> : null}
        <RecentCases where="desk" limit={8} />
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
