import { z } from "zod";
import { displayTextSchema, evidenceIdsSchema } from "../primitives.js";
import { defineModule } from "./define.js";

/** Outcome of a security check. `unverified` means the check could not be made. */
export const checkStateSchema = z.enum(["clear", "detected", "context", "unverified"]);
export type CheckState = z.infer<typeof checkStateSchema>;

/** One check. `source` says where the reading comes from, as display text. */
export const securityCheckSchema = z.strictObject({
  state: checkStateSchema,
  name: displayTextSchema,
  result: displayTextSchema,
  text: displayTextSchema,
  source: displayTextSchema,
  ev: evidenceIdsSchema.optional(),
});
export type SecurityCheck = z.infer<typeof securityCheckSchema>;

/** 03 Token security: what the token's authorities can still change. */
export const securityModule = defineModule("security", {
  checks: z.array(securityCheckSchema),
});
export type SecurityPayload = z.infer<typeof securityModule.payload>;
