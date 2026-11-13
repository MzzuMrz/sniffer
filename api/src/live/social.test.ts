import { describe, expect, it } from "vitest";
import { grainFacts } from "../domain/fixtures/grain.js";
import { DexScreenerClient } from "../providers/dexscreener.js";
import { HeliusClient } from "../providers/helius.js";
import { ProviderHttp } from "../providers/http.js";
import { JupiterClient } from "../providers/jupiter.js";
import { MemoryMeter } from "../providers/meter.js";
import { MemoryRawStore } from "../providers/raw-store.js";
import { TokenMetadataClient } from "../providers/token-metadata.js";
import { WaybackClient } from "../providers/wayback.js";
import { XClient } from "../providers/x.js";
import type { ReadContext } from "./read-context.js";
import { mentionsToken, parseProfileTitle, parseXLink, readLinks, readSocial, snowflakeTime } from "./social.js";

/*
 * The social reader against a simulated archive: the account the metadata links, its profile
 * captures (username, bio, numeric id), a post that names the token and that a later capture no
 * longer shows (both dates, never "deleted"), and the coverage of every source, read or not.
 */

const token = grainFacts().token;
const handle = "graincoinsol";
const idAt = (iso: string): string => ((BigInt(Date.parse(iso)) - 1288834974657n) << 22n).toString();
const POST = idAt("2026-03-12T17:12:00Z");
const OTHER = idAt("2026-03-12T19:00:00Z");

const profile = (bio: string, id: string) =>
  `<html><head><meta property="og:title" content="Grain (@${handle}) on X"><meta property="og:description" content="${bio}"></head><body><img src="https://pbs.twimg.com/profile_banners/${id}/1700000000/1500x500"></body></html>`;
const postPage = (text: string) => `<html><head><meta property="og:title" content="Grain on X"><meta property="og:description" content="${text}"></head></html>`;
const cdx = (rows: string[][]) => JSON.stringify([["timestamp", "original", "statuscode", "mimetype", "digest"], ...rows]);

function archive(metadata: Record<string, string>): typeof fetch {
  return async input => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const text = (body: string, status = 200) => new Response(body, { status });
    if (url.hostname === "gateway.test") return new Response(JSON.stringify(metadata), { status: 200 });
    if (url.pathname.startsWith("/cdx/search/cdx")) {
      const q = url.searchParams.get("url") ?? "";
      if (q === `x.com/${handle}`) {
        return text(
          cdx([
            ["20260311120000", `https://x.com/${handle}`, "200", "text/html", "AAA"],
            ["20260311130000", `https://x.com/${handle}`, "200", "text/html", "AAA"],
            ["20261017120000", `https://x.com/${handle}`, "200", "text/html", "BBB"],
          ]),
        );
      }
      if (q === `x.com/${handle}/status/`) {
        return text(
          cdx([
            ["20260313000000", `https://x.com/${handle}/status/${POST}`, "200", "text/html", "P1"],
            ["20260313010000", `https://x.com/${handle}/status/${OTHER}`, "200", "text/html", "P2"],
          ]),
        );
      }
      if (q === `x.com/${handle}/status/${POST}`) {
        return text(
          cdx([
            ["20260313000000", `https://x.com/${handle}/status/${POST}`, "200", "text/html", "P1"],
            ["20260320000000", `https://x.com/${handle}/status/${POST}`, "404", "text/html", "GONE"],
          ]),
        );
      }
      return text("");
    }
    if (url.pathname.startsWith("/web/20260311120000id_/")) return text(profile("fair launch, no team wallets", "1749203381"));
    if (url.pathname.startsWith("/web/20261017120000id_/")) return text(profile("community token", "1749203381"));
    if (url.pathname.startsWith("/web/20260313000000id_/")) return text(postPage(`fair launch. no team wallets. $GRAIN ${token.mint}`));
    if (url.pathname.startsWith("/web/20260313010000id_/")) return text(postPage("gm"));
    return text("not found", 404);
  };
}

const httpOf = (fetchImpl: typeof fetch, meter = new MemoryMeter(), store = new MemoryRawStore(), secrets: string[] = []) =>
  new ProviderHttp({ fetch: fetchImpl, store, meter, secrets, timeoutMs: 1000, retries: 0, backoffMs: 1, maxBackoffMs: 1, rateLimits: {}, resolve: async () => ["93.184.216.34"], connect: () => fetchImpl });

function reader(fetchImpl: typeof fetch, x: XClient | undefined = undefined, http = httpOf(fetchImpl)): ReadContext {
  return {
    helius: new HeliusClient(http, "key", "https://mainnet.helius-rpc.com/", { chain: 0, history: 0 }),
    dex: new DexScreenerClient(http, "https://api.dexscreener.com/", 0),
    jupiter: new JupiterClient(http, "https://api.jup.ag/", 0),
    wayback: new WaybackClient(http, "https://web.archive.org/", 0, 1000),
    metadata: new TokenMetadataClient(http, "https://gateway.test/ipfs/", 0),
    ...(x === undefined ? {} : { x }),
    ctx: {},
    now: () => new Date("2026-10-19T14:30:00Z"),
    raws: new Map(),
  };
}

const OPTIONS = { profileReads: 4, postReads: 4, cdxLimit: 200, deadline: Number.POSITIVE_INFINITY };
const URI = "ipfs://bafkreigrain";

describe("social reader (live)", () => {
  it("reads the account the metadata links: its id, its bios, and a post a later capture no longer shows", async () => {
    const r = reader(archive({ twitter: `https://x.com/${handle}`, website: "https://grainsol.example" }));
    const read = await readSocial(r, token, await readLinks(r, URI), OPTIONS);
    expect(read.links).toEqual({ website: "https://grainsol.example", x: `https://x.com/${handle}` });
    expect(read.link).toMatchObject({ kind: "account", handle });
    expect(read.social).toMatchObject({ account_id: "1749203381", linked_by: ["metadata_link"], mentions: null });
    /* Two captures with the same content are one state; the bio change is a second one. */
    expect(read.social?.profiles.map(p => [p.observed_at.slice(0, 10), p.username, p.bio, p.account_id])).toEqual([
      ["2026-03-11", handle, "fair launch, no team wallets", "1749203381"],
      ["2026-10-17", handle, "community token", "1749203381"],
    ]);
    /* Only the post that names the token is kept; it was captured, and a later capture got 404. */
    expect(read.social?.posts).toHaveLength(1);
    expect(read.social?.posts[0]).toMatchObject({
      post_id: POST,
      created_at: snowflakeTime(POST),
      state: "missing_later",
      delete_event_at: null,
      capture: { captured_at: "2026-03-13T00:00:00Z" },
      later_capture: { captured_at: "2026-03-20T00:00:00Z", result: "HTTP 404" },
    });
    const coverage = Object.fromEntries(read.coverage.map(c => [c.source, c]));
    expect(coverage["x-api"]).toMatchObject({ outcome: "not_queried", detail: "no X API client in this deployment" });
    expect(coverage["archive-today"]).toMatchObject({ outcome: "not_queried" });
    expect(coverage["token-metadata"]).toMatchObject({ outcome: "answered", detail: `links the account @${handle}` });
    expect(coverage["wayback"]).toMatchObject({ outcome: "answered", from: "2026-03-11T12:00:00Z", to: "2026-10-17T12:00:00Z", count: 5 });
    expect(coverage["wayback"]?.detail).toBe("3 profile captures, 2 read; 2 posts captured since 2026-03-05, 2 read");
    expect(read.sourceReads).toEqual([]);
  });

  it("a status URL in the metadata is a linked post, not the token's account", async () => {
    const r = reader(archive({ twitter: `https://x.com/someone/status/${POST}?s=20` }));
    const read = await readSocial(r, token, await readLinks(r, URI), OPTIONS);
    expect(read.social).toBeNull();
    expect(read.link).toMatchObject({ kind: "post", handle: "someone", post_id: POST, captures: [] });
    expect(read.coverage.find(c => c.source === "token-metadata")?.detail).toBe("links a post by @someone, not an account");
  });

  it("metadata without an X link ties no account, and says so", async () => {
    const r = reader(archive({ website: "https://example.com" }));
    const read = await readSocial(r, token, await readLinks(r, URI), OPTIONS);
    expect(read.social).toBeNull();
    expect(read.link).toBeNull();
    expect(read.coverage.find(c => c.source === "token-metadata")).toMatchObject({ outcome: "nothing", detail: "the token's metadata links no X account or post" });
  });

  it("an archive that does not answer is a failed read (the module goes partial), never an empty history", async () => {
    const down: typeof fetch = async input => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.hostname === "gateway.test") return new Response(JSON.stringify({ twitter: `https://x.com/${handle}` }), { status: 200 });
      return new Response("unavailable", { status: 503 });
    };
    const r = reader(down);
    const read = await readSocial(r, token, await readLinks(r, URI), OPTIONS);
    expect(read.sourceReads.map(s => [s.module, s.what, s.outcome, s.source])).toEqual([
      ["social", "profile captures", "error", "wayback"],
      ["social", "captured posts", "error", "wayback"],
    ]);
    /* One entry, failed: never "nothing", which would say the archive has no capture. */
    expect(read.coverage.filter(c => c.source === "wayback").map(c => c.outcome)).toEqual(["failed"]);
  });

  it("an archive that hangs does not hold the module past its time limit: the listing is cut there, and the coverage says so", async () => {
    const hangs: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.hostname === "gateway.test") return Response.json({ twitter: `https://x.com/${handle}` });
      return new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true }));
    };
    /* Timeouts far beyond the limit, so only the module's deadline can end the reads. */
    const http = new ProviderHttp({ fetch: hangs, store: new MemoryRawStore(), meter: new MemoryMeter(), secrets: [], timeoutMs: 60_000, retries: 2, backoffMs: 1, maxBackoffMs: 1, rateLimits: {}, resolve: async () => ["93.184.216.34"], connect: () => hangs });
    const r: ReadContext = { ...reader(hangs, undefined, http), wayback: new WaybackClient(http, "https://web.archive.org/", 0, 60_000), now: () => new Date() };
    const links = await readLinks(r, URI);
    const started = performance.now();
    const read = await readSocial(r, token, links, { ...OPTIONS, deadline: Date.now() + 300 });
    expect(performance.now() - started).toBeLessThan(3_000);
    expect(read.sourceReads.map(s => [s.what, s.outcome])).toEqual([
      ["profile captures", "timeout"],
      ["captured posts", "timeout"],
    ]);
    expect(read.coverage.filter(c => c.source === "wayback").map(c => [c.outcome, c.detail])).toEqual([
      [
        "failed",
        "profile captures not listed (the archive did not answer within the module's time limit); captured posts not listed (the archive did not answer within the module's time limit); reading stopped at the module's time limit",
      ],
    ]);
  });

  it("the X API stays off without X's written approval, even with a key, and the coverage says why", async () => {
    const http = new ProviderHttp({ fetch: archive({}), store: new MemoryRawStore(), meter: new MemoryMeter(), secrets: [], timeoutMs: 1000, retries: 0, backoffMs: 1, maxBackoffMs: 1, rateLimits: {} });
    const x = new XClient(http, "https://api.x.com/", { token: "a-key", approved: false }, 0);
    expect(x.enabled).toBe(false);
    await expect(x.userByUsername(handle, {})).rejects.toThrow("X API is off: X's written approval for this use is not recorded (X_API_APPROVED)");
    const r = reader(archive({ twitter: `https://x.com/${handle}` }), x);
    const read = await readSocial(r, token, await readLinks(r, URI), OPTIONS);
    expect(read.coverage.find(c => c.source === "x-api")).toMatchObject({ outcome: "not_queried", detail: "X's written approval for this use is not recorded (X_API_APPROVED)" });
  });

  it("with the X API on: the account by its numeric ID, a pinned post that names the token, the count of mentions, each request priced", async () => {
    const SECRET = "x-bearer-for-the-test";
    const pinnedText = `fair launch. no team wallets. $GRAIN ${token.mint}`;
    const withX: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.hostname !== "api.x.com") return archive({ twitter: `https://x.com/${handle}` })(input, init);
      if (new Headers(init?.headers).get("authorization") !== `Bearer ${SECRET}`) return new Response("{}", { status: 401 });
      if (url.pathname === `/2/users/by/username/${handle}`) {
        return Response.json({
          data: { id: "1749203381", username: handle, name: "Grain", description: "community token", pinned_tweet_id: POST },
          includes: { tweets: [{ id: POST, text: pinnedText, created_at: "2026-03-12T17:12:00.000Z" }] },
        });
      }
      if (url.pathname === "/2/tweets/counts/all" && url.searchParams.get("query") === token.mint) return Response.json({ meta: { total_tweet_count: 57 } });
      return new Response("{}", { status: 404 });
    };
    const meter = new MemoryMeter();
    const store = new MemoryRawStore();
    const http = httpOf(withX, meter, store, [SECRET]);
    const x = new XClient(http, "https://api.x.com/", { token: SECRET, approved: true }, 0);
    const read = await readSocial(reader(withX, x, http), token, await readLinks(reader(withX, x, http), URI), OPTIONS);

    /* X's numeric ID is the account's; the pinned post that names the token is a second tie. */
    expect(read.social).toMatchObject({ account_id: "1749203381", linked_by: ["metadata_link", "pinned_post"], mentions: { count: 57, source: "x-api" } });
    expect(read.social?.profiles.at(-1)).toMatchObject({ username: handle, bio: "community token", account_id: "1749203381", source: "x-api" });
    expect(read.social?.profiles.at(-1)?.capture_url).toBeUndefined();
    /* The captured post is the pinned one: X shows it today, so the later 404 capture is not its state. */
    expect(read.social?.posts).toHaveLength(1);
    expect(read.social?.posts[0]).toMatchObject({ post_id: POST, state: "online", pinned: true, capture: { captured_at: "2026-03-13T00:00:00Z" }, last_check: { result: "pinned on the account (X API)" } });
    expect(read.social?.posts[0]?.later_capture).toBeUndefined();

    const xCoverage = read.coverage.filter(c => c.source === "x-api").map(c => [c.outcome, c.count, c.detail]);
    expect(xCoverage).toEqual([
      ["answered", 1, "account ID 1749203381; its pinned post names the token"],
      ["answered", 57, "57 published posts name the mint; X counts only posts still published"],
      ["not_queried", undefined, "only their count is read on X; a post's text is shown from an archive capture, its evidence"],
    ]);
    /* Every X request went through the meter with its price; the bearer token is in no record and no stored answer. */
    const xCalls = meter.calls.filter(c => c.provider === "x-api");
    expect(xCalls.map(c => [c.endpoint, c.costUsd])).toEqual(
      expect.arrayContaining([
        ["users/by/username", 0.015],
        ["tweets/counts/all", 0.01],
      ]),
    );
    expect(xCalls).toHaveLength(2);
    expect(JSON.stringify(meter.calls)).not.toContain(SECRET);
    expect(JSON.stringify(store)).not.toContain(SECRET);
  });

  it("with the X API on and no account linked, the coverage says nothing was read on X and why", async () => {
    const meter = new MemoryMeter();
    const http = httpOf(archive({ twitter: `https://x.com/someone/status/${POST}` }), meter);
    const x = new XClient(http, "https://api.x.com/", { token: "a-key", approved: true }, 0);
    const r = reader(archive({ twitter: `https://x.com/someone/status/${POST}` }), x, http);
    const read = await readSocial(r, token, await readLinks(r, URI), OPTIONS);
    expect(read.coverage.find(c => c.source === "x-api")).toMatchObject({ outcome: "not_queried", detail: "the token's metadata links no X account, only a post or another page" });
    expect(meter.calls.filter(c => c.provider === "x-api")).toEqual([]);
  });

  it("reads IPFS metadata through the next gateway when the first refuses it, and says a read failed when every one does", async () => {
    const served: string[] = [];
    const gateways = (fallback: number): typeof fetch => async input => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      served.push(url.hostname);
      if (url.hostname === "pinned-only.test") return new Response("not pinned here", { status: 403 });
      return fallback === 200 ? Response.json({ twitter: `https://x.com/${handle}` }) : new Response("down", { status: fallback });
    };
    const make = (f: typeof fetch) => new TokenMetadataClient(httpOf(f), ["https://pinned-only.test/ipfs/", "https://any-cid.test/ipfs/"], 0);
    const answer = await make(gateways(200)).read("https://ipfs.io/ipfs/bafkreigrain", {});
    expect(answer.data.twitter).toBe(`https://x.com/${handle}`);
    expect(served).toEqual(["pinned-only.test", "any-cid.test"]);
    await expect(make(gateways(404)).read("ipfs://bafkreigrain", {})).rejects.toMatchObject({ failure: "http", status: 404 });
  });

  it("parses links, profile titles and mentions as X writes them", () => {
    expect(parseXLink("https://twitter.com/graincoinsol")).toMatchObject({ kind: "account", handle });
    expect(parseXLink("x.com/i/communities/123")).toMatchObject({ kind: "other" });
    expect(parseXLink("https://t.me/grain")).toMatchObject({ kind: "other" });
    expect(parseProfileTitle("Burnie Senders (@BurnieSendersX) on X")).toEqual({ display: "Burnie Senders", handle: "BurnieSendersX" });
    expect(parseProfileTitle("x.com")).toBeNull();
    expect(mentionsToken("buy $GRAIN now", token.mint, "GRAIN")).toBe(true);
    expect(mentionsToken("$GRAINS are not it", token.mint, "GRAIN")).toBe(false);
  });
});
