import { z } from "zod";
import { errorEnvelopeSchema, routes, type ErrorCode, type RouteName } from "../contract/index.js";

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
} as const;

/** HTTP status for each error of the contract. The body is the envelope whatever the status. */
const ERROR_STATUS: Record<ErrorCode, number> = {
  invalid_mint: 400,
  empty_note: 400,
  note_too_long: 400,
  bad_kind: 400,
  empty_target: 400,
  bad_rule: 400,
  not_found: 404,
  module_building: 409,
  duplicate: 409,
};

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
};

export const ok = (
  name: RouteName,
  route: string,
  data: unknown,
  options: { sources?: string[]; readAt?: Date; status?: number } = {},
): RouteResult => ({
  name,
  status: options.status ?? 200,
  body: {
    ok: true,
    data,
    error: null,
    meta: { read_at: (options.readAt ?? new Date()).toISOString(), sources: options.sources ?? [], route },
  },
});

export const fail = (name: RouteName, route: string, code: ErrorCode, message: string): RouteResult => ({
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

export type CheckedAnswer = { status: number; body: unknown };

/**
 * Every answer goes through here: it is parsed with its route's schema and, if it does not match,
 * a 500 is sent instead and the reason is logged. Broken data never leaves the API.
 */
export function checkAnswer(result: RouteResult, logError: (message: string) => void): CheckedAnswer {
  const parsed = routes[result.name].response.safeParse(result.body);
  /* Send the body as built, not Zod's copy: Zod reorders keys, and key order is visible in the UI. */
  if (parsed.success) {
    if (result.extra === undefined) return { status: result.status, body: result.body };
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
