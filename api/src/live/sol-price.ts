import { getAddressDecoder } from "@solana/kit";
import { z } from "zod";
import { fullTransactionSchema, type HeliusClient } from "../providers/helius.js";
import type { CallContext } from "../providers/meter.js";
import { base64Bytes, WSOL_MINT } from "./pump.js";

/** Raydium's SOL/USDC pool (AMM v4): SOL's price in dollars from the chain itself (ADR 0046). */
export const SOL_USDC_POOL = "58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2";
const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const DAY_S = 86_400;
const WINDOW_S = 900;

const pricesSchema = z.array(z.number().positive());
const pageSchema = z.object({ data: z.array(z.unknown()) }).loose();
const median = (values: readonly number[]): number | undefined => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** The price of each trade of the pool in a page, by what its two vaults changed. */
export const keepSolPrices = (solVault: string, usdcVault: string) => (result: unknown): number[] =>
  pageSchema.parse(result).data.flatMap(raw => {
    const tx = fullTransactionSchema.safeParse(raw);
    if (!tx.success || tx.data.meta === null) return [];
    const { meta, transaction } = tx.data;
    const change = (vault: string): number | undefined => {
      const index = transaction.message.accountKeys.findIndex(k => k.pubkey === vault);
      const amount = (rows: typeof meta.preTokenBalances) => rows?.find(b => b.accountIndex === index)?.uiTokenAmount;
      const before = amount(meta.preTokenBalances), after = amount(meta.postTokenBalances);
      return before === undefined || after === undefined ? undefined : (Number(after.amount) - Number(before.amount)) / 10 ** after.decimals;
    };
    const sol = change(solVault), usdc = change(usdcVault);
    if (sol === undefined || usdc === undefined || Math.abs(sol) < 0.01 || sol > 0 === usdc > 0 || usdc === 0) return [];
    return [Math.abs(usdc / sol)];
  });

/**
 * SOL in USD, one price per UTC day: the median trade around its noon (now, for today). A coin's figure
 * in dollars carries that day's move of SOL as its error; a token's own moves are far larger.
 */
export class SolPrices {
  private vaults: Promise<{ sol: string; usdc: string }> | undefined;
  private readonly days = new Map<number, Promise<number>>();

  /** `known`: closed days already read (unix day → price), so a dataset pays for each only once. */
  constructor(private readonly helius: HeliusClient, private readonly now: () => Date, private readonly known: Map<number, number> = new Map(), private readonly guard: () => void = () => {}) {}

  at(seconds: number, ctx: CallContext, signal?: AbortSignal): Promise<number> {
    const day = Math.floor(seconds / DAY_S);
    const saved = this.known.get(day);
    if (saved !== undefined) return Promise.resolve(saved);
    /* Today's price is asked again every window; a closed day's never changes. */
    const nowS = Math.floor(this.now().getTime() / 1000), today = Math.floor(nowS / DAY_S) === day;
    const key = today ? -Math.floor(nowS / WINDOW_S) : day;
    const running = this.days.get(key);
    if (running !== undefined) return running;
    const price = this.read(today ? nowS - WINDOW_S : day * DAY_S + DAY_S / 2, ctx, signal).then(value => {
      if (!today) this.known.set(day, value);
      return value;
    });
    this.days.set(key, price);
    price.catch(() => this.days.delete(key));
    return price;
  }

  private async read(since: number, ctx: CallContext, signal?: AbortSignal): Promise<number> {
    this.vaults ??= this.readVaults(ctx, signal);
    this.vaults.catch(() => { this.vaults = undefined; });
    const { sol, usdc } = await this.vaults;
    this.guard();
    const page = await this.helius.transactionsKept(SOL_USDC_POOL, { since, until: since + WINDOW_S, limit: 100 }, keepSolPrices(sol, usdc), pricesSchema, ctx, signal);
    const price = median(page.data);
    if (price === undefined) throw new Error(`No SOL/USDC trade was read around ${new Date(since * 1000).toISOString()}; the dollar price of that day is unknown`);
    return price;
  }

  /** The pool's vaults as its own account says them, after checking it is the SOL/USDC pool. */
  private async readVaults(ctx: CallContext, signal?: AbortSignal): Promise<{ sol: string; usdc: string }> {
    this.guard();
    const answer = await this.helius.multipleAccounts([SOL_USDC_POOL], "base64", ctx, signal);
    const parsed = z.tuple([z.string(), z.literal("base64")]).safeParse(answer.data.value[0]?.data);
    const bytes = parsed.success ? base64Bytes(parsed.data[0]) : new Uint8Array();
    const key = (offset: number) => getAddressDecoder().decode(bytes.subarray(offset, offset + 32));
    if (bytes.length !== 752 || key(400) !== WSOL_MINT || key(432) !== USDC) throw new Error("The SOL/USDC pool's account does not have the expected layout; no dollar price is derived from it");
    return { sol: key(336), usdc: key(368) };
  }
}
