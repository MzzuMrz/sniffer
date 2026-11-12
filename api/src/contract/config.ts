import { z } from "zod";
import { alertSchema } from "./alerts.js";
import { noteSchema } from "./notes.js";
import { displayTextSchema, evidenceLevelSchema, moduleIdSchema } from "./primitives.js";
import { snapshotSchema } from "./snapshots.js";
import { watchKindSchema, watchSchema } from "./watches.js";

/**
 * Constants of data.js that are not a route payload: the frontend's own configuration and the
 * seed state the mock serves through its routes.
 */

/** One entry of MODULES. `count` is a display summary ("3 findings"). */
export const moduleInfoSchema = z.strictObject({
  id: moduleIdSchema,
  name: displayTextSchema,
  answers: displayTextSchema,
  count: displayTextSchema,
});
export type ModuleInfo = z.infer<typeof moduleInfoSchema>;

/** MODULES: the nine modules, each once, in display order. */
export const modulesConfigSchema = z
  .array(moduleInfoSchema)
  .length(moduleIdSchema.options.length)
  .refine(list => list.every((m, i) => m.id === moduleIdSchema.options[i]), {
    message: "MODULES must list the nine module ids once each, in order",
  });

/** LEVELS: `[level, meaning]` pairs for the four evidence levels, in order. */
export const levelsConfigSchema = z
  .array(z.tuple([evidenceLevelSchema, displayTextSchema]))
  .length(evidenceLevelSchema.options.length)
  .refine(list => list.every(([level], i) => level === evidenceLevelSchema.options[i]), {
    message: "LEVELS must list the four evidence levels once each, in order",
  });

/** WATCH_RULES: the rule texts a new watch can use, by kind. */
export const watchRulesConfigSchema = z.record(watchKindSchema, z.array(displayTextSchema).min(1));
export type WatchRulesConfig = z.infer<typeof watchRulesConfigSchema>;

/** SEED: the initial notes, snapshots, watches and alerts. */
export const seedSchema = z.strictObject({
  notes: z.array(noteSchema),
  snapshots: z.array(snapshotSchema),
  watches: z.array(watchSchema),
  alerts: z.array(alertSchema),
});
export type Seed = z.infer<typeof seedSchema>;
