import { z } from "zod";
import { displayTextSchema, evidenceLevelSchema, moduleIdSchema } from "./primitives.js";

/*
 * The case in short (contract-changes.md C26, ADR 0029): GET /cases/{id}/signals. The mock has no such
 * route; the web derives the same shape from the modules where the API does not answer it.
 */

/** Most lines one answer carries; the rest is counted in `more`. */
export const SIGNALS_MAX = 15;

/**
 * One line: `off` looks off, `ok` looks fine, `na` could not be seen or checked. `level` is the
 * evidence level of what it rests on (null for `na`); `ev` the evidence aliases (E-xx, S-xx) it cites;
 * `module` where its detail is.
 */
export const signalSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.enum(["off", "ok", "na"]),
  title: displayTextSchema,
  why: z.string(),
  level: evidenceLevelSchema.nullable(),
  ev: z.array(z.string().regex(/^[ES]-\d{2,}$/)),
  module: moduleIdSchema,
});
export type SignalData = z.infer<typeof signalSchema>;

/**
 * `data` of GET /cases/{id}/signals. `gist`: two or three of the `off` lines in one sentence, never a
 * verdict. `counts`: how many lines of each kind (not a score). `complete`: false while a module is
 * queued or building. Lines in a stable order: off, ok, na.
 */
export const signalsDataSchema = z.strictObject({
  gist: displayTextSchema,
  counts: z.strictObject({ off: z.number().int().nonnegative(), ok: z.number().int().nonnegative(), na: z.number().int().nonnegative() }),
  complete: z.boolean(),
  items: z.array(signalSchema).max(SIGNALS_MAX),
  more: z.number().int().nonnegative(),
});
export type SignalsData = z.infer<typeof signalsDataSchema>;
