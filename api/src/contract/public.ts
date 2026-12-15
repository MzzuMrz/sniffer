import { z } from "zod";
import { isoInstantSchema, mintSchema } from "./primitives.js";

/*
 * Production additions of the funnel stage (contract-changes.md C31, C32): the cases anyone can open
 * (GET /recent-cases) and anonymous funnel events (POST /events). The mock has neither.
 */

/** Most recent cases GET /recent-cases answers with (`limit`, 1 to 50; 20 when not given). */
export const RECENT_CASES_MAX = 50;
export const RECENT_CASES_DEFAULT = 20;
/** Longest name or symbol the list carries: third-party text, cut. */
export const RECENT_TEXT_MAX = 40;

/**
 * One case anyone can open (C31): a finished public build (a live analysis, or the demo case). `name`
 * and `symbol` are the token's own words (third-party text, without line breaks, at most 40
 * characters), null when the overview could not read them. `status` is `partial` when a module of
 * that build ended partial or failed.
 */
export const recentCaseSchema = z.strictObject({
  case_id: z.string().min(1),
  build_id: z.uuid().optional(),
  mint: mintSchema,
  name: z.string().min(1).max(RECENT_TEXT_MAX).regex(/^[^\p{Cc}]*$/u, "no control characters").nullable(),
  symbol: z.string().min(1).max(RECENT_TEXT_MAX).regex(/^[^\p{Cc}]*$/u, "no control characters").nullable(),
  read_at: isoInstantSchema,
  status: z.enum(["complete", "partial"]),
});
export type RecentCase = z.infer<typeof recentCaseSchema>;

/** `data` of GET /recent-cases: newest first. */
export const recentCasesDataSchema = z.array(recentCaseSchema).max(RECENT_CASES_MAX);

/** The funnel steps the web reports (C32). A closed list: anything else is refused. */
export const EVENT_NAMES = [
  "gate_viewed",
  "example_opened",
  "contract_submitted",
  "case_requested",
  "case_opened",
  "case_built",
  "wallet_prompted",
  "wallet_signed",
  "wallet_failed",
  "module_opened",
  "signal_opened",
  "share_opened",
  "link_copied",
  "pdf_exported",
  "watch_added",
  "rebuild_requested",
  "recent_case_opened",
  "error_shown",
] as const;
export const eventNameSchema = z.enum(EVENT_NAMES);
export type EventName = z.infer<typeof eventNameSchema>;

/** At most 20 events in one request. */
export const EVENTS_PER_REQUEST = 20;

/** Small, flat and anonymous: at most 6 keys, short strings, finite numbers, booleans. */
export const eventPropsSchema = z
  .record(z.string().regex(/^[a-z_]{1,24}$/, "a key is 1 to 24 of a-z and _"), z.union([z.string().max(64), z.number().finite(), z.boolean()]))
  .refine(props => Object.keys(props).length <= 6, "at most 6 props");

/**
 * Body of POST /events (C32). `visit`: a random id the page makes for one page load and keeps only in
 * memory (no cookie, no storage); it groups the events of a visit and names nobody. `mode`: whether
 * the page ran on the demo case or live data.
 */
export const eventsInputSchema = z.strictObject({
  visit: z.string().regex(/^[a-z0-9]{16,32}$/, "16 to 32 of a-z and 0-9"),
  mode: z.enum(["demo", "live"]),
  events: z
    .array(z.strictObject({ name: eventNameSchema, props: eventPropsSchema.optional() }))
    .min(1)
    .max(EVENTS_PER_REQUEST),
});
export type EventsInput = z.infer<typeof eventsInputSchema>;

/** `data` of POST /events: how many events were stored. */
export const eventsAcceptedSchema = z.strictObject({ accepted: z.number().int().min(1).max(EVENTS_PER_REQUEST) });
