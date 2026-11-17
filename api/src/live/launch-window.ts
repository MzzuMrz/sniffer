import type { FullTransaction } from "../providers/helius.js";
import { movesOf, pumpCreate } from "./transactions.js";

/*
 * The launch window (stage 3.2, v0): what happened on a pump.fun bonding curve from its create on, read
 * from the page of the curve's first transactions that readToken already fetches to find the create
 * (no extra request, no extra credits). Each transaction says its place in the chain (slot and index
 * inside the block), who signed it and who paid its fee, and whether it bought or sold the token for an
 * address. The findings are facts about transactions and addresses: a buy the creator also signed, a buy
 * whose fee the creator paid, buyers in the create's block or the next two. None of them says who owns a
 * wallet or why it bought (rules 1, 2 and 6); the engine words and levels them.
 */

export type LaunchWindowTx = {
  signature: string;
  slot: number;
  /** Position of the transaction inside its block (Helius `transactionIndex`); null when not given. */
  index: number | null;
  /** ISO 8601 UTC, seconds. */
  at: string;
  role: "create" | "buy" | "sell" | "other";
  /** Every signer, the fee payer first; never the mint account (it co-signs the create). */
  signers: string[];
  fee_payer: string;
  /** The address that received the token from the curve (a buy, or the creator's buy inside the create), or sent it to the curve (a sell). */
  buyer: string | null;
  /** The token amount moved for that address, raw. */
  token_raw: string | null;
  /** SOL moved between that address and the curve in the transaction, lamports; null when none was read as a transfer. */
  sol_lamports: string | null;
};

export type LaunchWindow = {
  create: { signature: string; slot: number; index: number | null; creator: string };
  /** The page read, in chain order, the create included. */
  txs: LaunchWindowTx[];
  /** False when the page was full: later transactions on the curve exist and were not read. */
  complete: boolean;
  read_at: string;
  findings: {
    /**
     * Signatures of buys the creator signed together with another signer (its own buy inside the create
     * is not one, and neither is a later buy it signed alone).
     */
    cosigned_buys: string[];
    /** Signatures of buys for another address whose fee the creator paid. */
    creator_paid_fee_for: string[];
    /** Addresses that bought in the create's block. */
    same_slot_buyers: string[];
    /** Addresses that bought in the two blocks after the create's. */
    next_slot_buyers: string[];
  };
};

export type LaunchWindowInput = {
  mint: string;
  creator: string;
  bondingCurve: string;
  createSignature: string;
  /** The page size asked for: a page that came back full may have more after it. */
  pageLimit: number;
  readAt: string;
};

const iso = (seconds: number): string => new Date(seconds * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");

/** Signers in account-key order (the fee payer is the first key), the mint left out. */
function signersOf(tx: FullTransaction, mint: string): string[] {
  return tx.transaction.message.accountKeys.filter(k => k.signer && k.pubkey !== mint).map(k => k.pubkey);
}

/**
 * What the transaction did with the curve's token: who received it from the curve (buy) or sent it to
 * the curve (sell), how much, and the SOL that moved between them. Read from the transaction's moves
 * (inner instructions included: buys often go through a router program).
 */
function tradeOf(tx: FullTransaction, input: LaunchWindowInput): { side: "buy" | "sell"; address: string; raw: bigint; lamports: bigint } | null {
  const moves = movesOf(tx);
  const out = moves.filter(m => m.asset === input.mint && m.from === input.bondingCurve && m.to !== input.bondingCurve);
  const back = moves.filter(m => m.asset === input.mint && m.to === input.bondingCurve && m.from !== input.bondingCurve);
  const side = out.length > 0 ? "buy" : back.length > 0 ? "sell" : null;
  if (side === null) return null;
  const legs = side === "buy" ? out : back;
  const address = side === "buy" ? legs[0]?.to : legs[0]?.from;
  if (address === undefined) return null;
  const raw = legs.filter(m => (side === "buy" ? m.to : m.from) === address).reduce((sum, m) => sum + BigInt(m.raw), 0n);
  const lamports = moves
    .filter(m => m.asset === "SOL" && ((m.from === address && m.to === input.bondingCurve) || (m.from === input.bondingCurve && m.to === address)))
    .reduce((sum, m) => sum + BigInt(m.raw), 0n);
  return { side, address, raw, lamports };
}

/**
 * The launch window from the curve's first transactions, or null when the create is not among them
 * (there is nothing to anchor the window to).
 */
export function readLaunchWindow(transactions: readonly FullTransaction[], input: LaunchWindowInput): LaunchWindow | null {
  const read = transactions
    .filter(tx => tx.meta !== null && tx.meta.err === null && tx.blockTime !== null && tx.transaction.signatures[0] !== undefined)
    .slice()
    .sort((a, b) => a.slot - b.slot || (a.transactionIndex ?? 0) - (b.transactionIndex ?? 0));
  const createTx = read.find(tx => tx.transaction.signatures[0] === input.createSignature) ?? read.find(tx => pumpCreate(tx, input.mint) !== null);
  if (createTx === undefined) return null;
  const createSignature = createTx.transaction.signatures[0] ?? input.createSignature;

  const txs: LaunchWindowTx[] = read.map(tx => {
    const signature = tx.transaction.signatures[0] ?? "";
    const trade = tradeOf(tx, input);
    const isCreate = signature === createSignature;
    return {
      signature,
      slot: tx.slot,
      index: tx.transactionIndex ?? null,
      at: iso(tx.blockTime ?? 0),
      role: isCreate ? "create" : trade === null ? "other" : trade.side,
      signers: signersOf(tx, input.mint),
      fee_payer: tx.transaction.message.accountKeys[0]?.pubkey ?? "",
      buyer: trade?.address ?? null,
      token_raw: trade === null ? null : String(trade.raw),
      sol_lamports: trade === null || trade.lamports === 0n ? null : String(trade.lamports),
    };
  });

  const create = { signature: createSignature, slot: createTx.slot, index: createTx.transactionIndex ?? null, creator: input.creator };
  const buys = txs.filter(t => t.role === "buy" && t.buyer !== null);
  const unique = (values: string[]) => [...new Set(values)];
  return {
    create,
    txs,
    complete: transactions.length < input.pageLimit,
    read_at: input.readAt,
    findings: {
      cosigned_buys: buys.filter(t => t.signers.includes(input.creator) && t.signers.some(s => s !== input.creator)).map(t => t.signature),
      creator_paid_fee_for: buys.filter(t => t.fee_payer === input.creator && t.buyer !== input.creator).map(t => t.signature),
      same_slot_buyers: unique(buys.filter(t => t.slot === create.slot).map(t => t.buyer ?? "")),
      next_slot_buyers: unique(buys.filter(t => t.slot === create.slot + 1 || t.slot === create.slot + 2).map(t => t.buyer ?? "")),
    },
  };
}
