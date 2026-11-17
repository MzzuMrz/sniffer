/* The two stages of the page. The gate: the mark assembling, connect a wallet or open the example case,
   then three findings of the example case and the rules. The workspace header and desk: who is signed in,
   what they may do, and the contract prompt. */
import { useRef, useState } from "react";
import { A, LIVE } from "../contract.js";
import { FootMark, GateMark, MarkIcon, Wordmark } from "./Brand.jsx";
import { WalletControl } from "./Wallet.jsx";
import { Evs, St } from "./ui.jsx";
import { errorAction } from "../lib/errors.js";

const SR_ONLY = { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" };
const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");

/** Three findings of the example case, worded as the fixture words them (js/data.js). */
const FINDINGS = [
  { level: "fact", text: "Created on pump.fun on 2026-03-12 at 17:05 UTC, migrated to PumpSwap the next day with its LP burned.", ev: ["E-04", "E-09"] },
  { level: "fact", text: `${A.funder} sent the deployer 24.00 SOL, 18 minutes before launch.`, ev: ["E-03"] },
  { level: "fact", text: "The same wallet funded three wallets that bought 18.4% of supply in the first four minutes.", ev: ["E-05", "E-06", "E-07"] }
];

/**
 * The connect button, or, where no wallet can sign in (the mock), the way into the example case.
 * @param {{ app: { canSignIn: boolean, me: { signing?: boolean, error: string }, signIn: () => Promise<{ ok: boolean }> },
 *           onEnter: () => void, id: string }} props
 */
function EnterButton({ app, onEnter, id }) {
  if (!app.canSignIn) {
    return <button className="btn big" type="button" id={id} data-enter="example" onClick={onEnter}>[ open the example case ]</button>;
  }
  async function connect() {
    const res = await app.signIn();
    if (res.ok) onEnter();
  }
  return (
    <button className="btn big" type="button" id={id} data-enter="wallet" disabled={app.me.signing} onClick={connect}>
      {app.me.signing ? "[ check your wallet ]" : "[ connect wallet ]"}
    </button>
  );
}

/** What went wrong with the wallet, under the button that asked for it. */
function WalletError({ app }) {
  if (!app.me.error) return null;
  return (
    <p className="gate-error" role="alert">
      {app.me.error}
      {app.me.error.startsWith("No Solana wallet") ? <> <a href="https://phantom.app/download" target="_blank" rel="noreferrer">Get Phantom</a></> : null}
    </p>
  );
}

/**
 * The first screen: the mark, the wordmark, one line, and the way in.
 * @param {{ app: object, onEnter: () => void }} props
 */
export function Gate({ app, onEnter }) {
  const [ready, setReady] = useState(false);
  return (
    <section className={ready ? "gate ready" : "gate"} aria-label="Threadline">
      <div className="gate-in">
        <GateMark onReady={() => setReady(true)} />
        <h1 className="gate-word reveal"><Wordmark /></h1>
        <p className="gate-line reveal">Onchain research, in one place.</p>
        <div className="reveal gate-act">
          <EnterButton app={app} onEnter={onEnter} id="gate-enter" />
          <WalletError app={app} />
          <p className="fine">{app.canSignIn
            ? "Signs a message to identify you. Never a transaction."
            : "This page runs on one fictional token, with no live data."}</p>
          {app.canSignIn ? <button className="link" type="button" id="enter-example" onClick={onEnter}>or open the example case without a wallet</button> : null}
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

/** The last call on the gate page: the small mark and the same way in. */
export function Closing({ app, onEnter }) {
  return (
    <section className="closing">
      <div className="wrap">
        <FootMark />
        <p>Paste a contract, get the case file.</p>
        <EnterButton app={app} onEnter={onEnter} id="closing-enter" />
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
          <a href="#spot">Spot the cluster</a>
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
 * The workspace desk: the contract prompt inside the mark's brackets.
 * @param {{ app: object, onInvestigate: (mint: string) => Promise<{ ok: boolean, error: { code: string, message: string } | null }> }} props
 */
export function Desk({ app, onInvestigate }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function run() {
    setBusy(true);
    try {
      const res = await onInvestigate(input.current.value);
      setError(res.ok ? null : res.error);
    } finally {
      setBusy(false);
    }
  }
  function submit(e) {
    e.preventDefault();
    run();
  }
  /* A new token needs a signed-in wallet (live API): sign in, then ask again with the same contract. */
  async function signInAndRetry() {
    const res = await app.signIn();
    if (res.ok) run();
    else setError({ code: "wallet", message: res.message });
  }
  const action = error ? errorAction(error.code, { canSignIn: app.canSignIn }) : null;

  return (
    <section className="desk">
      <div className="wrap">
        <h2>Which token are we reading?</h2>
        <div className="desk-box bracketed">
          <form className="ca-form" id="ca-form" autoComplete="off" onSubmit={submit}>
            <span className="prompt" aria-hidden="true">&gt;</span>
            <label htmlFor="ca" className="sr" style={SR_ONLY}>Contract address</label>
            {/* Live: empty, so nobody analyzes the fictional demo token by accident. The mockup keeps it filled in. */}
            <input id="ca" name="ca" spellCheck={false} defaultValue={LIVE ? "" : A.mint} ref={input}
              placeholder={LIVE ? "Paste a pump.fun contract (it ends in pump)" : undefined} />
            <button className="btn" type="submit" disabled={busy}>{busy ? "Starting…" : "Investigate"}</button>
          </form>
        </div>
        <p className="ca-error" id="ca-error" role="alert" hidden={!error}>{error ? error.message : ""}</p>
        {action === "sign-in" ? <button className="btn ghost small" type="button" id="ca-signin" onClick={signInAndRetry}>Connect wallet and continue</button> : null}
        {action === "retry" ? <button className="btn ghost small" type="button" id="ca-retry" disabled={busy} onClick={run}>Try again</button> : null}
        <p className="fine">{allowanceLine(app)}</p>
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
