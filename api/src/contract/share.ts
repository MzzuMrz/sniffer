import { z } from "zod";
import { summaryBlockSchema } from "./modules/summary.js";
import { gapSchema } from "./shared.js";

/**
 * `data` of GET /cases/{id}/share: what people with the link see. Findings, gaps and sources;
 * the schema is strict, so a note can never travel in it.
 */
export const shareDataSchema = z.strictObject({
  case_id: z.string().min(1),
  link: z.string().min(1),
  blocks: z.array(summaryBlockSchema),
  gaps: z.array(gapSchema),
  sources: z.array(z.string().min(1)),
});
export type ShareData = z.infer<typeof shareDataSchema>;
