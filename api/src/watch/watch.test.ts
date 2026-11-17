import { getBase58Decoder } from "@solana/kit";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { W } from "../domain/fixtures/grain.js";
import { HeliusClient } from "../providers/helius.js";
import { ProviderHttp } from "../providers/http.js";
import { MemoryMeter } from "../providers/meter.js";
import { MemoryRawStore } from "../providers/raw-store.js";
import { WaybackClient } from "../providers/wayback.js";
import { DISCRIMINATORS, PUMP_PROGRAM } from "../live/pump.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { watchServer } from "./server.js";
import { WatchService, type GroupsRead } from "./service.js";
import { WatchStore } from "./store.js";

/*
 * The watch service against the API (ADR 0021): a simulated Helius webhook reaches the service's
 * own server, the service writes the alert, and the API serves it in GET /alerts; the time from
 * the webhook to the alert is measured (PRD: under 5 minutes). The same webhook sent twice fires
 * one alert. A webhook without the shared secret is refused. Jobs: archive captures of a watched
 * account and the share of related wallets of a watched token, each first setting where things
 * stand. The session is a demo session: its seed watches are on GRAIN's deployer, funder, token
 * and account, with their rules resolved by id.
 */

const AUTH = "test-webhook-auth-0123456789";
const base58 = getBase58Decoder();
const sig = (n: number) => base58.decode(Uint8Array.from({ length: 64 }, (_, i) => (n * 31 + i * 7 + 3) % 256));
const addr = (n: number) => base58.decode(Uint8Array.from({ length: 32 }, (_, i) => (n * 13 + i * 5 + 1) % 256));
const FRESH = addr(1);
const KNOWN = addr(2);

const alertsSchema = z.object({
  data: z.array(z.object({ id: z.string(), text: z.string(), watch_id: z.string().optional(), rule_id: z.string().optional(), at_iso: z.string().optional(), evidence: z.array(z.unknown()).optional() }).loose()),
});

/** Helius's signatures for a wallet: FRESH's first transaction is the funding; KNOWN has history. */
function heliusFake(firstOfFresh: string): typeof fetch {
  return async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as { params: [string, unknown] };
    const wallet = body.params[0];
    const data = wallet === FRESH ? [{ signature: firstOfFresh, slot: 1, blockTime: 1, err: null }] : [{ signature: sig(900), slot: 1, blockTime: 1, err: null }, { signature: sig(901), slot: 2, blockTime: 2, err: null }];
    return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { data } }), { status: 200 });
  };
}

const provider = (fetchImpl: typeof fetch) =>
  new ProviderHttp({ fetch: fetchImpl, store: new MemoryRawStore(), meter: new MemoryMeter(), secrets: [], timeoutMs: 2000, retries: 0, backoffMs: 1, maxBackoffMs: 1, rateLimits: {} });

const send = (tx: number) => ({
  signature: sig(tx),
  timestamp: Math.floor(Date.now() / 1000) - 3,
  slot: 300_000_000 + tx,
  type: "TRANSFER",
  feePayer: W.deployer,
  nativeTransfers: [{ fromUserAccount: W.deployer, toUserAccount: KNOWN, amount: 6_000_000_000 }],
  tokenTransfers: [],
  accountData: [],
  instructions: [],
});

let db: TestDatabase;
let api: TestApi;
let service: WatchService;
let hook: { app: { close(): Promise<void> }; url: string };
let session: HttpSession;

const alerts = async () => parseOrFail(alertsSchema, (await session.call("GET", "/alerts")).body, "alerts").data;
const post = (body: unknown, auth = AUTH) =>
  fetch(`${hook.url}/webhooks/helius`, { method: "POST", headers: { "content-type": "application/json", authorization: auth }, body: JSON.stringify(body) });

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, workers: false });
  session = new HttpSession(api.url);
  await alerts();
  service = new WatchService({
    store: new WatchStore(api.runtime.database.db),
    config: { webhookAuth: AUTH, publicUrl: undefined, socialIntervalMs: 3_600_000, clusterIntervalMs: 3_600_000, syncIntervalMs: 60_000, minFundingLamports: 10_000_000, postReads: 3 },
    helius: new HeliusClient(provider(heliusFake(sig(20))), "key", "https://mainnet.helius-rpc.com/", { chain: 0, history: 0 }),
    log: { info: () => undefined, error: () => undefined },
  });
  hook = await watchServer(service, { host: "127.0.0.1", port: 0 });
}, 60_000);

afterAll(async () => {
  await hook?.app.close();
  await service?.stop();
  await api?.close();
  await db?.drop();
});

describe("watch service: webhooks to alerts", () => {
  it("a webhook reaches GET /alerts well under 5 minutes, with its watch, rule and evidence", async () => {
    const before = (await alerts()).length;
    const started = performance.now();
    const answer = await post([send(10)]);
    expect(answer.status).toBe(200);
    let found: Awaited<ReturnType<typeof alerts>>[number] | undefined;
    while (found === undefined && performance.now() - started < 60_000) {
      found = (await alerts()).find(a => a.rule_id === "wallet.sends_sol_over");
      if (found === undefined) await new Promise(resolve => setTimeout(resolve, 25));
    }
    const ms = performance.now() - started;
    console.log(`webhook to GET /alerts: ${Math.round(ms)} ms`);
    expect(found).toMatchObject({
      watch_id: "w2",
      rule_id: "wallet.sends_sol_over",
      text: `D3a9…7e2c sent 6.00 SOL to ${KNOWN.slice(0, 4)}…${KNOWN.slice(-4)}.`,
      evidence: [{ kind: "tx", signature: sig(10) }],
    });
    expect(found?.at_iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    expect(ms).toBeLessThan(10_000);
    expect((await alerts()).length).toBe(before + 1);
  });

  it("the same webhook sent twice fires one alert", async () => {
    await service.idle();
    const before = (await alerts()).length;
    const first = await post([send(11)]);
    await service.idle();
    const again = await post([send(11)]);
    await service.idle();
    expect(await first.json()).toMatchObject({ accepted: 1, repeated: 0 });
    expect(await again.json()).toMatchObject({ accepted: 0, repeated: 1 });
    const now = await alerts();
    expect(now.length).toBe(before + 1);
    expect(now.filter(a => (a.evidence ?? []).some(e => JSON.stringify(e).includes(sig(11))))).toHaveLength(1);
  });

  it("refuses a webhook without the shared secret, and writes nothing", async () => {
    const before = (await alerts()).length;
    const answer = await post([send(12)], "wrong");
    expect(answer.status).toBe(401);
    await service.idle();
    expect((await alerts()).length).toBe(before);
  });

  it("a wallet funded for its first transaction fires 'funds a never-active wallet'; one with history does not", async () => {
    const funding = (tx: number, to: string) => ({ ...send(tx), feePayer: W.funder, nativeTransfers: [{ fromUserAccount: W.funder, toUserAccount: to, amount: 2_000_000_000 }] });
    await post([funding(20, FRESH), funding(21, KNOWN)]);
    await service.idle();
    const fresh = (await alerts()).filter(a => a.rule_id === "wallet.funds_fresh_wallet");
    expect(fresh.map(a => a.text)).toEqual([`5Lf1…a9F3 funded ${FRESH.slice(0, 4)}…${FRESH.slice(-4)}, a wallet with no earlier activity, with 2.00 SOL.`]);
  });

  it("a pump.fun create signed by the watched wallet fires 'creates a token'", async () => {
    const mint = addr(3);
    const data = base58.decode(Uint8Array.from(Buffer.from(DISCRIMINATORS.create, "hex")));
    const accounts = [mint, addr(4), addr(5), addr(6), addr(7), addr(8), addr(9), W.deployer];
    await post([{ ...send(30), nativeTransfers: [], instructions: [{ programId: PUMP_PROGRAM, accounts, data, innerInstructions: [] }] }]);
    await service.idle();
    expect((await alerts()).find(a => a.rule_id === "wallet.creates_token")?.text).toBe(`D3a9…7e2c created a token on pump.fun: ${mint.slice(0, 4)}…${mint.slice(-4)}. No conclusion is drawn from it.`);
  });
});

describe("watch service: jobs", () => {
  it("watched account: the first run sets where it stands; a new capture with another bio fires both rules, once", async () => {
    let rows: string[][] = [["20261001000000", "https://x.com/graincoinsol", "200", "text/html", "A"]];
    let bio = "fair launch, no team wallets";
    const archive: typeof fetch = async input => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.pathname.startsWith("/cdx/search/cdx")) {
        const q = url.searchParams.get("url");
        const from = url.searchParams.get("from") ?? "0";
        const listed = q === "x.com/graincoinsol" ? rows.filter(r => (r[0] ?? "") >= from) : [];
        return new Response(listed.length === 0 ? "" : JSON.stringify([["timestamp", "original", "statuscode", "mimetype", "digest"], ...listed]), { status: 200 });
      }
      return new Response(`<meta property="og:title" content="Grain (@graincoinsol) on X"><meta property="og:description" content="${bio}">`, { status: 200 });
    };
    const jobs = new WatchService({
      store: new WatchStore(api.runtime.database.db),
      config: { webhookAuth: AUTH, publicUrl: undefined, socialIntervalMs: 1, clusterIntervalMs: 1, syncIntervalMs: 1, minFundingLamports: 10_000_000, postReads: 3 },
      wayback: new WaybackClient(provider(archive), "https://web.archive.org/", 0, 2000),
      log: { info: () => undefined, error: () => undefined },
    });
    const count = async (rule: string) => (await alerts()).filter(a => a.rule_id === rule).length;
    await jobs.pollAccounts();
    expect(await count("account.new_capture")).toBe(0);
    rows = [...rows, ["20261017120000", "https://x.com/graincoinsol", "200", "text/html", "B"]];
    bio = "community token";
    await jobs.pollAccounts();
    await jobs.pollAccounts();
    const all = await alerts();
    expect(all.filter(a => a.rule_id === "account.new_capture").map(a => a.text)).toEqual(["New archive capture of @graincoinsol on 2026-10-17 (Wayback Machine)."]);
    const profile = all.filter(a => a.rule_id === "account.profile_change");
    expect(profile.map(a => a.text)).toEqual([
      'A capture of @graincoinsol on 2026-10-17 shows its bio as "community token"; the capture of 2026-10-01 showed "fair launch, no team wallets". The change happened between those two captures.',
    ]);
    expect(profile[0]?.evidence).toHaveLength(2);
  });

  it("keeps one Helius webhook on the watched addresses: created once, edited when they change, its secret never stored", async () => {
    const calls: { method: string; path: string; addresses: string[]; auth: string }[] = [];
    const helius: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const body = JSON.parse(String(init?.body)) as { accountAddresses: string[]; authHeader: string; webhookURL: string };
      calls.push({ method: init?.method ?? "GET", path: url.pathname, addresses: body.accountAddresses, auth: body.authHeader });
      return Response.json({ webhookID: "wh-1", wallet: "owner", ...body });
    };
    const meter = new MemoryMeter();
    const store = new MemoryRawStore();
    const http = new ProviderHttp({ fetch: helius, store, meter, secrets: ["helius-key", AUTH], timeoutMs: 2000, retries: 0, backoffMs: 1, maxBackoffMs: 1, rateLimits: {} });
    const jobs = new WatchService({
      store: new WatchStore(api.runtime.database.db),
      config: { webhookAuth: AUTH, publicUrl: "https://watch.example/", socialIntervalMs: 1, clusterIntervalMs: 1, syncIntervalMs: 1, minFundingLamports: 10_000_000, postReads: 3 },
      webhooks: { http, apiUrl: "https://api.helius.xyz/", apiKey: "helius-key" },
      log: { info: () => undefined, error: () => undefined },
    });
    await jobs.syncWebhook();
    await jobs.syncWebhook();
    expect(calls.map(c => [c.method, c.path])).toEqual([["POST", "/v0/webhooks"]]);
    expect(calls[0]?.addresses).toEqual(expect.arrayContaining([W.deployer, W.funder]));
    expect(calls[0]?.auth).toBe(AUTH);
    const added = addr(7);
    expect((await session.call("POST", "/watches", { kind: "wallet", target: added, rule: "creates a token" })).status).toBe(201);
    await jobs.syncWebhook();
    expect(calls.map(c => [c.method, c.path])).toEqual([
      ["POST", "/v0/webhooks"],
      ["PUT", "/v0/webhooks/wh-1"],
    ]);
    expect(calls[1]?.addresses).toContain(added);
    /* 100 credits per create or edit; the stored answer is the id alone; the secret is in no record. */
    expect(meter.calls.map(c => [c.endpoint, c.credits])).toEqual([
      ["webhooks/create", 100],
      ["webhooks/edit", 100],
    ]);
    expect(JSON.stringify(store)).not.toContain(AUTH);
    expect(JSON.stringify(meter.calls)).not.toContain(AUTH);
    expect(JSON.stringify(meter.calls)).not.toContain("helius-key");
  });

  it("moves the webhook when its URL or secret change (a tunnel restarted), without storing the secret", async () => {
    const calls: { method: string; path: string; url: string; auth: string }[] = [];
    const helius: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const body = JSON.parse(String(init?.body)) as { accountAddresses: string[]; authHeader: string; webhookURL: string };
      calls.push({ method: init?.method ?? "GET", path: url.pathname, url: body.webhookURL, auth: body.authHeader });
      return Response.json({ webhookID: "wh-1", ...body });
    };
    const second = "second-webhook-auth-0123456789";
    const service = (publicUrl: string, webhookAuth: string) =>
      new WatchService({
        store: new WatchStore(api.runtime.database.db),
        config: { webhookAuth, publicUrl, socialIntervalMs: 1, clusterIntervalMs: 1, syncIntervalMs: 1, minFundingLamports: 10_000_000, postReads: 3 },
        webhooks: {
          http: new ProviderHttp({ fetch: helius, store: new MemoryRawStore(), meter: new MemoryMeter(), secrets: ["helius-key", AUTH, second], timeoutMs: 2000, retries: 0, backoffMs: 1, maxBackoffMs: 1, rateLimits: {} }),
          apiUrl: "https://api.helius.xyz/",
          apiKey: "helius-key",
        },
        log: { info: () => undefined, error: () => undefined },
      });
    /* Whatever an earlier test left: settle on the first URL, then count from there. */
    await service("https://one.trycloudflare.com/hooks", AUTH).syncWebhook();
    calls.length = 0;
    await service("https://one.trycloudflare.com/hooks", AUTH).syncWebhook();
    expect(calls).toEqual([]);
    await service("https://two.trycloudflare.com/hooks", second).syncWebhook();
    expect(calls).toEqual([{ method: "PUT", path: "/v0/webhooks/wh-1", url: "https://two.trycloudflare.com/hooks/webhooks/helius", auth: second }]);
    await service("https://two.trycloudflare.com/hooks", second).syncWebhook();
    expect(calls).toHaveLength(1);
    const stored = JSON.stringify(await new WatchStore(api.runtime.database.db).state("helius-webhook"));
    expect(stored).not.toContain(second);
    expect(stored).not.toContain(AUTH);
  });

  it("with nothing left to watch, the webhook is deleted (an empty one is never sent), and its state with it", async () => {
    const calls: { method: string; path: string }[] = [];
    const helius: typeof fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      calls.push({ method: init?.method ?? "GET", path: url.pathname });
      if (init?.method === "DELETE") return new Response("", { status: 200 });
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return Response.json({ webhookID: "wh-gone", ...body });
    };
    const store = new WatchStore(api.runtime.database.db);
    const jobs = new WatchService({
      store,
      config: { webhookAuth: AUTH, publicUrl: "https://three.trycloudflare.com/hooks", socialIntervalMs: 1, clusterIntervalMs: 1, syncIntervalMs: 1, minFundingLamports: 10_000_000, postReads: 3 },
      webhooks: { http: new ProviderHttp({ fetch: helius, store: new MemoryRawStore(), meter: new MemoryMeter(), secrets: ["helius-key", AUTH], timeoutMs: 2000, retries: 0, backoffMs: 1, maxBackoffMs: 1, rateLimits: {} }), apiUrl: "https://api.helius.xyz/", apiKey: "helius-key" },
      log: { info: () => undefined, error: () => undefined },
    });
    await jobs.syncWebhook();
    const watched = await api.runtime.database.pool.query("select seq, session_id, public_id, kind, target, rule, created_at, target_ref, rules from watches where kind in ('wallet', 'token')");
    await api.runtime.database.pool.query("delete from watches where kind in ('wallet', 'token')");
    try {
      calls.length = 0;
      await jobs.syncWebhook();
      expect(calls).toEqual([{ method: "DELETE", path: expect.stringMatching(/^\/v0\/webhooks\/.+/) }]);
      expect(await store.state("helius-webhook")).toBeUndefined();
      calls.length = 0;
      await jobs.syncWebhook();
      expect(calls).toEqual([]);
    } finally {
      for (const w of watched.rows as Record<string, unknown>[]) {
        await api.runtime.database.pool.query(
          "insert into watches (seq, session_id, public_id, kind, target, rule, created_at, target_ref, rules) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
          [w["seq"], w["session_id"], w["public_id"], w["kind"], w["target"], w["rule"], w["created_at"], w["target_ref"], JSON.stringify(w["rules"])],
        );
      }
    }
  });

  it("watched token without a case: its groups are never read (no free analysis through a watch, ADR 0027)", async () => {
    const store = new WatchStore(api.runtime.database.db);
    const unknown = "9XUCwCAVQVrZvSH2pRZQBBBBU9kKJSgNv4XHBePEpump";
    expect(await store.hasCase(unknown)).toBe(false);
    expect((await session.call("POST", "/watches", { kind: "token", target: unknown, rule_id: "token.cluster_change_over", params: { min_pct: 0.5 } })).status).toBe(201);
    const asked: string[] = [];
    const jobs = new WatchService({
      store,
      config: { webhookAuth: AUTH, publicUrl: undefined, socialIntervalMs: 1, clusterIntervalMs: 1, syncIntervalMs: 1, minFundingLamports: 10_000_000, postReads: 3 },
      groups: async mint => {
        asked.push(mint);
        return null;
      },
      log: { info: () => undefined, error: () => undefined },
    });
    await jobs.pollClusters();
    expect(asked).not.toContain(unknown);
  });

  it("a mint whose groups cannot be read is logged and skipped; the other watched mints are still read", async () => {
    const store = new WatchStore(api.runtime.database.db);
    const other = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
    await api.runtime.database.pool.query("insert into cases (id, mint, opened_at) values ('k3j9x2m1q8zt', $1, now()) on conflict do nothing", [other]);
    expect((await session.call("POST", "/watches", { kind: "token", target: other, rule_id: "token.cluster_change_over", params: { min_pct: 0.5 } })).status).toBe(201);
    const asked: string[] = [];
    const errors: string[] = [];
    const jobs = new WatchService({
      store,
      config: { webhookAuth: AUTH, publicUrl: undefined, socialIntervalMs: 1, clusterIntervalMs: 1, syncIntervalMs: 1, minFundingLamports: 10_000_000, postReads: 3 },
      groups: async mint => {
        asked.push(mint);
        if (mint !== other) throw new Error("Solana error #2800000");
        return { groups: [], readAt: "2026-11-17T10:00:00Z" };
      },
      log: { info: () => undefined, error: message => errors.push(message) },
    });
    await jobs.pollClusters();
    expect(asked).toContain(other);
    expect(asked.length).toBeGreaterThan(1);
    expect(errors.some(e => e.includes("could not be read: Solana error #2800000"))).toBe(true);
    expect(await store.state(`cluster:${other}`)).toEqual({ groups: [], readAt: "2026-11-17T10:00:00Z" });
    await api.runtime.database.pool.query("delete from watches where target = $1", [other]);
    await api.runtime.database.pool.query("delete from watch_state where key = $1", [`cluster:${other}`]).catch(() => undefined);
  });

  it("watched token: a group whose share moved more than 0.5% fires once, with the two holder reads as evidence", async () => {
    const reads: GroupsRead[] = [
      { groups: [{ members: [W.subject, W.w2, W.w3], pct: 18.4 }], readAt: "2026-10-18T22:00:00Z" },
      { groups: [{ members: [W.subject, W.w2, W.w3, W.w4], pct: 19.1 }], readAt: "2026-10-18T23:00:00Z" },
      { groups: [{ members: [W.subject, W.w2, W.w3, W.w4], pct: 19.2 }], readAt: "2026-10-19T00:00:00Z" },
    ];
    let i = 0;
    const jobs = new WatchService({
      store: new WatchStore(api.runtime.database.db),
      config: { webhookAuth: AUTH, publicUrl: undefined, socialIntervalMs: 1, clusterIntervalMs: 1, syncIntervalMs: 1, minFundingLamports: 10_000_000, postReads: 3 },
      groups: async () => reads[Math.min(i++, reads.length - 1)] ?? null,
      log: { info: () => undefined, error: () => undefined },
    });
    for (let run = 0; run < 3; run++) await jobs.pollClusters();
    const fired = (await alerts()).filter(a => a.rule_id === "token.cluster_change_over");
    expect(fired.map(a => a.text)).toEqual(["A group of 4 related wallets went from 18.4% to 19.1% of supply between the holder reads of 2026-10-18 22:00 and 2026-10-18 23:00."]);
    expect(fired[0]?.evidence).toEqual([
      { kind: "read", source: "helius-rpc", read_at: "2026-10-18T22:00:00Z" },
      { kind: "read", source: "helius-rpc", read_at: "2026-10-18T23:00:00Z" },
    ]);
  });
});
