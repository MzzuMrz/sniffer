import type { MoveFact, TransactionFact, TransactionKind } from "../domain/facts.js";
import type { ParsedTransaction } from "../providers/helius.js";

/*
 * A Helius Parsed Events transaction as the engine's TransactionFact: SOL from its native transfers
 * and tokens from its token transfers, each between the wallets that own the accounts. Mints and
 * burns (one side null) are not moves. Amounts arrive as JSON numbers, exact up to 2^53: a pump.fun
 * supply is 10^15 raw.
 */

export const PARSED_SOURCE = "helius-parsed-events";

const raw = (value: number | string): string => BigInt(typeof value === "number" ? Math.trunc(value) : value).toString();

export function parsedToFact(tx: ParsedTransaction, kind: TransactionKind, readAt: string): TransactionFact | null {
  const p = tx.parsed;
  if (p === null || p === undefined || p.blockTime === null || tx.parserStatus !== "OK" || (p.transactionStatus !== undefined && p.transactionStatus !== "OK")) return null;
  const moves: MoveFact[] = [];
  for (const t of p.nativeTransfers ?? []) {
    if (t.fromUserAccount === null || t.toUserAccount === null || t.fromUserAccount === t.toUserAccount || t.amount <= 0) continue;
    moves.push({ from: t.fromUserAccount, to: t.toUserAccount, asset: "SOL", raw: raw(t.amount) });
  }
  for (const t of p.tokenTransfers ?? []) {
    const amount = raw(t.rawTokenAmount);
    if (t.fromUserAccount === null || t.toUserAccount === null || t.fromUserAccount === t.toUserAccount || amount === "0") continue;
    moves.push({ from: t.fromUserAccount, to: t.toUserAccount, asset: t.mint, raw: amount });
  }
  if (moves.length === 0) return null;
  return {
    signature: tx.signature,
    at: new Date(p.blockTime * 1000).toISOString().replace(".000Z", "Z"),
    slot: p.slot,
    kind,
    fee_payer: p.feePayer,
    fee_lamports: p.fee,
    moves,
    source: PARSED_SOURCE,
    read_at: readAt,
  };
}

/** The decoded account of an instruction by its name in the program's IDL. */
export const accountNamed = (instruction: NonNullable<NonNullable<ParsedTransaction["parsed"]>["instructions"]>[number], name: string) =>
  instruction.decoded?.accounts?.find(a => a.name === name);
