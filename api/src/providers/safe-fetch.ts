import { lookup } from "node:dns/promises";
import { request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { Readable } from "node:stream";

/*
 * Fetching a URL someone else chose (a token's metadata URI: its creator writes it), hardening B8.
 * Only https; the host's every address is resolved and checked, and so is every redirect's (three at
 * most); private, loopback, link-local, carrier-grade NAT and cloud metadata addresses are refused;
 * the body is read up to 1 MB and must not declare a non-JSON type. Every refusal is the same error
 * to the caller, so a gap or an explain line never tells a timeout from a refusal (no port scan).
 *
 * DNS rebinding (hardening-2): the connection goes to the address that was checked, never to a
 * second resolution. `connect(address)` gives a fetch pinned to it; the default, `pinnedFetch`,
 * opens the TLS connection to that address and keeps the host name for SNI and the certificate.
 */

export type Resolve = (host: string) => Promise<string[]>;

export const resolveAll: Resolve = async host => (await lookup(host, { all: true, verbatim: true })).map(a => a.address);

export class FetchRefused extends Error {
  constructor(readonly why: string) {
    super(`refused: ${why}`);
  }
}

const ipv4 = (ip: string): number[] | null => {
  const parts = ip.split(".").map(Number);
  return parts.length === 4 && parts.every(p => Number.isInteger(p) && p >= 0 && p <= 255) ? parts : null;
};

/** Whether an address must never be reached from a server: not a public unicast address. */
export function isBlockedAddress(ip: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  const v4 = ipv4(mapped ?? ip);
  if (v4 !== null) {
    const [a = 0, b = 0, c = 0] = v4;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && c === 0) ||
      (a === 192 && b === 0 && c === 2) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113) ||
      a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (isIP(v6) !== 6) return true;
  return (
    v6 === "::" ||
    v6 === "::1" ||
    v6.startsWith("fc") ||
    v6.startsWith("fd") ||
    /^fe[89ab]/.test(v6) ||
    v6.startsWith("ff") ||
    v6.startsWith("64:ff9b:") ||
    v6.startsWith("2001:db8")
  );
}

const BLOCKED_HOSTS = /(^|\.)(localhost|local|internal|localdomain)$|^metadata\.google\.internal$/i;

/** A fetch whose connections go to one address, whatever DNS says now. */
export type Connect = (address: string) => typeof fetch;

/** The lookup a pinned connection uses: every host name answers `address`, nothing is resolved. */
export function pinnedLookup(address: string): LookupFunction {
  const family = isIP(address) === 6 ? 6 : 4;
  return (_hostname, options, callback) => {
    if (options.all === true) callback(null, [{ address, family }]);
    else callback(null, address, family);
  };
}

/**
 * Fetch over https to `address`, with the URL's host name kept for TLS (SNI and certificate check),
 * so the certificate must still be the host's. No redirects are followed (the guard follows them,
 * checking each). `tls.ca`: an extra trusted certificate, for tests only.
 */
export function pinnedFetch(address: string, tls: { ca?: string } = {}): typeof fetch {
  return (input, init) =>
    new Promise<Response>((resolve, reject) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.protocol !== "https:") {
        reject(new FetchRefused("only https"));
        return;
      }
      const headers: Record<string, string> = {};
      new Headers(init?.headers).forEach((value, key) => {
        headers[key] = value;
      });
      const request = httpsRequest(
        {
          hostname: url.hostname,
          port: url.port === "" ? 443 : Number(url.port),
          path: `${url.pathname}${url.search}`,
          method: init?.method ?? "GET",
          headers,
          lookup: pinnedLookup(address),
          ...(isIP(url.hostname) === 0 ? { servername: url.hostname } : {}),
          ...(init?.signal ? { signal: init.signal } : {}),
          ...(tls.ca === undefined ? {} : { ca: tls.ca }),
        },
        res => {
          const answer = new Headers();
          for (const [key, value] of Object.entries(res.headers)) {
            if (Array.isArray(value)) for (const v of value) answer.append(key, v);
            else if (value !== undefined) answer.set(key, value);
          }
          const status = res.statusCode ?? 502;
          const empty = status === 204 || status === 304 || init?.method === "HEAD";
          if (empty) res.resume();
          const body = empty ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>);
          resolve(new Response(body, { status, statusText: res.statusMessage ?? "", headers: answer }));
        },
      );
      request.on("error", reject);
      if (typeof init?.body === "string") request.write(init.body);
      request.end();
    });
}

async function checkHost(url: URL, resolve: Resolve): Promise<string> {
  if (url.protocol !== "https:") throw new FetchRefused("only https");
  if (url.username !== "" || url.password !== "") throw new FetchRefused("credentials in the URL");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (BLOCKED_HOSTS.test(host)) throw new FetchRefused("a local host name");
  const addresses = isIP(host) === 0 ? await resolve(host).catch(() => [] as string[]) : [host];
  if (addresses.length === 0) throw new FetchRefused("the host does not resolve");
  if (addresses.some(isBlockedAddress)) throw new FetchRefused("a private or reserved address");
  const [first] = addresses;
  if (first === undefined) throw new FetchRefused("the host does not resolve");
  return first;
}

/** `connect`: a fetch pinned to the checked address (`pinnedFetch` in production; a simulated network in tests). */
export type GuardOptions = { connect: Connect; resolve: Resolve; maxRedirects?: number; maxBytes?: number };

const JSONISH = /json|text\/plain|application\/octet-stream/i;

/** Fetches `url` under the guard; the answer's body is complete and at most `maxBytes`. */
export async function guardedFetch(input: string, init: RequestInit, options: GuardOptions): Promise<Response> {
  const maxRedirects = options.maxRedirects ?? 3;
  const maxBytes = options.maxBytes ?? 1_048_576;
  let url = new URL(input);
  for (let hop = 0; ; hop++) {
    /* Resolved once per hop; the connection goes to that address, so a second DNS answer cannot change it. */
    const address = await checkHost(url, options.resolve);
    const response = await options.connect(address)(url.toString(), { ...init, redirect: "manual" });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);
      if (location === null) throw new FetchRefused("a redirect without a location");
      if (hop >= maxRedirects) throw new FetchRefused("too many redirects");
      url = new URL(location, url);
      continue;
    }
    const type = response.headers.get("content-type");
    if (type !== null && type !== "" && !JSONISH.test(type)) {
      await response.body?.cancel().catch(() => undefined);
      throw new FetchRefused("not JSON");
    }
    const declared = Number(response.headers.get("content-length") ?? "0");
    if (declared > maxBytes) {
      await response.body?.cancel().catch(() => undefined);
      throw new FetchRefused("the body is too large");
    }
    const body = await readCapped(response, maxBytes);
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  }
}

async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array> {
  if (response.body === null) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new FetchRefused("the body is too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}
