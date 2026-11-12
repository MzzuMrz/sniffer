import { z } from "zod";
import { evidenceIdsSchema, screenDateTimeSchema } from "./primitives.js";

/** Longest note POST /cases/{id}/notes accepts, counted after trimming. */
export const NOTE_MAX_LENGTH = 1000;

/** A private note. It has no id in the contract. Never part of the share view. */
export const noteSchema = z.strictObject({
  at: screenDateTimeSchema,
  text: z.string().min(1).max(NOTE_MAX_LENGTH),
  ev: evidenceIdsSchema,
});
export type Note = z.infer<typeof noteSchema>;

/** `data` of GET /cases/{id}/notes, oldest first. */
export const notesDataSchema = z.array(noteSchema);
