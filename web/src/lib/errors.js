/* What a failed request lets the reader do next. Every error shows its message (the API words it,
   and a code the page does not know still has one); this adds the one action that can help, if any.
   Codes: web/js/mock-api.js and the real API's (docs/backend/api-changelog.md). */

/** Errors that pass: the same request can work a moment later. */
const PASSING = new Set(["network", "history_unavailable", "chain_unavailable", "rate_limited", "internal"]);

/**
 * @param {string} code  the error's code
 * @param {{ canSignIn: boolean }} can  what this page can do (sign in only on the real API)
 * @returns {"sign-in" | "retry" | null}  "sign-in": sign in, then ask again; "retry": ask again; null: the
 *   message is all there is (an invalid address, a wallet or a week without free analyses, the day's
 *   cap, which says when it resets)
 */
export function errorAction(code, can) {
  if (code === "unauthenticated") return can.canSignIn ? "sign-in" : null;
  if (PASSING.has(code)) return "retry";
  return null;
}
