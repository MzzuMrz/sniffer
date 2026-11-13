import { describe, expect, it } from "vitest";
import type { CaseFacts, HistoryRead } from "../domain/facts.js";
import { grainFacts, SIG, W } from "../domain/fixtures/grain.js";
import { analyzeCase } from "../engine/analyze.js";
import { presentCase } from "../presenters/index.js";
import { DexScreenerClient } from "../providers/dexscreener.js";
import { HeliusClient } from "../providers/helius.js";
import { ProviderHttp } from "../providers/http.js";
import { JupiterClient } from "../providers/jupiter.js";
import { MemoryMeter } from "../providers/meter.js";
import { MemoryRawStore } from "../providers/raw-store.js";
import { BRIDGE_PROGRAMS } from "./bridges.js";
import { readHistory } from "./history.js";
import type { ReadContext } from "./read-context.js";

/*
 * A trace that reaches a bridge ends there with a gap, through the live path: a page of history
 * from Helius with a transaction that invokes the Wormhole program, the parser (the SOL the wallet
 * put in, as a deposit into the bridge program), the bridge label with its source, and the engine.
 * The facts around it are GRAIN's, read in full, with GRAIN's own bridge deposit taken out.
 */

const WORMHOLE = "wormDTUJ6AWPNvk59vGQbDvGJmqbDTdgWgAqcLBCgUb";
const CUSTODY = "GugU1tP7doLeTw9hQP51xRJyS8Da1fWxuiy2rVrnMD2m";
const SIGNATURE = "4Nd1mBQtrMJVYVfKf2PJy2oBXLDY2ZAJm5xvLR5a3DMAhBXoVNfyB3QPNBXyQX3QXfV7JHf5K9ZmBDWhYcGc8Wb1";
const AT = Math.floor(Date.parse("2026-04-02T18:20:19Z") / 1000);

/** One page of getTransactionsForAddress for the subject: a Wormhole transfer of 91 SOL (wrapped first). */
const page = {
  data: [
    {
      slot: 410_000_000,
      blockTime: AT,
      transaction: {
        signatures: [SIGNATURE],
        message: {
          accountKeys: [
            { pubkey: W.subject, signer: true, writable: true },
            { pubkey: CUSTODY, signer: false, writable: true },
            { pubkey: WORMHOLE, signer: false, writable: false },
            { pubkey: "11111111111111111111111111111111", signer: false, writable: false },
          ],
          instructions: [{ programId: WORMHOLE, accounts: [W.subject, CUSTODY], data: "3Bxs4Bc3VYuGVB19" }],
        },
      },
      meta: {
        err: null,
        fee: 5000,
        preBalances: [100_000_000_000, 0, 1, 1],
        postBalances: [100_000_000_000 - 91_000_000_000 - 5000, 91_000_000_000, 1, 1],
        innerInstructions: [],
        preTokenBalances: [],
        postTokenBalances: [],
      },
    },
  ],
  paginationToken: "410000000:1",
};

function reader(): ReadContext {
  const http = new ProviderHttp({
    fetch: async () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: page }), { status: 200 }),
    store: new MemoryRawStore(),
    meter: new MemoryMeter(),
    secrets: [],
    timeoutMs: 1000,
    retries: 0,
    backoffMs: 1,
    maxBackoffMs: 1,
    rateLimits: {},
  });
  return {
    helius: new HeliusClient(http, "key", "https://mainnet.helius-rpc.com/", { chain: 0, history: 0 }),
    dex: new DexScreenerClient(http, "https://api.dexscreener.com/", 0),
    jupiter: new JupiterClient(http, "https://api.jup.ag/", 0),
    ctx: {},
    now: () => new Date("2026-10-19T14:30:00Z"),
    raws: new Map(),
  };
}

describe("a trace that reaches a bridge (live path)", () => {
  it("reads the deposit as SOL into the bridge program, labeled with the registry as its source", async () => {
    const read = await readHistory(reader(), W.subject, { order: "asc", since: "2026-04-01T00:00:00Z", limit: 100 }, { mint: W.moss, isKnownAccount: () => false });
    expect(read.transactions).toMatchObject([{ kind: "bridge_deposit", moves: [{ from: W.subject, to: WORMHOLE, asset: "SOL", raw: "91000000000" }] }]);
    expect(read.wallets).toEqual([
      { address: WORMHOLE, labels: [{ label: `${BRIDGE_PROGRAMS[WORMHOLE]?.name} bridge program`, category: "bridge", label_source: "bridge-registry", read_at: expect.any(String) }] },
    ]);
    /* One transaction, fewer than asked: the history from that day on is read in full. */
    expect(read.read).toMatchObject({ wallet: W.subject, from: "2026-04-01T00:00:00Z", to: null });
  });

  it("ends the trace at the bridge with a gap: visibility ends there, and nothing is traced past it", async () => {
    const read = await readHistory(reader(), W.subject, { order: "asc", since: "2026-03-12T17:05:20Z", limit: 100 }, { mint: W.moss, isKnownAccount: () => false });
    const base = structuredClone(grainFacts());
    const addresses = new Set<string>([...base.wallets.map(w => w.address), ...base.transactions.flatMap(t => t.moves.flatMap(m => [m.from, m.to]))]);
    const facts: CaseFacts = {
      ...base,
      transactions: [...base.transactions.filter(t => t.signature !== SIG.E15), ...read.transactions],
      wallets: [...base.wallets, ...read.wallets],
      history_reads: [
        ...[...addresses].filter(a => a !== W.subject).map((wallet): HistoryRead => ({ wallet, from: null, to: null, source: "helius-history", read_at: "2026-10-19T14:30:00Z" })),
        read.read,
        { ...read.read, from: null, to: "2026-03-12T17:05:20Z" },
      ],
    };
    const analysis = analyzeCase(facts);
    const gap = analysis.gaps.find(g => g.reason === "service_bridge");
    expect(gap).toMatchObject({ kind: "trace_end", tag: "trace", text: "Destination of the 91 SOL bridged out on 04-02." });
    expect(gap?.module_text).toBe("9cTe…4b7W sent 91 SOL into Wormhole Wrapped Token Transfers bridge program on 04-02. Visibility ends at the bridge: the destination chain and address are not read.");
    expect(analysis.hops.find(h => h.to === WORMHOLE)).toMatchObject({ kind: "bridge", ends: gap?.id });
    expect(analysis.hops.some(h => h.from === WORMHOLE)).toBe(false);
    expect(analysis.needs.some(n => n.wallet === WORMHOLE)).toBe(false);
    const funding = presentCase({ facts, analysis, view: null, saved: [] }).modules.funding;
    const hop = (funding.payload["groups"] as { hops: { to: string; tags: string[]; toNote?: string; note?: string }[] }[]).flatMap(g => g.hops).find(h => h.to.startsWith("Wormhole"));
    expect(hop).toMatchObject({ tags: ["transfer", "end"], toNote: "known service", note: "destination chain and address not resolved" });
    expect(funding.sources).toContain("bridge-registry");
  });
});
