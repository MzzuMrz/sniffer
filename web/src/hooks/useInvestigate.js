/* Asking for a case from a contract field (the gate's and the desk's): busy while it starts, the error
   it answered, and the one action that can help (sign in and ask again, or try again). */
import { useCallback, useRef, useState } from "react";
import { errorAction } from "../lib/errors.js";
import { track } from "../lib/track.js";

/**
 * @param {{ app: { canSignIn: boolean, signIn: () => Promise<{ ok: boolean, message?: string }> },
 *           onInvestigate: (mint: string) => Promise<{ ok: boolean, error: { code: string, message: string } | null }> }} options
 */
export function useInvestigate({ app, onInvestigate }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const last = useRef("");
  const { canSignIn, signIn } = app;

  /** Asks for the case of `mint` (by default, the last one asked for: "try again"). */
  const run = useCallback(async (mint = last.current) => {
    last.current = mint;
    /* A new attempt clears the last answer: an old error never sits under a request that is on its way. */
    setError(null);
    setBusy(true);
    try {
      const res = await onInvestigate(mint);
      setError(res.ok ? null : res.error);
      if (!res.ok) {
        track("error_shown", { code: res.error.code });
        if (res.error.code === "unauthenticated") track("wallet_prompted");
      }
      return res;
    } finally {
      setBusy(false);
    }
  }, [onInvestigate]);

  /** A new token needs a signed-in wallet: sign in, then ask again for the same contract. */
  const signInAndRetry = useCallback(async () => {
    const res = await signIn();
    if (res.ok) return run();
    setError({ code: "wallet", message: res.message });
    return res;
  }, [signIn, run]);

  const action = error ? errorAction(error.code, { canSignIn }) : null;
  return { busy, error, action, run, signInAndRetry, lastMint: () => last.current };
}
