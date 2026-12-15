/* The gate: the logotype assembling, what Sniffer is in one line, the wallet-gated evaluator and
   the example case. The public archive is separate. The contract
   field's error and the recent cases are shared with the stage's prompt (Prompt.jsx). Each thing is said
   once and nothing explains the page to its reader (step 8, docs/design/step-8-clean.md). */
import { useEffect, useRef, useState } from "react";
import { A, LIVE, api } from "../contract.js";
import { MarkIcon, MudHead } from "./Brand.jsx";
import { GateLogotype } from "./Logotype.jsx";
import { SceneCat } from "./SceneCat.jsx";
import { HuntTrack } from "./HuntTrack.jsx";
import { Crop } from "./ui.jsx";
import { SceneArt, SceneGround } from "./GateScene.jsx";
import { WhitelistDialog, canJoinWhitelist } from "./Whitelist.jsx";
import { WalletDialog } from "./Wallet.jsx";
import { Evs, Key, St } from "./ui.jsx";
import { useInvestigate } from "../hooks/useInvestigate.js";
import { looksLikeMint } from "../lib/wallet.js";
import { track } from "../lib/track.js";

const SR_ONLY = { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" };
const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");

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
    return looksLikeMint(mint) ? mint : "";
  } catch {
    return "";
  }
}

/**
 * What a contract field answered: the error, and the one action that can help.
 * @param {{ inv: ReturnType<typeof useInvestigate>, app: object, id: string,
 *           input: { current: HTMLInputElement | null } }} props
 */
export function InvestigateError({ inv, app, id, input }) {
  const { error, action, busy } = inv;
  if (action === "sign-in" && inv.walletOpen) {
    return <WalletDialog app={app} mint={inv.lastMint()} message={error.message}
      onClose={() => inv.setWalletOpen(false)} onSignedIn={inv.resumeAfterSignIn} returnFocus={input} />;
  }
  return (
    <>
      <p className="ca-error" id={`${id}-error`} role="alert" hidden={!error}>
        {error ? error.message : ""}
      </p>
      {action === "sign-in" ? (
        <button className="btn ghost small" type="button" aria-haspopup="dialog" onClick={() => inv.setWalletOpen(true)}>Connect wallet and continue</button>
      ) : null}
      {action === "retry" ? <button className="btn ghost small" type="button" id={`${id}-retry`} disabled={busy} onClick={() => inv.run()}>Try again</button> : null}
    </>
  );
}

function CaseList({ items, where }) {
  return (
    <ul>
      {items.map(c => {
        const query = new URLSearchParams({ case: c.case_id });
        if (c.build_id) query.set("build_id", c.build_id);
        return (
          <li key={c.case_id}>
            <a href={`?${query}`} onClick={() => track("recent_case_opened", { from: where })}>
              <b>{c.symbol ? `$${c.symbol.replace(/^\$/, "")}` : short(c.mint)}</b>
              <span className="muted">{c.name ? ` “${c.name}”` : ""}</span>
              <span className="dim">{` · read ${c.read_at.slice(0, 10)}${c.status === "partial" ? " · with gaps" : ""}`}</span>
            </a>
          </li>
        );
      })}
    </ul>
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
      <CaseList items={items} where={where} />
    </div>
  );
}

export function CaseArchive() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [message, setMessage] = useState("");
  if (typeof api.listRecentCases !== "function") return null;

  async function search(event) {
    event.preventDefault();
    const mint = new FormData(event.currentTarget).get("mint")?.trim() ?? "";
    setResult(null);
    if (!looksLikeMint(mint)) {
      setMessage("Enter a valid Solana mint address.");
      return;
    }
    setMessage("Searching the archive…");
    setBusy(true);
    try {
      const res = await api.listRecentCases(1, { mint });
      if (!res.ok) {
        setMessage(res.error.message);
        return;
      }
      const matches = res.data.filter(item => item.mint === mint && item.build_id);
      setResult(matches);
      setMessage(matches.length ? "Archived case found." : "No finished case for this mint.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="quiet archive" id="archive" aria-labelledby="archive-title">
      <div className="wrap">
        <h2 id="archive-title">Case archive</h2>
        <p>Find a finished investigation by Solana mint. Open archived cases without a wallet.</p>
        <form className="ca-form archive-form" onSubmit={search} autoComplete="off">
          <label className="sr-only" htmlFor="archive-mint">Archived Solana mint</label>
          <input id="archive-mint" name="mint" spellCheck={false} readOnly={busy} placeholder="Paste a Solana mint" />
          <button className="btn ghost" type="submit" disabled={busy}>Search archive</button>
        </form>
        <p className="archive-status" role="status">{message}</p>
        {result?.length ? <div className="recent archive-result"><CaseList items={result} where="archive" /></div> : null}
        <RecentCases where="gate" limit={5} />
      </div>
    </section>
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
 * A new analysis puts its status and the link to the case in place of the contract prompt.
 * @param {{ app: object, onInvestigate: (mint: string) => Promise<{ ok: boolean, error: object | null }>,
 *           onEnter: () => void,
 *           hunt?: { mint: string, message: string, phase: string, done: number } | null, onOpenNow?: () => void }} props
 */
export function Gate({ app, onInvestigate, onEnter, hunt = null, onOpenNow }) {
  const [ready, setReady] = useState(false);
  /* The whitelist opens from its link, and straight away from a shared link to /#whitelist. */
  const [whitelistOpen, setWhitelistOpen] = useState(() => canJoinWhitelist() && typeof location === "object" && location.hash === "#whitelist");
  const whitelistLink = useRef(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const input = useRef(null);
  const inv = useInvestigate({ app, onInvestigate });
  useEffect(() => { track("gate_viewed"); }, []);

  /* One prompt, and two keys for the other ways in: e the example, c a wallet. Never while typing. */
  useEffect(() => {
    const onKey = e => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select")) return;
      if (e.key === "e") { e.preventDefault(); onEnter(); }
      else if (e.key === "c" && app.canSignIn && !app.me.wallet && !app.me.signing) { e.preventDefault(); setConnectOpen(true); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onEnter, app.canSignIn, app.me.wallet, app.me.signing]);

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
          {hunt ? <HuntTrack phase={hunt.phase} done={hunt.done} /> : <SceneCat id="gate-cat" />}
        </SceneArt>
        <SceneGround />
        <p className="gate-pitch" id="gate-pitch">Holders, deployer and linked wallets, with the transaction behind every link.</p>
        <div className="gate-act">
          {hunt ? (
            <div className="hunt-status" id="gate-hunt">
              <p className="hunt-line" id="gate-hunt-status" role="status"><strong>{app.demo ? "Example case" : short(hunt.mint)}</strong><span>{hunt.message}</span></p>
              <button className="btn" type="button" id="gate-open-now" aria-describedby="gate-hunt-status" onClick={onOpenNow}>Open case<span aria-hidden="true">{" →"}</span></button>
            </div>
          ) : (
            <form className="ca-form gate-form" id="gate-form" autoComplete="off" onSubmit={submit}>
              <label htmlFor="gate-ca" className="gate-ask">What is your contract:</label>
              {/* Live: empty (or the contract a wallet app reopened the page with). The mockup keeps the example filled in. */}
              <input id="gate-ca" name="ca" spellCheck={false} ref={input} onChange={inv.clearError} defaultValue={LIVE ? mintFromUrl() : A.mint}
                placeholder={LIVE ? "Paste a Solana token mint" : undefined} />
              <button className="btn" type="submit" disabled={inv.busy}>
                {inv.busy ? "Starting…" : <>{app.canSignIn ? "Investigate" : "Run example"}<span aria-hidden="true">{"  →"}</span></>}
              </button>
            </form>
          )}
          <InvestigateError inv={inv} app={app} id="gate-ca" input={input} />
          <div className="gate-alt">
            {canJoinWhitelist() ? (
              <button className="cmd" type="button" id="gate-whitelist" ref={whitelistLink} aria-haspopup="dialog" onClick={() => setWhitelistOpen(true)}>
                join the whitelist
              </button>
            ) : null}
            <button className="cmd" type="button" id="enter-example" onClick={onEnter}><Key>e</Key> see the example case</button>
            {app.canSignIn ? <a className="cmd" href="#archive">search the public archive</a> : null}
            <a className="cmd" id="gate-proof" href="#proof" aria-label="watch the 28-second proof reel · recorded data">recorded proof reel · 28s</a>
            {/* The survival study: public, no wallet (ADR 0038). */}
            <a className="cmd" id="gate-study" href="launchpads">{LIVE ? "launchpad survival · no wallet" : "launchpad survival · method and recordings"}</a>
            {app.canSignIn && !app.me.wallet ? (
              <button className="cmd" type="button" id="gate-connect" aria-haspopup="dialog" disabled={app.me.signing} onClick={() => setConnectOpen(true)}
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
          {whitelistOpen ? (
            <WhitelistDialog wallet={app.me.wallet ?? ""} returnFocus={whitelistLink} onClose={() => {
              setWhitelistOpen(false);
              if (location.hash === "#whitelist") history.replaceState(null, "", location.pathname + location.search);
            }} />
          ) : null}
          {connectOpen ? (
            <WalletDialog app={app} mint={input.current?.value} onClose={() => setConnectOpen(false)}
              onSignedIn={() => input.current?.focus()} />
          ) : null}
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
        {/* The project's account, where a page's contact goes: at the foot, off the gate's one action. */}
        <a className="foot-x" id="foot-x" href="https://x.com/Sniffer_CO" target="_blank" rel="noopener noreferrer"
          aria-label="Sniffer on X, @Sniffer_CO (opens in a new tab)">@Sniffer_CO on X ↗</a>
        <p className="legal">{LIVE
          ? "Data read from Solana mainnet and public sources; every figure shows when it was read. Case 0142 ($GRAIN) is a fictional demo. Sniffer does not give financial advice or trading recommendations."
          : "The interactive example uses fictional data. The recorded runs above use dated historical data; this hosted build has no live API. Sniffer does not give financial advice or trading recommendations."}</p>
      </div>
    </footer>
  );
}
