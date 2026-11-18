import { isDayCapRefusal } from "../providers/errors.js";
import type { HeliusClient } from "../providers/helius.js";

/**
 * When a wallet started (docs/tokenomics.md section 1, ADR 0035): `none` if it has no transaction,
 * else the block time of its first one (null when the chain gives none for it).
 */
export type WalletStart = { kind: "none" } | { kind: "since"; at: Date | null };

/**
 * Anti-bot rule of the free week: a wallet enters the queue only if it has an earlier transaction,
 * and, with FREE_WALLET_FIRST_TX_BEFORE, only if its first one came before that instant. `null`: it
 * could not be read (the caller says so and does not let the wallet in on a guess). Today's credit
 * cap is not "could not be read": it throws the provider's refusal, and the caller says when the cap
 * resets (C29).
 */
export interface WalletHistory {
  start(wallet: string): Promise<WalletStart | null>;
}

/** One page of one signature, oldest first, through the metered provider layer (10 credits). */
export class HeliusWalletHistory implements WalletHistory {
  constructor(private readonly helius: HeliusClient) {}

  async start(wallet: string): Promise<WalletStart | null> {
    try {
      const page = await this.helius.signatures(wallet, { sortOrder: "asc", limit: 1 }, { module: "cases" });
      const first = page.data.data[0];
      if (first === undefined) return { kind: "none" };
      return { kind: "since", at: first.blockTime === null ? null : new Date(first.blockTime * 1000) };
    } catch (error) {
      if (isDayCapRefusal(error)) throw error;
      return null;
    }
  }
}

/** What `true` means to FixedWalletHistory: a wallet in use long before any free week. */
export const SEASONED_SINCE = new Date("2021-01-01T00:00:00Z");

/**
 * For demo mode and tests: a fixed answer per wallet. `true`: in use since SEASONED_SINCE; `false`:
 * no transaction; a Date: its first transaction; `null`: unreadable.
 */
export class FixedWalletHistory implements WalletHistory {
  constructor(private readonly answers: Map<string, boolean | Date | null>, private readonly fallback: boolean | Date | null = false) {}

  start(wallet: string): Promise<WalletStart | null> {
    const answer = this.answers.has(wallet) ? (this.answers.get(wallet) ?? null) : this.fallback;
    if (answer === null) return Promise.resolve(null);
    if (answer === false) return Promise.resolve({ kind: "none" });
    return Promise.resolve({ kind: "since", at: answer === true ? SEASONED_SINCE : answer });
  }
}
