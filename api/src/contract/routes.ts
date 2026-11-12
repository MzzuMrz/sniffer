import { z } from "zod";
import { alertsDataSchema, alertsSeenDataSchema } from "./alerts.js";
import { caseDataSchema, createCaseDataSchema } from "./case.js";
import { errorEnvelopeOf, successEnvelopeOf, type ErrorCode } from "./envelope.js";
import { evidenceDataSchema } from "./evidence.js";
import { linkSchema } from "./link.js";
import { moduleDataSchema } from "./modules/index.js";
import { noteSchema, notesDataSchema } from "./notes.js";
import { shareDataSchema } from "./share.js";
import { snapshotSchema, snapshotsDataSchema } from "./snapshots.js";
import { deletedWatchDataSchema, watchSchema, watchesDataSchema } from "./watches.js";

/**
 * One route of the contract: the shape of `meta.route`, the payload it answers with and the
 * error codes it can answer with. `response` accepts the success envelope or one of those errors.
 */
const defineRoute = <D extends z.ZodType, const C extends readonly ErrorCode[]>(path: RegExp, data: D, errors: C) => {
  const success = successEnvelopeOf(data, path);
  const [first, ...rest] = errors;
  const response: z.ZodType =
    first === undefined ? success : z.union([success, errorEnvelopeOf([first, ...rest], path)]);
  return { path, data, errors, success, response };
};

/** Every route, keyed by the name of the mock method that implements it. */
export const routes = {
  createCase: defineRoute(/^POST \/cases$/, createCaseDataSchema, ["invalid_mint"]),
  getCase: defineRoute(/^GET \/cases\/[^/]+$/, caseDataSchema, ["not_found"]),
  getModule: defineRoute(/^GET \/cases\/[^/]+\/modules\/[^/]+$/, moduleDataSchema, ["not_found", "module_building"]),
  getLink: defineRoute(/^GET \/cases\/[^/]+\/links\/[^/]+$/, linkSchema, ["not_found"]),
  getEvidence: defineRoute(/^GET \/cases\/[^/]+\/evidence\/[^/]+$/, evidenceDataSchema, ["not_found"]),
  listNotes: defineRoute(/^GET \/cases\/[^/]+\/notes$/, notesDataSchema, []),
  addNote: defineRoute(/^POST \/cases\/[^/]+\/notes$/, noteSchema, ["empty_note", "note_too_long"]),
  listSnapshots: defineRoute(/^GET \/cases\/[^/]+\/snapshots$/, snapshotsDataSchema, []),
  takeSnapshot: defineRoute(/^POST \/cases\/[^/]+\/snapshots$/, snapshotSchema, []),
  getShare: defineRoute(/^GET \/cases\/[^/]+\/share$/, shareDataSchema, []),
  listWatches: defineRoute(/^GET \/watches$/, watchesDataSchema, []),
  createWatch: defineRoute(/^POST \/watches$/, watchSchema, ["bad_kind", "empty_target", "bad_rule", "duplicate"]),
  deleteWatch: defineRoute(/^DELETE \/watches\/[^/]+$/, deletedWatchDataSchema, ["not_found"]),
  listAlerts: defineRoute(/^GET \/alerts$/, alertsDataSchema, []),
  markAlertsSeen: defineRoute(/^POST \/alerts\/seen$/, alertsSeenDataSchema, []),
} as const;

export type RouteName = keyof typeof routes;

/** Payload type of a route: `RouteData<"getCase">`. */
export type RouteData<N extends RouteName> = z.infer<(typeof routes)[N]["data"]>;

/** Error codes a route can answer with: `RouteError<"addNote">`. */
export type RouteError<N extends RouteName> = (typeof routes)[N]["errors"][number];
