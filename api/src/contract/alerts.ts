import { z } from "zod";
import { displayTextSchema, evidenceIdsSchema, shortDateTimeSchema } from "./primitives.js";

/** An event that fired a watch rule. `at` has no year. */
export const alertSchema = z.strictObject({
  id: z.string().min(1),
  at: shortDateTimeSchema,
  text: displayTextSchema,
  ev: evidenceIdsSchema.optional(),
  seen: z.boolean(),
});
export type Alert = z.infer<typeof alertSchema>;

/** `data` of GET /alerts, newest first. */
export const alertsDataSchema = z.array(alertSchema);

/** `data` of POST /alerts/seen: every alert is marked, so none is left unseen. */
export const alertsSeenDataSchema = z.strictObject({ unseen: z.literal(0) });
export type AlertsSeenData = z.infer<typeof alertsSeenDataSchema>;
