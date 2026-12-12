import { z } from "zod";
import { displayTextSchema, isoInstantSchema } from "./primitives.js";

/**
 * The envelope every call answers with:
 *
 *   success: { ok: true,  data, error: null, meta: { read_at, sources, route } }
 *   error:   { ok: false, data: null, error: { code, message }, meta: { route } }
 */

/** Every error code the contract defines. */
export const errorCodeSchema = z.enum([
  "invalid_mint",
  "not_found",
  "module_building",
  "empty_note",
  "note_too_long",
  "bad_kind",
  "empty_target",
  "bad_rule",
  "duplicate",
]);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

/**
 * Error codes only the real API answers with (contract-changes.md C22): access, the free-week
 * queue and rate limits. `errorCodeSchema` stays exactly what the mock produces.
 */
export const serverErrorCodeSchema = z.enum([
  "unauthenticated",
  "bad_signature",
  "nonce_invalid",
  "wallet_not_eligible",
  "history_unavailable",
  "free_analysis_used",
  "quota_exhausted",
  "rate_limited",
  "bad_request",
  "chain_unavailable",
  "limit_reached",
  "target_too_long",
  "csrf_invalid",
  "case_required",
  /* C29: today's credit cap cannot pay one more build; new analyses wait for 00:00 UTC. */
  "daily_limit_reached",
]);
export type ServerErrorCode = z.infer<typeof serverErrorCodeSchema>;

/** Any code a route of the real API can answer with. */
export const anyErrorCodeSchema = z.enum([...errorCodeSchema.options, ...serverErrorCodeSchema.options]);
export type AnyErrorCode = z.infer<typeof anyErrorCodeSchema>;

/** `"METHOD /path"` with ids already interpolated. The frontend prints it. */
export const routeLabelSchema = z.string().regex(/^(GET|POST|DELETE) \/.*$/, "expected 'METHOD /path'");

/** One typed error: a fixed code and the message shown to the user as is. */
export const apiErrorOf = <const C extends ErrorCode>(code: C) =>
  z.strictObject({ code: z.literal(code), message: displayTextSchema });

/** Each error of the contract as its own schema, keyed by code. */
export const apiErrorSchemas = {
  invalid_mint: apiErrorOf("invalid_mint"),
  not_found: apiErrorOf("not_found"),
  module_building: apiErrorOf("module_building"),
  empty_note: apiErrorOf("empty_note"),
  note_too_long: apiErrorOf("note_too_long"),
  bad_kind: apiErrorOf("bad_kind"),
  empty_target: apiErrorOf("empty_target"),
  bad_rule: apiErrorOf("bad_rule"),
  duplicate: apiErrorOf("duplicate"),
} as const satisfies { [C in ErrorCode]: z.ZodType<{ code: C; message: string }> };

/** Any error of the contract. */
export const apiErrorSchema = z.strictObject({ code: anyErrorCodeSchema, message: displayTextSchema });
export type ApiError = z.infer<typeof apiErrorSchema>;

/** `meta` of a successful answer. `read_at` is mandatory; `sources` may be empty. */
export const successMetaSchema = z.strictObject({
  read_at: isoInstantSchema,
  build_id: z.uuid().optional(),
  sources: z.array(z.string().min(1)),
  route: routeLabelSchema,
});
export type SuccessMeta = z.infer<typeof successMetaSchema>;

/** `meta` of an error: only the route, no `read_at` and no `sources`. */
export const errorMetaSchema = z.strictObject({ route: routeLabelSchema });
export type ErrorMeta = z.infer<typeof errorMetaSchema>;

const routeMatching = (pattern: RegExp | undefined) =>
  pattern === undefined ? routeLabelSchema : routeLabelSchema.regex(pattern, `route does not match ${String(pattern)}`);

/** Success envelope around a payload schema; `route` narrows `meta.route` when given. */
export const successEnvelopeOf = <D extends z.ZodType>(data: D, route?: RegExp) =>
  z.strictObject({
    ok: z.literal(true),
    data,
    error: z.null(),
    meta: successMetaSchema.extend({ route: routeMatching(route) }),
  });

/** Error envelope limited to the codes a route can answer with. */
export const errorEnvelopeOf = <const C extends readonly [AnyErrorCode, ...AnyErrorCode[]]>(codes: C, route?: RegExp) =>
  z.strictObject({
    ok: z.literal(false),
    data: z.null(),
    error: z.strictObject({ code: z.enum(codes), message: displayTextSchema }),
    meta: errorMetaSchema.extend({ route: routeMatching(route) }),
  });

/** Error envelope with any code of the contract. */
export const errorEnvelopeSchema = z.strictObject({
  ok: z.literal(false),
  data: z.null(),
  error: apiErrorSchema,
  meta: errorMetaSchema,
});
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;

/** The full envelope for a payload: success or any error, discriminated by `ok`. */
export const envelopeOf = <D extends z.ZodType>(data: D) =>
  z.discriminatedUnion("ok", [successEnvelopeOf(data), errorEnvelopeSchema]);

export type SuccessEnvelope<T> = { ok: true; data: T; error: null; meta: SuccessMeta };
export type Envelope<T> = SuccessEnvelope<T> | ErrorEnvelope;
