import { concentrationMetricsSchema } from "../accounting.js";
import { z } from "zod";
import { displayTextSchema, evidenceIdsSchema } from "../primitives.js";
import { defineModule } from "./define.js";

/** Outcome of a security check. `unverified` means the check could not be made. */
export const checkStateSchema = z.enum(["clear", "detected", "context", "unverified"]);
export type CheckState = z.infer<typeof checkStateSchema>;

/**
 * Who made a third-party check or score, structured (contract-changes.md C12, additive): the
 * provider, what it measures, when it was read and where to see it. A score adds value and scale.
 */
export const checkProviderSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  url: z.url(),
  measures: z.array(z.string().min(1)).min(1),
  fetched_at: z.iso.datetime(),
  value: z.number().optional(),
  scale: z.number().positive().optional(),
});
export type CheckProvider = z.infer<typeof checkProviderSchema>;

/** One check. `source` says where the reading comes from, as display text. */
export const securityCheckSchema = z.strictObject({
  state: checkStateSchema,
  name: displayTextSchema,
  result: displayTextSchema,
  text: displayTextSchema,
  source: displayTextSchema,
  ev: evidenceIdsSchema.optional(),
  provider: checkProviderSchema.optional(),
});
export type SecurityCheck = z.infer<typeof securityCheckSchema>;

/** 03 Token security: what the token's authorities can still change. */
export const securityModule = defineModule("security", {
  checks: z.array(securityCheckSchema),
  concentration: concentrationMetricsSchema.optional(),
});
export type SecurityPayload = z.infer<typeof securityModule.payload>;
