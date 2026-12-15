import { readFileSync } from "node:fs";
import { getBase58Decoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { fullTransactionSchema, type FullTransaction } from "../providers/helius.js";
import type { Recording } from "../testing/replay.js";
import { DISCRIMINATORS, PUMP_PROGRAM, TOKEN_PROGRAM } from "./pump.js";
import { readLaunchWindow, type LaunchWindowInput } from "./launch-window.js";

/*
 * The launch window from the page of the curve's first transactions that readToken already reads (no
 * extra credits). On real data (9XUC, recorded once from mainnet) and on small hand-built transactions
 * for the cases that data does not have: a buy the creator also signed, a buy whose fee it paid, an
 * empty page, a page with only the create.
 */

const MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const CURVE = "FW8NqQrx2sSG8aUGHnCyCNRpS5vFmVWKou7bVYGjiP8G";
const CREATOR = "G7E54PKhgfbJuQNzx7DjTLSMk1JcVHV2MuQGxwzWw52H";
const READ_AT = "2026-11-17T10:00:00Z";

const recording = JSON.parse(readFileSync(new URL("./fixtures/9XUC-spl-curve.json", import.meta.url), "utf8")) as Recording;
/** The curve's first page, as readToken asks for it (ascending, 10, succeeded only). */
const curvePage = (): FullTransaction[] => {
  const hit = recording.requests.find(r => r.key.includes('"getTransactionsForAddress"') && r.key.includes(CURVE) && r.key.includes('"limit":10') && r.key.includes('"asc"'));
  if (hit === undefined) throw new Error("the recording has the curve's first page");
  return z.object({ result: z.object({ data: z.array(fullTransactionSchema) }).loose() }).loose().parse(hit.body).result.data;
};

describe("the launch window of 9XUC (recorded mainnet answers)", () => {
  const page = curvePage();
  const createSignature = page.find(tx => tx.slot === 372193177)?.transaction.signatures[0] ?? "";
  const input: LaunchWindowInput = { mint: MINT, creator: CREATOR, bondingCurve: CURVE, createSignature, pageLimit: 10, readAt: READ_AT };
  const window = readLaunchWindow(page, input);

  it("anchors on the create: slot 372193177, position 432, signed by the creator (and the mint, which is not listed)", () => {
    expect(window?.create).toEqual({ signature: createSignature, slot: 372193177, index: 432, creator: CREATOR });
    const create = window?.txs[0];
    expect(create).toMatchObject({ role: "create", fee_payer: CREATOR, signers: [CREATOR], buyer: CREATOR });
    /* The creator's buy inside the create: 34,199,203.154141 tokens (6 decimals). */
    expect(create?.token_raw).toBe("34199203154141");
    for (const tx of window?.txs ?? []) expect(tx.signers).not.toContain(MINT);
  });

  it("reads every transaction of the page in chain order, each a buy with its address and amount", () => {
    expect(window?.txs.map(t => [t.slot, t.index])).toEqual([
      [372193177, 432],
      [372193178, 849],
      [372193178, 856],
      [372193178, 863],
      [372193178, 868],
      [372193178, 920],
      [372193178, 929],
      [372193179, 4],
      [372193179, 15],
      [372193179, 337],
    ]);
    const buys = window?.txs.slice(1) ?? [];
    expect(buys.map(t => t.role)).toEqual(Array(9).fill("buy"));
    for (const tx of buys) {
      expect(tx.buyer, tx.signature).not.toBeNull();
      expect(BigInt(tx.token_raw ?? "0"), tx.signature).toBeGreaterThan(0n);
    }
    /* Buys through a router program (inner instructions) are read too: the first one in the next block. */
    expect(buys[0]).toMatchObject({ buyer: buys[0]?.fee_payer, token_raw: "16292408312827" });
    expect(window?.txs.every(t => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(t.at))).toBe(true);
  });

  it("finds nobody but the creator in the create's block, nine buyers in the next two, and no buy signed or paid by the creator", () => {
    expect(window?.findings.same_slot_buyers).toEqual([]);
    expect(window?.findings.next_slot_buyers).toHaveLength(9);
    expect(window?.findings.next_slot_buyers).not.toContain(CREATOR);
    expect(window?.findings.cosigned_buys).toEqual([]);
    expect(window?.findings.creator_paid_fee_for).toEqual([]);
  });

  it("says the page was full: there are later transactions it did not read", () => {
    expect(window?.complete).toBe(false);
    expect(readLaunchWindow(page, { ...input, pageLimit: 100 })?.complete).toBe(true);
  });

  it("finds the create by its instruction when the signature given is not on the page", () => {
    expect(readLaunchWindow(page, { ...input, createSignature: "not-a-signature" })?.create.slot).toBe(372193177);
  });
});

/* ---- hand-built transactions ----------------------------------------------------------------------- */

const MINT2 = "Mint111111111111111111111111111111111111111";
const CURVE2 = "Curve11111111111111111111111111111111111111";
const CURVE_ATA = "CurveAta1111111111111111111111111111111111";
const DEV = "Dev11111111111111111111111111111111111111111";
const BUYER = "Buyer111111111111111111111111111111111111111";
const OTHER = "Other111111111111111111111111111111111111111";
const ataOf = (owner: string) => `${owner.slice(0, 8)}Ata${"1".repeat(33)}`.slice(0, 44);
const createData = getBase58Decoder().decode(Uint8Array.from(Buffer.from(DISCRIMINATORS.create, "hex")));
const hand: LaunchWindowInput = { mint: MINT2, creator: DEV, bondingCurve: CURVE2, createSignature: "sig-create", pageLimit: 10, readAt: READ_AT };

/** A transaction on the curve: signers (the first pays the fee), a token move from the curve to `buyer` and its SOL, or the create. */
function tx(o: { sig: string; slot: number; index: number; signers: string[]; buyer?: string; raw?: string; lamports?: number; create?: boolean }): FullTransaction {
  const keys = [...o.signers, ...(o.buyer !== undefined && !o.signers.includes(o.buyer) ? [o.buyer] : []), CURVE2, CURVE_ATA, ...(o.buyer === undefined ? [] : [ataOf(o.buyer)]), MINT2];
  const index = (k: string) => keys.indexOf(k);
  const instructions = [
    ...(o.create ? [{ programId: PUMP_PROGRAM, accounts: [MINT2, "a1", CURVE2, "a3", "a4", "a5", "a6", DEV], data: createData }] : []),
    ...(o.buyer === undefined
      ? []
      : [
          ...(o.lamports === undefined ? [] : [{ programId: "11111111111111111111111111111111", parsed: { type: "transfer", info: { source: o.buyer, destination: CURVE2, lamports: o.lamports } } }]),
          { programId: TOKEN_PROGRAM, parsed: { type: "transfer", info: { source: CURVE_ATA, destination: ataOf(o.buyer), amount: o.raw ?? "1000", authority: CURVE2 } } },
        ]),
  ];
  const balance = (owner: string, account: string) => ({ accountIndex: index(account), mint: MINT2, owner, uiTokenAmount: { amount: "0", decimals: 6 } });
  return fullTransactionSchema.parse({
    slot: o.slot,
    blockTime: 1_760_000_000 + o.slot,
    transactionIndex: o.index,
    transaction: {
      signatures: [o.sig],
      message: { accountKeys: keys.map(k => ({ pubkey: k, signer: o.signers.includes(k) || (o.create === true && k === MINT2), writable: true })), instructions: o.buyer === undefined ? instructions : [{ programId: PUMP_PROGRAM, data: getBase58Decoder().decode(Uint8Array.from(Buffer.from("66063d1201daebea", "hex"))), accounts: ["global", "fee", MINT2, CURVE2, CURVE_ATA, ataOf(o.buyer), o.buyer] }] },
    },
    meta: { err: null, fee: 5000, innerInstructions: o.buyer === undefined ? [] : [{ index: 0, instructions }], postTokenBalances: [balance(CURVE2, CURVE_ATA), ...(o.buyer === undefined ? [] : [balance(o.buyer, ataOf(o.buyer))])] },
  });
}

describe("the launch window, hand-built", () => {
  const create = tx({ sig: "sig-create", slot: 100, index: 3, signers: [DEV], create: true });

  it("a buy the creator also signed is listed, and a buy whose fee the creator paid for another address", () => {
    const cosigned = tx({ sig: "sig-cosigned", slot: 100, index: 4, signers: [BUYER, DEV], buyer: BUYER, raw: "500", lamports: 1_000_000 });
    const paid = tx({ sig: "sig-paid", slot: 101, index: 1, signers: [DEV], buyer: OTHER, raw: "700" });
    const window = readLaunchWindow([paid, cosigned, create], hand);
    expect(window?.txs.map(t => t.signature)).toEqual(["sig-create", "sig-cosigned", "sig-paid"]);
    expect(window?.txs[1]).toMatchObject({ role: "buy", buyer: BUYER, token_raw: "500", sol_lamports: "1000000", fee_payer: BUYER, signers: [BUYER, DEV] });
    expect(window?.txs[2]).toMatchObject({ role: "buy", buyer: OTHER, fee_payer: DEV, sol_lamports: null });
    expect(window?.findings).toEqual({ cosigned_buys: ["sig-cosigned"], creator_paid_fee_for: ["sig-paid"], same_slot_buyers: [BUYER], next_slot_buyers: [OTHER] });
  });

  it("the creator's own later buy, signed alone, is neither a co-signed buy nor a fee paid for someone else", () => {
    const own = tx({ sig: "sig-own", slot: 102, index: 0, signers: [DEV], buyer: DEV, raw: "10" });
    const window = readLaunchWindow([create, own], hand);
    expect(window?.txs[1]).toMatchObject({ role: "buy", buyer: DEV });
    expect(window?.findings.cosigned_buys).toEqual([]);
    expect(window?.findings.creator_paid_fee_for).toEqual([]);
  });

  it("an empty page has no window: there is no create to anchor it", () => {
    expect(readLaunchWindow([], hand)).toBeNull();
  });

  it("a page with only the create: the window is complete and finds nothing", () => {
    const window = readLaunchWindow([create], hand);
    expect(window).toMatchObject({ create: { signature: "sig-create", slot: 100, index: 3, creator: DEV }, complete: true, read_at: READ_AT });
    expect(window?.txs).toEqual([expect.objectContaining({ role: "create", signers: [DEV] })]);
    expect(window?.findings).toEqual({ cosigned_buys: [], creator_paid_fee_for: [], same_slot_buyers: [], next_slot_buyers: [] });
  });
});
