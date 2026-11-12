import type { FastifyReply, FastifyRequest } from "fastify";
import type { UserStore } from "../store/user-store.js";

/** Name of the anonymous session cookie. */
export const SESSION_COOKIE = "tl_sid";

const ONE_YEAR_S = 365 * 24 * 3600;
const sessionsByRequest = new WeakMap<object, string>();

/**
 * Until auth exists (stage 9), an anonymous cookie identifies the visitor: notes, snapshots,
 * watches and alerts belong to it. A request without a valid cookie gets a new session, seeded
 * like a fresh mock, and the cookie that names it.
 */
export function sessionHook(users: UserStore, options: { secure: boolean }) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (request.method === "OPTIONS" || request.url === "/health") return;
    const cookie = request.cookies[SESSION_COOKIE];
    let sessionId = cookie !== undefined && (await users.sessionExists(cookie)) ? cookie : undefined;
    if (sessionId === undefined) {
      sessionId = await users.createSession();
      reply.setCookie(SESSION_COOKIE, sessionId, {
        path: "/",
        httpOnly: true,
        sameSite: options.secure ? "none" : "lax",
        secure: options.secure,
        maxAge: ONE_YEAR_S,
      });
    }
    sessionsByRequest.set(request, sessionId);
  };
}

/** The session the hook resolved for this request. */
export function sessionOf(request: FastifyRequest): string {
  const sessionId = sessionsByRequest.get(request);
  if (sessionId === undefined) throw new Error("no session resolved for this request");
  return sessionId;
}
