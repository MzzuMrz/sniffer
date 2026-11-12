import type { LiveConfig } from "./live-source.js";

/**
 * How much of a case live mode reads, and why each number (ADR 0017):
 * - topHolders 20: the holder map shows holders of 2% or more and linked ones; 20 covers them in a
 *   typical pump.fun coin, at about 20 credits per wallet.
 * - maxHolderPages 20: 200,000 token accounts, far above a pump.fun coin; beyond, a gap says so.
 * - firstTransactions 10: a wallet's funding is in its first transactions (research/prd-answers.md, 9).
 * - tokenTransactions 100: one page of getTransactionsForAddress (10 credits) of the wallet's latest
 *   token activity; older direct transfers are not seen, and engine.md says so.
 * - concurrency 4: with HELIUS_RPS 8, four wallets at once keep each request under the rate limit.
 * - highActivityPerHour 100: a person does not sign 100 transactions in one hour; exchange hot wallets
 *   sign thousands. Counted in the hour around the wallet's transfer to a case wallet (up to 1,000).
 */
export const LIVE_DEFAULTS: LiveConfig = {
  topHolders: 20,
  maxHolderPages: 20,
  firstTransactions: 10,
  tokenTransactions: 100,
  concurrency: 4,
  highActivityPerHour: 100,
};
