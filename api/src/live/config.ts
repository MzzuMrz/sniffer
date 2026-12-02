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
 *   sign thousands. Counted in the hour around the wallet's transfer to a case wallet (up to 1,000),
 *   and, for wallets the trace reaches (never the deployer or a holder), from the page of history it
 *   reads (a full page that spans less than its size at that rate: 100 transactions in an hour).
 *
 * Phase 2 (ADR 0018):
 * - tracePageSize 100: one page of getTransactionsForAddress costs 10 credits up to 100 transactions;
 *   fewer would cost the same and cut active wallets (deployers) sooner.
 * - traceMaxReads 40, traceMaxReadsPerWallet 3: at most 400 credits of trace per case; a wallet whose
 *   funding is not in three pages is a busy wallet, and the cut says so.
 * - traceTimeMs 40,000: the trace starts no new round after 40 s, so the module ends within the
 *   PRD's 60 s with what it read and a gap for the rest.
 * - maxLaunches 20: the scan of what the deployer did with its launches takes up to 20 mints.
 * - scanMaxTransactions 10,000: the most one Parsed Events scan reads (20 credits at most).
 * - launchActivityPages 2: up to 200 transactions that moved the earlier launches' tokens.
 *
 * Phase 3 (ADR 0019):
 * - socialTimeMs 30,000: social reads no more captures after 30 s, so the module ends within 60 s
 *   (an archive query can take 25 s, seen live).
 * - socialProfileReads 4, socialPostReads 4: Wayback captures read per case (one to five seconds
 *   each, free); the rest are listed and counted in the coverage, not read.
 * - socialCdxLimit 200: captures listed per query.
 *
 * Launch track record (ADR 0037):
 * - launchActiveVolumePct 1: a day counts as active when its volume reaches 1% of the token's busiest
 *   day; the daily form of meme-autopsy's rule (24 hours each under 1% of the busiest hour), so dust
 *   trades after the market faded do not keep a launch "active".
 * - launchLookedUpPools 3: a token whose pools are not derived (not pump.fun) is read on its 3 most
 *   liquid pools where it is the base token.
 */
export const LIVE_DEFAULTS: LiveConfig = {
  topHolders: 20,
  maxHolderPages: 20,
  firstTransactions: 10,
  tokenTransactions: 100,
  concurrency: 4,
  highActivityPerHour: 100,
  tracePageSize: 100,
  traceMaxReads: 40,
  traceMaxReadsPerWallet: 3,
  traceTimeMs: 40_000,
  maxLaunches: 20,
  scanMaxTransactions: 10_000,
  launchActivityPages: 2,
  socialTimeMs: 30_000,
  socialProfileReads: 4,
  socialPostReads: 4,
  socialCdxLimit: 200,
  launchActiveVolumePct: 1,
  launchLookedUpPools: 3,
};
