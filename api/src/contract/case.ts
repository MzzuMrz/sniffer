import { z } from "zod";
import { queueStateSchema } from "./access.js";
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
  /* C21, additive: the build's place in the analysis queue while it waits or builds (live mode). */
  queue: queueStateSchema.optional(),
  /*
   * C30, additive, live mode: what a rebuild asked for with `Cache-Control: no-cache` got. `queued`:
   * the case is read again. `skipped`: it is not, because a build is under way (`next_at` null) or
   * the last one is too recent (`next_at`: when it can be asked again).
   */
  refresh: z.strictObject({ state: z.enum(["queued", "skipped"]), next_at: isoInstantSchema.nullable() }).optional(),
});
export type CreateCaseData = z.infer<typeof createCaseDataSchema>;

/** `data` of GET /cases/{id}. `mint` is the case's mint; `input` is what was last pasted. */
export const caseDataSchema = z.strictObject({
  id: z.string().min(1),
  mint: mintSchema,
  input: mintSchema,
  opened_at: isoInstantSchema,
  modules: moduleStatusMapSchema,
  /* C21, additive: as in POST /cases. */
  queue: queueStateSchema.optional(),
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
