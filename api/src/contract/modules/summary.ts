import { z } from "zod";
import { displayTextSchema, evidenceIdsSchema, evidenceLevelSchema } from "../primitives.js";
import { gapSchema } from "../shared.js";
import { defineModule } from "./define.js";

/** One statement of the summary. `why` holds why it matters, the alternative, or what would confirm it. */
export const summaryItemSchema = z.strictObject({
  text: displayTextSchema,
  ev: evidenceIdsSchema.optional(),
  why: displayTextSchema.optional(),
});
export type SummaryItem = z.infer<typeof summaryItemSchema>;

/** Statements that share an evidence level. */
export const summaryBlockSchema = z.strictObject({
  level: evidenceLevelSchema,
  title: displayTextSchema,
  items: z.array(summaryItemSchema),
});
export type SummaryBlock = z.infer<typeof summaryBlockSchema>;

/** 07 Research summary: what is established, what is suspected, what is missing. */
export const summaryModule = defineModule("summary", {
  blocks: z.array(summaryBlockSchema),
  gaps: z.array(gapSchema),
  note: displayTextSchema,
});
export type SummaryPayload = z.infer<typeof summaryModule.payload>;
