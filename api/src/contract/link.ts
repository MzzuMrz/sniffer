import { z } from "zod";
import { displayTextSchema, evidenceIdsSchema, evidenceLevelSchema } from "./primitives.js";

/**
 * A link between two holder-map nodes. Travels inside the holders module and alone from
 * GET /cases/{id}/links/{link_id}.
 *
 * `from` and `to` are keys of `holders.nodes`, not addresses. `type` is display text
 * ("Shared funding source", "Timing only"). `reason` and `caveat` are never empty.
 */
export const linkSchema = z.strictObject({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  level: evidenceLevelSchema,
  type: displayTextSchema,
  title: displayTextSchema,
  ev: evidenceIdsSchema,
  reason: displayTextSchema,
  caveat: displayTextSchema,
});
export type Link = z.infer<typeof linkSchema>;
