/* What a failed request lets the reader do next (audit of 2026-11-17: most errors were a dead end). */
import { describe, expect, it } from "vitest";
import { errorAction } from "../src/lib/errors.js";

describe("the action an error offers", () => {
  it("asks for the wallet where a wallet is the way on, and only where the page can sign in", () => {
    expect(errorAction("unauthenticated", { canSignIn: true })).toBe("sign-in");
    expect(errorAction("unauthenticated", { canSignIn: false })).toBeNull();
  });

  it("offers to try again when the failure passes", () => {
    for (const code of ["network", "history_unavailable", "chain_unavailable", "rate_limited", "internal"]) {
      expect(errorAction(code, { canSignIn: true }), code).toBe("retry");
    }
  });

  it("offers nothing a retry cannot fix: the message says what to do or when", () => {
    for (const code of ["invalid_mint", "wallet_not_eligible", "free_analysis_used", "quota_exhausted", "daily_limit_reached", "limit_reached", "some_new_code"]) {
      expect(errorAction(code, { canSignIn: true }), code).toBeNull();
    }
  });
});
