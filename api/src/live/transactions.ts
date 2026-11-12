import { z } from "zod";
import type { MoveFact, TransactionFact, TransactionKind } from "../domain/facts.js";
import type { FullTransaction, ParsedInstruction } from "../providers/helius.js";
import { DISCRIMINATORS, PUMP_PROGRAM, discriminatorOf, isEvent } from "./pump.js";

/*
 * A parsed transaction (getTransactionsForAddress, jsonParsed) as the engine's TransactionFact: who
 * paid, when, and the moves it made. Moves come from the instructions the RPC parses: System
 * transfers of SOL and SPL Token / Token-2022 transfers, with token accounts resolved to their owners
 * through the transaction's token balances. Balance deltas are not used: a mint has no sender.
 */

const systemTransfer = z.object({ source: z.string(), destination: z.string(), lamports: z.number() }).loose();
const tokenTransfer = z
  .object({
    source: z.string(),
    destination: z.string(),
    amount: z.string().optional(),
    mint: z.string().optional(),
    authority: z.string().optional(),
    multisigAuthority: z.string().optional(),
    tokenAmount: z.object({ amount: z.string() }).loose().optional(),
  })
  .loose();
const parsedSchema = z.object({ type: z.string(), info: z.unknown() }).loose();

const SYSTEM = "11111111111111111111111111111111";
const TOKEN_PROGRAMS = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]);

/** Every instruction, outer then inner, in execution order. */
export function allInstructions(tx: FullTransaction): ParsedInstruction[] {
  const outer = tx.transaction.message.instructions;
  const inner = new Map((tx.meta?.innerInstructions ?? []).map(group => [group.index, group.instructions]));
  return outer.flatMap((instruction, index) => [instruction, ...(inner.get(index) ?? [])]);
}

export type ParseOptions = {
  /** The case token: decides whether a transaction is a swap of it. */
  mint: string;
  /** Pools, curves and program-controlled accounts: a token move with one of them is a swap. */
  isKnownAccount: (address: string) => boolean;
  source: string;
  readAt: string;
};

/** The pump.fun create instruction of `mint` in this transaction, with its signer (`user`). */
export function pumpCreate(tx: FullTransaction, mint: string): { user: string; generation: "create" | "create_v2" } | null {
  for (const instruction of allInstructions(tx)) {
    if (instruction.programId !== PUMP_PROGRAM || instruction.accounts === undefined) continue;
    const discriminator = discriminatorOf(instruction.data);
    if (discriminator === DISCRIMINATORS.create && instruction.accounts[0] === mint) {
      const user = instruction.accounts[7];
      if (user !== undefined) return { user, generation: "create" };
    }
    if (discriminator === DISCRIMINATORS.createV2 && instruction.accounts[0] === mint) {
      const user = instruction.accounts[5];
      if (user !== undefined) return { user, generation: "create_v2" };
    }
  }
  return null;
}

/** Whether this transaction completed the migration of a coin to PumpSwap (by its event). */
export const isPumpMigration = (tx: FullTransaction): boolean =>
  allInstructions(tx).some(i => i.programId === PUMP_PROGRAM && isEvent(i.data, DISCRIMINATORS.completeMigrationEvent));

/** The LP tokens of `lpMint` burned in this transaction, as a raw amount. */
export function lpBurned(tx: FullTransaction, lpMint: string): bigint {
  let burned = 0n;
  for (const instruction of allInstructions(tx)) {
    if (!TOKEN_PROGRAMS.has(instruction.programId)) continue;
    const parsed = parsedSchema.safeParse(instruction.parsed);
    if (!parsed.success || (parsed.data.type !== "burn" && parsed.data.type !== "burnChecked")) continue;
    const info = tokenTransfer.partial().safeParse(parsed.data.info);
    const mint = z.object({ mint: z.string() }).loose().safeParse(parsed.data.info);
    if (!mint.success || mint.data.mint !== lpMint || !info.success) continue;
    burned += BigInt(info.data.amount ?? info.data.tokenAmount?.amount ?? "0");
  }
  return burned;
}

/** The moves of a transaction, from its parsed transfer instructions. */
export function movesOf(tx: FullTransaction): MoveFact[] {
  const keys = tx.transaction.message.accountKeys.map(k => k.pubkey);
  const tokenAccounts = new Map<string, { owner?: string; mint: string }>();
  for (const balance of [...(tx.meta?.preTokenBalances ?? []), ...(tx.meta?.postTokenBalances ?? [])]) {
    const account = keys[balance.accountIndex];
    if (account !== undefined) tokenAccounts.set(account, { mint: balance.mint, ...(balance.owner === undefined ? {} : { owner: balance.owner }) });
  }
  const moves: MoveFact[] = [];
  for (const instruction of allInstructions(tx)) {
    const parsed = parsedSchema.safeParse(instruction.parsed);
    if (!parsed.success) continue;
    if (instruction.programId === SYSTEM && (parsed.data.type === "transfer" || parsed.data.type === "transferWithSeed")) {
      const info = systemTransfer.safeParse(parsed.data.info);
      if (info.success && info.data.lamports > 0 && info.data.source !== info.data.destination) {
        moves.push({ from: info.data.source, to: info.data.destination, asset: "SOL", raw: String(info.data.lamports) });
      }
      continue;
    }
    if (TOKEN_PROGRAMS.has(instruction.programId) && (parsed.data.type === "transfer" || parsed.data.type === "transferChecked")) {
      const info = tokenTransfer.safeParse(parsed.data.info);
      if (!info.success) continue;
      const source = tokenAccounts.get(info.data.source);
      const destination = tokenAccounts.get(info.data.destination);
      const mint = info.data.mint ?? source?.mint ?? destination?.mint;
      const raw = info.data.amount ?? info.data.tokenAmount?.amount;
      const from = source?.owner ?? info.data.authority ?? info.data.multisigAuthority;
      const to = destination?.owner;
      if (mint === undefined || raw === undefined || from === undefined || to === undefined || raw === "0" || from === to) continue;
      moves.push({ from, to, asset: mint, raw });
    }
  }
  return moves;
}

/**
 * The transaction as a fact, or null when it failed, has no time, or moved nothing the engine reads.
 * Kind: the pump.fun create or migration by their instruction or event; a swap when the case token
 * moves to or from a pool, a curve or another program-controlled account; a transfer otherwise.
 */
export function toTransactionFact(tx: FullTransaction, options: ParseOptions): TransactionFact | null {
  if (tx.meta === null || tx.meta.err !== null || tx.blockTime === null) return null;
  const moves = movesOf(tx);
  if (moves.length === 0) return null;
  const signature = tx.transaction.signatures[0];
  const feePayer = tx.transaction.message.accountKeys[0]?.pubkey;
  if (signature === undefined || feePayer === undefined) return null;
  let kind: TransactionKind = "transfer";
  if (pumpCreate(tx, options.mint) !== null) kind = "create";
  else if (isPumpMigration(tx)) kind = "migrate";
  else if (moves.some(m => m.asset === options.mint && (options.isKnownAccount(m.from) || options.isKnownAccount(m.to)))) kind = "swap";
  return {
    signature,
    at: new Date(tx.blockTime * 1000).toISOString().replace(".000Z", "Z"),
    slot: tx.slot,
    kind,
    fee_payer: feePayer,
    fee_lamports: tx.meta.fee,
    moves,
    source: options.source,
    read_at: options.readAt,
  };
}
