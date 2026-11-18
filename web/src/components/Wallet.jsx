/* Sign-in with a browser wallet, once, at the foot of the side column, apart from the index: the session
   is not a node of the case. Three states, each saying what it is: not signed in ("sign in", and what
   that means), waiting for the wallet, and signed in (the address, and "sign out" in plain sight). What
   the wallet may do is said in the prompt's sheet (/). */

const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");

/**
 * @param {{ app: { canSignIn: boolean, me: { wallet: string|null, error: string, signing?: boolean },
 *                  signIn: () => Promise<unknown>, signOut: () => Promise<void> } }} props
 */
export function WalletControl({ app }) {
  if (!app.canSignIn) return null;
  const { me } = app;
  if (me.wallet) {
    return (
      <section className="wallet" id="wallet-bar" data-state="signed-in" aria-label="Your wallet">
        <p className="wallet-who" title={me.wallet}>
          <span className="wallet-dot" aria-hidden="true">●</span>
          <span className="sr-only">Signed in as </span>{short(me.wallet)}
        </p>
        <button className="cmd wallet-btn" type="button" data-action="sign-out" onClick={app.signOut}>sign out</button>
      </section>
    );
  }
  return (
    <section className="wallet" id="wallet-bar" data-state={me.signing ? "signing" : "signed-out"} aria-label="Your wallet">
      <p className="wallet-who"><span className="wallet-dot off" aria-hidden="true">○</span>not signed in</p>
      <button className="cmd wallet-btn" type="button" data-action="sign-in" disabled={me.signing} onClick={app.signIn}
        title="Your wallet signs a message to prove it is yours. No transaction, no funds move.">
        {me.signing ? "check your wallet…" : "sign in"}
      </button>
      {me.error ? (
        <p className="wallet-error" role="alert">
          {me.error}
          {me.error.startsWith("No Solana wallet") ? <> <a href="https://phantom.app/download" target="_blank" rel="noreferrer">Get Phantom</a></> : null}
        </p>
      ) : null}
    </section>
  );
}
