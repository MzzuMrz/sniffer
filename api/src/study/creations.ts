import { z } from "zod";
import { fullTransactionSchema } from "../providers/helius.js";
import { pumpCreates } from "../live/transactions.js";

/**
 * pump.fun's mint authority: every pump.fun create names it, and nothing else in its history was seen
 * (spike, 2026-12-03). Reading its transactions gives every pump.fun launch with its creator (ADR 0038).
 */
export const PUMP_MINT_AUTHORITY = "TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM";

export const creationSchema = z.strictObject({
  mint: z.string(),
  user: z.string(),
  curve: z.string().nullable(),
  signature: z.string(),
  at: z.number().int(),
});
export type Creation = z.infer<typeof creationSchema>;

export const creationsPageSchema = z.strictObject({
  creations: z.array(creationSchema),
  transactions: z.number().int().nonnegative(),
  paginationToken: z.string().nullable(),
});
export type CreationsPage = z.infer<typeof creationsPageSchema>;

const pageSchema = z.object({ data: z.array(z.unknown()), paginationToken: z.string().nullable().optional() }).loose();

/**
 * What is kept of a page of the mint authority's transactions: its creations, how many transactions it
 * held and the token for the next page. A transaction that does not parse is counted, never guessed.
 */
export function keepCreations(result: unknown): CreationsPage {
  const page = pageSchema.parse(result);
  const creations: Creation[] = [];
  for (const raw of page.data) {
    const tx = fullTransactionSchema.safeParse(raw);
    if (!tx.success || tx.data.blockTime === null || tx.data.blockTime === undefined) continue;
    const signature = tx.data.transaction.signatures[0];
    if (signature === undefined) continue;
    for (const c of pumpCreates(tx.data)) creations.push({ mint: c.mint, user: c.user, curve: c.curve ?? null, signature, at: tx.data.blockTime });
  }
  return { creations, transactions: page.data.length, paginationToken: page.paginationToken ?? null };
}
