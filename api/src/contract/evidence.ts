import { z } from "zod";
import { displayTextSchema, evidenceIdSchema } from "./primitives.js";
import { moveFactSchema } from "../domain/facts.js";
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
  movements: z.array(moveFactSchema.extend({ signature: z.string() })).optional(),
  cited_in: z.array(displayTextSchema),
  /* C02, additive: the full signatures of a tx evidence, for an explorer. Absent where they were not kept (the demo case, older rows). */
  signatures: z.array(z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/, "expected a base58 signature")).min(1).optional(),
});
export type EvidenceData = z.infer<typeof evidenceDataSchema>;
