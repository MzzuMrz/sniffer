import { z } from "zod";

/**
 * Vocabulary shared by every part of the contract. The contract is what the frontend already
 * consumes (web/js/mock-api.js + web/js/data.js); these schemas describe it, they do not design it.
 */

/** The four evidence levels, with these exact identifiers. */
export const evidenceLevelSchema = z.enum(["fact", "indication", "hypothesis", "weak"]);
export type EvidenceLevel = z.infer<typeof evidenceLevelSchema>;

/** The nine modules, in the order the frontend shows them. */
export const moduleIdSchema = z.enum([
  "overview",
  "holders",
  "security",
  "deployer",
  "funding",
  "social",
  "summary",
  "watchlists",
  "cases",
]);
export type ModuleId = z.infer<typeof moduleIdSchema>;

/** Build state of a module: queued -> building -> ready | partial | failed. */
export const moduleStatusSchema = z.enum(["queued", "building", "ready", "partial", "failed"]);
export type ModuleStatus = z.infer<typeof moduleStatusSchema>;

/** The only two states in which a module payload is served. */
export const servedModuleStatusSchema = z.enum(["ready", "partial"]);
export type ServedModuleStatus = z.infer<typeof servedModuleStatusSchema>;

/** Status of all nine modules; every module id is required. */
export const moduleStatusMapSchema = z.record(moduleIdSchema, moduleStatusSchema);
export type ModuleStatusMap = z.infer<typeof moduleStatusMapSchema>;

/** Evidence alias as the frontend cites it: E-xx for transactions, S-xx for social captures. */
export const evidenceIdSchema = z.string().regex(/^[ES]-\d{2,}$/, "expected an evidence id like E-04 or S-01");
export type EvidenceId = z.infer<typeof evidenceIdSchema>;

export const evidenceIdsSchema = z.array(evidenceIdSchema);

/** A Solana address as POST /cases accepts it: base58, 32 to 44 characters. */
export const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
export const mintSchema = z.string().regex(BASE58_ADDRESS, "expected a base58 address, 32 to 44 characters");

/** ISO 8601 instant in UTC, with or without milliseconds (`meta.read_at`, `opened_at`). */
export const isoInstantSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/, "expected an ISO 8601 UTC instant");

/*
 * Display dates. The contract carries five screen formats besides ISO; none of them states its
 * zone (the frontend appends "UTC"). They are kept as distinct schemas so each field says which
 * one it uses.
 */

/** `YYYY-MM-DD HH:MM` (notes, snapshots, evidence). */
export const screenDateTimeSchema = z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/, "expected YYYY-MM-DD HH:MM");

/** `YYYY-MM-DD` (launches, saved cases). */
export const screenDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD");

/** `MM-DD HH:MM`, no year (alerts, social timeline). */
export const shortDateTimeSchema = z.string().regex(/^\d{2}-\d{2} \d{2}:\d{2}$/, "expected MM-DD HH:MM");

/** `MM-DD`, no year (username history). */
export const shortDateSchema = z.string().regex(/^\d{2}-\d{2}$/, "expected MM-DD");

/** Funding hops: `MM-DD HH:MM`, or `MM-DD ??:??` when the time of day is unknown. */
export const hopWhenSchema = z
  .string()
  .regex(/^\d{2}-\d{2} (\d{2}:\d{2}|\?\?:\?\?)$/, "expected MM-DD HH:MM or MM-DD ??:??");

/** Evidence: `YYYY-MM-DD HH:MM`, or a same-day range `YYYY-MM-DD HH:MM to HH:MM`. */
export const evidenceAtSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}( to \d{2}:\d{2})?$/, "expected YYYY-MM-DD HH:MM, optionally ' to HH:MM'");

/** Text shown to the user as is. Never empty. */
export const displayTextSchema = z.string().min(1);
