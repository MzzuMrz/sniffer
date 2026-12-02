import { z } from "zod";
import { displayTextSchema, evidenceLevelSchema, screenDateSchema } from "../primitives.js";
import { findingSchema, kvSchema } from "../shared.js";
import { defineModule } from "./define.js";

/** A behaviour pattern with the criterion used to measure it. */
export const deployerPatternSchema = z.strictObject({
  level: evidenceLevelSchema,
  text: displayTextSchema,
  criterion: displayTextSchema,
});
export type DeployerPattern = z.infer<typeof deployerPatternSchema>;

/**
 * A token created by the deployer. `by` is the promoting account, empty when none is known. `active`
 * (C33): how long its market kept trading in earnest, when its market history was read (ADR 0037).
 */
export const launchSchema = z.strictObject({
  token: displayTextSchema,
  created: screenDateSchema,
  peak: displayTextSchema,
  now: displayTextSchema,
  active: displayTextSchema.optional(),
  dev: displayTextSchema,
  by: z.string(),
  current: z.boolean().optional(),
});
export type Launch = z.infer<typeof launchSchema>;

/** 04 Deployer research: who created the token, how they were funded, what else they launched. */
export const deployerModule = defineModule("deployer", {
  address: displayTextSchema,
  profile: z.array(kvSchema),
  pattern: deployerPatternSchema,
  launches: z.array(launchSchema),
  attribution: displayTextSchema,
  connections: z.array(findingSchema),
});
export type DeployerPayload = z.infer<typeof deployerModule.payload>;
