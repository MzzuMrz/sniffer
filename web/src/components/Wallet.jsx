/* Sign-in with a browser wallet, once, at the foot of the side column, apart from the index: the session
   is not a node of the case. Three states, each saying what it is: not signed in ("sign in", and what
   that means), waiting for the wallet, and signed in (the address, and "sign out" in plain sight). What
   the wallet may do is said in the prompt's sheet (/). */

import { useId, useLayoutEffect, useRef, useState } from "react";
import { browserWallet, coarsePointer, looksLikeMint, walletDeepLinks } from "../lib/wallet.js";

const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");

function walletPage(mint) {
  const address = mint.trim();
  if (!looksLikeMint(address)) return location.href;
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("mint", address);
  return url.href;
}

/** The same sign-in experience from either contract field and from the account controls. */
export function WalletDialog({ app, mint = "", message, onClose, onSignedIn, returnFocus }) {
  const dialog = useRef(null);
  const active = useRef(false);
  const titleId = useId();
  const messageId = useId();
  const [error, setError] = useState("");
  const available = Boolean(browserWallet());
  const phone = !available && coarsePointer();
  const links = phone ? walletDeepLinks(walletPage(mint)) : null;
  const description = message ?? "Connect a Solana wallet to start new investigations.";

  useLayoutEffect(() => {
    const el = dialog.current;
    active.current = true;
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
    el.querySelector("[data-wallet-primary]")?.focus();
    return () => {
      active.current = false;
      if (el.open) el.close?.();
    };
  }, []);

  function close() {
    active.current = false;
    if (typeof dialog.current.close === "function") dialog.current.close();
    else dialog.current.removeAttribute("open");
    onClose();
    returnFocus?.current?.focus();
  }

  async function connect() {
    setError("");
    const res = await app.signIn();
    if (!active.current) return;
    if (!res.ok) {
      setError(res.message);
      return;
    }
    close();
    onSignedIn?.();
  }

  return (
    <dialog className="wallet-dialog" ref={dialog} aria-labelledby={titleId} aria-describedby={messageId} aria-modal="true"
      onCancel={event => { event.preventDefault(); close(); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Escape") { event.preventDefault(); close(); }
      }}>
      <div className="wallet-dialog-head">
        <h2 id={titleId}>Connect wallet</h2>
        <button className="cmd" type="button" onClick={close}>Close</button>
      </div>
      <p id={messageId}>{description}</p>
      {message && mint ? <p className="wallet-dialog-mint">{mint}</p> : null}
      {available ? (
        <>
          <p className="wallet-dialog-note">Your wallet will ask you to sign a message to verify your address.</p>
          <button className="btn" type="button" data-wallet-primary onClick={connect} disabled={app.me.signing}>
            {app.me.signing ? "Check your wallet…" : message ? "Connect wallet and continue" : "Connect wallet"}
          </button>
        </>
      ) : links ? (
        <>
          <p className="wallet-dialog-note">Open this page in your wallet app.</p>
          <div className="wallet-dialog-actions">
            <a className="btn" data-wallet-primary href={links.phantom} id="open-in-phantom">Open in Phantom</a>
            <a className="btn ghost" href={links.solflare} id="open-in-solflare">Open in Solflare</a>
          </div>
        </>
      ) : (
        <>
          <p className="wallet-dialog-note">No Solana wallet in this browser. Install a wallet extension, then reload this page.</p>
          <a className="btn" data-wallet-primary href="https://phantom.app/download" target="_blank" rel="noreferrer">Get Phantom</a>
        </>
      )}
      <span className="sr-only" role="status">{app.me.signing ? "Check your wallet…" : ""}</span>
      <p className="wallet-dialog-error" role="alert" hidden={!error}>{error}</p>
    </dialog>
  );
}

/**
 * @param {{ app: ReturnType<typeof import("../hooks/useCaseApp.js").useCaseApp> }} props
 */
export function WalletControl({ app }) {
  const [open, setOpen] = useState(false);
  const signIn = useRef(null);
  if (!app.canSignIn) return null;
  const { me } = app;
  return (
    <>
      <section className="wallet" id="wallet-bar" data-state={me.wallet ? "signed-in" : me.signing ? "signing" : "signed-out"} aria-label="Your wallet">
        {me.wallet ? (
          <>
            <p className="wallet-who" title={me.wallet}>
              <span className="wallet-dot" aria-hidden="true">●</span>
              <span className="sr-only">Signed in as </span>{short(me.wallet)}
            </p>
            <button className="cmd wallet-btn" type="button" data-action="sign-out" onClick={app.signOut}>sign out</button>
          </>
        ) : (
          <>
            <p className="wallet-who"><span className="wallet-dot off" aria-hidden="true">○</span>not signed in</p>
            <button className="cmd wallet-btn" type="button" data-action="sign-in" disabled={me.signing} ref={signIn}
              aria-haspopup="dialog" onClick={() => setOpen(true)}
              title="Your wallet signs a message to prove it is yours. No transaction, no funds move.">
              {me.signing ? "check your wallet…" : "sign in"}
            </button>
          </>
        )}
      </section>
      {open ? <WalletDialog app={app} onClose={() => setOpen(false)} returnFocus={signIn} /> : null}
    </>
  );
}
