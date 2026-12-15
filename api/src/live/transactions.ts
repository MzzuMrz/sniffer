import { z } from "zod";
import type { MoveFact, TradeFact, TransactionFact, TransactionKind } from "../domain/facts.js";
import { getAddressDecoder } from "@solana/kit";
import type { FullTransaction, ParsedInstruction } from "../providers/helius.js";
import { nativeAccounting } from "./native-accounting.js";
import { BRIDGE_PROGRAMS } from "./bridges.js";
import { AMM_PROGRAMS, DISCRIMINATORS, PUMP_PROGRAM, PUMP_AMM_PROGRAM, base58Bytes, discriminatorOf, isEvent } from "./pump.js";

/*
 * A parsed transaction (getTransactionsForAddress, jsonParsed) as the engine's TransactionFact: who
 * paid, when, and the moves it made. Moves come from the instructions the RPC parses: System
 * transfers of SOL and SPL Token / Token-2022 transfers, with token accounts resolved to their owners
 * through the transaction's token balances. SOL a wallet wraps into its own token account is not a
 * move to someone else. Balance deltas are observations, never invented transfers.
 */

/** Programs whose transactions are trades, not transfers between people. */
const SWAP_PROGRAMS = new Set([
  ...Object.keys(AMM_PROGRAMS),
  PUMP_PROGRAM,
  /* Jupiter aggregator v6 (seen live in Parsed Events as programName "jupiter"). */
  "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
]);

const systemTransfer = z.object({ source: z.string(), destination: z.string(), lamports: z.number().int().nonnegative().safe() }).loose();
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
  return positionedInstructions(tx).map(i => i.instruction);
}

export function positionedInstructions(tx: FullTransaction): { instruction: ParsedInstruction; position: string }[] {
  const outer = tx.transaction.message.instructions;
  const inner = new Map((tx.meta?.innerInstructions ?? []).map(group => [group.index, group.instructions]));
  return outer.flatMap((instruction, index) => [
    { instruction, position: String(index) },
    ...(inner.get(index) ?? []).map((instruction, child) => ({ instruction, position: `${index}.${child}` })),
  ]);
}

export type ParseOptions = {
  /** The case token: decides whether a transaction is a swap of it. */
  mint: string;
  /** The wallet whose history this transaction comes from: what a bridge moved is read for it. */
  subject?: string;
  /** Known market authorities; a label alone is never sufficient to infer a swap. */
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
export const isPumpMigration = (tx: FullTransaction, mint?: string): boolean =>
  tx.meta?.err === null && allInstructions(tx).some(i => {
    if (i.programId !== PUMP_PROGRAM || !isEvent(i.data, DISCRIMINATORS.completeMigrationEvent)) return false;
    const bytes = base58Bytes(i.data ?? "");
    // Anchor self-CPI prefix + discriminator + user; the migration event's mint follows at byte 48.
    return bytes.length >= 80 && (mint === undefined || getAddressDecoder().decode(bytes.subarray(48, 80)) === mint);
  });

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
export function movesOf(tx: FullTransaction, gaps: string[] = []): MoveFact[] {
  if (tx.meta?.err !== null) return [];
  const keys = tx.transaction.message.accountKeys.map(k => k.pubkey);
  const tokenAccounts = new Map<string, { owner?: string; mint: string }>();
  for (const balance of [...(tx.meta?.postTokenBalances ?? []), ...(tx.meta?.preTokenBalances ?? [])]) {
    const account = keys[balance.accountIndex];
    if (account !== undefined) tokenAccounts.set(account, { mint: balance.mint, ...(balance.owner === undefined ? {} : { owner: balance.owner }) });
  }
  const moves: MoveFact[] = [];
  for (const { instruction, position } of positionedInstructions(tx)) {
    const parsed = parsedSchema.safeParse(instruction.parsed);
    if (!parsed.success) continue;
    if (TOKEN_PROGRAMS.has(instruction.programId)) {
      const init = z.object({ type: z.enum(["initializeAccount", "initializeAccount2", "initializeAccount3"]), info: z.object({ account: z.string(), mint: z.string(), owner: z.string() }) }).safeParse(instruction.parsed);
      if (init.success) tokenAccounts.set(init.data.info.account, { owner: init.data.info.owner, mint: init.data.info.mint });
      const authority = z.object({ type: z.literal("setAuthority"), info: z.object({ account: z.string(), authorityType: z.literal("accountOwner"), newAuthority: z.string().nullable() }) }).safeParse(instruction.parsed);
      if (authority.success) {
        const account = tokenAccounts.get(authority.data.info.account);
        if (account !== undefined) tokenAccounts.set(authority.data.info.account, { mint: account.mint, ...(authority.data.info.newAuthority === null ? {} : { owner: authority.data.info.newAuthority }) });
      }
    }
    if (instruction.programId === SYSTEM && (parsed.data.type === "transfer" || parsed.data.type === "transferWithSeed")) {
      const info = systemTransfer.safeParse(parsed.data.info);
      /* SOL wrapped into the sender's own token account stays the sender's. */
      if (!info.success) gaps.push(`Instruction ${position}: SOL transfer amount is not a nonnegative safe integer or transfer fields are missing.`);
      const wrap = info.success && tokenAccounts.get(info.data.destination)?.owner === info.data.source && tokenAccounts.get(info.data.destination)?.mint === WSOL;
      if (info.success && !wrap && info.data.lamports > 0 && info.data.source !== info.data.destination) {
        moves.push({ from: info.data.source, to: info.data.destination, asset: "SOL", raw: String(info.data.lamports), instruction: position, operation: "transfer" });
      }
      continue;
    }
    if (TOKEN_PROGRAMS.has(instruction.programId) && (parsed.data.type === "transfer" || parsed.data.type === "transferChecked")) {
      const info = tokenTransfer.safeParse(parsed.data.info);
      if (!info.success) { gaps.push(`Instruction ${position}: token transfer fields could not be decoded.`); continue; }
      const source = tokenAccounts.get(info.data.source);
      const destination = tokenAccounts.get(info.data.destination);
      const mint = info.data.mint ?? source?.mint ?? destination?.mint;
      const raw = info.data.amount ?? info.data.tokenAmount?.amount;
      const from = source?.owner;
      const to = destination?.owner;
      if (mint === undefined || raw === undefined || !/^\d+$/.test(raw) || from === undefined || to === undefined || (source !== undefined && source.mint !== mint) || (destination !== undefined && destination.mint !== mint)) {
        gaps.push(`Instruction ${position}: token owner, mint or raw amount could not be established; authority is not proof of ownership.`); continue;
      }
      if (BigInt(raw) === 0n) continue;
      moves.push({ from, to, asset: mint, raw, instruction: position, operation: "transfer", source_account: info.data.source, destination_account: info.data.destination });
    }
  }
  return moves;
}

const WSOL = "So11111111111111111111111111111111111111112";

/** Nearest AMM invocation, using CPI stack heights when supplied by the RPC. */
function marketScopes(tx: FullTransaction): Map<string, string> {
  const scopes = new Map<string, string>();
  const stack: { height: number; position: string; market: boolean }[] = [];
  for (const { instruction, position } of positionedInstructions(tx)) {
    const outer = !position.includes(".");
    if (outer) stack.length = 0;
    const height = outer ? 1 : instruction.stackHeight;
    if (height === undefined || height === null) {
      const root = stack[0];
      if (root?.market === true) scopes.set(position, root.position);
      continue;
    }
    while ((stack.at(-1)?.height ?? -1) >= height) stack.pop();
    const event = instruction.programId === PUMP_PROGRAM && ["bddb7fd34ee661ee", DISCRIMINATORS.completeMigrationEvent].some(d => isEvent(instruction.data, d));
    const market = !event && (instruction.programId === PUMP_PROGRAM || AMM_PROGRAMS[instruction.programId] !== undefined);
    const parent = stack.findLast(s => s.market);
    if (market) scopes.set(position, position);
    else if (parent !== undefined) scopes.set(position, parent.position);
    if (!event) stack.push({ height, position, market });
  }
  return scopes;
}

/** Supported swap instructions: explicit side, market, trader and quote mint from the protocol IDL. */
function swapInstruction(i: ParsedInstruction | undefined): { buy: boolean; mint: string; quote: string; market: string; trader: string; legacyPump: boolean } | undefined {
  if (i?.accounts === undefined) return undefined;
  const d = discriminatorOf(i.data), a = i.accounts;
  let buy: boolean, mint: string | undefined, quote: string | undefined, market: string | undefined, trader: string | undefined;
  const legacyPump = i.programId === PUMP_PROGRAM && ["66063d1201daebea", "38fc74089edfcd5f", "33e685a4017f83ad"].includes(d);
  if (legacyPump) {
    buy = d !== "33e685a4017f83ad";
    [mint, market, trader, quote] = [a[2], a[3], a[6], "SOL"];
  } else if (i.programId === PUMP_PROGRAM && ["c2ab1c46684d5b2f", "b817ee6167c5d33d", "5df6823ce7e940b2", "e1f7501ed5b38488", "07051dc4f5176550", "1c92de7726c469d5"].includes(d)) {
    buy = !["5df6823ce7e940b2", "1c92de7726c469d5"].includes(d);
    const v3 = ["e1f7501ed5b38488", "07051dc4f5176550", "1c92de7726c469d5"].includes(d);
    [mint, quote, market, trader] = [a[1], a[2], a[v3 ? 5 : 10], a[v3 ? 8 : 13]];
  } else if (i.programId === PUMP_AMM_PROGRAM && ["66063d1201daebea", "c62e1552b4d9e870", "c2ab1c46684d5b2f", "b817ee6167c5d33d", "33e685a4017f83ad", "5df6823ce7e940b2"].includes(d)) {
    buy = !["33e685a4017f83ad", "5df6823ce7e940b2"].includes(d);
    [market, trader, mint, quote] = [a[0], a[1], a[3], a[4]];
  } else return undefined;
  if (mint === undefined || quote === undefined || market === undefined || trader === undefined) return undefined;
  return { buy, mint, quote: quote === WSOL ? "SOL" : quote, market, trader, legacyPump };
}

/** Neither an AMM invocation nor an opposite transfer alone proves a swap. */
export function tradesOf(tx: FullTransaction, moves: MoveFact[], options: Pick<ParseOptions, "mint" | "isKnownAccount">, gaps: string[] = []): TradeFact[] {
  if (tx.meta?.err !== null) return [];
  const positions = positionedInstructions(tx);
  const programs = new Set(positions.map(p => p.instruction.programId));
  if (![...programs].some(p => SWAP_PROGRAMS.has(p))) return [];
  const scopes = marketScopes(tx);
  const events = positions.flatMap(({ instruction, position }) => {
    if (instruction.programId !== PUMP_PROGRAM || !isEvent(instruction.data, "bddb7fd34ee661ee")) return [];
    const bytes = base58Bytes(instruction.data ?? "");
    if (bytes.length < 129) return [];
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes[64] !== 0 && bytes[64] !== 1) return [];
    return [{ position, mint: getAddressDecoder().decode(bytes.subarray(16, 48)), quote: view.getBigUint64(48, true), raw: view.getBigUint64(56, true), buy: bytes[64] === 1,
      trader: getAddressDecoder().decode(bytes.subarray(65, 97)), virtualSol: view.getBigUint64(105, true), virtualToken: view.getBigUint64(113, true) }];
  });
  const trades: TradeFact[] = [];
  for (const move of moves.filter(m => m.asset === options.mint)) {
    const scope = scopes.get(move.instruction ?? "");
    const invocation = positions.find(p => p.position === scope)?.instruction;
    const swap = swapInstruction(invocation);
    if (swap === undefined || swap.mint !== move.asset || move.from !== (swap.buy ? swap.market : swap.trader) || move.to !== (swap.buy ? swap.trader : swap.market)) {
      if (scope !== undefined || (move.instruction?.includes(".") && [...programs].some(p => SWAP_PROGRAMS.has(p)))) {
        move.market_operation_unverified = true;
        gaps.push(`Instruction ${move.instruction}: market operation, execution scope or participant roles could not be verified; the observed transfer is not classified as a buy, sale or wallet transfer.`);
      }
      continue;
    }
    const matching = events.map((e, index) => ({ e, index })).filter(({ e }) => (swap.legacyPump || swap.quote === "SOL") && scopes.get(e.position) === scope && e.mint === move.asset && e.raw === BigInt(move.raw) && e.buy === swap.buy && e.trader === swap.trader);
    const eventIndex = matching.length === 1 ? matching[0]?.index ?? -1 : -1;
    const event = eventIndex < 0 ? undefined : events.splice(eventIndex, 1)[0];
    const quote = moves.filter(m => (m.asset === swap.quote || (swap.quote === "SOL" && m.asset === WSOL)) &&
      m.from === (swap.buy ? swap.trader : swap.market) && m.to === (swap.buy ? swap.market : swap.trader) && scopes.get(m.instruction ?? "") === scope);
    move.operation = swap.buy ? "buy" : "sell";
    for (const leg of quote) leg.operation = "quote";
    const ambiguousQuote = moves.filter(m => m.asset === move.asset && m.from === move.from && m.to === move.to && scopes.get(m.instruction ?? "") === scope).length > 1;
    const quoteRaw = event?.quote ?? (ambiguousQuote ? 0n : quote.reduce((sum, m) => sum + BigInt(m.raw), 0n));
    if (quoteRaw === 0n) gaps.push(`Instruction ${move.instruction}: swap side and token amount are verified, but the quote amount is unavailable or ambiguous.`);
    trades.push({ instruction: move.instruction ?? String(trades.length), trader: swap.trader, market: swap.market, mint: move.asset, side: swap.buy ? "buy" : "sell", token_raw: move.raw,
      quote_asset: swap.quote, quote_raw: quoteRaw === 0n ? null : String(quoteRaw), basis: event === undefined ? "matched_transfers" : "pump_event",
      ...(event === undefined ? {} : { virtual_sol_reserves: String(event.virtualSol), virtual_token_reserves: String(event.virtualToken) }) });
  }
  return trades;
}

/** Pump sell_v3 sends native SOL directly from the curve to the user. Its self-CPI
 * TradeEvent independently specifies the gross amount and fees. Without a unique scoped
 * event, matching token transfer and a native quote, leave the balance difference open. */
function nativePumpSettlements(tx: FullTransaction, moves: MoveFact[]) {
  const positioned = positionedInstructions(tx);
  const scopes = marketScopes(tx);
  return positioned.flatMap(({ instruction, position }) => {
    if (instruction.programId !== PUMP_PROGRAM || discriminatorOf(instruction.data) !== "1c92de7726c469d5") return [];
    const a = instruction.accounts;
    const mint = a?.[1], quote = a?.[2], curve = a?.[5], trader = a?.[8];
    if (mint === undefined || quote !== WSOL || !curve || !trader || curve === trader) return [];
    const scoped = moves.filter(m => scopes.get(m.instruction ?? "") === position);
    // A settlement already represented by a parsed native/WSOL transfer stays in that ledger column.
    if (scoped.some(m => (m.asset === "SOL" || m.asset === WSOL) && m.from === curve && m.to === trader)) return [];
    const transfers = scoped.filter(m => m.asset === mint && m.from === trader && m.to === curve
      && m.source_account === a?.[9] && m.destination_account === a?.[6]);
    if (transfers.length !== 1) return [];
    const events = positioned.filter(p => p.instruction.programId === PUMP_PROGRAM && scopes.get(p.position) === position
      && isEvent(p.instruction.data, "bddb7fd34ee661ee"));
    const event = events.length === 1 ? events[0] : undefined;
    if (!event) return [];
    const bytes = base58Bytes(event.instruction.data ?? "");
    // Anchor wrapper + TradeEvent discriminator + the fixed Borsh fields through creator_fee.
    if (bytes.length < 233 || bytes[64] !== 0 || getAddressDecoder().decode(bytes.subarray(16, 48)) !== mint
      || getAddressDecoder().decode(bytes.subarray(65, 97)) !== trader) return [];
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (data.getBigUint64(56, true) !== BigInt(transfers[0]?.raw ?? "0")) return [];
    const raw = data.getBigUint64(48, true) - data.getBigUint64(177, true) - data.getBigUint64(225, true);
    return raw > 0n ? [{ instruction: event.instruction, from: curve, to: trader, raw }] : [];
  });
}

/**
 * Keep balance-only transactions and failed-transaction fees. Failed instructions have no moves.
 * Kind: the pump.fun create or migration by their instruction or event, or the case mint's
 * initialization (any token's creation); a swap when the case token
 * moves to or from a pool, a curve or another program-controlled account; a transfer otherwise.
 */
export function toTransactionFact(tx: FullTransaction, options: ParseOptions): TransactionFact | null {
  if (tx.meta === null || tx.blockTime === null || !Number.isSafeInteger(tx.meta.fee) || tx.meta.fee < 0) return null;
  const succeeded = tx.meta.err === null;
  const gaps: string[] = [];
  const instructions = succeeded ? allInstructions(tx) : [];
  const moves = movesOf(tx, gaps);
  const trades = succeeded ? tradesOf(tx, moves, options, gaps) : [];
  const signature = tx.transaction.signatures[0];
  const feePayer = tx.transaction.message.accountKeys[0]?.pubkey;
  if (signature === undefined || feePayer === undefined) return null;
  const programs = new Set(allInstructions(tx).map(i => i.programId));
  const bridge = [...programs].find(program => BRIDGE_PROGRAMS[program] !== undefined);
  if (succeeded && bridge !== undefined) gaps.push(`Bridge program ${bridge} was invoked; the bridge operation and destination were not decoded. Native balance changes do not establish a bridged amount.`);
  let kind: TransactionKind = "transfer";
  const kept = moves;
  if (succeeded && (pumpCreate(tx, options.mint) !== null || initializesMint(tx, options.mint))) kind = "create";
  else if (succeeded && isPumpMigration(tx, options.mint)) kind = "migrate";
  else if (trades.length > 0) kind = "swap";
  if (kind === "migrate") {
    const scopes = marketScopes(tx);
    for (const move of kept) {
      const i = positionedInstructions(tx).find(p => p.position === scopes.get(move.instruction ?? ""))?.instruction;
      if (i?.programId === PUMP_PROGRAM && [DISCRIMINATORS.migrate, DISCRIMINATORS.migrateV2].some(d => d === discriminatorOf(i.data))) move.operation = "migration";
    }
  }
  const initialSupply = instructions.reduce((sum, i) => {
    const p = parsedSchema.safeParse(i.parsed);
    if (!TOKEN_PROGRAMS.has(i.programId) || !p.success || !["mintTo", "mintToChecked"].includes(p.data.type)) return sum;
    const info = z.object({ mint: z.string(), amount: z.string().optional(), tokenAmount: z.object({ amount: z.string() }).optional() }).loose().safeParse(p.data.info);
    return info.success && info.data.mint === options.mint ? sum + BigInt(info.data.amount ?? info.data.tokenAmount?.amount ?? "0") : sum;
  }, 0n);
  const nativeBalances = tx.transaction.message.accountKeys.flatMap((k, i) => {
    const pre = tx.meta?.preBalances?.[i], post = tx.meta?.postBalances?.[i];
    if (pre === undefined || post === undefined || !Number.isSafeInteger(pre) || !Number.isSafeInteger(post) || pre < 0 || post < 0) {
      gaps.push(`Native balances for ${k.pubkey} are missing or not a nonnegative safe integer; exact reconciliation is unavailable.`);
      return [];
    }
    return [{ account: k.pubkey, pre: String(pre), post: String(post) }];
  });
  return {
    signature,
    at: new Date(tx.blockTime * 1000).toISOString().replace(".000Z", "Z"),
    slot: tx.slot,
    ...(tx.transactionIndex === undefined ? {} : { transaction_index: tx.transactionIndex }),
    kind,
    fee_payer: feePayer,
    fee_lamports: tx.meta.fee,
    moves: kept,
    execution_status: succeeded ? "succeeded" : "failed",
    parsing_gaps: [...new Set(gaps)],
    trades,
    programs: [...programs],
    protocol_actions: [...new Set(instructions.flatMap(i => {
      const d = discriminatorOf(i.data);
      return (i.programId === PUMP_PROGRAM && ["1416567bc61cdb84", "cf118af204221338"].includes(d)) ||
        (i.programId === PUMP_AMM_PROGRAM && d === "a039592ab58b2b42") ? ["creator_fee_collection"] : [];
    }))],
    token_balances: ownerTokenBalances(tx),
    account_token_balances: accountTokenBalances(tx),
    native_accounting: nativeAccounting(tx, instructions, succeeded ? nativePumpSettlements(tx, moves) : []),
    custody_contracts: instructions.flatMap(i => {
      const p = z.object({ type: z.literal("createAccount"), info: z.object({ owner: z.literal("strmRqUCoQUgGUan5YhzUZa6KqdzwX5L6FpUxfmKg5m"), newAccount: z.string() }) }).safeParse(i.parsed);
      return p.success ? [p.data.info.newAccount] : [];
    }),
    native_balances: nativeBalances,
    ...(initialSupply === 0n ? {} : { initial_supply_raw: String(initialSupply) }),
    source: options.source,
    read_at: options.readAt,
  };
}

function accountTokenBalances(tx: FullTransaction): NonNullable<TransactionFact["account_token_balances"]> {
  const rows = new Map<string, NonNullable<TransactionFact["account_token_balances"]>[number]>();
  for (const [side, balances] of [["pre", tx.meta?.preTokenBalances], ["post", tx.meta?.postTokenBalances]] as const) {
    for (const b of balances ?? []) {
      const account = tx.transaction.message.accountKeys[b.accountIndex]?.pubkey;
      if (account === undefined || b.owner === undefined) continue;
      const key = `${account}:${b.owner}:${b.mint}`;
      const row = rows.get(key) ?? { account, owner: b.owner, asset: b.mint, pre: null, post: null };
      row[side] = b.uiTokenAmount.amount;
      rows.set(key, row);
    }
  }
  return [...rows.values()];
}

function ownerTokenBalances(tx: FullTransaction): NonNullable<TransactionFact["token_balances"]> {
  const rows = new Map<string, { owner: string; asset: string; pre: bigint; post: bigint }>();
  for (const [side, balances] of [["pre", tx.meta?.preTokenBalances], ["post", tx.meta?.postTokenBalances]] as const) {
    for (const b of balances ?? []) {
      if (b.owner === undefined) continue;
      const key = `${b.owner}:${b.mint}`;
      const row = rows.get(key) ?? { owner: b.owner, asset: b.mint, pre: 0n, post: 0n };
      row[side] += BigInt(b.uiTokenAmount.amount);
      rows.set(key, row);
    }
  }
  return [...rows.values()].map(r => ({ ...r, pre: String(r.pre), post: String(r.post) }));
}
