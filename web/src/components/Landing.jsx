/* The gate: the logotype assembling, what Sniffer is in one line, the contract field (a token already
   analyzed opens without a wallet; a new one asks for it), the example case, and cases analyzed
   recently; below, three findings of the example case, the cluster game and the rules. The contract
   field's error and the recent cases are shared with the stage's prompt (Prompt.jsx). Each thing is said
   once and nothing explains the page to its reader (step 8, docs/design/step-8-clean.md). */
import { useCallback, useEffect, useRef, useState } from "react";
import { A, LIVE, api } from "../contract.js";
import { MarkIcon, MudHead } from "./Brand.jsx";
import { GateLogotype } from "./Logotype.jsx";
import { SceneCat } from "./SceneCat.jsx";
import { Crop } from "./ui.jsx";
import { SceneArt, SceneGround } from "./GateScene.jsx";
import { Evs, Key, St } from "./ui.jsx";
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
              {/* The token's own name: third-party text, quoted, never Sniffer's words. */}
              {c.name ? <span className="muted">{` “${c.name}”`}</span> : null}
              <span className="dim">{` · read ${c.read_at.slice(0, 10)}${c.status === "partial" ? " · with gaps" : ""}`}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What is true now, in one line beside the other ways in: the demo's data, or what a live gate reads. */
function gateNote(app) {
  if (!app.canSignIn) return "demo · fictional data";
  const week = app.quota ? (app.quota.open ? ` · ${app.quota.left} of ${app.quota.total} free this week` : " · free week over") : "";
  return `Solana tokens${week}`;
}

/**
 * The first screen, as a MUD's login screen (board p.3): the scene across the tube (the mark, the cat with
 * the one instruction, the sky, the ground), what Sniffer is in one sentence, and one prompt that asks for
 * the contract, with the only filled button on the page. Then the example case and the other ways in.
 * While a case asked for here is being read, the gate is its loader: the cat hunts, a line says how far the
 * reading is, and the case opens on its summary once that is ready (App.jsx), or at once on "open it now".
 * @param {{ app: object, onInvestigate: (mint: string) => Promise<{ ok: boolean, error: object | null }>,
 *           onEnter: () => void, onConnect: () => void,
 *           hunt?: { label: string, done: number, total: number } | null, onOpenNow?: () => void }} props
 */
export function Gate({ app, onInvestigate, onEnter, onConnect, hunt = null, onOpenNow }) {
  const [ready, setReady] = useState(false);
  const input = useRef(null);
  const inv = useInvestigate({ app, onInvestigate });
  useEffect(() => { track("gate_viewed"); }, []);

  /* Connected here: the page stays, and the contract field takes the cursor, since that is what the
     wallet was connected for. */
  const connect = useCallback(async () => {
    const res = await onConnect();
    if (res?.ok) input.current?.focus();
  }, [onConnect]);

  /* One prompt, and two keys for the other ways in: e the example, c a wallet. Never while typing. */
  useEffect(() => {
    const onKey = e => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      if (e.key === "e") { e.preventDefault(); onEnter(); }
      else if (e.key === "c" && app.canSignIn && !app.me.wallet && !app.me.signing) { e.preventDefault(); connect(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onEnter, connect, app.canSignIn, app.me.wallet, app.me.signing]);

  function submit(e) {
    e.preventDefault();
    track("contract_submitted", { from: "gate" });
    inv.run(input.current.value);
  }

  return (
    <section className={ready ? "gate ready" : "gate"} aria-label="Sniffer">
      <Crop />
      <div className="scene">
        <SceneArt>
          {/* The name, as the art the scene opens with: the logotype assembling. */}
          <h1 className="gate-name"><GateLogotype id="mark" onReady={() => setReady(true)} /></h1>
          {/* The cat, in the logotype's blocks. While a case is read it is the loader: the bait is gone and
              it sniffs for it (SceneCat.jsx). */}
          <SceneCat mode={hunt ? "hunt" : "idle"} id="gate-cat"
            says={hunt ? "it ran off. I'll sniff it out." : undefined} />
        </SceneArt>
        <SceneGround />
        <p className="gate-pitch" id="gate-pitch">Holders, deployer and linked wallets, with the transaction behind every link.</p>
        <div className="gate-act">
          {hunt ? (
            <p className="hunt-line" id="gate-hunt" role="status">
              Reading <b>{hunt.label}</b> · {hunt.done} of {hunt.total} modules read
              <button className="cmd" type="button" id="gate-open-now" onClick={onOpenNow}>open it now</button>
            </p>
          ) : null}
          <form className="ca-form gate-form" id="gate-form" autoComplete="off" onSubmit={submit}>
            <label htmlFor="gate-ca" className="gate-ask">What is your contract:</label>
            {/* Live: empty (or the contract a wallet app reopened the page with). The mockup keeps the example filled in. */}
            <input id="gate-ca" name="ca" spellCheck={false} ref={input} defaultValue={LIVE ? mintFromUrl() : A.mint}
              disabled={!!hunt} placeholder={LIVE ? "Paste a Solana token mint" : undefined} />
            <button className="btn" type="submit" disabled={inv.busy || !!hunt}>
              {inv.busy ? "Starting…" : hunt ? "Reading…" : <>Investigate<span aria-hidden="true">{"  →"}</span></>}
            </button>
          </form>
          <InvestigateError inv={inv} id="gate-ca" />
          <div className="gate-alt">
            <a className="cmd" id="gate-proof" href="#proof" aria-label="watch the 90-second walkthrough · recorded data">recorded walkthrough · 90s</a>
            <button className="cmd" type="button" id="enter-example" onClick={onEnter}><Key>e</Key> see the example case</button>
            {/* The survival study: public, no wallet (ADR 0038). */}
            <a className="cmd" id="gate-study" href="launchpads">{LIVE ? "launchpad survival · no wallet" : "launchpad survival · method and recordings"}</a>
            {app.canSignIn && !app.me.wallet ? (
              <button className="cmd" type="button" id="gate-connect" disabled={app.me.signing} onClick={connect}
                title="The wallet signs a message, never a transaction">
                {app.me.signing ? "check your wallet…" : <><Key>c</Key> connect a wallet first</>}
              </button>
            ) : null}
            {/* Connected (here or on an earlier visit): the wallet in place of the button, so the gate says it took. */}
            {app.canSignIn && app.me.wallet ? (
              <span className="gate-wallet" id="gate-wallet" title={app.me.wallet}>signed in as {short(app.me.wallet)}</span>
            ) : null}
            <p className="gate-note" id="gate-note">{gateNote(app)}</p>
          </div>
          <WalletError app={app} />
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
        {/* The rules as the system's lines: one each, in a line. The case shows each of them at work. */}
        <ul className="principles rules">
          <li>Every link has a reason.</li>
          <li>Facts, indications, hypotheses.</li>
          <li>Gaps stay visible.</li>
          <li>No verdicts, no buy signals.</li>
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
        <p className="tag-line">sniffer · onchain research, in one place</p>
        <p className="legal">{LIVE
          ? "Data read from Solana mainnet and public sources; every figure shows when it was read. Case 0142 ($GRAIN) is a fictional demo. Sniffer does not give financial advice or trading recommendations."
          : "The interactive example uses fictional data. The recorded runs above use dated historical data; this hosted build has no live API. Sniffer does not give financial advice or trading recommendations."}</p>
      </div>
    </footer>
  );
}
