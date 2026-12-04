import { timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { NO_SESSION, type AuthStore, type Principal } from "../auth/store.js";
import type { UserStore } from "../store/user-store.js";
import { earlyError, messages } from "./envelope.js";

/** Name of the session cookie (anonymous or signed in). */
export const SESSION_COOKIE = "tl_sid";

/** Header that carries the session's CSRF token: the API sends it on every answer, the web sends it back on writes. */
export const CSRF_HEADER = "x-csrf-token";

const THIRTY_DAYS_S = 30 * 24 * 3600;
const principals = new WeakMap<object, Principal>();

/** Paths that never get a session: probes, metrics, preflights. */
export const SESSIONLESS = new Set(["/health", "/ready", "/metrics"]);

/**
 * Writes that never touch a session (POST /events, ADR 0030): no cookie read or set and no CSRF token,
 * so an event names nobody. Unlike SESSIONLESS, they still go through the per-IP limit and the origin
 * guard.
 */
export const COOKIELESS_WRITES = new Set(["/events"]);

/**
 * Public reads about no one (the survival study, C34): never a session, never a CSRF token, so a shared
 * cache can keep their answers. They still go through the per-IP limit.
 */
export const PUBLIC_READS = new Set(["/launch-survival", "/launch-survival/tokens"]);

/**
 * Reads that are about the caller's own rows (and the route the web asks its CSRF token from): they
 * open a session. Every other read without a cookie is answered without one (hardening B11): a
 * crawler or a flood of cookieless GETs stores nothing.
 */
const USER_READS = /^\/(watches|alerts|auth\/me|cases\/[^/]+\/(notes|snapshots))$/;

const writes = (method: string) => method === "POST" || method === "DELETE";

export type CookieOptions = { secure: boolean };

/**
 * Sets the session cookie: httpOnly, SameSite=Lax (ADR 0011, hardening B11), and Secure behind
 * HTTPS. Lax needs the web and the API on the same site (sniffer.example and
 * api.sniffer.example); a cross-site request carries no cookie.
 */
export function setSessionCookie(reply: FastifyReply, sessionId: string, options: CookieOptions, maxAgeS = THIRTY_DAYS_S): void {
  reply.setCookie(SESSION_COOKIE, sessionId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: options.secure,
    maxAge: maxAgeS,
  });
}

/**
 * Resolves who calls. A request without a valid cookie gets a new anonymous session (seeded in demo
 * mode) and the cookie that names it, only when it writes or reads its own rows; otherwise it is
 * answered as nobody. A signed-in session owns the user's data (ADR 0022). Every answer of a session
 * carries its CSRF token.
 */
export function sessionHook(users: UserStore, auth: AuthStore, options: CookieOptions) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const path = request.url.split("?")[0] ?? "";
    if (request.method === "OPTIONS" || SESSIONLESS.has(path)) return;
    if (COOKIELESS_WRITES.has(path) || (request.method === "GET" && PUBLIC_READS.has(path))) {
      principals.set(request, NO_SESSION);
      return;
    }
    const cookie = request.cookies[SESSION_COOKIE];
    /* One query: the session and, if signed in, its user (an unknown, expired or malformed cookie is no session). */
    let principal = cookie === undefined ? undefined : await auth.principal(cookie);
    if (principal === undefined) {
      if (writes(request.method) || USER_READS.test(path)) {
        const sessionId = await users.createSession();
        setSessionCookie(reply, sessionId, options);
        principal = await auth.principal(sessionId);
        if (principal === undefined) throw new Error("a session just created is not readable");
      } else {
        principal = NO_SESSION;
      }
    }
    if (principal.csrf !== null) void reply.header(CSRF_HEADER, principal.csrf);
    principals.set(request, principal);
  };
}

const sameToken = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * CSRF (ADR 0011, hardening B11): a POST or DELETE must carry its session's token in x-csrf-token.
 * The token is in no cookie: only a page the API answers with CORS can read it from a response, so
 * another site cannot forge a write even if the browser sends the cookie. A session created by this
 * very request has a token the caller could not know yet: refused, and the answer carries it.
 */
export function csrfHook() {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const path = request.url.split("?")[0] ?? "";
    if (!writes(request.method) || SESSIONLESS.has(path) || COOKIELESS_WRITES.has(path)) return;
    const expected = principals.get(request)?.csrf ?? null;
    const sent = request.headers[CSRF_HEADER];
    if (expected !== null && typeof sent === "string" && sameToken(sent, expected)) return;
    const { status, body } = earlyError("csrf_invalid", `${request.method} ${request.url.split("?")[0] ?? request.url}`, messages.csrfInvalid);
    await reply.code(status).send(body);
  };
}

/** Who this request is: its session, the owner of its data and the signed-in user, if any. */
export function principalOf(request: FastifyRequest): Principal {
  const principal = principals.get(request);
  if (principal === undefined) throw new Error("no session resolved for this request");
  return principal;
}

/** The session whose notes, snapshots, watches and alerts this request reads and writes. */
export function sessionOf(request: FastifyRequest): string {
  return principalOf(request).ownerId;
}
