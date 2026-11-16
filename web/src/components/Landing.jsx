/* The static parts of the landing: nav, hero, strip, module table, principles and footer. */
import { useRef, useState } from "react";
import { A, LIVE, MODULES } from "../contract.js";
import { FootMark, HeroMark, MarkIcon, Wordmark } from "./Brand.jsx";
import { WalletControl } from "./Wallet.jsx";

const SR_ONLY = { position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" };

export function SiteHeader({ app }) {
  return (
    <header className="nav">
      <div className="wrap">
        <a href="#top" className="brand" aria-label="Threadline home"><MarkIcon /><Wordmark /></a>
        <nav aria-label="Sections">
          <a href="#modules">Modules</a>
          <a href="#spot">Spot the cluster</a>
          <a href="#demo">Demo</a>
          <a href="#principles">Principles</a>
        </nav>
        {app && app.canSignIn ? <WalletControl app={app} where="header" /> : <a className="btn" href="#demo">Open the demo</a>}
      </div>
    </header>
  );
}

/**
 * @param {{ onInvestigate: (mint: string) => Promise<{ ok: boolean, error: { code: string, message: string } | null }>,
 *           wallet?: { canSignIn: boolean, signIn: () => Promise<{ ok: boolean, message?: string }> } }} props
 */
export function Hero({ onInvestigate, wallet }) {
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
    const res = await wallet.signIn();
    if (res.ok) run();
    else setError({ code: "wallet", message: res.message });
  }
  const needsWallet = error && error.code === "unauthenticated" && wallet && wallet.canSignIn;

  return (
    <section className="hero">
      <div className="wrap">
        <div>
          <span className="label">Solana · pump.fun · research, not trading</span>
          <h1>Onchain research, in one place.</h1>
          <p className="lede">Paste a contract. Threadline puts the token, its holders, its deployer and the public accounts linked to it into one case file, with the evidence behind every connection.</p>
          <form className="ca-form" id="ca-form" autoComplete="off" onSubmit={submit}>
            <span className="prompt" aria-hidden="true">&gt;</span>
            <label htmlFor="ca" className="sr" style={SR_ONLY}>Contract address</label>
            {/* Live: empty, so nobody analyzes the fictional demo token by accident. The mockup keeps it filled in. */}
            <input id="ca" name="ca" spellCheck={false} defaultValue={LIVE ? "" : A.mint} ref={input}
              placeholder={LIVE ? "Paste a pump.fun contract (it ends in pump)" : undefined} />
            <button className="btn" type="submit" disabled={busy}>{busy ? "Starting…" : "Investigate"}</button>
          </form>
          <p className="ca-error" id="ca-error" role="alert" hidden={!error}>{error ? error.message : ""}</p>
          {needsWallet ? <button className="btn ghost small" type="button" id="ca-signin" onClick={signInAndRetry}>Connect wallet and continue</button> : null}
          <p className="fine">{LIVE
            ? "Public data only. Reopening an analyzed token is free; a new analysis needs a wallet that signs a message, never a transaction."
            : "No wallet connection. Public data only. This page is a mockup that runs on one fictional token."}</p>
        </div>
        <div className="mark-stage bracketed">
          <HeroMark />
        </div>
      </div>
    </section>
  );
}

export function Strip() {
  return (
    <div className="strip" aria-label="What Threadline replaces">
      <div className="wrap">
        <div className="cell"><b>Holder maps</b><span>who holds, who is linked</span></div>
        <div className="cell"><b>Security scanners</b><span>authorities, fees, liquidity</span></div>
        <div className="cell"><b>Explorers</b><span>transactions, one by one</span></div>
        <div className="cell"><b>Social archives</b><span>renames, deleted posts</span></div>
        <div className="cell into"><b>One case file</b><span>cross-checked, with sources</span></div>
      </div>
    </div>
  );
}

/** The nine modules; a row opens that module in the demo. */
export function ModulesSection({ onPick }) {
  const onKey = (e, id) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(id); }
  };
  return (
    <section className="block" id="modules">
      <div className="wrap">
        <div className="sec-head">
          <h2>Nine modules that tell one story.</h2>
          <p>Every module reads the same addresses, amounts and dates, so a finding in one is a lead in the next. Unknown and incomplete data stays on screen, marked as such.</p>
        </div>
        <div className="table-scroll">
          <table className="term modules" id="module-table">
            <thead><tr><th>#</th><th>Module</th><th>Answers</th><th>In the demo</th></tr></thead>
            <tbody>
              {MODULES.map((m, i) => (
                <tr key={m.id} className="go" data-mod={m.id} tabIndex={0} onClick={() => onPick(m.id)} onKeyDown={e => onKey(e, m.id)}>
                  <td>{`0${i + 1}`}</td><td>{m.name}</td><td>{m.answers}</td><td>{m.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export function Principles() {
  return (
    <section className="block" id="principles">
      <div className="wrap">
        <div className="sec-head">
          <h2>How Threadline handles evidence.</h2>
          <p>Research tools are easy to over-read. These rules hold in every module.</p>
        </div>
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

export function SiteFooter() {
  return (
    <footer>
      <div className="wrap">
        <FootMark />
        <Wordmark />
        <p className="tag-line">Onchain research, in one place.</p>
        <p className="legal">{LIVE
          ? "Data read from Solana mainnet and public sources; every figure shows when it was read. Case 0142 ($GRAIN) is a fictional demo. Threadline does not give financial advice or trading recommendations."
          : "Product mockup. No live integrations. All tokens, addresses, accounts, amounts and dates are fictional. Threadline does not give financial advice or trading recommendations."}</p>
      </div>
    </footer>
  );
}
