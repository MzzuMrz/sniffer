import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { caseFactsSchema, type CaseFacts } from "../domain/facts.js";
import { analyzeCase } from "../engine/analyze.js";
import { presentModule } from "../presenters/index.js";
import { DexScreenerClient } from "../providers/dexscreener.js";
import { fullTransactionSchema, HeliusClient } from "../providers/helius.js";
import { ProviderHttp } from "../providers/http.js";
import { MemoryMeter } from "../providers/meter.js";
import { MemoryRawStore } from "../providers/raw-store.js";
import { replayFetch, type Recording } from "../testing/replay.js";
import { LAUNCHPAD_PROGRAMS, launchpadOf } from "./launchpads.js";
import type { ReadContext } from "./read-context.js";
import { readToken } from "./readers.js";
import { initializesMint } from "./transactions.js";
import { TOKEN_2022_PROGRAM } from "./pump.js";

/*
 * Any Solana token, not only pump.fun coins (ADR 0036), on real mainnet answers recorded once
 * (fixtures/4WSZ-metadao-creation.json): a token created through MetaDAO's launchpad has no pump.fun
 * bonding curve, and is read from the transaction that created its mint, with its deployer, its
 * launchpad and a gap for the launch facts only pump.fun coins have.
 */

const MINT = "4WSZkN6p4wfqGqQSwTnvpCTnjNMdazDebYQJu14nmeta";
const CREATE = "iPPEXjqSVL1kEK7UpPMG5XGqMuUzHYHinMcmbPyBoJxooozurkQqWHj2ssKC4Zj79zsGWVMsbiL2h2UkyFQKq4X";
/** Signed and paid for the creation. */
const PAYER = "LRrTQLqFzAPxjschuAKQAqH1XHBuBgHqwhybENStARt";
const recording = JSON.parse(readFileSync(new URL("./fixtures/4WSZ-metadao-creation.json", import.meta.url), "utf8")) as Recording;

function reader(answers: Recording = recording): ReadContext {
  const http = new ProviderHttp({
    fetch: replayFetch(answers),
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
    ctx: {},
    now: () => new Date("2026-11-25T18:00:00Z"),
    raws: new Map(),
  };
}

/** The mint's first page, as readToken asks for it. */
const firstPage = () => {
  const hit = recording.requests.find(r => r.key.includes('"getTransactionsForAddress"') && r.key.includes(MINT));
  if (hit === undefined) throw new Error("the recording has the mint's first page");
  return z.object({ result: z.object({ data: z.array(fullTransactionSchema) }).loose() }).loose().parse(hit.body).result.data;
};

async function readOk(module: "overview" | "security" | "holders") {
  const read = await readToken(reader(), MINT, module);
  if (!read.ok) throw new Error(`the token was not read: ${read.reason} (${read.detail})`);
  return read;
}

describe("a token created through MetaDAO's launchpad (recorded mainnet answers)", () => {
  it("finds the mint's creation in its first transactions, and only there", () => {
    const page = firstPage();
    expect(page.filter(tx => initializesMint(tx, MINT)).map(tx => tx.transaction.signatures[0])).toEqual([CREATE]);
    const create = page.find(tx => tx.transaction.signatures[0] === CREATE);
    expect(create === undefined ? null : launchpadOf(create)).toBe("MetaDAO");
    /* The later transactions fund the launch through the same program: none of them created the mint. */
    expect(page.filter(tx => !initializesMint(tx, MINT)).length).toBeGreaterThan(0);
  });

  it("reads the token from its creation: deployer, launchpad, time, and no bonding curve, migration or launch window", async () => {
    const read = await readOk("holders");
    expect(read.token).toMatchObject({
      mint: MINT,
      launchpad: "MetaDAO",
      create_signature: CREATE,
      created_at: "2026-11-04T23:03:50Z",
      creator: PAYER,
      bonding_curve: null,
      migrated_at: null,
      migrate_signature: null,
      pool: null,
      lp_burned: null,
      decimals: 6,
      token_program: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    });
    expect(read.launchWindow).toBeNull();
    /* The creation is a fact the overview can cite: a create, paid by the deployer. */
    expect(read.transactions).toMatchObject([{ signature: CREATE, kind: "create", fee_payer: PAYER }]);
    /* The mint authority is still set (the DAO's): read from the chain, as for any token. */
    expect(read.accountReads[0]?.observed.mint_authority).toBe("NeUdokZBF3yLWf2T9BeNCKZ26WgcX6GCqU9ahCoJPTn");
    /* Holders say nothing about the launch: the gap belongs to the overview and security. */
    expect(read.sourceReads).toEqual([]);
  });

  it("says what is not read where it matters: the launch facts only pump.fun coins have", async () => {
    for (const module of ["overview", "security"] as const) {
      const read = await readOk(module);
      expect(read.sourceReads).toEqual([
        expect.objectContaining({ module, what: "the launch on MetaDAO", outcome: "not_queried", detail: expect.stringContaining("no pump.fun bonding curve") }),
      ]);
    }
  });

  it("presents the overview with its launchpad, its deployer as the payer, and the gap; no pump.fun curve anywhere", async () => {
    const read = await readOk("overview");
    const facts: CaseFacts = caseFactsSchema.parse({
      case_id: "case-4wsz",
      cutoff: "2026-11-25T18:00:00Z",
      token: read.token,
      wallets: read.wallets,
      transactions: read.transactions,
      history_reads: [],
      inflow_summaries: [],
      holdings: [],
      account_reads: read.accountReads,
      source_reads: read.sourceReads,
      market: [],
      scores: [],
      launches: [],
      social: null,
      snapshots: [],
      offchain_claims: [],
      aliases: [],
    });
    const analysis = analyzeCase(facts);
    const input = { facts, analysis, view: null, saved: [] };
    const overview = presentModule(input, "overview").module.payload as { chips: string[]; token: { k: string; v: string; note?: string; noteEv?: string[] }[]; gaps: { text: string }[] };
    expect(overview.chips).toEqual(["Solana", "MetaDAO"]);
    const row = (k: string) => overview.token.find(r => r.k === k);
    expect(row("Launchpad")).toMatchObject({ v: "MetaDAO", note: "the MetaDAO program ran in the mint's creation transaction", noteEv: [expect.stringMatching(/^E-\d+$/)] });
    expect(row("Deployer")).toMatchObject({ v: "LRrT…tARt", note: expect.stringContaining("signed and paid for the mint's creation") });
    expect(overview.gaps.map(g => g.text)).toContainEqual(expect.stringContaining("The launch on MetaDAO was not read"));
    expect(JSON.stringify(overview)).not.toContain("bonding curve\"");
    /* No "still on pump.fun's curve" line for a token that never had one. */
    const signals = presentModule(input, "summary").module.signals;
    expect(signals.map(s => s.id)).not.toContain("liquidity-curve");
  });

  it("knows each launchpad by one program id", () => {
    expect(new Set(Object.values(LAUNCHPAD_PROGRAMS)).size).toBe(Object.keys(LAUNCHPAD_PROGRAMS).length);
  });
});

describe("a Token-2022 mint without the metadata extension", () => {
  /* The same recorded answers, with the mint owned by Token-2022 and no extension: its metadata is the Metaplex account. */
  const asToken2022: Recording = {
    requests: recording.requests.map(request => {
      if (!request.key.includes('"getMultipleAccounts"')) return request;
      const body = JSON.stringify(request.body);
      const changed = body.replace('"owner":"TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"', `"owner":"${TOKEN_2022_PROGRAM}"`).replace('"program":"spl-token"', '"program":"spl-token-2022"');
      if (changed === body) throw new Error("the recorded mint account is an SPL token mint");
      return { ...request, body: JSON.parse(changed) as unknown };
    }),
  };

  it("reads its name, symbol, links and mutability from its Metaplex account", async () => {
    const spl = await readOk("security");
    const read = await readToken(reader(asToken2022), MINT, "security");
    if (!read.ok) throw new Error(`the token was not read: ${read.reason} (${read.detail})`);
    expect(read.token.symbol).toBe(spl.token.symbol);
    expect(read.token.name).toBe(spl.token.name);
    expect(read.token.symbol).not.toBe(MINT.slice(0, 4));
    expect(read.metadataUri).toBe(spl.metadataUri);
    expect(read.metadataUri).not.toBeNull();
    const metadata = read.accountReads.find(a => a.kind === "metadata");
    expect(metadata).toMatchObject({ outcome: "ok", observed: spl.accountReads.find(a => a.kind === "metadata")?.observed });
  });
});
