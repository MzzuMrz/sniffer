import { z } from "zod";
import { displayTextSchema, screenDateSchema } from "../primitives.js";
import { defineModule } from "./define.js";

export const caseStatusSchema = z.enum(["open", "closed", "archived"]);
export type CaseStatus = z.infer<typeof caseStatusSchema>;

/** One saved case of the user. `evidence` is a display count ("9 items · 2 notes"). */
export const savedCaseSchema = z.strictObject({
  id: z.string().min(1),
  subject: displayTextSchema,
  opened: screenDateSchema,
  last: screenDateSchema,
  evidence: displayTextSchema,
  status: caseStatusSchema,
  current: z.boolean().optional(),
});
export type SavedCase = z.infer<typeof savedCaseSchema>;

/** Display label to display value ("Market cap": "$1.84M"). Same shape a snapshot freezes. */
export const displayValuesSchema = z.record(displayTextSchema, displayTextSchema);
export type DisplayValues = z.infer<typeof displayValuesSchema>;

/** 09 Saved investigations: the user's cases and the live values a snapshot is compared with. */
export const casesModule = defineModule("cases", {
  cases: z.array(savedCaseSchema),
  live: displayValuesSchema,
});
export type CasesPayload = z.infer<typeof casesModule.payload>;
