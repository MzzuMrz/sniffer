import { z } from "zod";
import { displayTextSchema, evidenceIdsSchema, shortDateTimeSchema } from "./primitives.js";

/** An event that fired a watch rule. `at` has no year. */
/** What proves an alert (contract-changes.md C10 and C02, additive): a transaction, a capture or a read. */
export const alertEvidenceSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("tx"), signature: z.string().min(1) }),
  z.strictObject({ kind: z.literal("capture"), url: z.url(), captured_at: z.iso.datetime() }),
  z.strictObject({ kind: z.literal("read"), source: z.string().min(1), read_at: z.iso.datetime() }),
]);

export const alertSchema = z.strictObject({
  id: z.string().min(1),
  at: shortDateTimeSchema,
  text: displayTextSchema,
  ev: evidenceIdsSchema.optional(),
  seen: z.boolean(),
  /* C10, additive: which watch and rule fired it, when, and what proves it (or why nothing does). */
  watch_id: z.string().min(1).optional(),
  rule_id: z.string().min(1).optional(),
  at_iso: z.iso.datetime().optional(),
  evidence: z.array(alertEvidenceSchema).optional(),
  gap: displayTextSchema.optional(),
});
export type Alert = z.infer<typeof alertSchema>;

/** `data` of GET /alerts, newest first. */
export const alertsDataSchema = z.array(alertSchema);

/** `data` of POST /alerts/seen: every alert is marked, so none is left unseen. */
export const alertsSeenDataSchema = z.strictObject({ unseen: z.literal(0) });
export type AlertsSeenData = z.infer<typeof alertsSeenDataSchema>;
