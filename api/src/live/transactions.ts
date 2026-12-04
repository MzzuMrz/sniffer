import { z } from "zod";
import type { MoveFact, TransactionFact, TransactionKind } from "../domain/facts.js";
import type { FullTransaction, ParsedInstruction } from "../providers/helius.js";
import { BRIDGE_PROGRAMS } from "./bridges.js";
import { AMM_PROGRAMS, DISCRIMINATORS, PUMP_PROGRAM, discriminatorOf, isEvent } from "./pump.js";

/*
 * A parsed transaction (getTransactionsForAddress, jsonParsed) as the engine's TransactionFact: who
 * paid, when, and the moves it made. Moves come from the instructions the RPC parses: System
 * transfers of SOL and SPL Token / Token-2022 transfers, with token accounts resolved to their owners
 * through the transaction's token balances. SOL a wallet wraps into its own token account is not a
 * move to someone else. Balance deltas are used only for bridges, which move SOL without a transfer
 * instruction: a mint has no sender.
 */

/** Programs whose transactions are trades, not transfers between people. */
const SWAP_PROGRAMS = new Set([
  ...Object.keys(AMM_PROGRAMS),
  PUMP_PROGRAM,
  /* Jupiter aggregator v6 (seen live in Parsed Events as programName "jupiter"). */
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
]);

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
  /** The wallet whose history this transaction comes from: what a bridge moved is read for it. */
  subject?: string;
  /** Pools, curves and program-controlled accounts: a token move with one of them is a swap. */
  isKnownAccount: (address: string) => boolean;
  source: string;
  readAt: string;
};

export type PumpCreate = { mint: string; user: string; curve: string | undefined; generation: "create" | "create_v2" };

/**
 * Every pump.fun create instruction in this transaction, outer or inner, with the mint it created, its
 * signer (`user`) and its bonding curve. The survival study reads them from the mint authority's
 * history (ADR 0038); a case reads the one of its own mint.
 */
export function pumpCreates(tx: FullTransaction): PumpCreate[] {
  const out: PumpCreate[] = [];
  for (const instruction of allInstructions(tx)) {
    if (instruction.programId !== PUMP_PROGRAM || instruction.accounts === undefined) continue;
    const discriminator = discriminatorOf(instruction.data);
    const [mint] = instruction.accounts;
    if (mint === undefined) continue;
    if (discriminator === DISCRIMINATORS.create) {
      const user = instruction.accounts[7];
      if (user !== undefined) out.push({ mint, user, curve: instruction.accounts[2], generation: "create" });
    }
    if (discriminator === DISCRIMINATORS.createV2) {
      const user = instruction.accounts[5];
      if (user !== undefined) out.push({ mint, user, curve: instruction.accounts[2], generation: "create_v2" });
    }
  }
  return out;
}

/** The pump.fun create instruction of `mint` in this transaction, with its signer (`user`). */
export function pumpCreate(tx: FullTransaction, mint: string): { user: string; generation: "create" | "create_v2" } | null {
  const found = pumpCreates(tx).find(c => c.mint === mint);
  return found === undefined ? null : { user: found.user, generation: found.generation };
}

/**
 * Whether this transaction initialized `mint` (InitializeMint or InitializeMint2 of SPL Token or
 * Token-2022): the creation of any token, whatever launched it.
 */
export function initializesMint(tx: FullTransaction, mint: string): boolean {
  return allInstructions(tx).some(instruction => {
    if (!TOKEN_PROGRAMS.has(instruction.programId)) return false;
    const parsed = parsedSchema.safeParse(instruction.parsed);
    if (!parsed.success || (parsed.data.type !== "initializeMint" && parsed.data.type !== "initializeMint2")) return false;
    const info = z.object({ mint: z.string() }).loose().safeParse(parsed.data.info);
    return info.success && info.data.mint === mint;
  });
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
      /* SOL wrapped into the sender's own token account stays the sender's. */
      const wrap = info.success && tokenAccounts.get(info.data.destination)?.owner === info.data.source;
      if (info.success && !wrap && info.data.lamports > 0 && info.data.source !== info.data.destination) {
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
 * Kind: the pump.fun create or migration by their instruction or event, or the case mint's
 * initialization (any token's creation); a swap when the case token
 * moves to or from a pool, a curve or another program-controlled account; a transfer otherwise.
 */
export function toTransactionFact(tx: FullTransaction, options: ParseOptions): TransactionFact | null {
  if (tx.meta === null || tx.meta.err !== null || tx.blockTime === null) return null;
  const moves = movesOf(tx);
  const bridgeOnly = options.subject !== undefined && allInstructions(tx).some(i => BRIDGE_PROGRAMS[i.programId] !== undefined);
  if (moves.length === 0 && !bridgeOnly) return null;
  const signature = tx.transaction.signatures[0];
  const feePayer = tx.transaction.message.accountKeys[0]?.pubkey;
  if (signature === undefined || feePayer === undefined) return null;
  const programs = new Set(allInstructions(tx).map(i => i.programId));
  const bridge = [...programs].find(program => BRIDGE_PROGRAMS[program] !== undefined);
  const bridged = bridge === undefined || options.subject === undefined ? null : bridgeMove(tx, options.subject, bridge);
  let kind: TransactionKind = "transfer";
  let kept: MoveFact[] = moves;
  if (pumpCreate(tx, options.mint) !== null || initializesMint(tx, options.mint)) kind = "create";
  else if (isPumpMigration(tx)) kind = "migrate";
  else if (bridged !== null) {
    /* SOL into a bridge, or out of one: what the wallet's balance says, with the bridge program as the other side. */
    kind = bridged.from === options.subject ? "bridge_deposit" : "transfer";
    kept = [bridged, ...moves.filter(m => m.asset === options.mint)];
  } else if (moves.some(m => m.asset === options.mint && (options.isKnownAccount(m.from) || options.isKnownAccount(m.to)))) kind = "swap";
  else if ([...programs].some(p => SWAP_PROGRAMS.has(p)) || new Set(moves.filter(m => m.asset !== "SOL").map(m => m.asset)).size >= 2) kind = "swap";
  return {
    signature,
    at: new Date(tx.blockTime * 1000).toISOString().replace(".000Z", "Z"),
    slot: tx.slot,
    kind,
    fee_payer: feePayer,
    fee_lamports: tx.meta.fee,
    moves: kept,
    source: options.source,
    read_at: options.readAt,
  };
}

/**
 * What a bridge moved for `subject`: its change in lamports (the fee added back when it paid it),
 * as a move to the bridge program (a deposit) or from it (a redemption). Null under 1 lamport.
 */
function bridgeMove(tx: FullTransaction, subject: string, bridge: string): MoveFact | null {
  const keys = tx.transaction.message.accountKeys.map(k => k.pubkey);
  const index = keys.indexOf(subject);
  const pre = tx.meta?.preBalances?.[index];
  const post = tx.meta?.postBalances?.[index];
  if (index < 0 || pre === undefined || post === undefined) return null;
  const change = BigInt(post) - BigInt(pre) + (index === 0 ? BigInt(tx.meta?.fee ?? 0) : 0n);
  if (change === 0n) return null;
  return change < 0n ? { from: subject, to: bridge, asset: "SOL", raw: (-change).toString() } : { from: bridge, to: subject, asset: "SOL", raw: change.toString() };
}
