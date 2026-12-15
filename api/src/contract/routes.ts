import { z } from "zod";
import { alertsDataSchema, alertsSeenDataSchema } from "./alerts.js";
import { caseDataSchema, createCaseDataSchema } from "./case.js";
import { authNonceDataSchema, logoutDataSchema, meDataSchema, queueSummarySchema } from "./access.js";
import { errorEnvelopeOf, successEnvelopeOf, type AnyErrorCode } from "./envelope.js";
import { evidenceDataSchema } from "./evidence.js";
import { linkSchema } from "./link.js";
import { moduleDataSchema } from "./modules/index.js";
import { noteSchema, notesDataSchema } from "./notes.js";
import { eventsAcceptedSchema, recentCasesDataSchema } from "./public.js";
import { launchSurvivalSchema, studyTokensSchema } from "./study.js";
import { shareDataSchema } from "./share.js";
import { signalsDataSchema } from "./signals.js";
import { snapshotSchema, snapshotsDataSchema } from "./snapshots.js";
import { deletedWatchDataSchema, watchSchema, watchesDataSchema } from "./watches.js";
import { whitelistJoinedSchema } from "./whitelist.js";

/**
 * One route of the contract: the shape of `meta.route`, the payload it answers with and the
 * error codes it can answer with. `response` accepts the success envelope or one of those errors.
 */
const defineRoute = <D extends z.ZodType, const C extends readonly AnyErrorCode[]>(path: RegExp, data: D, errors: C) => {
  const success = successEnvelopeOf(data, path);
  const [first, ...rest] = errors;
  const response: z.ZodType =
    first === undefined ? success : z.union([success, errorEnvelopeOf([first, ...rest], path)]);
  return { path, data, errors, success, response };
};

/** Every route, keyed by the name of the mock method that implements it. */
export const routes = {
  createCase: defineRoute(/^POST \/cases$/, createCaseDataSchema, [
    "invalid_mint",
    "unauthenticated",
    "wallet_not_eligible",
    "history_unavailable",
    "free_analysis_used",
    "quota_exhausted",
    "chain_unavailable",
    "daily_limit_reached",
  ]),
  getCase: defineRoute(/^GET \/cases\/[^/]+$/, caseDataSchema, ["not_found"]),
  getModule: defineRoute(/^GET \/cases\/[^/]+\/modules\/[^/]+$/, moduleDataSchema, ["not_found", "module_building"]),
  getLink: defineRoute(/^GET \/cases\/[^/]+\/links\/[^/]+$/, linkSchema, ["not_found"]),
  getEvidence: defineRoute(/^GET \/cases\/[^/]+\/evidence\/[^/]+$/, evidenceDataSchema, ["not_found"]),
  listNotes: defineRoute(/^GET \/cases\/[^/]+\/notes$/, notesDataSchema, []),
  addNote: defineRoute(/^POST \/cases\/[^/]+\/notes$/, noteSchema, ["empty_note", "note_too_long", "not_found", "limit_reached"]),
  listSnapshots: defineRoute(/^GET \/cases\/[^/]+\/snapshots$/, snapshotsDataSchema, []),
  takeSnapshot: defineRoute(/^POST \/cases\/[^/]+\/snapshots$/, snapshotSchema, ["not_found", "limit_reached"]),
  getShare: defineRoute(/^GET \/cases\/[^/]+\/share$/, shareDataSchema, []),
  listWatches: defineRoute(/^GET \/watches$/, watchesDataSchema, []),
  createWatch: defineRoute(/^POST \/watches$/, watchSchema, ["bad_kind", "empty_target", "bad_rule", "duplicate", "target_too_long", "limit_reached", "case_required"]),
  deleteWatch: defineRoute(/^DELETE \/watches\/[^/]+$/, deletedWatchDataSchema, ["not_found"]),
  listAlerts: defineRoute(/^GET \/alerts$/, alertsDataSchema, []),
  markAlertsSeen: defineRoute(/^POST \/alerts\/seen$/, alertsSeenDataSchema, []),
} as const;

/**
 * Routes only the real API has: sign-in and the free week's queue (contract-changes.md C20, C21),
 * the cases anyone can open (C31), anonymous funnel events (C32), the survival study (C34) and the
 * whitelist (C40).
 */
export const serverRoutes = {
  authNonce: defineRoute(/^POST \/auth\/nonce$/, authNonceDataSchema, ["bad_request"]),
  authVerify: defineRoute(/^POST \/auth\/verify$/, meDataSchema, ["bad_request", "nonce_invalid", "bad_signature"]),
  authLogout: defineRoute(/^POST \/auth\/logout$/, logoutDataSchema, []),
  getMe: defineRoute(/^GET \/auth\/me$/, meDataSchema, []),
  getQueue: defineRoute(/^GET \/queue$/, queueSummarySchema, []),
  getSignals: defineRoute(/^GET \/cases\/[^/]+\/signals$/, signalsDataSchema, ["not_found"]),
  listRecentCases: defineRoute(/^GET \/recent-cases$/, recentCasesDataSchema, ["bad_request"]),
  recordEvents: defineRoute(/^POST \/events$/, eventsAcceptedSchema, ["bad_request"]),
  getLaunchSurvival: defineRoute(/^GET \/launch-survival$/, launchSurvivalSchema, ["bad_request", "not_found"]),
  listStudyTokens: defineRoute(/^GET \/launch-survival\/tokens$/, studyTokensSchema, ["bad_request"]),
  joinWhitelist: defineRoute(/^POST \/whitelist$/, whitelistJoinedSchema, ["bad_request"]),
} as const;

/** Every route of the real API: the mock's and the server's own. */
export const allRoutes = { ...routes, ...serverRoutes } as const;

export type RouteName = keyof typeof allRoutes;
/** A route of the mock (the parity and the client tests compare these). */
export type MockRouteName = keyof typeof routes;

/** Payload type of a route: `RouteData<"getCase">`. */
export type RouteData<N extends RouteName> = z.infer<(typeof allRoutes)[N]["data"]>;

/** Error codes a route can answer with: `RouteError<"addNote">`. */
export type RouteError<N extends RouteName> = (typeof allRoutes)[N]["errors"][number];
