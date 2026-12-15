import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { W, SIG } from "../domain/fixtures/grain.js";
import { fullTransactionSchema, type FullTransaction } from "../providers/helius.js";
import { address, getAddressEncoder, getBase58Decoder } from "@solana/kit";
import type { MoveFact } from "../domain/facts.js";
import { PUMP_PROGRAM, PUMP_AMM_PROGRAM, DISCRIMINATORS } from "./pump.js";
import { isPumpMigration, tradesOf, toTransactionFact } from "./transactions.js";

const SYSTEM = "11111111111111111111111111111111";
const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const options = { mint: W.moss, source: "helius-rpc", readAt: "2026-12-12T00:00:00Z", isKnownAccount: () => false };
function transaction(): FullTransaction & { meta: NonNullable<FullTransaction["meta"]> } {
  return { slot: 410000000, blockTime: 1797033600,
    transaction: { signatures: [SIG.E01], message: { accountKeys: [W.subject, W.funder].map(pubkey => ({ pubkey, signer: true, writable: true })), instructions: [] } },
    meta: { err: null, fee: 5000, preBalances: [1000000000, 0], postBalances: [999995000, 0], preTokenBalances: [], postTokenBalances: [], innerInstructions: [] } };
}
describe("canonical transaction integrity", () => {
  it("retains fees even when no transfer instruction exists", () => {
    const fact = toTransactionFact(transaction(), options);
    expect(fact).toMatchObject({ moves: [], native_accounting: [{ account: W.subject, fees: "5000", unexplained: "0" }] });
  });
  it("keeps failed transaction fees without executing rolled-back transfers", () => {
    const tx = transaction();
    tx.meta.err = { InstructionError: [0, "Custom"] };
    tx.transaction.message.instructions.push({ programId: SYSTEM, parsed: { type: "transfer", info: { source: W.subject, destination: W.funder, lamports: 1000000 } } });
    expect(toTransactionFact(tx, options)).toMatchObject({ execution_status: "failed", moves: [], native_accounting: [{ fees: "5000", transfer_out: "0", unexplained: "0" }] });
  });
  it("replays the native Pump v3 settlement independently of the WSOL wrap and closure", () => {
    const tx = fullTransactionSchema.parse(JSON.parse(readFileSync(new URL("./fixtures/pump-native-sell-settlement.json", import.meta.url), "utf8")));
    const creator = tx.transaction.message.accountKeys[0]?.pubkey;
    const opts = { ...options, mint: "28XczUtv3RQzVoK55Vnhyceg9URVpTAeqz9RjUfmpump" };
    const accounting = (transaction: FullTransaction) => toTransactionFact(transaction, opts)?.native_accounting?.find(r => r.account === creator);
    expect(accounting(tx)).toMatchObject({
      protocol_credit: "2954925841", wrapped: "2956414281", close_received: "2956414281", fees: "75000", unexplained: "0",
    });
    // A missing event cannot be replaced by the balance residual.
    const group = tx.meta?.innerInstructions?.[0];
    expect(group).toBeDefined();
    if (!group) throw new Error("Missing captured inner instruction group");
    group.instructions = group.instructions.filter(i => i.programId !== PUMP_PROGRAM || !i.data || i.stackHeight !== 3);
    expect(accounting(tx)).not.toHaveProperty("protocol_credit");
    expect(accounting(tx)?.unexplained).toBe("2954925841");
  });
  it("never substitutes a token delegate for the account owner", () => {
    const tx = transaction();
    tx.meta.preTokenBalances = [{ accountIndex: 0, mint: W.moss, uiTokenAmount: { amount: "100", decimals: 6 } },
      { accountIndex: 1, mint: W.moss, owner: W.funder, uiTokenAmount: { amount: "0", decimals: 6 } }];
    tx.transaction.message.instructions.push({ programId: TOKEN, parsed: { type: "transfer", info: { source: W.subject, destination: W.funder, authority: W.subject, amount: "50" } } });
    const fact = toTransactionFact(tx, options);
    expect(fact?.moves).toEqual([]);
    expect(fact?.parsing_gaps?.join(" ")).toMatch(/owner/i);
  });
  it("does not invent a bridge transfer from a net balance change", () => {
    const tx = transaction();
    tx.transaction.message.instructions.push({ programId: "wormDTUJ6AWPNvk59vGQbDvGJmqbDTdgWgAqcLBCgUb", accounts: [W.subject], data: "3Bxs4Bc3VYuGVB19" });
    tx.meta.postBalances = [899995000, 100000000];
    const fact = toTransactionFact(tx, { ...options, subject: W.subject });
    expect(fact?.moves).toEqual([]);
    expect(fact?.native_balances?.[0]).toMatchObject({ pre: "1000000000", post: "899995000" });
    expect(fact?.parsing_gaps?.join(" ")).toMatch(/bridge/i);
  });
  it("does not publish rounded unsafe JSON integers as exact lamports", () => {
    const tx = transaction();
    tx.meta.preBalances = [Number.MAX_SAFE_INTEGER + 1, 0];
    tx.transaction.message.instructions.push({ programId: SYSTEM, parsed: { type: "transfer", info: { source: W.subject, destination: W.funder, lamports: Number.MAX_SAFE_INTEGER + 1 } } });
    const fact = toTransactionFact(tx, options);
    expect(fact?.moves).toEqual([]);
    expect(fact?.native_balances?.some(b => b.account === W.subject)).toBe(false);
    expect(fact?.parsing_gaps?.join(" ")).toMatch(/safe integer/i);
  });
});

const data = (hex: string) => getBase58Decoder().decode(Buffer.from(hex, "hex"));
const buy = (quote: string) => ({ programId: PUMP_AMM_PROGRAM, stackHeight: 2, data: data("66063d1201daebea"), accounts: [W.funder, W.subject, W.moss, W.moss, quote] });
const tokenMove = (instruction: string): MoveFact => ({ instruction, from: W.funder, to: W.subject, asset: W.moss, raw: "50", operation: "transfer" });
describe("market instruction boundaries", () => {
  it("does not classify a liquidity action with a refund as a swap", () => {
    const tx = transaction();
    tx.transaction.message.instructions = [{ ...buy("SOL"), data: data("ffffffffffffffff") }];
    tx.meta.innerInstructions = [{ index: 0, instructions: [{ programId: TOKEN }, { programId: SYSTEM }] }];
    const moves: MoveFact[] = [tokenMove("0.0"), { instruction: "0.1", from: W.subject, to: W.funder, asset: "SOL", raw: "100" }];
    const gaps: string[] = [];
    expect(tradesOf(tx, moves, options, gaps)).toEqual([]);
    expect(moves[0]?.market_operation_unverified).toBe(true);
    expect(gaps.join(" ")).toContain("not classified as a buy");
  });
  it("keeps a non-native quote mint and amount without calling it SOL", () => {
    const tx = transaction();
    tx.transaction.message.instructions = [buy(W.tallow)];
    tx.meta.innerInstructions = [{ index: 0, instructions: [{ programId: TOKEN }, { programId: TOKEN }] }];
    const moves: MoveFact[] = [tokenMove("0.0"), { instruction: "0.1", from: W.subject, to: W.funder, asset: W.tallow, raw: "123456" }];
    expect(tradesOf(tx, moves, options)).toEqual([expect.objectContaining({ side: "buy", quote_asset: W.tallow, quote_raw: "123456" })]);
  });
  it("does not borrow the quote leg from a sibling CPI under the same router", () => {
    const tx = transaction();
    tx.transaction.message.instructions = [{ programId: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4" }];
    tx.meta.innerInstructions = [{ index: 0, instructions: [buy("SOL"), { programId: TOKEN, stackHeight: 3 }, { programId: W.tallow, stackHeight: 2 }, { programId: SYSTEM, stackHeight: 3 }] }];
    const moves: MoveFact[] = [tokenMove("0.1"), { instruction: "0.3", from: W.subject, to: W.funder, asset: "SOL", raw: "999" }];
    expect(tradesOf(tx, moves, options)).toEqual([expect.objectContaining({ quote_raw: null })]);
  });
  it("withholds a trade under an arbitrary router when CPI stack heights are missing", () => {
    const tx = transaction();
    tx.transaction.message.instructions = [{ programId: W.tallow }];
    tx.meta.innerInstructions = [{ index: 0, instructions: [{ ...buy("SOL"), stackHeight: undefined }, { programId: TOKEN }] }];
    const moves = [tokenMove("0.1")];
    const gaps: string[] = [];
    expect(tradesOf(tx, moves, options, gaps)).toEqual([]);
    expect(moves[0]?.market_operation_unverified).toBe(true);
    expect(gaps.join(" ")).toContain("execution scope");
  });
  it("does not mistake another mint's migration for the case mint", () => {
    const tx = transaction();
    const bytes = Buffer.alloc(80);
    Buffer.from(DISCRIMINATORS.eventCpi + DISCRIMINATORS.completeMigrationEvent, "hex").copy(bytes);
    bytes.set(getAddressEncoder().encode(address(W.tallow)), 48);
    tx.transaction.message.instructions = [{ programId: PUMP_PROGRAM, data: getBase58Decoder().decode(bytes) }];
    expect(isPumpMigration(tx, W.moss)).toBe(false);
    expect(isPumpMigration(tx, W.tallow)).toBe(true);
  });
});
