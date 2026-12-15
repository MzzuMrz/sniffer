import { z } from "zod";
import { allRoutes as routes, errorEnvelopeSchema, type AnyErrorCode, type RouteName } from "../contract/index.js";

/**
 * Error messages, word for word as web/js/mock-api.js returns them. The parity test compares every
 * one of them with the mock.
 */
export const messages = {
  invalidMint: "That is not a Solana address: use base58, 32 to 44 characters, no 0, O, I or l.",
  noCase: (id: string) => `No case ${id}.`,
  noModule: (module: string, id: string) => `No module ${module} in case ${id}.`,
  moduleBuilding: (module: string, status: string) => `Module ${module} is ${status}.`,
  noLink: (id: string) => `No link ${id}.`,
  noEvidence: (id: string) => `No evidence ${id}.`,
  emptyNote: "Write something before saving the note.",
  noteTooLong: "Notes are capped at 1,000 characters.",
  badKind: "Choose a token, a wallet or an account.",
  emptyTarget: "Name what to watch: a $TICKER, an address or an @account.",
  badRule: "Pick one of the rules offered for this kind.",
  duplicate: (target: string) => `${target} already has that rule.`,
  watchGone: "That watch is already gone.",
  /* Production (contract-changes.md C22): not in the mock. */
  unauthenticated: "Sign in with your wallet to analyze a new token. Cases already analyzed open without signing in.",
  evaluatorUnauthenticated: "Connect a wallet to use the mint evaluator.",
  refreshUnauthenticated: "Sign in with your wallet to rebuild a case with fresh data.",
  walletNotEligible: "This wallet has no earlier transactions. Free analyses need a wallet with at least one.",
  historyUnavailable: "This wallet's history could not be checked right now. Try again in a minute.",
  freeAnalysisUsed: (perWallet: number) =>
    perWallet === 1
      ? "This wallet already used its free analysis. Cases already analyzed still open for free."
      : `This wallet already used its ${perWallet} free analyses. Cases already analyzed still open for free.`,
  /* ADR 0035: "connection", not "network" (the chain is the network). */
  walletTooNew: (before: Date) =>
    `This wallet's first transaction is from ${before.toISOString().slice(0, 10)} or later. Free analyses need a wallet that was in use before the free week. Cases already analyzed still open for free.`,
  freeUsedOnConnection: "The free analyses for this connection are taken. If you are on a VPN, try without it. Cases already analyzed still open for free.",
  quotaExhausted: (total: number) => `The ${total} free analyses are taken. Cases already analyzed still open for free.`,
  weekOver: "The free week is over. Cases already analyzed still open for free.",
  rateLimited: (seconds: number) => `Too many requests. Try again in ${seconds} s.`,
  badWallet: "That is not a Solana wallet address.",
  badSignIn: "Send the wallet, the message as received and its signature.",
  nonceInvalid: "This sign-in message is not valid anymore. Ask for a new one and sign it.",
  badSignature: "The signature does not match this wallet and message.",
  originRefused: "This origin may not call the API.",
  caseRequired: "Open this token's case first: its clusters are watched only once it has been analyzed.",
  csrfInvalid: "This request is missing its session token. Reload the page and try again.",
  /* C31, C32. */
  badLimit: (max: number) => `limit is a whole number from 1 to ${max}.`,
  /* C34. */
  badStudyDay: "at is a day as YYYY-MM-DD.",
  noStudySnapshot: (day: string | undefined) => (day === undefined ? "The survival study has no picture yet." : `The survival study has no picture of ${day}.`),
  badStudyFilter: "launchpad is a launchpad id, outcome one of d1, d7, d30 or faded7, deployers one of 0, 1-9 or 10+, and cursor one given by the last page.",
  badWhitelistEmail: "Enter a valid email address.",
  badWhitelistWallet: "That is not a Solana wallet address: use base58, 32 to 44 characters, no 0, O, I or l.",
  badEvents: "Send a visit id, the mode and 1 to 20 events of the known names, each with at most 6 small props.",
  bodyTooLarge: (max: number) => `This request is too large: at most ${max.toLocaleString("en-US")} bytes.`,
  /* Hardening B12. */
  notAMint: "There is no token mint at that address on Solana.",
  chainUnavailable: "The chain could not be read right now to check this mint. Try again in a minute.",
  /* C29: the day's credit cap, not a passing failure: it says when it resets, never "in a minute". */
  dailyLimitReached: (seconds: number) =>
    `Today's budget for reading the chain is spent. New analyses open again at 00:00 UTC (${seconds < 3600 ? "in under an hour" : `in about ${Math.round(seconds / 3600)} h`}). Cases already analyzed still open for free.`,
  notesLimit: (max: number) => `This session keeps at most ${max} notes.`,
  snapshotsLimit: (max: number) => `A case keeps at most ${max} snapshots per session.`,
  watchesLimit: (max: number) => `This session keeps at most ${max} watches.`,
  targetTooLong: (max: number) => `A watch target is at most ${max} characters.`,
} as const;

/** HTTP status for each error of the contract. The body is the envelope whatever the status. */
const ERROR_STATUS: Record<AnyErrorCode, number> = {
  invalid_mint: 400,
  empty_note: 400,
  note_too_long: 400,
  bad_kind: 400,
  empty_target: 400,
  bad_rule: 400,
  not_found: 404,
  module_building: 409,
  duplicate: 409,
  bad_request: 400,
  unauthenticated: 401,
  nonce_invalid: 401,
  bad_signature: 401,
  wallet_not_eligible: 403,
  free_analysis_used: 403,
  quota_exhausted: 403,
  rate_limited: 429,
  history_unavailable: 503,
  chain_unavailable: 503,
  limit_reached: 409,
  target_too_long: 400,
  csrf_invalid: 403,
  case_required: 409,
  daily_limit_reached: 503,
};

/** HTTP status of an error code (the OpenAPI document groups error answers by it). */
export const errorStatus = (code: AnyErrorCode): number => ERROR_STATUS[code];

/**
 * What a route handler produces, before it is checked against the contract and sent. `extra` is
 * added next to the envelope's fields only after the envelope passed the contract, and is checked
 * against its own schema (explain mode, contract-changes.md C18).
 */
export type RouteResult = {
  name: RouteName;
  status: number;
  body: unknown;
  extra?: { fields: Record<string, unknown>; schema: z.ZodType };
  /** HTTP headers sent with the answer once it passed the contract (`Retry-After`). */
  headers?: Record<string, string>;
};

export const ok = (
  name: RouteName,
  route: string,
  data: unknown,
  options: { buildId?: string; sources?: string[]; readAt?: Date; status?: number; headers?: Record<string, string> } = {},
): RouteResult => ({
  name,
  status: options.status ?? 200,
  ...(options.headers === undefined ? {} : { headers: options.headers }),
  body: {
    ok: true,
    data,
    error: null,
    meta: { read_at: (options.readAt ?? new Date()).toISOString(), sources: options.sources ?? [], route, ...(options.buildId === undefined ? {} : { build_id: options.buildId }) },
  },
});

export const fail = (name: RouteName, route: string, code: AnyErrorCode, message: string): RouteResult => ({
  name,
  status: ERROR_STATUS[code],
  body: { ok: false, data: null, error: { code, message }, meta: { route } },
});

/**
 * Answer sent instead of one that does not match the contract. `internal` is not a code of the
 * contract: it only appears when the server has a bug, and the front treats it as any other error.
 */
export const internalError = (route: string) => ({
  ok: false as const,
  data: null,
  error: { code: "internal", message: "The server could not answer this request. It has been logged." },
  meta: { route },
});

export type CheckedAnswer = { status: number; body: unknown; headers?: Record<string, string> };

/** An error answered before any route runs (rate limits, a refused origin): the envelope of C22. */
export const earlyError = (code: AnyErrorCode, route: string, message: string) => ({
  status: ERROR_STATUS[code],
  body: { ok: false as const, data: null, error: { code, message }, meta: { route } },
});

/**
 * Every answer goes through here: it is parsed with its route's schema and, if it does not match,
 * a 500 is sent instead and the reason is logged. Broken data never leaves the API.
 */
export function checkAnswer(result: RouteResult, logError: (message: string) => void): CheckedAnswer {
  const parsed = routes[result.name].response.safeParse(result.body);
  /* Send the body as built, not Zod's copy: Zod reorders keys, and key order is visible in the UI. */
  if (parsed.success) {
    if (result.extra === undefined) return { status: result.status, body: result.body, ...(result.headers === undefined ? {} : { headers: result.headers }) };
    const extra = result.extra.schema.safeParse(result.extra.fields);
    if (extra.success && typeof result.body === "object" && result.body !== null) {
      return { status: result.status, body: { ...result.body, ...result.extra.fields } };
    }
    const route = routeOf(result.body);
    const detail = extra.success ? "the body is not an object" : z.prettifyError(extra.error);
    logError(`invalid extra fields in ${result.name} (${route}): the answer was not sent.\n${detail}`);
    return { status: 500, body: internalError(route) };
  }
  const route = routeOf(result.body);
  /* The route schema is a union of success and errors; re-parse with the branch that was meant, so
     the log names the field that is wrong instead of "invalid input". */
  const meant = isSuccess(result.body) ? routes[result.name].success : errorEnvelopeSchema;
  const detail = meant.safeParse(result.body);
  const issues = z.prettifyError(detail.success ? parsed.error : detail.error);
  const code = isSuccess(result.body) ? "" : ` (error code not allowed for this route: ${routes[result.name].errors.join(", ") || "none"})`;
  logError(`contract violation in ${result.name} (${route}): the answer was not sent${code}.\n${issues}`);
  return { status: 500, body: internalError(route) };
}

const isSuccess = (body: unknown): boolean =>
  typeof body === "object" && body !== null && "ok" in body && body.ok === true;

function routeOf(body: unknown): string {
  if (typeof body === "object" && body !== null && "meta" in body) {
    const meta = body.meta;
    if (typeof meta === "object" && meta !== null && "route" in meta && typeof meta.route === "string") return meta.route;
  }
  return "unknown route";
}
