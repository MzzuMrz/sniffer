/* Sign-in with a browser wallet, once, at the right end of the case bar. Three states, each saying
   what it is: not signed in ("sign in", and what that means), waiting for the wallet, and signed in
   (the address and a separate "sign out"). What the wallet may do is said in the prompt's sheet (/). */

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
      <div className="wallet" id="wallet-bar" data-state="signed-in">
        <span className="wallet-who" title={me.wallet}>{short(me.wallet)}</span>
        <button className="cmd" type="button" data-action="sign-out" onClick={app.signOut}>sign out</button>
      </div>
    );
  }
  return (
    <div className="wallet" id="wallet-bar" data-state={me.signing ? "signing" : "signed-out"}>
      <button className="cmd" type="button" data-action="sign-in" disabled={me.signing} onClick={app.signIn}
        title="Your wallet signs a message to prove it is yours. No transaction, no funds move.">
        {me.signing ? "check your wallet…" : "sign in"}
      </button>
      {me.error ? (
        <span className="wallet-error" role="alert">
          {me.error}
          {me.error.startsWith("No Solana wallet") ? <> <a href="https://phantom.app/download" target="_blank" rel="noreferrer">Get Phantom</a></> : null}
        </span>
      ) : null}
    </div>
  );
}
