import { describe, expect, it } from "vitest";
import { readLinks } from "../../src/live/social.js";
import type { ReadContext } from "../../src/live/read-context.js";
import { ProviderHttp } from "../../src/providers/http.js";
import { MemoryMeter } from "../../src/providers/meter.js";
import { MemoryRawStore } from "../../src/providers/raw-store.js";
import { FetchRefused, guardedFetch, isBlockedAddress, type Resolve } from "../../src/providers/safe-fetch.js";
import { TokenMetadataClient } from "../../src/providers/token-metadata.js";

/*
 * Hardening B8: a token's metadata URI is written by its creator, so fetching it must never reach
 * the server's own network. Every case runs against a simulated network (a fake fetch and a fake
 * resolver): nothing here leaves the machine.
 */

const PUBLIC = "93.184.216.34";
const resolver = (table: Record<string, string[]>): Resolve => host => Promise.resolve(table[host] ?? [PUBLIC]);
const json = (body: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json", ...headers } });
const reached: string[] = [];
const network: typeof fetch = async input => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  reached.push(url.toString());
  if (url.pathname === "/redirect-private") return new Response(null, { status: 302, headers: { location: "https://10.0.0.5/latest" } });
  if (url.pathname === "/redirect-name") return new Response(null, { status: 301, headers: { location: "https://inside.example/x" } });
  if (url.pathname === "/loop") return new Response(null, { status: 302, headers: { location: "https://token.example/loop" } });
  if (url.pathname === "/huge") return new Response(new Uint8Array(1_048_577).fill(32), { status: 200, headers: { "content-type": "application/json" } });
  if (url.pathname === "/html") return new Response("<html></html>", { status: 200, headers: { "content-type": "text/html" } });
  return json({ name: "Token", twitter: "https://x.com/someone" });
};
const guarded = (url: string, table: Record<string, string[]> = {}) => guardedFetch(url, {}, { connect: () => network, resolve: resolver(table) });
const refusal = (promise: Promise<unknown>) => promise.then(() => "answered", (e: unknown) => (e instanceof FetchRefused ? "refused" : `other: ${String(e)}`));

describe("SSRF guard for metadata URIs", () => {
  it("blocks 169.254.169.254 (cloud metadata), as a literal and behind a name", async () => {
    expect(await refusal(guarded("https://169.254.169.254/latest/meta-data/"))).toBe("refused");
    expect(await refusal(guarded("https://meta.example/x", { "meta.example": ["169.254.169.254"] }))).toBe("refused");
    expect(isBlockedAddress("169.254.169.254")).toBe(true);
    expect(isBlockedAddress("fd00:ec2::254")).toBe(true);
  });

  it("blocks 10.0.0.0/8 and the other private ranges", async () => {
    for (const ip of ["10.0.0.1", "10.255.255.254", "172.16.0.1", "192.168.1.1", "100.64.0.1", "::ffff:10.1.2.3"]) {
      expect(await refusal(guarded("https://inside.example/x", { "inside.example": [ip] })), ip).toBe("refused");
    }
    /* One private address among public ones is enough to refuse. */
    expect(await refusal(guarded("https://mixed.example/x", { "mixed.example": [PUBLIC, "10.0.0.7"] }))).toBe("refused");
  });

  it("blocks localhost, loopback and local names", async () => {
    for (const url of ["https://localhost/x", "https://127.0.0.1/x", "https://[::1]/x", "https://api.localhost/x", "https://metadata.google.internal/x"]) {
      expect(await refusal(guarded(url)), url).toBe("refused");
    }
    expect(await refusal(guarded("https://loop.example/x", { "loop.example": ["127.0.0.1"] }))).toBe("refused");
  });

  it("checks every redirect: one to a private IP or to a name that resolves to one is refused; more than three, too", async () => {
    expect(await refusal(guarded("https://token.example/redirect-private"))).toBe("refused");
    expect(await refusal(guarded("https://token.example/redirect-name", { "inside.example": ["10.9.9.9"] }))).toBe("refused");
    expect(await refusal(guarded("https://token.example/loop"))).toBe("refused");
    expect(reached.some(u => u.includes("10.0.0.5") || u.includes("inside.example"))).toBe(false);
  });

  it("refuses a body over 1 MB, a non-JSON type and plain http; a public JSON answer passes", async () => {
    expect(await refusal(guarded("https://token.example/huge"))).toBe("refused");
    expect(await refusal(guarded("https://token.example/html"))).toBe("refused");
    expect(await refusal(guarded("http://token.example/meta.json"))).toBe("refused");
    const ok = await guarded("https://token.example/meta.json");
    expect(await ok.json()).toEqual({ name: "Token", twitter: "https://x.com/someone" });
  });

  it("the gap does not tell a refusal from a timeout or a 404", async () => {
    const texts: string[] = [];
    for (const behaviour of ["private", "timeout", "404"] as const) {
      const fetchImpl: typeof fetch = async (_input, init) => {
        if (behaviour === "timeout") return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
        return new Response("nope", { status: 404 });
      };
      const http = new ProviderHttp({ fetch: fetchImpl, store: new MemoryRawStore(), meter: new MemoryMeter(), secrets: [], timeoutMs: 200, retries: 0, backoffMs: 1, maxBackoffMs: 1, rateLimits: {}, resolve: resolver({ "creator.example": behaviour === "private" ? ["10.0.0.1"] : [PUBLIC] }), connect: () => fetchImpl });
      const r = { metadata: new TokenMetadataClient(http, "https://gateway.example/ipfs/", 0), ctx: {}, now: () => new Date("2026-11-13T00:00:00Z"), raws: new Map() } as unknown as ReadContext;
      const read = await readLinks(r, "https://creator.example/meta.json");
      texts.push(JSON.stringify(read.sourceReads.map(s => [s.outcome, s.detail])));
    }
    expect(new Set(texts).size).toBe(1);
    expect(texts[0]).toContain("could not be read");
  });
});
