import { z } from "zod";
import { displayTextSchema, evidenceAtSchema, evidenceIdsSchema, evidenceLevelSchema } from "./primitives.js";

/** Shapes reused across module payloads and across routes. */

/**
 * Key/value row. `ev` cites the value, `noteEv` cites the note. `code` asks for monospace and
 * `addr` marks the value as an address.
 */
export const kvSchema = z.strictObject({
  k: displayTextSchema,
  v: displayTextSchema,
  note: displayTextSchema.optional(),
  ev: evidenceIdsSchema.optional(),
  noteEv: evidenceIdsSchema.optional(),
  code: z.boolean().optional(),
  addr: z.boolean().optional(),
});
export type Kv = z.infer<typeof kvSchema>;

/** A statement with its evidence level and, when it has them, the evidence that backs it. */
export const findingSchema = z.strictObject({
  level: evidenceLevelSchema,
  text: displayTextSchema,
  ev: evidenceIdsSchema.optional(),
});
export type Finding = z.infer<typeof findingSchema>;

/** Tags a gap can carry. */
export const gapTagSchema = z.enum(["open", "partial", "trace", "link", "social", "off-chain"]);
export type GapTag = z.infer<typeof gapTagSchema>;

/** Something that could not be verified. Shown, never hidden. */
export const gapSchema = z.strictObject({
  tag: gapTagSchema,
  text: displayTextSchema,
  ev: evidenceIdsSchema.optional(),
});
export type Gap = z.infer<typeof gapSchema>;

export const evidenceKindSchema = z.enum(["tx", "social"]);
export type EvidenceKind = z.infer<typeof evidenceKindSchema>;

/**
 * One piece of evidence as the case stores it (an entry of EVIDENCE in data.js). `ref` is a
 * shortened signature or a description ("3 transactions", "archive capture 1 of 23").
 */
export const evidenceSchema = z.strictObject({
  kind: evidenceKindSchema,
  at: evidenceAtSchema,
  text: displayTextSchema,
  ref: displayTextSchema,
});
export type Evidence = z.infer<typeof evidenceSchema>;
