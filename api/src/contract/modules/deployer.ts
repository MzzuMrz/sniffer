import { creatorActivitySchema, solLedgerSchema } from "../accounting.js";
import { z } from "zod";
import { displayTextSchema, evidenceLevelSchema, isoInstantSchema, screenDateSchema } from "../primitives.js";
import { findingSchema, kvSchema } from "../shared.js";
import { defineModule } from "./define.js";

/** A behaviour pattern with the criterion used to measure it. */
export const deployerPatternSchema = z.strictObject({
  level: evidenceLevelSchema,
  text: displayTextSchema,
  criterion: displayTextSchema,
});
export type DeployerPattern = z.infer<typeof deployerPatternSchema>;

/** GeckoTerminal's page of a Solana pool: where a figure read from CoinGecko's onchain data can be checked. */
export const GECKOTERMINAL_POOL = "https://www.geckoterminal.com/solana/pools/";

/**
 * The shape of a launch's first 30 days (C35, ADR 0038), read from CoinGecko's daily candles: each day
 * with trades as `[days since the creation day, its high in thousandths of the peak]`. `peak_day` and
 * `last_active_day` count days from the creation day (null: no peak or no active day read).
 */
export const launchChartSchema = z.strictObject({
  window_days: z.literal(30),
  points: z.array(z.tuple([z.number().int().min(0).max(30), z.number().int().min(0).max(1000)])).max(31),
  peak_day: z.number().int().nonnegative().nullable(),
  last_active_day: z.number().int().nonnegative().nullable(),
  pool_url: z.string().startsWith(GECKOTERMINAL_POOL).nullable(),
  read_at: isoInstantSchema,
});
export type LaunchChart = z.infer<typeof launchChartSchema>;

/**
 * A token created by the deployer. `by` is the promoting account, empty when none is known. `active`
 * (C33): how long its market kept trading in earnest, when its market history was read (ADR 0037).
 * `chart` (C35): the shape of its first 30 days, when that history was read with its candles.
 */
export const launchSchema = z.strictObject({
  token: displayTextSchema,
  created: screenDateSchema,
  peak: displayTextSchema,
  now: displayTextSchema,
  active: displayTextSchema.optional(),
  chart: launchChartSchema.optional(),
  dev: displayTextSchema,
  by: z.string(),
  current: z.boolean().optional(),
});
export type Launch = z.infer<typeof launchSchema>;

/** 04 Deployer research: who created the token, how they were funded, what else they launched. */
export const deployerModule = defineModule("deployer", {
  address: displayTextSchema,
  activity: creatorActivitySchema.optional(),
  sol_ledger: solLedgerSchema.optional(),
  profile: z.array(kvSchema),
  pattern: deployerPatternSchema,
  launches: z.array(launchSchema),
  attribution: displayTextSchema,
  connections: z.array(findingSchema),
});
export type DeployerPayload = z.infer<typeof deployerModule.payload>;
