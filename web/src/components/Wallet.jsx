/* Sign-in with a browser wallet, where people look for it: the page header and the case bar. Three
   states, each saying what it is: not signed in ("Sign in with wallet", and what that means), waiting
   for the wallet, and signed in (the address, what it may do, and a separate "Sign out"). */

const short = a => (a && a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a || "");

/**
 * What a signed-in wallet may do, in a few words, as the API says it: never a free analysis the API
 * would refuse (a wallet without history, a free week that is over or taken; C28).
 */
export function allowance(me, quota) {
  if (me.admin) return "admin · no limits";
  if (me.freeUsed) return "free analysis used";
  if (me.eligible === false) return "new wallet · no free analysis";
  if (quota && (!quota.open || quota.left === 0)) return "no free analyses left";
  return "1 free analysis";
}

/**
 * @param {{ app: { canSignIn: boolean, me: { wallet: string|null, admin?: boolean, freeUsed: boolean, error: string, signing?: boolean },
 *                  signIn: () => Promise<unknown>, signOut: () => Promise<void> }, where: "header" | "bar" }} props
 */
export function WalletControl({ app, where }) {
  if (!app.canSignIn) return null;
  const { me } = app;
  const id = where === "header" ? "wallet-header" : "wallet-bar";
  if (me.wallet) {
    return (
      <div className="wallet" id={id} data-state="signed-in">
        <span className="wallet-who" title={me.wallet}>
          <span className="dot" aria-hidden="true" />
          <span><span className="wide-only">Signed in </span><b>{short(me.wallet)}</b></span>
          <span className={`pill${me.admin ? " solid" : ""}`}>{allowance(me, app.quota)}</span>
        </span>
        <button className="btn ghost small" type="button" data-action="sign-out" onClick={app.signOut}>Sign out</button>
      </div>
    );
  }
  return (
    <div className="wallet" id={id} data-state={me.signing ? "signing" : "signed-out"}>
      <button className="btn small" type="button" data-action="sign-in" disabled={me.signing} onClick={app.signIn}
        title="Your wallet signs a message to prove it is yours. No transaction, no funds move.">
        {me.signing ? "Check your wallet…" : <><span className="wide-only">Sign in with wallet</span><span className="narrow-only">Sign in</span></>}
      </button>
      {where === "header" ? <span className="wallet-hint wide-only">signs a message · no transaction</span> : null}
      {me.error ? (
        <span className="wallet-error" role="alert">
          {me.error}
          {me.error.startsWith("No Solana wallet") ? <> <a href="https://phantom.app/download" target="_blank" rel="noreferrer">Get Phantom</a></> : null}
        </span>
      ) : null}
    </div>
  );
}
