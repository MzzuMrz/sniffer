/* The whitelist (C40, ADR 0044): an email and a Solana wallet, posted to the API, which stores them in
   Postgres. Only the real API has the route: the mock and the static build show no way in. The dialog is
   the wallet dialog's (same frame, same close), with a two-field form and one filled button. */

import { useId, useLayoutEffect, useRef, useState } from "react";
import { api } from "../contract.js";
import { looksLikeMint } from "../lib/wallet.js";

/** Whether this page can take whitelist sign-ups (the real API's client has the method). */
export const canJoinWhitelist = () => typeof api.joinWhitelist === "function";

const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BAD_EMAIL = "Enter a valid email address.";
const BAD_WALLET = "That is not a Solana wallet address: use base58, 32 to 44 characters, no 0, O, I or l.";

/** What is wrong with the two fields before anything is sent, by field; null when both look right. */
export function whitelistProblem(email, wallet) {
  const mail = email.trim();
  if (!EMAIL.test(mail) || mail.length > 254) return { field: "email", message: BAD_EMAIL };
  if (!looksLikeMint(wallet.trim())) return { field: "wallet", message: BAD_WALLET };
  return null;
}

export function WhitelistDialog({ wallet = "", onClose, returnFocus }) {
  const dialog = useRef(null);
  const active = useRef(false);
  const titleId = useId();
  const noteId = useId();
  const errorId = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const [joined, setJoined] = useState("");

  useLayoutEffect(() => {
    const el = dialog.current;
    active.current = true;
    if (typeof el.showModal === "function") el.showModal();
    else el.setAttribute("open", "");
    el.querySelector("#whitelist-email")?.focus();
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

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = form.elements.email.value;
    const address = form.elements.wallet.value;
    const local = whitelistProblem(email, address);
    setProblem(local);
    if (local) {
      form.elements[local.field].focus();
      return;
    }
    setBusy(true);
    const res = await api.joinWhitelist({ email: email.trim(), wallet: address.trim() });
    if (!active.current) return;
    setBusy(false);
    if (res.ok) {
      setJoined(address.trim());
      return;
    }
    const field = /wallet/i.test(res.error?.message ?? "") ? "wallet" : "email";
    setProblem({ field: res.error?.code === "bad_request" ? field : null, message: res.error?.message || "The whitelist did not answer. Try again." });
  }

  const invalid = field => (problem?.field === field ? { "aria-invalid": "true", "aria-describedby": errorId } : {});

  return (
    <dialog className="wallet-dialog whitelist-dialog" id="whitelist-dialog" ref={dialog} aria-labelledby={titleId} aria-describedby={noteId} aria-modal="true"
      onCancel={event => { event.preventDefault(); close(); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Escape") { event.preventDefault(); close(); }
      }}>
      <div className="wallet-dialog-head">
        <h2 id={titleId}>Join the whitelist</h2>
        <button className="cmd" type="button" onClick={close}>Close</button>
      </div>
      {joined ? (
        <>
          <p role="status" id="whitelist-joined">{`You're on the list with ${short(joined)}.`}</p>
          <button className="btn" type="button" onClick={close} autoFocus>Done</button>
        </>
      ) : (
        <form className="whitelist-form" id="whitelist-form" noValidate onSubmit={submit}>
          <p className="wallet-dialog-note" id={noteId}>An email to reach you and the Solana wallet to add. No signature, no transaction.</p>
          <label htmlFor="whitelist-email">Email</label>
          <input id="whitelist-email" name="email" type="email" inputMode="email" autoComplete="email" maxLength={254} required
            onChange={() => problem && setProblem(null)} {...invalid("email")} />
          <label htmlFor="whitelist-wallet">Solana wallet</label>
          <input id="whitelist-wallet" name="wallet" autoComplete="off" spellCheck={false} autoCapitalize="off" required defaultValue={wallet}
            placeholder="Your wallet address" onChange={() => problem && setProblem(null)} {...invalid("wallet")} />
          <p className="wallet-dialog-error" id={errorId} role="alert" hidden={!problem}>{problem?.message}</p>
          <button className="btn" type="submit" disabled={busy}>{busy ? "Joining…" : "Join the whitelist"}</button>
        </form>
      )}
    </dialog>
  );
}
