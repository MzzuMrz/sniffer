import type { FastifyRequest } from "fastify";
import type { AppConfig } from "../config.js";

/** Where the page lives: the host the sign-in message names and the base of a shared case's link. */
export type Site = { domain: string; uri: string };

/**
 * The site a request was made on. AUTH_DOMAIN=auto: the host it was asked on (a tunnel's URL changes
 * on every start, ADR 0028); otherwise the configured AUTH_DOMAIN and AUTH_URI.
 */
export function siteOf(req: FastifyRequest, config: Pick<AppConfig, "auth" | "cookieSecure">): Site {
  const host = req.headers.host;
  if (config.auth.domain === "auto" && host !== undefined) return { domain: host, uri: `${config.cookieSecure ? "https" : "http"}://${host}` };
  return { domain: config.auth.domain, uri: config.auth.uri };
}

/** The link to a case's shared view: the page opens it with `?case=` and shows the findings (contract-changes.md C27). */
export function shareLink(site: Site, caseId: string): string {
  return `${site.uri.replace(/\/+$/, "")}/?case=${encodeURIComponent(caseId)}&view=findings`;
}
