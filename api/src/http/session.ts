import type { FastifyReply, FastifyRequest } from "fastify";
import type { AuthStore, Principal } from "../auth/store.js";
import type { UserStore } from "../store/user-store.js";

/** Name of the session cookie (anonymous or signed in). */
export const SESSION_COOKIE = "tl_sid";

const ONE_YEAR_S = 365 * 24 * 3600;
const principals = new WeakMap<object, Principal>();

/** Paths that never get a session: probes, metrics, preflights. */
export const SESSIONLESS = new Set(["/health", "/ready", "/metrics"]);

export type CookieOptions = { secure: boolean };

/** Sets the session cookie: httpOnly always; `Secure` and `SameSite=None` behind HTTPS (the web is on another origin). */
export function setSessionCookie(reply: FastifyReply, sessionId: string, options: CookieOptions, maxAgeS = ONE_YEAR_S): void {
  reply.setCookie(SESSION_COOKIE, sessionId, {
    path: "/",
    httpOnly: true,
    sameSite: options.secure ? "none" : "lax",
    secure: options.secure,
    maxAge: maxAgeS,
  });
}

/**
 * Resolves who calls. A request without a valid cookie gets a new anonymous session, seeded like a
 * fresh mock, and the cookie that names it. A signed-in session owns the user's data (ADR 0022).
 */
export function sessionHook(users: UserStore, auth: AuthStore, options: CookieOptions) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (request.method === "OPTIONS" || SESSIONLESS.has(request.url.split("?")[0] ?? "")) return;
    const cookie = request.cookies[SESSION_COOKIE];
    /* One query: the session and, if signed in, its user (an unknown or malformed cookie is no session). */
    let principal = cookie === undefined ? undefined : await auth.principal(cookie);
    if (principal === undefined) {
      const sessionId = await users.createSession();
      setSessionCookie(reply, sessionId, options);
      principal = { sessionId, ownerId: sessionId, user: null };
    }
    principals.set(request, principal);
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
