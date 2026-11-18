import type { AuthStore } from "./store.js";
import type { WalletHistory } from "./wallet-history.js";

/** Rechecked after this long when a wallet had no history: it may have made its first transaction since. */
const RECHECK_FALSE_MS = 600_000;

/**
 * Whether a wallet may take a free analysis (ADR 0022, ADR 0035): `ok`; `no_history` (no earlier
 * transaction); `too_new` (its first transaction is not before `firstTxBefore`, the free week's
 * start); `null`: the history could not be read now, and nobody is let in, or told no, on a guess.
 *
 * Cached on the user: a wallet's first transaction never changes, so once read it is final. "No
 * history" is rechecked after 10 minutes.
 */
export type Eligibility = "ok" | "no_history" | "too_new";

export async function walletEligible(
  deps: { auth: AuthStore; walletHistory: WalletHistory },
  userId: string,
  wallet: string,
  firstTxBefore: Date | null,
): Promise<Eligibility | null> {
  const user = await deps.auth.user(userId);
  if (user?.hasHistory === true && (firstTxBefore === null || user.firstTxAt !== null)) return judge(user.firstTxAt, firstTxBefore);
  if (user?.hasHistory === false && user.historyCheckedAt !== null && Date.now() - user.historyCheckedAt.getTime() < RECHECK_FALSE_MS) return "no_history";
  const start = await deps.walletHistory.start(wallet);
  if (start === null) return null;
  const firstTxAt = start.kind === "since" ? start.at : null;
  await deps.auth.recordHistory(userId, start.kind === "since", firstTxAt, new Date());
  if (start.kind === "none") return "no_history";
  /* A first transaction without a block time cannot be dated: unreadable, when the date matters. */
  if (firstTxAt === null && firstTxBefore !== null) return null;
  return judge(firstTxAt, firstTxBefore);
}

function judge(firstTxAt: Date | null, firstTxBefore: Date | null): Eligibility {
  if (firstTxBefore === null) return "ok";
  return firstTxAt !== null && firstTxAt.getTime() < firstTxBefore.getTime() ? "ok" : "too_new";
}
