import { z } from "zod";
import { displayTextSchema, evidenceIdsSchema, shortDateSchema, shortDateTimeSchema } from "../primitives.js";
import { gapSchema, kvSchema } from "../shared.js";
import { defineModule } from "./define.js";

/** Chip next to a username-history entry. A presentation value of the frontend. */
export const handleChipSchema = z.enum(["new"]);

/** One state of the account profile (username, bio, link) at a date. */
export const handleSchema = z.strictObject({
  date: shortDateSchema,
  text: displayTextSchema,
  chip: handleChipSchema.optional(),
});
export type Handle = z.infer<typeof handleSchema>;

/**
 * One row of the timeline that sets onchain events next to what the account said. A row carries
 * the onchain side (`onchain`, `onEv`), the account side (`account`, `accEv`, `accNote`), or both.
 * `gone` marks a post that is no longer online.
 */
export const timelineEntrySchema = z.strictObject({
  when: shortDateTimeSchema,
  onchain: displayTextSchema.optional(),
  onEv: evidenceIdsSchema.optional(),
  account: displayTextSchema.optional(),
  accEv: evidenceIdsSchema.optional(),
  accNote: displayTextSchema.optional(),
  gone: z.boolean().optional(),
});
export type TimelineEntry = z.infer<typeof timelineEntrySchema>;

/**
 * What one source covered on this read (contract-changes.md C19, additive): answered with the
 * window it covered, had nothing, failed, or was not queried and why.
 */
export const coverageEntrySchema = z.strictObject({
  source: z.string().min(1),
  what: displayTextSchema,
  outcome: z.enum(["answered", "nothing", "failed", "not_queried"]),
  from: z.iso.datetime().nullable(),
  to: z.iso.datetime().nullable(),
  count: z.number().int().nonnegative().optional(),
  detail: displayTextSchema,
});
export type CoverageEntry = z.infer<typeof coverageEntrySchema>;

/**
 * 06 Social history: which public accounts are linked and what they said.
 *
 * `partial` duplicates `status`: the fixture sets it to `true` on the module that comes back
 * partial. The module schema (modules/index.ts) checks that the two agree.
 */
export const socialModule = defineModule("social", {
  partial: z.boolean().optional(),
  account_id: displayTextSchema,
  account: z.array(kvSchema),
  handles: z.array(handleSchema),
  timeline: z.array(timelineEntrySchema),
  gaps: z.array(gapSchema),
  note: displayTextSchema,
  coverage: z.array(coverageEntrySchema).optional(),
});
export type SocialPayload = z.infer<typeof socialModule.payload>;
