/* Asking for a case from a contract field (the gate's and the desk's): busy while it starts, the error
   it answered, and the one action that can help (sign in and ask again, or try again). */
import { useCallback, useRef, useState } from "react";
import { A } from "../contract.js";
import { errorAction } from "../lib/errors.js";
import { track } from "../lib/track.js";
import { looksLikeMint } from "../lib/wallet.js";

/**
 * @param {{ app: { canSignIn: boolean, me: { wallet: string|null } },
 *           onInvestigate: (mint: string) => Promise<{ ok: boolean, error: { code: string, message: string } | null }> }} options
 */
export function useInvestigate({ app, onInvestigate }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [walletOpen, setWalletOpen] = useState(false);
  const last = useRef("");
  const { canSignIn } = app;

  const request = useCallback(async () => {
    /* A new attempt clears the last answer: an old error never sits under a request that is on its way. */
    setError(null);
    setWalletOpen(false);
    setBusy(true);
    try {
      const res = await onInvestigate(last.current);
      setError(res.ok ? null : res.error);
      if (!res.ok) {
        track("error_shown", { code: res.error.code });
        if (res.error.code === "unauthenticated" && canSignIn) {
          setWalletOpen(true);
          track("wallet_prompted");
        }
      }
      return res;
    } finally {
      setBusy(false);
    }
  }, [canSignIn, onInvestigate]);

  const run = (input = last.current) => {
    const mint = input.trim();
    last.current = mint;
    if (!looksLikeMint(mint)) {
      setError({ code: "invalid_mint", message: "That is not a Solana address: use base58, 32 to 44 characters, no 0, O, I or l." });
      return;
    }
    if (canSignIn && !app.me.wallet) {
      setError({ code: "unauthenticated", message: "Connect a wallet to use the mint evaluator." });
      setWalletOpen(true);
      track("wallet_prompted");
      return;
    }
    if (!canSignIn && mint !== A.mint) {
      setError({ code: "demo_mint", message: "This demo only opens the fictional $GRAIN case." });
      return;
    }
    return request();
  };

  const action = error ? errorAction(error.code, { canSignIn }) : null;
  return { busy, error, action, run, resumeAfterSignIn: request, walletOpen, setWalletOpen, clearError: () => setError(null), lastMint: () => last.current };
}
