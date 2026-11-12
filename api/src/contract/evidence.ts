import { z } from "zod";
import { displayTextSchema, evidenceIdSchema } from "./primitives.js";
import { evidenceSchema } from "./shared.js";

/** EVIDENCE in data.js: every piece of evidence of the case, keyed by its alias. */
export const evidenceMapSchema = z.record(evidenceIdSchema, evidenceSchema);
export type EvidenceMap = z.infer<typeof evidenceMapSchema>;

/**
 * `data` of GET /cases/{id}/evidence/{evidence_id}: the citable detail. `cited_in` lists the
 * display names of the modules that cite it ("Token overview"), not their ids.
 */
export const evidenceDataSchema = evidenceSchema.extend({
  id: evidenceIdSchema,
  cited_in: z.array(displayTextSchema),
});
export type EvidenceData = z.infer<typeof evidenceDataSchema>;
