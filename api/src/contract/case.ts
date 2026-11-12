import { z } from "zod";
import { isoInstantSchema, mintSchema, moduleStatusMapSchema } from "./primitives.js";

/**
 * `data` of POST /cases. `mint` is the value received, trimmed. `demo` is true when that value is
 * not the mint of the case that was opened.
 */
export const createCaseDataSchema = z.strictObject({
  case_id: z.string().min(1),
  mint: mintSchema,
  demo: z.boolean(),
  modules: moduleStatusMapSchema,
});
export type CreateCaseData = z.infer<typeof createCaseDataSchema>;

/** `data` of GET /cases/{id}. `mint` is the case's mint; `input` is what was last pasted. */
export const caseDataSchema = z.strictObject({
  id: z.string().min(1),
  mint: mintSchema,
  input: mintSchema,
  opened_at: isoInstantSchema,
  modules: moduleStatusMapSchema,
});
export type CaseData = z.infer<typeof caseDataSchema>;

/**
 * Build-progress event (`onStatus` in the mock, a stream in the real API). Carries the status of
 * all nine modules every time one of them changes.
 */
export const statusEventSchema = z.strictObject({
  case_id: z.string().min(1),
  modules: moduleStatusMapSchema,
});
export type StatusEvent = z.infer<typeof statusEventSchema>;
