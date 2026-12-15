import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { moduleIdSchema } from "../contract/index.js";
import { createTestDatabase, HttpSession, startTestApi, waitUntilBuilt, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { replayFetch, withMintCheck, type Recording } from "../testing/replay.js";
import { signIn, testWallet } from "../testing/wallet.js";
import { OWNERSHIP_CLAIMS, violations } from "../text/policy.js";

/*
 * Live mode (DATA_MODE=live) over HTTP, with real mainnet answers recorded once
 * (live/fixtures/9XUC-spl-curve.json) and replayed: every module reads the coin (saved cases from the
 * same shared reads, watchlists through its own routes), a case reopens from the
 * database, a provider that is down or a spent budget leaves modules partial with a gap and nothing
 * else falls, a cut trace is never shown as complete, and the API key never shows up.
 */

const MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const KEY = "fake-helius-key-0123456789abcdef";
const ADMIN = "test-admin-token-0123456789abcdef0123";
const asAdmin = { authorization: `Bearer ${ADMIN}` };
const recording = JSON.parse(readFileSync(new URL("../live/fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
const LIVE = ["overview", "security", "holders", "deployer", "funding", "social", "summary", "watchlists", "cases"];
const PHASE_1 = ["overview", "security", "holders"];
/** Live modules that read the token (watchlists does not: watches and alerts have their own routes). */
const READS_TOKEN = LIVE.filter(m => m !== "watchlists");

const envelope = z.object({ ok: z.boolean(), data: z.unknown(), meta: z.unknown() }).loose();
const data = (body: unknown) => parseOrFail(envelope, body, "envelope").data as Record<string, unknown>;

type Started = { api: TestApi; db: TestDatabase };
async function start(fetch: typeof globalThis.fetch, env: Record<string, string> = {}): Promise<Started> {
  const db = await createTestDatabase();
  const api = await startTestApi({
    databaseUrl: db.url,
    /* The check that the mint exists (hardening B12) is not in the recording: answered apart, so these tests stay about the modules. */
    fetch: withMintCheck(fetch),
    moduleTimeoutMs: 20_000,
    /* These tests are about GoPlus, Jupiter and the archive when they are on: off by default since hardening B15 (test/adversarial/sources-off.test.ts). */
    env: {
      DATA_MODE: "live",
      HELIUS_API_KEY: KEY,
      INTERNAL_DIAGNOSTICS: "true",
      ADMIN_TOKEN: ADMIN,
      PROVIDER_TIMEOUT_MS: "300",
      PROVIDER_RETRIES: "1",
      GOPLUS_ENABLED: "true",
      JUPITER_HOLDERS_ENABLED: "true",
      SOCIAL_ARCHIVE_ENABLED: "true",
      ...env,
    },
  });
  return { api, db };
}
const stop = async (s: Started | undefined) => {
  await s?.api.close();
  await s?.db.drop();
};

async function build(api: TestApi): Promise<{ session: HttpSession; caseId: string; modules: Record<string, string>; bodies: unknown[] }> {
  const session = new HttpSession(api.url);
  /* A new mint in live mode is a free analysis: a signed-in wallet asks for it (ADR 0023). */
  expect((await signIn(session, testWallet())).status).toBe(200);
  const created = await session.call("POST", "/cases", { mint: MINT });
  /* On a failure, the server's last errors say why. */
  expect(created.status, api.log.errors.slice(-3).join("\n").slice(0, 3000)).toBe(201);
  const caseId = String(data(created.body)["case_id"]);
  const modules = await waitUntilBuilt(session, caseId, 20_000);
  const bodies: unknown[] = [created.body];
  for (const module of moduleIdSchema.options) bodies.push((await session.call("GET", `/cases/${caseId}/modules/${module}`)).body);
  return { session, caseId, modules, bodies };
}

describe("live mode, sources answering", () => {
  let s: Started;
  let built: Awaited<ReturnType<typeof build>>;
  beforeAll(async () => {
    s = await start(replayFetch(recording));
    built = await build(s.api);
  }, 60_000);
  afterAll(() => stop(s));

  it("opens a live case (not the demo's 0142) and builds overview, security, holders and deployer from the coin", async () => {
    /* Random ids since the hardening stage (B12): no counter tells which tokens are investigated. */
    expect(built.caseId).toMatch(/^[a-z0-9]{12}$/);
    for (const module of PHASE_1) expect(built.modules[module], module).toBe("ready");
    // The recording contains an empty transaction at 09:07:58 after launch. It cannot prove complete creator history.
    expect(built.modules["deployer"]).toBe("partial");
    const deployer = data((await built.session.call("GET", `/cases/${built.caseId}/modules/deployer`)).body);
    expect(JSON.stringify(deployer["gaps"])).toContain("2025-10-09T09:07:58Z");
    const overview = data((await built.session.call("GET", `/cases/${built.caseId}/modules/overview`)).body);
    expect(overview).toMatchObject({ module: "overview", name: "Barbone Core", symbol: "$BARCORE", chips: ["Solana", "pump.fun"] });
    const security = data((await built.session.call("GET", `/cases/${built.caseId}/modules/security`)).body);
    const checks = parseOrFail(z.array(z.object({ name: z.string(), state: z.string() }).loose()), security["checks"], "checks");
    expect(Object.fromEntries(checks.map(c => [c.name, c.state]))).toMatchObject({
      "Mint authority": "clear",
      "Freeze authority": "clear",
      Metadata: "clear",
      "Off-chain allocations": "unverified",
    });
  });

  it("treats the deployer's funder as a service when it signed 100+ transactions in the hour around the transfer", async () => {
    const holders = data((await built.session.call("GET", `/cases/${built.caseId}/modules/holders`)).body);
    /* 5tzF…uAi9 funded the deployer; at the time it signed 1,000+ transactions an hour. No funding link. */
    expect(JSON.stringify(holders["links"])).not.toContain("5tzF");
  });

  it("saved cases shows this token's own values, which a snapshot freezes; never GRAIN's data", async () => {
    expect(built.modules["cases"]).not.toBe("failed");
    expect(built.modules["watchlists"]).toBe("ready");
    const text = JSON.stringify(built.bodies);
    for (const grain of ["GRAIN", "5Lf1", "D3a9", "graincoinsol", "Cluster A"]) expect(text).not.toContain(grain);
    const cases = data((await built.session.call("GET", `/cases/${built.caseId}/modules/cases`)).body);
    /* The list of a user's cases is not kept yet: empty, never the fixture's. */
    expect(cases["cases"]).toEqual([]);
    const live = parseOrFail(z.record(z.string(), z.string()), cases["live"], "live");
    expect(Object.keys(live)).toEqual(expect.arrayContaining(["Holders", "Deployer balance"]));
    /* A snapshot freezes those values, not an empty set (it used to, while the module was not live). */
    const snapshot = await built.session.call("POST", `/cases/${built.caseId}/snapshots`);
    expect(snapshot.status).toBe(201);
    expect(data(snapshot.body)["values"]).toEqual(live);
  });

  it("social: the account the metadata links, with what each source covered; a source that did not answer leaves it partial", async () => {
    const social = data((await built.session.call("GET", `/cases/${built.caseId}/modules/social`)).body);
    expect(social["account_id"]).toBe("X account @BarboneCo (no numeric id read)");
    const coverage = parseOrFail(z.array(z.object({ source: z.string(), outcome: z.string(), detail: z.string() }).loose()), social["coverage"], "coverage");
    expect(Object.fromEntries(coverage.map(c => [c.source, c.outcome]))).toMatchObject({ "x-api": "not_queried", "archive-today": "not_queried", "token-metadata": "answered", wayback: "answered" });
    expect(coverage.find(c => c.source === "x-api")?.detail).toBe("no X API key in this deployment");
    /* The archive answered the profile, not the list of captured posts (as it did live): partial, with that gap. */
    expect(built.modules["social"]).toBe("partial");
    expect(JSON.stringify(social["gaps"])).toContain("Wayback Machine answered with an error on this read: captured posts are missing. The next refresh retries it.");
    expect(JSON.stringify(social)).not.toMatch(/\bdeleted\b(?! posts without a capture)/i);
  });

  it("security: GoPlus as a contrast, with its provider, what it measures, its page and when it was read", async () => {
    const security = data((await built.session.call("GET", `/cases/${built.caseId}/modules/security`)).body);
    const checks = parseOrFail(z.array(z.object({ name: z.string(), source: z.string(), provider: z.object({ id: z.string(), url: z.string(), fetched_at: z.string() }).loose().optional() }).loose()), security["checks"], "checks");
    const goplus = checks.find(c => c.name === "GoPlus check");
    expect(goplus?.provider).toMatchObject({ id: "goplus", url: "https://gopluslabs.io/token-security/solana/9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump" });
    expect(goplus?.source).toMatch(/^GoPlus · fetched \d{4}-\d{2}-\d{2} \d{2}:\d{2} · shown with its source$/);
  });

  it("deployer: the first SOL it received, as its immediate sender only, and the launches it signed", async () => {
    const deployer = data((await built.session.call("GET", `/cases/${built.caseId}/modules/deployer`)).body);
    const profile = parseOrFail(z.array(z.object({ k: z.string(), v: z.string(), note: z.string().optional() }).loose()), deployer["profile"], "profile");
    const funded = profile.find(row => row.k === "Funded by");
    expect(funded?.v).toBe("5tzF…uAi9 · 1.199 SOL on 2025-10-09");
    expect(funded?.note).toContain("only its immediate sender");
    expect(String(deployer["attribution"])).toContain("signed as its user");
    /* What it did with this coin's allocation, read from its history after the create, with the evidence. */
    const held = parseOrFail(z.array(z.object({ k: z.string(), note: z.string().optional(), noteEv: z.array(z.string()).optional() }).loose()), deployer["profile"], "profile").find(row => row.k === "BARCORE held");
    expect(held?.note).toBe("dev buy 3.4% of initial supply · sold 3.4%");
    expect(held?.noteEv?.length).toBeGreaterThan(0);
    /* No earlier launch: no pattern is described, and the table has only this coin. */
    expect(deployer["pattern"]).toMatchObject({ level: "fact", text: "0 earlier launches; no pattern is described below 3." });
  });

  it("funding: a trace cut by what was read is partial, and every cut is a gap; nothing passes a service", async () => {
    expect(built.modules["funding"]).toBe("partial");
    const build = await s.api.runtime.builds.cachedBuild(built.caseId);
    const gaps = await s.api.runtime.builds.gaps(build?.id ?? "");
    const funding = gaps.filter(g => g.module === "funding").map(g => g.text);
    expect(funding.some(text => /SOL went after .* is not read\.$/.test(text))).toBe(true);
    const payload = data((await built.session.call("GET", `/cases/${built.caseId}/modules/funding`)).body);
    const hops = parseOrFail(z.array(z.object({ hops: z.array(z.object({ from: z.string(), to: z.string(), fromNote: z.string().optional(), toNote: z.string().optional(), tags: z.array(z.string()) }).loose()) })), payload["groups"], "groups").flatMap(g => g.hops);
    /* The deployer's funding comes from a wallet with a service's rate: shown, never followed past it. */
    expect(hops[0]?.from).toBe("5tzF…uAi9");
    expect(hops[0]?.fromNote).toBe("high activity; service unverified");
    const services = new Set(hops.filter(h => h.toNote === "high activity; service unverified").map(h => h.to));
    expect(hops.some(h => services.has(h.from) && h !== hops[0])).toBe(false);
    for (const hop of hops.filter(h => h.to.startsWith("high-activity wallet"))) expect(hop.tags).toContain("end");
    /* The summary is built from partial modules and says so. */
    expect(built.modules["summary"]).toBe("partial");
  });

  it("reopens a built case from the database in under a second, from another session, without asking a provider", async () => {
    const before = s.api.runtime.live?.memory.calls.length ?? 0;
    const other = new HttpSession(s.api.url);
    const started = performance.now();
    expect((await other.call("GET", `/cases/${built.caseId}`)).status).toBe(200);
    for (const module of moduleIdSchema.options) expect((await other.call("GET", `/cases/${built.caseId}/modules/${module}`)).status).toBe(200);
    expect(performance.now() - started).toBeLessThan(1000);
    /* Asking for the same mint within the price freshness reopens the same build. */
    const again = await other.call("POST", "/cases", { mint: MINT });
    expect(data(again.body)["case_id"]).toBe(built.caseId);
    expect(s.api.runtime.live?.memory.calls.length ?? 0).toBe(before);
  });

  it("meters every provider request with its endpoint, cost and case, and shows them in diagnostics", async () => {
    const answer = await built.session.call("GET", `/internal/cases/${built.caseId}/diagnostics`, undefined, asAdmin);
    expect(answer.status).toBe(200);
    const diagnostics = parseOrFail(
      z.object({
        totals: z.object({ calls: z.number(), credits: z.number() }),
        modules: z.record(z.string(), z.object({ status: z.string(), ended_ms: z.number().nullable(), calls: z.array(z.object({ provider: z.string(), endpoint: z.string(), cached: z.boolean(), credits: z.number() }).loose()) }).loose()),
        evidence: z.array(z.object({ alias: z.string(), provider: z.string(), hash: z.string().regex(/^[0-9a-f]{64}$/) }).loose()),
      }).loose(),
      answer.body,
      "diagnostics",
    );
    expect(diagnostics.totals.calls).toBeGreaterThan(5);
    expect(diagnostics.totals.credits).toBeGreaterThan(0);
    /* One holder scan per build, shared by every module that needs it: recorded under whichever ran it, once. */
    const scans = LIVE.flatMap(m => diagnostics.modules[m]?.calls.filter(c => c.endpoint === "getProgramAccountsV2" && !c.cached) ?? []);
    expect(scans).toHaveLength(1);
    expect(LIVE.some(m => diagnostics.modules[m]?.calls.some(c => c.provider === "dexscreener"))).toBe(true);
    expect(diagnostics.evidence.length).toBeGreaterThan(0);
    /* Every call is the case's, but the check that the mint exists, made before the case was opened (B12). */
    for (const call of s.api.runtime.live?.memory.calls ?? []) {
      if (call.module === "cases" && call.caseId === undefined) continue;
      expect(call.caseId).toBe(built.caseId);
    }
  });

  it("with four holders, every one is read: no gap about smaller holders (coverage.test.ts covers a longer list)", async () => {
    expect(built.modules["holders"]).toBe("ready");
    expect(JSON.stringify(built.bodies)).not.toContain("smaller holders");
  });

  it("shares a link that opens this case's findings on the site, not a placeholder (C27)", async () => {
    const share = data((await built.session.call("GET", `/cases/${built.caseId}/share`)).body);
    /* AUTH_URI's default: the web's dev server. AUTH_DOMAIN=auto uses the host asked on (site.test.ts). */
    expect(share["link"]).toBe(`http://localhost:5180/?case=${built.caseId}&view=findings`);
  });

  it("serves each cited piece of evidence as E-xx with the raw answer behind it", async () => {
    const evidence = await built.session.call("GET", `/cases/${built.caseId}/evidence/E-01`);
    expect(evidence.status).toBe(200);
    expect(data(evidence.body)).toMatchObject({ id: "E-01", kind: "tx" });
    /* C02: the full signatures, which an explorer opens; the short one in `ref` is one of them. */
    const signatures = z.array(z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{64,90}$/)).min(1).parse(data(evidence.body)["signatures"]);
    const ref = String(data(evidence.body)["ref"]);
    if (/^\w{4}…\w{4}$/.test(ref)) expect(signatures.some(s => s.startsWith(ref.slice(0, 4)) && s.endsWith(ref.slice(-4)))).toBe(true);
  });

  it("no link, finding or summary text says or suggests that two wallets have one owner", async () => {
    const ownership = new Set(OWNERSHIP_CLAIMS.map(r => r.id));
    const strings: string[] = [];
    const collect = (value: unknown): void => {
      if (typeof value === "string") strings.push(value);
      else if (Array.isArray(value)) for (const item of value) collect(item);
      else if (typeof value === "object" && value !== null) for (const item of Object.values(value)) collect(item);
    };
    collect(built.bodies);
    expect(strings.length).toBeGreaterThan(50);
    for (const text of strings) expect(violations(text).filter(v => ownership.has(v.rule)), text).toEqual([]);
  });

  it("never shows the API key: not in answers, logs, stored raw answers or meter rows", async () => {
    const answers = JSON.stringify(built.bodies);
    const logs = [...s.api.log.infos, ...s.api.log.errors].join("\n");
    const { rawResponses, providerCalls } = await import("../db/schema.js");
    const raws = JSON.stringify(await s.api.runtime.database.db.select().from(rawResponses));
    const calls = JSON.stringify(await s.api.runtime.database.db.select().from(providerCalls));
    for (const text of [answers, logs, raws, calls]) expect(text).not.toContain(KEY);
  });
});

describe("live mode, a provider down", () => {
  it("Helius down: overview, security and holders end partial with the gap; no 500; the rest is unaffected", async () => {
    const helius = (key: string) => (key.startsWith("mainnet.helius-rpc.com") ? new Response("upstream unavailable", { status: 503 }) : undefined);
    const s = await start(replayFetch(recording, helius));
    try {
      const built = await build(s.api);
      for (const module of READS_TOKEN) expect(built.modules[module], module).toBe("partial");
      expect(built.modules["watchlists"]).toBe("ready");
      const overview = data((await built.session.call("GET", `/cases/${built.caseId}/modules/overview`)).body);
      expect(JSON.stringify(overview["gaps"])).toMatch(/The token could not be read \(helius getMultipleAccounts: http \(HTTP 503\)/);
      expect(JSON.stringify(overview["token"])).toContain(MINT);
      /* DexScreener still answered (it lists no pool for this coin, which is still on its curve). */
      const calls = s.api.runtime.live?.memory.calls ?? [];
      expect(calls.some(c => c.provider === "dexscreener" && c.outcome === "ok")).toBe(true);
      /* A 503 is transient: retried once (PROVIDER_RETRIES=1), then given up; both attempts are charged (hardening B10). */
      /* The modules' calls (the mint check before the case was opened answered: B12). */
      /* Saved cases reads the coin too now, so the check is told apart by having no case yet, not by its module. */
      const heliusCalls = calls.filter(c => c.provider === "helius" && !c.cached && c.caseId !== undefined);
      expect(heliusCalls.length).toBeGreaterThan(0);
      expect(heliusCalls.every(c => c.outcome === "http" && c.attempts === 2 && c.credits > 0)).toBe(true);
      const statuses = new Set<number>();
      for (const body of built.bodies) statuses.add((body as { ok: boolean }).ok ? 200 : 0);
      expect(statuses.has(0)).toBe(false);
      expect(s.api.log.errors.join("\n")).not.toContain(KEY);
      const gaps = await s.api.runtime.builds.gaps((await s.api.runtime.builds.cachedBuild(built.caseId))?.id ?? "");
      expect(gaps.filter(g => LIVE.includes(g.module)).every(g => g.tag === "partial")).toBe(true);
    } finally {
      await stop(s);
    }
  }, 60_000);

  it("Helius timing out: same, after the bounded retries, within the module deadline", async () => {
    const hang = (key: string) => (key.startsWith("mainnet.helius-rpc.com") ? new Promise<Response>(() => undefined) : undefined);
    const s = await start(replayFetch(recording, hang));
    try {
      const started = performance.now();
      const built = await build(s.api);
      for (const module of READS_TOKEN) expect(built.modules[module], module).toBe("partial");
      expect(built.modules["watchlists"]).toBe("ready");
      expect(performance.now() - started).toBeLessThan(10_000);
      const overview = data((await built.session.call("GET", `/cases/${built.caseId}/modules/overview`)).body);
      expect(JSON.stringify(overview["gaps"])).toContain("timeout");
    } finally {
      await stop(s);
    }
  }, 60_000);

  it("Jupiter rate-limiting: overview partial with the holder count gap; security and holders still ready", async () => {
    const jupiter = (key: string) => (key.startsWith("api.jup.ag") ? new Response("", { status: 429, headers: { "retry-after": "0" } }) : undefined);
    const s = await start(replayFetch(recording, jupiter));
    try {
      const built = await build(s.api);
      expect(built.modules["overview"]).toBe("partial");
      expect(built.modules["security"]).toBe("ready");
      expect(built.modules["holders"]).toBe("ready");
      const overview = data((await built.session.call("GET", `/cases/${built.caseId}/modules/overview`)).body);
      expect(JSON.stringify(overview["gaps"])).toContain("The holder count could not be read (rate limited");
    } finally {
      await stop(s);
    }
  }, 60_000);

  it("DexScreener down: overview partial with the market gap; holders still ready", async () => {
    const dex = (key: string) => (key.startsWith("api.dexscreener.com") ? new Response("", { status: 500 }) : undefined);
    const s = await start(replayFetch(recording, dex));
    try {
      const built = await build(s.api);
      expect(built.modules["overview"]).toBe("partial");
      expect(built.modules["holders"]).toBe("ready");
      const overview = data((await built.session.call("GET", `/cases/${built.caseId}/modules/overview`)).body);
      expect(JSON.stringify(overview["gaps"])).toContain("Price, volume and liquidity could not be read");
    } finally {
      await stop(s);
    }
  }, 60_000);
});

describe("live mode, a budget that runs out", () => {
  it("spends no more than the case's budget; what it could not read leaves its module partial with the reason, never failed", async () => {
    const s = await start(replayFetch(recording), { CASE_BUDGET_CREDITS: "25" });
    try {
      const built = await build(s.api);
      for (const [module, status] of Object.entries(built.modules)) expect(["ready", "partial"], module).toContain(status);
      const calls = s.api.runtime.live?.memory.calls ?? [];
      const refused = calls.filter(c => c.outcome === "budget");
      expect(refused.length).toBeGreaterThan(0);
      expect(refused.every(c => c.credits === 0 && c.attempts === 0)).toBe(true);
      expect(calls.reduce((sum, c) => sum + c.credits, 0)).toBeLessThanOrEqual(25);
      const gaps = await s.api.runtime.builds.gaps((await s.api.runtime.builds.cachedBuild(built.caseId))?.id ?? "");
      const spent = gaps.filter(g => g.text.includes("the case's budget of 25 credits was spent"));
      expect(spent.length).toBeGreaterThan(0);
      for (const gap of spent) {
        expect(built.modules[gap.module], gap.module).toBe("partial");
        expect(gap.tag).toBe("partial");
      }
      for (const body of built.bodies) expect((body as { ok: boolean }).ok).toBe(true);
      expect(JSON.stringify(built.bodies)).not.toContain(KEY);
      expect(s.api.log.errors.join("\n")).not.toContain(KEY);
    } finally {
      await stop(s);
    }
  }, 60_000);
});

describe("live mode, social when the token's metadata cannot be read", () => {
  it("says the link was not read, never that the metadata links no account, and leaves the module partial", async () => {
    const down = (key: string) => (key.includes("/ipfs/") ? new Response("gateway down", { status: 502 }) : undefined);
    const s = await start(replayFetch(recording, down));
    try {
      const built = await build(s.api);
      expect(built.modules["social"]).toBe("partial");
      const social = data((await built.session.call("GET", `/cases/${built.caseId}/modules/social`)).body);
      expect(social["account_id"]).toBe("not read");
      const rows = parseOrFail(z.array(z.object({ k: z.string(), v: z.string() }).loose()), social["account"], "account");
      expect(rows.find(r => r.k === "Linked account")?.v).toMatch(/^not read: .+'s off-chain metadata, where its creator lists its links, could not be read$/);
      expect(JSON.stringify(social)).not.toContain("links no X account");
      const coverage = parseOrFail(z.array(z.object({ source: z.string(), outcome: z.string() }).loose()), social["coverage"], "coverage");
      expect(coverage.find(c => c.source === "token-metadata")?.outcome).toBe("failed");
      const gaps = parseOrFail(z.array(z.object({ tag: z.string(), text: z.string() }).loose()), social["gaps"], "gaps");
      expect(gaps).toContainEqual(expect.objectContaining({ tag: "partial", text: expect.stringMatching(/^Token metadata answered with an error on this read: the token's off-chain metadata \(its links\) are missing\./) }));
    } finally {
      await stop(s);
    }
  }, 60_000);
});

describe("live mode, a third party that is limited or has nothing", () => {
  const security = async (answer: unknown) => {
    const goplus = (key: string) => (key.startsWith("api.gopluslabs.io") ? new Response(JSON.stringify(answer), { status: 200 }) : undefined);
    const s = await start(replayFetch(recording, goplus));
    try {
      const built = await build(s.api);
      const payload = data((await built.session.call("GET", `/cases/${built.caseId}/modules/security`)).body);
      const checks = parseOrFail(z.array(z.object({ state: z.string(), name: z.string(), result: z.string(), text: z.string(), source: z.string() }).loose()), payload["checks"], "checks");
      /* Security has no gaps field: the module's gaps are in the diagnostics. */
      const diagnostics = (await built.session.call("GET", `/internal/cases/${built.caseId}/diagnostics`, undefined, asAdmin)).body;
      const gaps = parseOrFail(z.object({ modules: z.object({ security: z.object({ gaps: z.array(z.object({ text: z.string() }).loose()) }).loose() }).loose() }).loose(), diagnostics, "diagnostics").modules.security.gaps;
      return { status: built.modules["security"], row: checks.find(c => c.name === "GoPlus check"), gaps: gaps.map(g => g.text) };
    } finally {
      await stop(s);
    }
  };

  it("a GoPlus limit answered with HTTP 200 is a failed read: the module goes partial and the row says it did not answer", async () => {
    /* Seen live on 3 of 20 tokens: {"code":4029,"message":"too many requests"} with HTTP 200. */
    const { status, row, gaps } = await security({ code: 4029, message: "too many requests" });
    expect(status).toBe("partial");
    expect(row).toMatchObject({ state: "unverified", result: "Not available", source: "GoPlus · did not answer" });
    expect(gaps.some(g => g.startsWith("GoPlus did not answer on this read") && g.includes("code 4029"))).toBe(true);
  }, 60_000);

  it("GoPlus with no data for the token answered: no partial, and the row never says it did not answer", async () => {
    const { status, row, gaps } = await security({ code: 2021, message: "no info for this contract", result: {} });
    expect(status).not.toBe("partial");
    // C37 persists open limitations as well as partial failures; a successful empty answer stays explicit.
    expect(gaps).toContain("GoPlus has no check of this token (GoPlus has no check of this mint (code 2021: no info for this contract)).");
    expect(gaps.some(g => g.startsWith("GoPlus did not answer"))).toBe(false);
    expect(row).toMatchObject({ state: "unverified", result: "No check of this token", text: "GoPlus answered with no check of this token; nothing of it is shown." });
    expect(row?.source).toMatch(/^GoPlus · fetched \d{4}-\d{2}-\d{2} \d{2}:\d{2} · no check of this token$/);
  }, 60_000);
});

describe("live mode, a third party that contradicts the chain", () => {
  it("GoPlus says the token can still be minted, the mint account says no: the chain read stands and a discrepancy finding says both", async () => {
    const goplusKey = recording.requests.find(r => r.key.startsWith("api.gopluslabs.io"));
    if (goplusKey === undefined) throw new Error("the fixture has no GoPlus answer");
    const forged = JSON.parse(JSON.stringify(goplusKey.body)) as { result: Record<string, { mintable: { status: string } }> };
    for (const token of Object.values(forged.result)) token.mintable = { ...token.mintable, status: "1" };
    const goplus = (key: string) => (key.startsWith("api.gopluslabs.io") ? new Response(JSON.stringify(forged), { status: 200 }) : undefined);
    const s = await start(replayFetch(recording, goplus));
    try {
      const built = await build(s.api);
      const security = data((await built.session.call("GET", `/cases/${built.caseId}/modules/security`)).body);
      const checks = parseOrFail(z.array(z.object({ name: z.string(), result: z.string(), text: z.string() }).loose()), security["checks"], "checks");
      /* The chain read is the fact; GoPlus is shown as what it says, and where it differs. */
      expect(checks.find(c => c.name === "Mint authority")?.result).toBe("Revoked");
      const row = checks.find(c => c.name === "GoPlus check");
      expect(row?.result).toBe("differs from the chain read on 1 point");
      expect(row?.text).toMatch(/GoPlus reports that an account can still mint new supply; the mint account read at slot [\d,]+ shows no mint authority\. This case uses the chain read\./);
      const summary = data((await built.session.call("GET", `/cases/${built.caseId}/modules/summary`)).body);
      const facts = parseOrFail(z.array(z.object({ level: z.string(), items: z.array(z.object({ text: z.string(), why: z.string().optional() }).loose()) }).loose()), summary["blocks"], "blocks").find(b => b.level === "fact");
      const finding = facts?.items.find(i => i.text.startsWith("GoPlus reports that an account can still mint new supply"));
      expect(finding?.why).toBe("A third party can read an earlier state, cache its answer or read another account; the chain read is what this case relies on.");
      /* Its evidence is the mint account read (kind account, shown once C15 is approved); explain names it. */
      const explained = await built.session.call("GET", `/cases/${built.caseId}/modules/summary?explain=1`);
      const items = parseOrFail(z.object({ explain: z.object({ items: z.array(z.object({ rule: z.string(), facts: z.array(z.string()) }).loose()) }).loose() }).loose(), explained.body, "explain").explain.items;
      const why = items.find(i => i.rule === "finding.third_party_discrepancy");
      expect(why?.facts).toContainEqual(expect.stringMatching(new RegExp(`^${MINT} at slot \\d+$`)));
    } finally {
      await stop(s);
    }
  }, 60_000);
});

