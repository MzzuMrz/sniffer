import type { AuthStore } from "./store.js";
import type { WalletHistory } from "./wallet-history.js";

/** Rechecked after this long when a wallet had no history: it may have made its first transaction since. */
const RECHECK_FALSE_MS = 600_000;

/**
 * Whether a wallet may take a free analysis: it has at least one earlier transaction (ADR 0022).
 * Cached on the user once true; a false answer is rechecked after 10 minutes. `null`: the history
 * could not be read now, and nobody is let in, or told no, on a guess.
 */
export async function walletEligible(deps: { auth: AuthStore; walletHistory: WalletHistory }, userId: string, wallet: string): Promise<boolean | null> {
  const user = await deps.auth.user(userId);
  if (user?.hasHistory === true) return true;
  if (user?.hasHistory === false && user.historyCheckedAt !== null && Date.now() - user.historyCheckedAt.getTime() < RECHECK_FALSE_MS) return false;
  const answer = await deps.walletHistory.hasHistory(wallet);
  if (answer !== null) await deps.auth.recordHistory(userId, answer, new Date());
  return answer;
}
