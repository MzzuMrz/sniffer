import { z } from "zod";
import { displayValuesSchema } from "./modules/cases.js";
import { displayTextSchema, screenDateTimeSchema } from "./primitives.js";

/**
 * The case's values frozen at a moment. `by` says who or what took it ("case opened", "you").
 * `values` has the same shape as `cases.live`, which it is compared with.
 */
export const snapshotSchema = z.strictObject({
  id: z.string().regex(/^snap-\d+$/, "expected snap-N"),
  at: screenDateTimeSchema,
  by: displayTextSchema,
  values: displayValuesSchema,
});
export type Snapshot = z.infer<typeof snapshotSchema>;

/** `data` of GET /cases/{id}/snapshots. */
export const snapshotsDataSchema = z.array(snapshotSchema);
