import { z } from "zod";
import type { Fetched, ProviderHttp } from "./http.js";
import type { CallContext } from "./meter.js";

/*
 * Internet Archive's Wayback Machine (ADR 0019): the CDX index lists captures of a URL (time, HTTP
 * status, content digest), and a capture replayed raw (`id_`) is the page as it was archived. Only
 * what the social module shows is kept of a capture (title, description, the account's numeric id
 * when the page carries it, whether X said the page does not exist): never the whole page. Free,
 * without a key; no published rate limit, and prefix queries can take tens of seconds (seen live).
 */

export const PROVIDER = "wayback";

export type CdxRow = { timestamp: string; original: string; statuscode: string; mimetype: string; digest: string };

const cdxSchema = z.array(z.array(z.string()));

/** What is kept of an archived X page. */
export const captureExtractSchema = z.strictObject({
  /** HTTP status the archive recorded for the page. */
  status: z.number().int(),
  /** `og:title` or `<title>`: on X profiles, "Name (@handle) on X" or "Name (@handle) / X". */
  title: z.string().nullable(),
  /** `og:description`: the bio of a profile, the text of a post when the capture carries it. */
  description: z.string().nullable(),
  /** Numeric account ids the page names (profile_banners/<id>/, data-user-id). */
  account_ids: z.array(z.string()),
  /** The page says the account or the post does not exist. */
  missing: z.boolean(),
});
export type CaptureExtract = z.infer<typeof captureExtractSchema>;

const META = (name: string) =>
  new RegExp(`<meta[^>]*(?:property|name)="${name}"[^>]*content="([^"]*)"|<meta[^>]*content="([^"]*)"[^>]*(?:property|name)="${name}"`, "i");

const decode = (text: string): string =>
  text
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_m, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");

/** The fields the module shows, from an archived page; the rest of the page is not kept. */
export function extractCapture(html: string, status: number): CaptureExtract {
  const meta = (name: string): string | null => {
    const m = META(name).exec(html);
    const value = m?.[1] ?? m?.[2];
    return value === undefined ? null : decode(value).trim();
  };
  const title = meta("og:title") ?? (/<title>([^<]*)<\/title>/i.exec(html)?.[1]?.trim() ?? null);
  const ids = new Set<string>();
  for (const m of html.matchAll(/profile_banners\/(\d{3,20})\//g)) if (m[1] !== undefined) ids.add(m[1]);
  for (const m of html.matchAll(/data-user-id="(\d{3,20})"/g)) if (m[1] !== undefined) ids.add(m[1]);
  const missing = /This account doesn(?:’|')t exist|Hmm\.\.\.this page doesn(?:’|')t exist|Sorry, that page doesn(?:’|')t exist/i.test(html);
  return { status, title: title === null || title === "" ? null : decode(title), description: meta("og:description"), account_ids: [...ids], missing };
}

export class WaybackClient {
  constructor(
    private readonly http: ProviderHttp,
    private readonly baseUrl: string,
    private readonly ttlMs: number,
    private readonly cdxTimeoutMs: number,
  ) {}

  private base(): string {
    return this.baseUrl.replace(/\/?$/, "/");
  }

  /** Captures of a URL (or of every URL under it), oldest first. */
  async cdx(
    query: { url: string; matchType?: "exact" | "prefix"; from?: string; to?: string; limit: number; collapse?: string },
    ctx: CallContext,
    signal?: AbortSignal,
  ): Promise<Fetched<CdxRow[]>> {
    const params = new URLSearchParams({ url: query.url, output: "json", fl: "timestamp,original,statuscode,mimetype,digest", limit: String(query.limit) });
    if (query.matchType !== undefined) params.set("matchType", query.matchType);
    if (query.from !== undefined) params.set("from", query.from);
    if (query.to !== undefined) params.set("to", query.to);
    if (query.collapse !== undefined) params.set("collapse", query.collapse);
    const path = `cdx/search/cdx?${params.toString()}`;
    return this.http.request(
      {
        provider: PROVIDER,
        endpoint: "cdx",
        url: new URL(path, this.base()).toString(),
        method: "GET",
        query: { path },
        ttlMs: this.ttlMs,
        timeoutMs: this.cdxTimeoutMs,
        /* An empty index answers with no body at all. */
        responseType: "text",
        keep: payload => {
          const text = typeof payload === "string" ? payload.trim() : "";
          if (text === "") return [];
          const rows = cdxSchema.parse(JSON.parse(text));
          return rows.slice(1).map(([timestamp = "", original = "", statuscode = "", mimetype = "", digest = ""]) => ({ timestamp, original, statuscode, mimetype, digest }));
        },
        schema: z.array(z.strictObject({ timestamp: z.string(), original: z.string(), statuscode: z.string(), mimetype: z.string(), digest: z.string() })),
        credits: () => 0,
      },
      ctx,
      signal,
    );
  }

  /** One capture, raw, reduced to what the module shows. */
  capture(timestamp: string, url: string, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<CaptureExtract>> {
    const path = `web/${timestamp}id_/${url}`;
    return this.http.request(
      {
        provider: PROVIDER,
        endpoint: "capture",
        url: new URL(path, this.base()).toString(),
        method: "GET",
        query: { path },
        ttlMs: this.ttlMs,
        timeoutMs: this.cdxTimeoutMs,
        responseType: "text",
        keep: payload => extractCapture(typeof payload === "string" ? payload : "", 200),
        schema: captureExtractSchema,
        credits: () => 0,
      },
      ctx,
      signal,
    );
  }

  /** The replay URL a person opens to see the capture. */
  static replayUrl(timestamp: string, url: string): string {
    return `https://web.archive.org/web/${timestamp}/${url}`;
  }
}

/** A CDX timestamp (YYYYMMDDhhmmss) as an ISO instant. */
export function cdxInstant(timestamp: string): string {
  const t = timestamp.padEnd(14, "0");
  return `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}T${t.slice(8, 10)}:${t.slice(10, 12)}:${t.slice(12, 14)}Z`;
}

/** An ISO instant as a CDX timestamp. */
export const cdxTimestamp = (instant: string): string => instant.replace(/[-:TZ]/g, "").slice(0, 14);
