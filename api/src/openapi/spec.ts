import { STUDY_TOKENS_DEFAULT, STUDY_TOKENS_MAX } from "../contract/study.js";
import { z } from "zod";
import {
  allRoutes,
  authNonceInputSchema,
  authVerifyInputSchema,
  createWatchInputSchema,
  eventsInputSchema,
  mintSchema,
  RECENT_CASES_DEFAULT,
  RECENT_CASES_MAX,
  statusEventSchema,
  type RouteName,
  whitelistInputSchema,
} from "../contract/index.js";
import { CONTRACT_VERSION } from "../contract/version.js";
import { errorStatus } from "../http/envelope.js";

/*
 * The OpenAPI document (3.1) generated from api/src/contract (ADR 0026): every route of the mock and
 * of the real API, with its body, its success envelope and one error answer per HTTP status with
 * the codes it can carry. Nothing here is written by hand except where each route lives (method,
 * path, parameters, body), which the contract does not say.
 */

type Method = "get" | "post" | "delete";
type QueryParam = { name: string; description: string; schema: Record<string, unknown> };
type RouteDoc = { method: Method; path: string; summary: string; status?: number; body?: z.ZodType; tag: string; query?: QueryParam[]; bodyTypes?: string[] };

const BODY_MINT = z.strictObject({ mint: mintSchema.describe("A Solana mint, base58. Extra spaces are trimmed.") });
const BODY_NOTE = z.strictObject({ text: z.string().describe("Up to 1,000 characters.") });

/** Where each route of the contract lives. */
export const ROUTE_DOCS: Record<RouteName, RouteDoc> = {
  createCase: {
    method: "post", path: "/cases", summary: "Create or reopen the case of a mint", status: 201, body: BODY_MINT, tag: "cases",
    query: [{ name: "evaluate", description: "Require a signed-in wallet, including when the case already exists.", schema: { type: "boolean" } }],
  },
  getCase: { method: "get", path: "/cases/{id}", summary: "A case and the status of its nine modules (and its place in the queue)", tag: "cases" },
  getModule: { method: "get", path: "/cases/{id}/modules/{module}", summary: "One module's payload, with findings, gaps and evidence ids", tag: "cases" },
  getLink: { method: "get", path: "/cases/{id}/links/{linkId}", summary: "One link of the holders map", tag: "cases" },
  getEvidence: { method: "get", path: "/cases/{id}/evidence/{evidenceId}", summary: "The citable detail of one evidence", tag: "cases" },
  listNotes: { method: "get", path: "/cases/{id}/notes", summary: "The caller's private notes on a case", tag: "notes" },
  addNote: { method: "post", path: "/cases/{id}/notes", summary: "Add a private note", status: 201, body: BODY_NOTE, tag: "notes" },
  listSnapshots: { method: "get", path: "/cases/{id}/snapshots", summary: "The caller's snapshots of a case", tag: "snapshots" },
  takeSnapshot: { method: "post", path: "/cases/{id}/snapshots", summary: "Freeze the case's current values", status: 201, tag: "snapshots" },
  getShare: { method: "get", path: "/cases/{id}/share", summary: "Shareable view: findings, sources and dates, never notes or the owner", tag: "cases" },
  listWatches: { method: "get", path: "/watches", summary: "The caller's watches", tag: "watches" },
  createWatch: { method: "post", path: "/watches", summary: "Create a watch (a rule text of WATCH_RULES, or rule_id and params)", status: 201, body: createWatchInputSchema, tag: "watches" },
  deleteWatch: { method: "delete", path: "/watches/{watchId}", summary: "Delete a watch", tag: "watches" },
  listAlerts: { method: "get", path: "/alerts", summary: "The caller's alerts, newest first", tag: "watches" },
  markAlertsSeen: { method: "post", path: "/alerts/seen", summary: "Mark every alert seen", tag: "watches" },
  authNonce: { method: "post", path: "/auth/nonce", summary: "A sign-in message for a wallet to sign (a message, never a transaction)", body: authNonceInputSchema, tag: "auth" },
  authVerify: { method: "post", path: "/auth/verify", summary: "Sign in with the signed message; sets the session cookie", body: authVerifyInputSchema, tag: "auth" },
  authLogout: { method: "post", path: "/auth/logout", summary: "Sign out", tag: "auth" },
  getMe: { method: "get", path: "/auth/me", summary: "The signed-in wallet, if any", tag: "auth" },
  getQueue: { method: "get", path: "/queue", summary: "The free week: quota, used, left, closing time, waiting and building", tag: "queue" },
  getSignals: {
    method: "get",
    path: "/cases/{id}/signals",
    summary: "The case in short: what looks off, what looks fine and what could not be checked, each line with its level and evidence (ADR 0029)",
    tag: "cases",
  },
  listRecentCases: {
    method: "get",
    path: "/recent-cases",
    summary: "Cases anyone can open, newest first: finished public builds, with the token's own name and symbol",
    tag: "cases",
    query: [
      { name: "limit", description: `How many, 1 to ${RECENT_CASES_MAX}.`, schema: { type: "integer", minimum: 1, maximum: RECENT_CASES_MAX, default: RECENT_CASES_DEFAULT } },
      { name: "mint", description: "Exact Solana mint to look up in the public archive. Matches include the finished build id.", schema: { type: "string", pattern: "^[1-9A-HJ-NP-Za-km-z]{32,44}$" } },
    ],
  },
  recordEvents: {
    method: "post",
    path: "/events",
    summary: "Anonymous funnel events of one page load: no session, no cookie, nothing that names a person (ADR 0030)",
    status: 202,
    body: eventsInputSchema,
    /* navigator.sendBeacon sends its body as text/plain. */
    bodyTypes: ["application/json", "text/plain"],
    tag: "events",
  },
  joinWhitelist: {
    method: "post",
    path: "/whitelist",
    summary: "Join the whitelist with an email and a Solana wallet; one row per wallet, never read back over the API (ADR 0044)",
    status: 201,
    body: whitelistInputSchema,
    tag: "whitelist",
  },
  getLaunchSurvival: {
    method: "get",
    path: "/launch-survival",
    summary: "The launch survival study (ADR 0038): how long tokens keep trading, by launchpad, from CoinGecko's onchain data; public, cacheable",
    tag: "study",
    query: [{ name: "at", description: "A day (YYYY-MM-DD): that day's latest picture instead of the latest.", schema: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } }],
  },
  listStudyTokens: {
    method: "get",
    path: "/launch-survival/tokens",
    summary: "The followed tokens behind the study's figures, newest first, each linked to its pool on GeckoTerminal",
    tag: "study",
    query: [
      { name: "launchpad", description: "A launchpad id: pump.fun or a CoinGecko dex id.", schema: { type: "string" } },
      { name: "outcome", description: "d1, d7 or d30 (still trading then) or faded7.", schema: { type: "string", enum: ["d1", "d7", "d30", "faded7"] } },
      { name: "deployers", description: "pump.fun: tokens the creator launched in the 7 days before.", schema: { type: "string", enum: ["0", "1-9", "10+"] } },
      { name: "cursor", description: "next_cursor of the last page.", schema: { type: "string" } },
      { name: "limit", description: `How many, 1 to ${STUDY_TOKENS_MAX}.`, schema: { type: "integer", minimum: 1, maximum: STUDY_TOKENS_MAX, default: STUDY_TOKENS_DEFAULT } },
    ],
  },
};

const PARAMS: Record<string, string> = {
  id: "Case id (0142 in demo mode; 1001 and up in live mode).",
  module: "One of overview, holders, security, deployer, funding, social, summary, watchlists, cases.",
  linkId: "A link id of the holders map.",
  evidenceId: "An evidence alias (E-01, S-02...).",
  watchId: "A watch id.",
};

/** JSON Schema of a contract schema, as the API sends it (refinements are not representable and are left out). */
const schemaOf = (schema: z.ZodType): Record<string, unknown> => {
  const json = z.toJSONSchema(schema, { io: "output", unrepresentable: "any" }) as Record<string, unknown>;
  delete json["$schema"];
  return json;
};

/** Marks error codes as an open set: a new code is additive (the front shows `error.message` for any code). */
function errorEnvelope(codes: readonly string[]): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      ok: { const: false },
      data: { type: "null" },
      error: {
        type: "object",
        properties: { code: { type: "string", enum: [...codes], "x-extensible-enum": true }, message: { type: "string" } },
        required: ["code", "message"],
        additionalProperties: false,
      },
      meta: { type: "object", properties: { route: { type: "string" } }, required: ["route"], additionalProperties: false },
    },
    required: ["ok", "data", "error", "meta"],
    additionalProperties: false,
  };
}

/** Errors any route can answer before it runs (rate limits, a refused origin, a write without its CSRF token) or when the server fails. */
const EARLY: [number, string[]][] = [
  [429, ["rate_limited"]],
  [403, ["bad_request", "csrf_invalid"]],
  [500, ["internal"]],
];

export function buildOpenApi(): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [name, doc] of Object.entries(ROUTE_DOCS) as [RouteName, RouteDoc][]) {
    const route = allRoutes[name];
    const byStatus = new Map<number, string[]>();
    for (const code of route.errors) byStatus.set(errorStatus(code), [...(byStatus.get(errorStatus(code)) ?? []), code]);
    for (const [status, codes] of EARLY) byStatus.set(status, [...new Set([...(byStatus.get(status) ?? []), ...codes])]);
    const responses: Record<string, unknown> = {
      [String(doc.status ?? 200)]: { description: "Success envelope", content: { "application/json": { schema: schemaOf(route.success) } } },
    };
    for (const [status, codes] of [...byStatus.entries()].sort(([a], [b]) => a - b)) {
      responses[String(status)] = { description: `Error envelope: ${codes.join(", ")}`, content: { "application/json": { schema: errorEnvelope(codes) } } };
    }
    const params = [...doc.path.matchAll(/\{(\w+)\}/g)].map(m => m[1] ?? "");
    const body = doc.body;
    paths[doc.path] = {
      ...paths[doc.path],
      [doc.method]: {
        operationId: name,
        summary: doc.summary,
        tags: [doc.tag],
        ...(params.length === 0 && doc.query === undefined
          ? {}
          : {
              parameters: [
                ...(["getCase", "getModule", "getEvidence", "getSignals"].includes(name) ? [{ name: "build_id", in: "query", required: false, description: "Pin this read to one visible build of the case.", schema: { type: "string", format: "uuid" } }] : []),
                ...params.map(p => ({ name: p, in: "path", required: true, description: PARAMS[p] ?? p, schema: { type: "string" } })),
                ...(doc.query ?? []).map(q => ({ name: q.name, in: "query", required: false, description: q.description, schema: q.schema })),
              ],
            }),
        ...(body === undefined ? {} : { requestBody: { required: true, content: Object.fromEntries((doc.bodyTypes ?? ["application/json"]).map(type => [type, { schema: schemaOf(body) }])) } }),
        responses,
      },
    };
  }
  paths["/cases/{id}/events"] = {
    get: {
      operationId: "caseEvents",
      summary: "Build status as Server-Sent Events: the current state, one event per change, then `done`",
      tags: ["cases"],
      parameters: [{ name: "id", in: "path", required: true, description: PARAMS["id"], schema: { type: "string" } }],
      responses: { "200": { description: "text/event-stream; each `data:` is a status event", content: { "text/event-stream": { schema: schemaOf(statusEventSchema) } } } },
    },
  };
  return {
    openapi: "3.1.0",
    info: {
      title: "Sniffer API",
      version: CONTRACT_VERSION,
      description: "Generated from api/src/contract (pnpm openapi). Changes for the front: docs/backend/api-changelog.md.",
    },
    servers: [{ url: "/" }],
    components: {
      securitySchemes: { session: { type: "apiKey", in: "cookie", name: "tl_sid", description: "httpOnly session cookie, anonymous or signed in with a wallet (POST /auth/verify)." } },
    },
    security: [{ session: [] }],
    paths: Object.fromEntries(Object.entries(paths).sort(([a], [b]) => a.localeCompare(b))),
  };
}
