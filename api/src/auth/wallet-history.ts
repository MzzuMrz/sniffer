import { isDayCapRefusal } from "../providers/errors.js";
import type { HeliusClient } from "../providers/helius.js";

/**
 * Anti-bot rule of the free week (docs/tokenomics.md, section 1): a wallet enters the queue only if
 * it has at least one earlier transaction. `null`: it could not be read (the caller says so and
 * does not let the wallet in on a guess). Today's credit cap is not "could not be read": it throws
 * the provider's refusal, and the caller says when the cap resets (C29).
 */
export interface WalletHistory {
  hasHistory(wallet: string): Promise<boolean | null>;
}

/** One page of one signature, newest first, through the metered provider layer (10 credits). */
export class HeliusWalletHistory implements WalletHistory {
  constructor(private readonly helius: HeliusClient) {}

  async hasHistory(wallet: string): Promise<boolean | null> {
    try {
      const page = await this.helius.signatures(wallet, { sortOrder: "desc", limit: 1 }, { module: "cases" });
      return page.data.data.length > 0;
    } catch (error) {
      if (isDayCapRefusal(error)) throw error;
      return null;
    }
  }
}

/** For demo mode and tests: a fixed answer per wallet. */
export class FixedWalletHistory implements WalletHistory {
  constructor(private readonly answers: Map<string, boolean | null>, private readonly fallback: boolean | null = false) {}

  hasHistory(wallet: string): Promise<boolean | null> {
    return Promise.resolve(this.answers.has(wallet) ? (this.answers.get(wallet) ?? null) : this.fallback);
  }
}
