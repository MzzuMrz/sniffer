import type { TransactionFact } from "../../domain/facts.js";
import type { Context } from "../context.js";

/**
 * Citing a transaction: one transaction is one piece of evidence, described by its kind (the
 * presenter renders it from the transaction). Several transactions of one pattern within the
 * grouping window are one piece of evidence, described by the pattern.
 */
export const citeTx = (ctx: Context, tx: TransactionFact): string => ctx.evidence.tx([tx], { kind: tx.kind });

export const citeGroup = (
  ctx: Context,
  txs: readonly TransactionFact[],
  subject: { kind: "buys" | "withdrawals"; wallets: string[] },
): string[] => txs.some(tx => tx.moves.some(m => m.instruction !== undefined))
  ? [...new Set(txs.map(tx => citeTx(ctx, tx)))]
  : [txs.length === 1 && txs[0] !== undefined ? citeTx(ctx, txs[0]) : ctx.evidence.tx(txs, subject)];

/** Splits time-ordered items into runs whose consecutive items are at most `minutes` apart. */
export function runs<T>(items: readonly T[], at: (item: T) => string, minutes: number): T[][] {
  const out: T[][] = [];
  for (const item of items) {
    const current = out.at(-1);
    const last = current?.at(-1);
    if (current !== undefined && last !== undefined && Date.parse(at(item)) - Date.parse(at(last)) <= minutes * 60_000) current.push(item);
    else out.push([item]);
  }
  return out;
}
