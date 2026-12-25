/* Reproduce market calculations from the existing mainnet recording, without network or credentials. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { CoinGeckoClient } from "../../api/dist/providers/coingecko.js";
import { CoinGeckoMarkets } from "../../api/dist/providers/coingecko-markets.js";
import { HeliusClient } from "../../api/dist/providers/helius.js";
import { DexScreenerClient } from "../../api/dist/providers/dexscreener.js";
import { ProviderHttp } from "../../api/dist/providers/http.js";
import { MemoryMeter } from "../../api/dist/providers/meter.js";
import { MemoryRawStore, canonical } from "../../api/dist/providers/raw-store.js";
import { targetsOfLaunches, readMarketHistories } from "../../api/dist/live/launch-market.js";
import { launchSurvivalSchema, studyTokenSchema } from "../../api/dist/contract/study.js";

const out = new URL("../../web/public/proof/", import.meta.url);
const fixture = new URL("../../api/src/live/fixtures/coingecko-launch-markets.json", import.meta.url);
const bytes = await readFile(fixture);
const recording = JSON.parse(bytes);
const recorded = new Map(recording.requests.map(r => [r.key, r]));
const requested = [];
const clock = () => new Date("2026-12-02T18:00:00.000Z");
const noNetwork = async () => { throw new Error("This reproduction must not reach the network."); };
globalThis.fetch = noNetwork;
const fetchRecording = async (input, init) => {
  const url = new URL(String(input));
  url.searchParams.delete("api-key");
  const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
  const rpc = body && "method" in body ? { method: body.method, params: body.params } : body;
  const key = `${url.host}${url.pathname}${url.search}|${canonical(rpc ?? null)}`;
  const hit = recorded.get(key);
  assert(hit, `Missing recorded response: ${key}`);
  requested.push(key);
  return Response.json(hit.body, { status: hit.status });
};
const http = new ProviderHttp({
  fetch: fetchRecording, store: new MemoryRawStore(), meter: new MemoryMeter(), secrets: [],
  timeoutMs: 1000, retries: 0, backoffMs: 1, maxBackoffMs: 1, rateLimits: {}, now: clock,
  resolve: async () => { throw new Error("No DNS in an offline replay."); }, connect: noNetwork,
});
const context = {
  helius: new HeliusClient(http, "offline-placeholder", "https://mainnet.helius-rpc.com/", { chain: 0, history: 0 }),
  dex: new DexScreenerClient(http, "https://api.dexscreener.com/", 0),
  markets: new CoinGeckoMarkets(new CoinGeckoClient(http, "https://pro-api.coingecko.com/api/v3/", "offline-placeholder", 0)),
  ctx: {}, now: clock, raws: new Map(),
};
const launches = [
  { mint: "GTPVxLWnE5Q8WD6CpcGq6Gvn3bYGn8SgmL4Z6Bk3pump", symbol: "POCKYIFY", created_at: "2026-11-12T21:13:41Z" },
  { mint: "27TZHg6H1FScBfenSb2PLzHipC3VrFUGWQg12xmppump", symbol: "DESK", created_at: "2026-11-12T22:31:27Z" },
  { mint: "96KRBho9BNtvQYX8dDcUtNe14RQafTGZqHtBBjUipump", symbol: "UTANG", created_at: "2026-07-24T10:51:36Z" },
  { mint: "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump", symbol: "BARCORE", created_at: "2025-10-09T08:53:03Z" },
];
const targets = await targetsOfLaunches(context, "deployer", launches);
const result = await readMarketHistories(context, "deployer", targets.targets, "independent recorded markets", { activeVolumePct: 1, lookedUpPools: 3 });
assert.deepEqual(targets.sourceReads, []);
assert.deepEqual(result.sourceReads, []);
assert.equal(result.histories.size, 4);
const day = (created, at) => at ? Math.max(0, Math.round((Date.parse(at.slice(0, 10)) - Date.parse(created.slice(0, 10))) / 86_400_000)) : null;
const markets = launches.map(l => {
  const h = result.histories.get(l.mint);
  return { ...l, ...h, chart: {
    window_days: 30, points: h.path, peak_day: day(l.created_at, h.peak?.at),
    last_active_day: day(l.created_at, h.last_active_at),
    pool_url: h.pool ? `https://www.geckoterminal.com/solana/pools/${h.pool}` : null,
    read_at: h.read_at,
  } };
});
assert.equal(markets.find(m => m.symbol === "DESK").peak.value, "38988.78");
assert.equal(markets.find(m => m.symbol === "BARCORE").active_days, 1);
const study = JSON.parse(await readFile(new URL("study.json", out)));
launchSurvivalSchema.parse(study.picture);
study.tokens.forEach(t => studyTokenSchema.parse(t));
const pump = study.picture.launchpads.find(p => p.id === "pump.fun");
assert.equal(pump.launched, 6285);
assert.equal(pump.followed, study.tokens.length);
assert.equal(pump.traded, study.tokens.filter(t => t.last_active_at !== null).length);
assert.equal(pump.trading_traded.d7.count, study.tokens.filter(t => t.trading.d7 === true).length);
assert.equal(pump.trading_traded.d7.told, 150);
await mkdir(out, { recursive: true });
await writeFile(new URL("markets.json", out), JSON.stringify({
  provenance: {
    kind: "technical-replay", recording_date: "2026-12-02", replay_clock: clock().toISOString(),
    clock_note: "The recording identifies the day only. 18:00 UTC is the fixed clock used by the existing tests, not an original response timestamp.",
    input_file: "api/src/live/fixtures/coingecko-launch-markets.json", input_sha256: createHash("sha256").update(bytes).digest("hex"),
    provider_requests_replayed: requested.length, network_requests: 0,
    limitation: "Four independent markets. No shared creator, funding link or deployer history is asserted. This is not a complete case.",
  }, markets,
}, null, 2) + "\n");
console.log(`Replayed ${requested.length} recorded requests into ${markets.length} markets. Zero network calls. Study counts agree with the exported tokens.`);
