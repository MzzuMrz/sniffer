import { z } from "zod";
import {
  addressSchema,
  aliasSchema,
  daySchema,
  evidenceKeySchema,
  instantSchema,
  moduleSchema,
  rawSchema,
  signatureSchema,
  slotSchema,
  sourceIdSchema,
  usdValueSchema,
} from "./primitives.js";

/**
 * The facts of a case: what the sources returned, raw, each with its source and read time
 * (rule 5). This is the only input of the engine (src/engine). Nothing in here is a conclusion:
 * links, groups, findings and gaps are what the engine derives from it.
 */

const read = { source: sourceIdSchema, read_at: instantSchema };

export const custodyFactSchema = z.strictObject({
  category: z.enum(["pool", "vesting", "lock", "multisig", "service", "unknown"]),
  token_account: addressSchema,
  token_authority: addressSchema,
  owner_program: addressSchema,
  controller_program: addressSchema.optional(),
  contract: addressSchema.optional(),
  account_reads: z.array(z.strictObject({ account: addressSchema, slot: slotSchema, read_at: instantSchema })).optional(),
  beneficiary: addressSchema.optional(),
  sender: addressSchema.optional(),
  start: instantSchema.optional(),
  cliff: instantSchema.optional(),
  end: instantSchema.optional(),
  deposited_raw: rawSchema.optional(),
  escrow_balance_raw: rawSchema.optional(),
  protocol_fees_remaining_raw: rawSchema.optional(),
  pausable: z.boolean().optional(),
  rate_change_allowed: z.boolean().optional(),
  withdrawn_raw: rawSchema.optional(),
  withdrawable_raw: rawSchema.optional(),
  locked_raw: rawSchema.optional(),
  cancelable_by_sender: z.boolean().optional(),
  cancelable_by_recipient: z.boolean().optional(),
  transferable_by_sender: z.boolean().optional(),
  transferable_by_recipient: z.boolean().optional(),
  detail: z.string(),
  ...read,
});
export type CustodyFact = z.infer<typeof custodyFactSchema>;

/** A label of an address, always with the source that gives it (rule 7). */
export const labelFactSchema = z.strictObject({
  label: z.string().min(1),
  /** exchange, bridge, pool, launchpad, program, market_maker… as the source categorises it. */
  category: z.string().min(1),
  label_source: sourceIdSchema,
  read_at: instantSchema,
});
export type LabelFact = z.infer<typeof labelFactSchema>;

export const walletFactSchema = z.strictObject({
  address: addressSchema,
  labels: z.array(labelFactSchema),
  custody: custodyFactSchema.optional(),
  /** First transaction that references the wallet. */
  first_seen_at: instantSchema.optional(),
  /** Total transactions that reference the wallet, as counted by a source. */
  tx_count: z.strictObject({ value: z.number().int().nonnegative(), ...read }).optional(),
});
export type WalletFact = z.infer<typeof walletFactSchema>;

export const moveFactSchema = z.strictObject({
  from: addressSchema,
  to: addressSchema,
  asset: z.union([z.literal("SOL"), addressSchema]),
  raw: rawSchema,
  /** Stable execution position within this signature, including inner instructions. */
  instruction: z.string().optional(),
  operation: z.enum(["transfer", "buy", "sell", "quote", "fee", "custody", "migration"]).optional(),
  market_operation_unverified: z.boolean().optional(),
  source_account: addressSchema.optional(),
  destination_account: addressSchema.optional(),
});
export type MoveFact = z.infer<typeof moveFactSchema>;

export const tradeFactSchema = z.strictObject({
  instruction: z.string(),
  trader: addressSchema,
  market: addressSchema,
  mint: addressSchema,
  side: z.enum(["buy", "sell"]),
  token_raw: rawSchema,
  quote_asset: z.union([z.literal("SOL"), addressSchema]),
  quote_raw: rawSchema.nullable(),
  basis: z.enum(["matched_transfers", "pump_event"]),
  virtual_sol_reserves: rawSchema.optional(),
  virtual_token_reserves: rawSchema.optional(),
});
export type TradeFact = z.infer<typeof tradeFactSchema>;

export const transactionKindSchema = z.enum([
  "transfer",
  "swap",
  "create",
  "migrate",
  "liquidity_add",
  "liquidity_remove",
  "bridge_deposit",
]);
export type TransactionKind = z.infer<typeof transactionKindSchema>;

export const transactionFactSchema = z.strictObject({
  signature: signatureSchema,
  at: instantSchema,
  slot: slotSchema,
  transaction_index: z.number().int().nonnegative().optional(),
  kind: transactionKindSchema,
  fee_payer: addressSchema,
  fee_lamports: z.number().int().nonnegative(),
  moves: z.array(moveFactSchema),
  execution_status: z.enum(["succeeded", "failed"]).optional(),
  parsing_gaps: z.array(z.string().min(1)).optional(),
  trades: z.array(tradeFactSchema).optional(),
  programs: z.array(addressSchema).optional(),
  protocol_actions: z.array(z.string()).optional(),
  native_balances: z.array(z.strictObject({ account: addressSchema, pre: rawSchema, post: rawSchema })).optional(),
  initial_supply_raw: rawSchema.optional(),
  token_balances: z.array(z.strictObject({ owner: addressSchema, asset: addressSchema, pre: rawSchema, post: rawSchema })).optional(),
  account_token_balances: z.array(z.strictObject({ account: addressSchema, owner: addressSchema, asset: addressSchema, pre: rawSchema.nullable(), post: rawSchema.nullable() })).optional(),
  custody_contracts: z.array(addressSchema).optional(),
  native_accounting: z.array(z.strictObject({ account: addressSchema, transfer_in: rawSchema, transfer_out: rawSchema, rent_paid: rawSchema, close_received: rawSchema, wrapped: rawSchema, fees: rawSchema, protocol_credit: rawSchema.optional(), protocol_debit: rawSchema.optional(), wsol_in: rawSchema.optional(), wsol_out: rawSchema.optional(), unexplained: z.string().regex(/^-?\d+$/) })).optional(),
  ...read,
});
export type TransactionFact = z.infer<typeof transactionFactSchema>;

/**
 * An inflow seen in a wallet's transfer summary whose transaction was not fetched: the day and
 * the amount are known, the signature and the time of day are not.
 */
export const inflowSummarySchema = z.strictObject({
  to: addressSchema,
  from: addressSchema,
  asset: z.literal("SOL"),
  raw: rawSchema,
  day: daySchema,
  ...read,
});
export type InflowSummary = z.infer<typeof inflowSummarySchema>;

export const holdingFactSchema = z.strictObject({ owner: addressSchema, raw: rawSchema, ...read });
export type HoldingFact = z.infer<typeof holdingFactSchema>;

export const tokenFactSchema = z.strictObject({
  mint: addressSchema,
  name: z.string().min(1),
  symbol: z.string().min(1),
  decimals: z.number().int().nonnegative(),
  supply_raw: rawSchema,
  token_program: addressSchema,
  /**
   * The launchpad whose program ran in the creation transaction (ADR 0036): "pump.fun", "MetaDAO"…
   * Null when none Sniffer knows did: a mint created directly, or through a launchpad not listed.
   */
  launchpad: z.string().min(1).nullable(),
  created_at: instantSchema,
  /** The transaction that created the token: the pump.fun create, or the mint's initialization. */
  create_signature: signatureSchema,
  /** pump.fun: the create's signing user. Any other token: the wallet that signed and paid for the mint's creation. */
  creator: addressSchema,
  /** pump.fun only: the coin's bonding curve. Null for a token not launched on pump.fun. */
  bonding_curve: addressSchema.nullable(),
  migrated_at: instantSchema.nullable(),
  migrate_signature: signatureSchema.nullable(),
  pool: addressSchema.nullable(),
  lp_burned: z.boolean().nullable(),
  /** Off-chain metadata links at creation. */
  links: z.strictObject({ website: z.string().optional(), x: z.string().optional(), telegram: z.string().optional() }),
  ...read,
});
export type TokenFact = z.infer<typeof tokenFactSchema>;

/** A read of an account at a slot: what it said (`observed`), or that the read failed. */
export const accountReadSchema = z.strictObject({
  account: addressSchema,
  kind: z.enum(["mint", "metadata"]),
  slot: slotSchema.nullable(),
  outcome: z.enum(["ok", "timeout", "rate_limited", "error"]),
  detail: z.string().optional(),
  observed: z.strictObject({
    mint_authority: addressSchema.nullable().optional(),
    freeze_authority: addressSchema.nullable().optional(),
    is_mutable: z.boolean().optional(),
    name: z.string().optional(),
    symbol: z.string().optional(),
    invalid_utf8: z.boolean().optional(),
    /** Owner program of the mint and its Token-2022 extensions, if any. */
    owner_program: addressSchema.optional(),
    extensions: z.array(z.string()).optional(),
  }),
  ...read,
});
export type AccountRead = z.infer<typeof accountReadSchema>;

/**
 * A stretch of a wallet's history that was read in full: every transaction of the wallet from
 * `from` to `to`. `from: null` reaches back to its first transaction, `to: null` up to the read.
 * Live facts carry these, and the trace only concludes over what they cover ("no inflow" needs the
 * history read back to the start). Fixture facts (GRAIN, B, C) carry none: their transactions are
 * all there is (a closed world).
 */
export const historyReadSchema = z.strictObject({
  wallet: addressSchema,
  from: instantSchema.nullable(),
  to: instantSchema.nullable(),
  includes_failed: z.boolean().optional(),
  fee_coverage_gap: z.string().optional(),
  excluded_transactions: z.array(z.strictObject({ signature: z.string(), at: instantSchema, detail: z.string() })).optional(),
  gaps: z.array(z.string()).optional(),
  ...read,
});
export type HistoryRead = z.infer<typeof historyReadSchema>;

/** A read of a source that is not an account or a transaction, and how it ended. */
export const sourceReadSchema = z.strictObject({
  module: moduleSchema,
  /** What was read: "profile history and mentions", "third-party score", "archive captures". */
  what: z.string().min(1),
  /**
   * `budget`: not asked, because the case's credit budget was spent (never an error). `truncated`:
   * read up to a limit of ours (pages, transactions scanned), and what lies past it is not read.
   * `not_queried`: a source this deployment does not ask (off until its terms allow it; hardening B15).
   */
  outcome: z.enum(["ok", "not_found", "timeout", "rate_limited", "error", "budget", "truncated", "not_queried"]),
  detail: z.string().min(1),
  ...read,
});
export type SourceRead = z.infer<typeof sourceReadSchema>;

export const marketFieldSchema = z.enum([
  "market_cap_usd",
  "volume_24h_usd",
  "liquidity_usd",
  "holder_count",
  "observed_holder_count",
  "peak_market_cap_usd",
  "market_active_days",
]);
export type MarketField = z.infer<typeof marketFieldSchema>;

export const marketReadingSchema = z.strictObject({
  field: marketFieldSchema,
  value: usdValueSchema,
  /** When the value happened, for values that are not "now" (a peak). */
  at: instantSchema.optional(),
  /** The pool a liquidity value is for. */
  pool: addressSchema.optional(),
  ...read,
});
export type MarketReading = z.infer<typeof marketReadingSchema>;

/** A score computed by a third party (rule 6: never our own), with what it measures. */
export const scoreFactSchema = z.strictObject({
  provider: z.string().min(1),
  value: z.number(),
  scale: z.number().positive(),
  /** What the provider scores, in its own terms. */
  measures: z.array(z.string().min(1)).min(1),
  /** What it does not look at. */
  ignores: z.array(z.string().min(1)),
  ...read,
});
export type ScoreFact = z.infer<typeof scoreFactSchema>;

/** Another token created by a wallet of the case, with what the creator did with its allocation. */
export const launchFactSchema = z.strictObject({
  mint: addressSchema,
  symbol: z.string().min(1),
  creator: addressSchema,
  created_at: instantSchema,
  create_signature: signatureSchema,
  dev_bought_raw: rawSchema,
  dev_holds_raw: rawSchema,
  dev_sells: z.array(z.strictObject({ signature: signatureSchema, at: instantSchema, raw: rawSchema })),
  peak_market_cap_usd: z.strictObject({ value: usdValueSchema, at: instantSchema, ...read }).nullable(),
  /** Null when no market source lists the token. */
  market_cap_usd: z.strictObject({ value: usdValueSchema, ...read }).nullable(),
  /**
   * How long its market traded in earnest (ADR 0037): the last day whose volume reached a share of the
   * busiest day's (null: no trades at all) and how many days did. Absent when no market history was read.
   */
  activity: z
    .strictObject({
      last_active_at: instantSchema.nullable(),
      active_days: z.number().int().nonnegative(),
      /** The first 30 days' shape (ADR 0038): `[days since the creation day, thousandths of the peak]`. */
      path: z.array(z.tuple([z.number().int().min(0).max(30), z.number().int().min(0).max(1000)])).max(31).optional(),
      /** The pool with the most liquidity its source lists for it. */
      pool: addressSchema.nullable().optional(),
      ...read,
    })
    .nullable()
    .optional(),
  ...read,
});
export type LaunchFact = z.infer<typeof launchFactSchema>;

/** One archived state of a profile, or a state read from the platform. */
export const profileStateSchema = z.strictObject({
  observed_at: instantSchema,
  username: z.string().min(1),
  /** The name shown next to the username, when the capture or the platform gives it. */
  display_name: z.string().optional(),
  bio: z.string().optional(),
  link: z.string().optional(),
  /** The numeric account id this state shows, when the page carries it (live: some captures do). */
  account_id: z.string().optional(),
  /** The capture that shows this state; absent when read from the platform itself. */
  capture_url: z.url().optional(),
  ...read,
});
export type ProfileState = z.infer<typeof profileStateSchema>;

export const postFactSchema = z.strictObject({
  post_id: z.string().min(1),
  created_at: instantSchema,
  text: z.string().min(1),
  /** Mints the post names. */
  mentions: z.array(addressSchema),
  /** What the post claims, as the source that read it classifies it. Never a verdict. */
  claims: z.array(z.enum(["no_team_allocation", "no_dev_buy", "dev_wallet_locked"])),
  pinned: z.boolean(),
  /**
   * `deleted` only with a delete event; a URL that does not answer is `inaccessible`. Live, from
   * archives: `captured` (a capture shows it; where it stands now is not read) and `missing_later`
   * (a capture shows it, and a later capture of the same URL no longer does: both dates).
   */
  state: z.enum(["online", "deleted", "inaccessible", "captured", "missing_later"]),
  delete_event_at: instantSchema.nullable(),
  /** For `missing_later`: the later capture that no longer shows it. */
  later_capture: z.strictObject({ archive: z.string().min(1), capture_url: z.url(), captured_at: instantSchema, result: z.string().min(1) }).optional(),
  capture: z
    .strictObject({ archive: z.string().min(1), capture_url: z.url(), captured_at: instantSchema, post_url: z.url() })
    .nullable(),
  last_check: z.strictObject({ at: instantSchema, result: z.string().min(1) }).nullable(),
  ...read,
});
export type PostFact = z.infer<typeof postFactSchema>;

export const socialFactsSchema = z.strictObject({
  platform: z.literal("x"),
  /** Null when no source gave the numeric id (live without the X API, and no capture shows it). */
  account_id: z.string().min(1).nullable(),
  /** How the account is tied to the token: its link in the metadata at creation, a pinned post. */
  linked_by: z.array(z.enum(["metadata_link", "pinned_post"])).min(1),
  profiles: z.array(profileStateSchema),
  posts: z.array(postFactSchema),
  /** Every archive capture of the account's pages (its profile and its posts) under its current username. */
  captures: z.array(z.strictObject({ archive: z.string().min(1), captured_at: instantSchema, capture_url: z.url() })),
  /** Posts that name the mint, as counted by the platform's search. */
  mentions: z.strictObject({ count: z.number().int().nonnegative(), ...read }).nullable(),
});
export type SocialFacts = z.infer<typeof socialFactsSchema>;

/**
 * What the token's metadata links to on X, as the creator published it: an account (a profile
 * URL), a post (a status URL, often someone else's), or something else. Only an account link
 * makes `social` (rule: an account is tied to the token only by evidence).
 */
export const socialLinkSchema = z.strictObject({
  kind: z.enum(["account", "post", "other"]),
  url: z.string().min(1),
  handle: z.string().min(1).optional(),
  post_id: z.string().min(1).optional(),
  /** Captures of a linked post: what the archive kept of it. */
  captures: z.array(z.strictObject({ archive: z.string().min(1), captured_at: instantSchema, capture_url: z.url(), status: z.string(), text: z.string().optional() })),
  ...read,
});
export type SocialLink = z.infer<typeof socialLinkSchema>;

/**
 * What a source covered for a module: answered (with the window it covered), had nothing, failed,
 * or was not queried and why. Every social answer declares it.
 */
export const coverageSchema = z.strictObject({
  module: moduleSchema,
  source: sourceIdSchema,
  what: z.string().min(1),
  outcome: z.enum(["answered", "nothing", "failed", "not_queried"]),
  from: instantSchema.nullable(),
  to: instantSchema.nullable(),
  count: z.number().int().nonnegative().optional(),
  detail: z.string().min(1),
  read_at: instantSchema,
});
export type Coverage = z.infer<typeof coverageSchema>;

/**
 * A third party's check of the token (rule 7: cited, never ours, never combined): who, what it
 * reports and ignores, and what it says about facts the chain read also shows.
 */
export const thirdPartyCheckSchema = z.strictObject({
  provider: z.string().min(1),
  provider_id: z.string().min(1),
  url: z.url(),
  measures: z.array(z.string().min(1)).min(1),
  ignores: z.array(z.string().min(1)),
  says: z.strictObject({
    mint_authority: z.enum(["present", "absent"]).optional(),
    freeze_authority: z.enum(["present", "absent"]).optional(),
    metadata_mutable: z.boolean().optional(),
    transfer_fee: z.boolean().optional(),
    /** Total supply in whole tokens, as a decimal string. */
    supply: z.string().optional(),
  }),
  ...read,
});
export type ThirdPartyCheck = z.infer<typeof thirdPartyCheckSchema>;

/** A snapshot taken earlier (the one taken when the case was opened). Never rewritten. */
export const snapshotFactSchema = z.strictObject({
  taken_at: instantSchema,
  taken_by: z.enum(["system", "user"]),
  values: z.strictObject({
    holder_count: z.number().int().nonnegative().optional(),
    market_cap_usd: usdValueSchema.optional(),
  }),
});

export const caseFactsSchema = z.strictObject({
  case_id: z.string().min(1),
  /** The cut of this build: no fact may be dated after it. */
  cutoff: instantSchema,
  token: tokenFactSchema,
  wallets: z.array(walletFactSchema),
  transactions: z.array(transactionFactSchema),
  /** Absent: a closed world (fixtures). Present: the trace concludes only over what was read. */
  history_reads: z.array(historyReadSchema).optional(),
  inflow_summaries: z.array(inflowSummarySchema),
  holdings: z.array(holdingFactSchema),
  account_reads: z.array(accountReadSchema),
  source_reads: z.array(sourceReadSchema),
  market: z.array(marketReadingSchema),
  market_path: z.strictObject({
    path: z.array(z.tuple([z.number().int().min(0).max(30), z.number().int().min(0).max(1000)])).max(31),
    pool: addressSchema.nullable(), peak_at: instantSchema.nullable(), last_active_at: instantSchema.nullable(),
    ...read,
  }).optional(),
  scores: z.array(scoreFactSchema),
  /** Third-party checks without a score (GoPlus): shown with their source, compared with the chain. */
  third_party_checks: z.array(thirdPartyCheckSchema).optional(),
  launches: z.array(launchFactSchema),
  social: socialFactsSchema.nullable(),
  /** Live: what the metadata links to on X (absent in fixtures). */
  social_link: socialLinkSchema.nullable().optional(),
  /** Live: what each source covered (absent in fixtures). */
  coverage: z.array(coverageSchema).optional(),
  snapshots: z.array(snapshotFactSchema),
  /** Off-chain claims of the project that the case cannot check ("no team allocation"). */
  offchain_claims: z.array(z.strictObject({ claim: z.string().min(1), said_in: z.string().min(1) })),
  /** Aliases the case already gave (ADR 0013): they never change on a rebuild. */
  aliases: z.array(z.strictObject({ alias: aliasSchema, key: evidenceKeySchema })),
  /** Live: what the bonding curve's first page shows around the create (ADR 0033). Absent in fixtures. */
  launch_window: z.lazy(() => launchWindowFactSchema).optional(),
  /** What addresses of this case were in earlier cases Sniffer analyzed (ADR 0032), each with its transaction. */
  prior_observations: z.array(z.lazy(() => priorObservationSchema)).optional(),
});

/**
 * An address of this case as an earlier case saw it (cross-case memory, ADR 0032): its role there, the
 * token, and the transaction that shows it. It counts only what Sniffer analyzed, not every token on Solana.
 */
export const priorObservationSchema = z.strictObject({
  address: addressSchema,
  role: z.enum(["creator", "creator_funder", "group_member", "group_funder"]),
  case_id: z.string().min(1),
  mint: addressSchema,
  symbol: z.string().min(1),
  signature: signatureSchema,
  at: instantSchema,
  source: sourceIdSchema,
  read_at: instantSchema,
});
export type PriorObservation = z.infer<typeof priorObservationSchema>;

/**
 * The launch window (ADR 0033): the first transactions of the bonding curve, read anyway to find the
 * create, in chain order. Signatures of buys the creator co-signed or paid the fee of, and the buyers
 * in the create's block and the two after it. Their transactions are in `transactions`, so they cite.
 * `complete` is false when the page was full: later buys exist, unread.
 */
export const launchWindowFactSchema = z.strictObject({
  create_slot: z.number().int().nonnegative(),
  complete: z.boolean(),
  cosigned_buys: z.array(signatureSchema),
  creator_paid_fee_for: z.array(signatureSchema),
  same_slot_buyers: z.array(addressSchema),
  same_slot_signatures: z.array(signatureSchema),
  next_slot_buyers: z.array(addressSchema),
  read_at: instantSchema,
  source: sourceIdSchema,
});
export type CaseFacts = z.infer<typeof caseFactsSchema>;
export type LaunchWindowFact = z.infer<typeof launchWindowFactSchema>;
