import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { getAddressDecoder } from "@solana/kit";
import { z } from "zod";
import { fullTransactionSchema, type FullTransaction } from "../providers/helius.js";
import { base58Bytes, isEvent, PUMP_PROGRAM, WSOL_MINT } from "./pump.js";
import { allInstructions } from "./transactions.js";

/*
 * Trades of a pump.fun coin read from its transactions (ADR 0046): on the bonding curve by the
 * program's own TradeEvent, on the canonical PumpSwap pool by what the pool's balances changed.
 */

/** `[time (unix s), price (SOL per whole token; null when it cannot be told), volume (SOL)]`. */
export const tradeSchema = z.tuple([z.number().int(), z.number().positive().nullable(), z.number().nonnegative()]);
export type ChainTrade = z.infer<typeof tradeSchema>;

const TRADE_EVENT = "bddb7fd34ee661ee";
const LAMPORTS = 1e9;
/** Every pump.fun coin has six decimals. */
export const PUMP_UNIT = 1e6;
/** Smaller trades are rounding, not a price. */
const MIN_PRICED_SOL = 0.001;

/** The coin's trades on its bonding curve, one per TradeEvent. */
export function curveTrades(tx: FullTransaction, mint: string): ChainTrade[] {
  const at = tx.blockTime;
  if (at === null || tx.meta?.err !== null) return [];
  return allInstructions(tx).flatMap((i): ChainTrade[] => {
    if (i.programId !== PUMP_PROGRAM || !isEvent(i.data, TRADE_EVENT)) return [];
    const bytes = base58Bytes(i.data ?? "");
    if (bytes.length < 64 || getAddressDecoder().decode(bytes.subarray(16, 48)) !== mint) return [];
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const sol = Number(view.getBigUint64(48, true)) / LAMPORTS, tokens = Number(view.getBigUint64(56, true)) / PUMP_UNIT;
    return [[at, sol >= MIN_PRICED_SOL && tokens > 0 ? sol / tokens : null, sol]];
  });
}

/**
 * The transaction's net trade against a pool, from its two balances. One going up while the other goes
 * down is a trade; both moving the same way is liquidity. A transaction that buys and sells nets out: a
 * price far from the pool's own ratio is not kept, its volume is (a floor, never more than was traded).
 */
export function poolTrades(tx: FullTransaction, pool: string, mint: string): ChainTrade[] {
  const at = tx.blockTime;
  if (at === null || tx.meta?.err !== null) return [];
  const held = (side: "preTokenBalances" | "postTokenBalances", asset: string): { amount: number; seen: boolean } => {
    const rows = (tx.meta?.[side] ?? []).filter(b => b.owner === pool && b.mint === asset);
    return { amount: rows.reduce((sum, b) => sum + Number(b.uiTokenAmount.amount) / 10 ** b.uiTokenAmount.decimals, 0), seen: rows.length > 0 };
  };
  const [sol0, sol1, token0, token1] = [held("preTokenBalances", WSOL_MINT), held("postTokenBalances", WSOL_MINT), held("preTokenBalances", mint), held("postTokenBalances", mint)];
  if (!sol0.seen || !sol1.seen || !token0.seen || !token1.seen) return [];
  const sol = sol1.amount - sol0.amount, tokens = token1.amount - token0.amount;
  if (sol === 0 || tokens === 0 || sol > 0 === tokens > 0) return [];
  const volume = Math.abs(sol), price = volume / Math.abs(tokens), ratio = sol1.amount / token1.amount;
  /* The pool's boost adds to its quote reserves without being in its balance, so the ratio is only a guide. */
  const sane = volume >= MIN_PRICED_SOL && Number.isFinite(ratio) && price > ratio / 2 && price < ratio * 2;
  return [[at, sane ? price : null, volume]];
}

export const tradesPageSchema = z.strictObject({
  trades: z.array(tradeSchema),
  transactions: z.number().int().nonnegative(),
  /** Transactions that did not parse: the page is not whole. */
  unread: z.number().int().nonnegative(),
  paginationToken: z.string().nullable(),
});
export type TradesPage = z.infer<typeof tradesPageSchema>;
const pageSchema = z.object({ data: z.array(z.unknown()), paginationToken: z.string().nullable().optional() }).loose();

/** What is kept of a page of transactions: its trades, not its megabytes. */
export const keepTrades = (read: (tx: FullTransaction) => ChainTrade[]) => (result: unknown): TradesPage => {
  const page = pageSchema.parse(result);
  const trades: ChainTrade[] = [];
  let unread = 0;
  for (const raw of page.data) {
    const tx = fullTransactionSchema.safeParse(raw);
    if (tx.success && tx.data.meta !== null && tx.data.blockTime !== null) trades.push(...read(tx.data));
    else unread++;
  }
  return { trades, transactions: page.data.length, unread, paginationToken: page.paginationToken ?? null };
};

export const savedTradesSchema = z.strictObject({
  address: z.string(),
  mint: z.string(),
  /** Everything up to here was asked (unix s). */
  until: z.number().int(),
  /** Where the read stopped; null when it reached `until`. */
  next: z.string().nullable(),
  /** The start of the window `next` belongs to. */
  since: z.number().int(),
  trades: z.array(tradeSchema),
});
export type SavedTrades = z.infer<typeof savedTradesSchema>;

export interface TradeStore {
  load(address: string): Promise<SavedTrades | undefined>;
  save(saved: SavedTrades): Promise<void>;
}

export class MemoryTradeStore implements TradeStore {
  private readonly rows = new Map<string, SavedTrades>();
  load(address: string): Promise<SavedTrades | undefined> { return Promise.resolve(this.rows.get(address)); }
  save(saved: SavedTrades): Promise<void> { this.rows.set(saved.address, saved); return Promise.resolve(); }
}

/** Writes the whole file or nothing: a run that is cut never leaves half a file. */
export async function writeJson(file: string, value: unknown): Promise<void> {
  const partial = `${file}.${process.pid}.tmp`;
  await writeFile(partial, JSON.stringify(value));
  await rename(partial, file);
}
export async function readJson<T>(file: string, schema: z.ZodType<T>): Promise<T | undefined> {
  let text: string;
  try { text = await readFile(file, "utf8"); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
  return schema.parse(JSON.parse(text));
}

/** One JSON file per curve or pool. */
export class FileTradeStore implements TradeStore {
  constructor(private readonly dir: string) {}
  load(address: string): Promise<SavedTrades | undefined> { return readJson(join(this.dir, `${address}.json`), savedTradesSchema); }
  async save(saved: SavedTrades): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await writeJson(join(this.dir, `${saved.address}.json`), saved);
  }
}
