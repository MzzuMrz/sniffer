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
  it("retains observed balances and the bridge label without inventing a deposit", async () => {
    const read = await readHistory(reader(), W.subject, { order: "asc", since: "2026-04-01T00:00:00Z", limit: 100 }, { mint: W.moss, isKnownAccount: () => false });
    expect(read.transactions).toMatchObject([{ moves: [], native_balances: expect.arrayContaining([{ account: W.subject, pre: "100000000000", post: "8999995000" }]), parsing_gaps: [expect.stringContaining("bridge operation")] }]);
    expect(read.wallets).toEqual([
      { address: WORMHOLE, labels: [{ label: `${BRIDGE_PROGRAMS[WORMHOLE]?.name} bridge program`, category: "bridge", label_source: "bridge-registry", read_at: expect.any(String) }] },
    ]);
    /* One transaction, fewer than asked: the history from that day on is read in full. */
    expect(read.read).toMatchObject({ wallet: W.subject, from: "2026-04-01T00:00:00Z", to: null });
  });

  it("persists the undecoded bridge as a gap without a fabricated transfer hop", async () => {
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
    const gap = analysis.gaps.find(g => g.module === "funding" && g.text.includes("bridge operation"));
    expect(gap).toMatchObject({ kind: "check_failed", tag: "partial" });
    expect(gap?.text).toContain(SIGNATURE);
    expect(gap?.text).toContain("Native balance changes do not establish a bridged amount");
    expect(analysis.hops.some(h => h.to === WORMHOLE || h.from === WORMHOLE)).toBe(false);
    expect(analysis.needs.some(n => n.wallet === WORMHOLE)).toBe(false);
    const funding = presentCase({ facts, analysis, view: null, saved: [] }).modules.funding;
    expect(funding.gaps.some(g => g.text.includes("bridge operation"))).toBe(true);
  });
});
