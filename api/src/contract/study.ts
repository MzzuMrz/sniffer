import { z } from "zod";
import { GECKOTERMINAL_POOL } from "./modules/deployer.js";
import { isoInstantSchema, mintSchema, screenDateSchema } from "./primitives.js";
import { RECENT_TEXT_MAX } from "./public.js";

/*
 * The launch survival study (contract-changes.md C34, ADR 0038): public, no session. The mock has none
 * of it: the web uses it only when the client offers `getLaunchSurvival`.
 */

/** Below this many tokens that can be told, a share is not given ("too few to tell"). */
export const STUDY_MIN_TOLD = 30;
/** Days the study measures, the deployer cut's look-back and the shape's window. */
export const STUDY_DAYS = [1, 7, 30] as const;
export const STUDY_LOOKBACK_DAYS = 7;
export const STUDY_WINDOW_DAYS = 30;
export const STUDY_TOKENS_MAX = 50;
export const STUDY_TOKENS_DEFAULT = 20;

const count = z.number().int().nonnegative();
const pct = z.number().min(0).max(100).nullable();
const usd = z.string().regex(/^\d+(\.\d+)?$/, "expected a decimal as text");

/**
 * A share with its 95% Wilson interval: `told` tokens could be told either way, `count` met it. With
 * fewer than STUDY_MIN_TOLD told, `pct`, `low` and `high` are null.
 */
export const rateSchema = z.strictObject({ told: count, count, pct, low: pct, high: pct });
export type Rate = z.infer<typeof rateSchema>;

const byDaySchema = z.strictObject({ d1: rateSchema, d7: rateSchema, d30: rateSchema });

export const launchpadStudySchema = z.strictObject({
  /** "pump.fun", or CoinGecko's dex id for a launchpad read from megafilter. */
  id: z.string().min(1).max(40),
  label: z.string().min(1).max(60),
  /** `chain`: every launch counted on chain. `listed`: the launches CoinGecko listed while young. */
  cohort: z.enum(["chain", "listed"]),
  /** Launches counted on chain in the cohort window; null for a listed cohort. */
  launched: count.nullable(),
  followed: count,
  listed: count,
  /** Followed tokens with at least one day of real trading: the base launchpads share. */
  traded: count,
  graduated: rateSchema,
  /** Still trading in earnest N days after creation, among every followed launch. */
  trading: byDaySchema,
  /** The same among the tokens that traded at least one day (comparable across cohorts). */
  trading_traded: byDaySchema,
  /** Day 0 to 30 among the tokens that traded: `told` old enough to tell, `count` still trading. */
  curve: z.array(z.strictObject({ day: z.number().int().min(0).max(STUDY_WINDOW_DAYS), told: count, count })).max(STUDY_WINDOW_DAYS + 1),
  peak: z.strictObject({ median_usd: usd.nullable(), p90_usd: usd.nullable(), over_100k: rateSchema }),
  sample_permille: z.number().int().min(0).max(1000),
  cohort_from: isoInstantSchema.nullable(),
  cohort_to: isoInstantSchema.nullable(),
  read_from: isoInstantSchema.nullable(),
  read_to: isoInstantSchema.nullable(),
  source: z.literal("coingecko"),
  launched_source: z.literal("helius-history").nullable(),
});
export type LaunchpadStudy = z.infer<typeof launchpadStudySchema>;

export const DEPLOYER_BUCKETS = ["0", "1-9", "10+"] as const;

export const launchSurvivalSchema = z.strictObject({
  taken_at: isoInstantSchema,
  method: z.strictObject({
    version: z.string().min(1),
    active_volume_pct: z.number().positive(),
    days: z.tuple([z.literal(1), z.literal(7), z.literal(30)]),
    lookback_days: z.literal(STUDY_LOOKBACK_DAYS),
    min_told: z.literal(STUDY_MIN_TOLD),
  }),
  launchpads: z.array(launchpadStudySchema),
  /** pump.fun only: by how many tokens the same wallet launched in the 7 days before. */
  deployers: z.array(z.strictObject({ bucket: z.enum(DEPLOYER_BUCKETS), followed: count, trading: byDaySchema })),
  /** Weekly cohorts (week of creation, Monday): still trading after 7 days among those that traded. */
  weeks: z.array(z.strictObject({ week: screenDateSchema, launchpad: z.string().min(1).max(40), followed: count, d7: rateSchema })),
  attribution: z.strictObject({ text: z.literal("Powered by CoinGecko"), url: z.string().url() }),
});
export type LaunchSurvival = z.infer<typeof launchSurvivalSchema>;

const thirdPartyText = z.string().min(1).max(RECENT_TEXT_MAX).regex(/^[^\p{Cc}]*$/u, "no control characters").nullable();

/** One followed token of the drill-down: where a figure comes from, down to its pool on GeckoTerminal. */
export const studyTokenSchema = z.strictObject({
  mint: mintSchema,
  name: thirdPartyText,
  symbol: thirdPartyText,
  launchpad: z.string().min(1).max(40),
  created_at: isoInstantSchema,
  creator: mintSchema.nullable(),
  /** Tokens the same wallet launched in the 7 days before (pump.fun); null when the cohort does not say. */
  earlier_launches_7d: count.nullable(),
  state: z.enum(["history", "unlisted"]),
  peak_usd: usd.nullable(),
  peak_at: isoInstantSchema.nullable(),
  last_active_at: isoInstantSchema.nullable(),
  trading: z.strictObject({ d1: z.boolean().nullable(), d7: z.boolean().nullable(), d30: z.boolean().nullable() }),
  graduated: z.boolean().nullable(),
  path: z.array(z.tuple([z.number().int().min(0).max(STUDY_WINDOW_DAYS), z.number().int().min(0).max(1000)])).max(STUDY_WINDOW_DAYS + 1),
  pool_url: z.string().startsWith(GECKOTERMINAL_POOL).nullable(),
  case_id: z.string().min(1).nullable(),
  source: z.literal("coingecko"),
  read_at: isoInstantSchema,
});
export type StudyToken = z.infer<typeof studyTokenSchema>;

export const studyTokensSchema = z.strictObject({ items: z.array(studyTokenSchema).max(STUDY_TOKENS_MAX), next_cursor: z.string().nullable() });
export type StudyTokens = z.infer<typeof studyTokensSchema>;

/** Filters of GET /launch-survival/tokens. */
export const STUDY_OUTCOMES = ["d1", "d7", "d30", "faded7"] as const;
