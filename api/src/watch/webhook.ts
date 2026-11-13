import { createHash } from "node:crypto";
import { z } from "zod";
import { short, sol } from "../format/index.js";
import { AMM_PROGRAMS, base58Bytes, DISCRIMINATORS, discriminatorOf, PUMP_AMM_PROGRAM, PUMP_PROGRAM, TOKEN_2022_PROGRAM, TOKEN_PROGRAM } from "../live/pump.js";
import { template } from "../text/templates.js";
import type { WatchRule } from "./catalog.js";

/*
 * A Helius enhanced webhook (ADR 0021): one array of transactions, each with its signature, block
 * time, SOL and token transfers and raw instructions. Each watch whose target the transaction
 * touches has its webhook rules checked; what fires becomes an alert draft with its evidence (the
 * transaction) and its dedup key (rule, target, signature), so the same event never fires twice.
 */

const instructionSchema = z
  .object({ programId: z.string(), accounts: z.array(z.string()).default([]), data: z.string().default("") })
  .loose();
export const enhancedTxSchema = z
  .object({
    signature: z.string().min(1),
    timestamp: z.number(),
    slot: z.number().optional(),
    type: z.string().optional(),
    source: z.string().optional(),
    feePayer: z.string().optional(),
    transactionError: z.unknown().optional(),
    nativeTransfers: z.array(z.object({ fromUserAccount: z.string().nullable(), toUserAccount: z.string().nullable(), amount: z.number() }).loose()).default([]),
    tokenTransfers: z.array(z.object({ fromUserAccount: z.string().nullable().optional(), toUserAccount: z.string().nullable().optional(), mint: z.string() }).loose()).default([]),
    accountData: z.array(z.object({ account: z.string() }).loose()).default([]),
    instructions: z.array(instructionSchema.extend({ innerInstructions: z.array(instructionSchema).default([]) })).default([]),
  })
  .loose();
export type EnhancedTx = z.infer<typeof enhancedTxSchema>;
export const webhookBodySchema = z.array(enhancedTxSchema);

export type AlertEvidence = { kind: "tx"; signature: string } | { kind: "capture"; url: string; captured_at: string } | { kind: "read"; source: string; read_at: string };
export type AlertDraft = { ruleId: string; dedupKey: string; text: string; eventAt: Date; evidence: AlertEvidence[]; gap?: string };
export type WatchTarget = { address?: string; mint?: string; handle?: string };

const T = {
  sends: template(
    "watch.wallet.sends",
    (p: { wallet: string; amount: string; to: string }) => `${p.wallet} sent ${p.amount} to ${p.to}.`,
    [{ wallet: "D3a9…7e2c", amount: "6.00 SOL", to: "Rt5k…2mNa" }],
  ),
  creates: template(
    "watch.wallet.creates",
    (p: { wallet: string; mint: string }) => `${p.wallet} created a token on pump.fun: ${p.mint}. No conclusion is drawn from it.`,
    [{ wallet: "D3a9…7e2c", mint: "7LSs…pump" }],
  ),
  fundsFresh: template(
    "watch.wallet.funds_fresh",
    (p: { wallet: string; to: string; amount: string }) => `${p.wallet} funded ${p.to}, a wallet with no earlier activity, with ${p.amount}.`,
    [{ wallet: "D3a9…7e2c", to: "Rt5k…2mNa", amount: "4.50 SOL" }],
  ),
  freshUnknown: template(
    "watch.wallet.fresh_unknown",
    (p: { to: string }) => `Whether ${p.to} had activity before was not checked: its history could not be read.`,
    [{ to: "Rt5k…2mNa" }],
  ),
  authority: template(
    "watch.token.authority",
    (p: { mint: string; authority: string }) => `The ${p.authority} authority of ${p.mint} changed in this transaction.`,
    [{ mint: "7LSs…pump", authority: "mint" }],
  ),
  metadata: template("watch.token.metadata", (p: { mint: string }) => `The metadata of ${p.mint} was updated in this transaction.`, [{ mint: "7LSs…pump" }]),
  pool: template("watch.token.pool", (p: { mint: string; venue: string }) => `A new ${p.venue} pool with ${p.mint} was created in this transaction.`, [{ mint: "7LSs…pump", venue: "PumpSwap" }]),
};

/** Anchor instruction discriminators, as the first 8 bytes of sha256("global:<name>"). */
const anchor = (name: string): string => createHash("sha256").update(`global:${name}`).digest().subarray(0, 8).toString("hex");
const TOKEN_METADATA_UPDATE = createHash("sha256").update("spl_token_metadata_interface:updating_field").digest().subarray(0, 8).toString("hex");
const METAPLEX = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";
/** Pool creation by venue: PumpSwap, Raydium CPMM and Meteora DAMM v2 (Anchor), Raydium AMM v4 (instruction 1). */
const POOL_CREATES: Record<string, string> = {
  [PUMP_AMM_PROGRAM]: anchor("create_pool"),
  CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: anchor("initialize"),
  cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG: anchor("initialize_pool"),
};
const AUTHORITY_TYPES = ["mint", "freeze", "account owner", "close"];

/** Outer and inner instructions, in order. */
const all = (tx: EnhancedTx) => tx.instructions.flatMap(i => [i, ...i.innerInstructions]);
/** Every address the transaction names: what a watch's target is matched against. */
export function addressesOf(tx: EnhancedTx): string[] {
  const set = new Set<string>();
  if (tx.feePayer !== undefined) set.add(tx.feePayer);
  for (const t of tx.nativeTransfers) for (const a of [t.fromUserAccount, t.toUserAccount]) if (a !== null) set.add(a);
  for (const t of tx.tokenTransfers) for (const a of [t.fromUserAccount, t.toUserAccount, t.mint]) if (a !== null && a !== undefined) set.add(a);
  for (const a of tx.accountData) set.add(a.account);
  for (const i of all(tx)) for (const a of i.accounts) set.add(a);
  return [...set];
}

/** What the watch service needs from outside to check a rule (a wallet's history). */
export type WebhookChecks = {
  /** Whether this transaction is the first one of the wallet (null: could not be read). */
  isFirstActivity: (wallet: string, signature: string) => Promise<boolean | null>;
  minFundingLamports: number;
};

/** The alerts one transaction fires for one watch, rule by rule. */
export async function evaluate(tx: EnhancedTx, target: WatchTarget, rules: readonly WatchRule[], checks: WebhookChecks): Promise<AlertDraft[]> {
  if (tx.transactionError !== undefined && tx.transactionError !== null) return [];
  const drafts: AlertDraft[] = [];
  const eventAt = new Date(tx.timestamp * 1000);
  const evidence: AlertEvidence[] = [{ kind: "tx", signature: tx.signature }];
  const key = (rule: string, who: string, extra = "") => `${rule}|${who}|${tx.signature}${extra}`;
  for (const rule of rules) {
    const wallet = target.address;
    const mint = target.mint;
    if (rule.rule_id === "wallet.sends_sol_over" && wallet !== undefined) {
      const out = tx.nativeTransfers.filter(t => t.fromUserAccount === wallet && t.toUserAccount !== wallet && t.toUserAccount !== null);
      const total = out.reduce((sum, t) => sum + BigInt(Math.trunc(t.amount)), 0n);
      const min = BigInt(String(rule.params["min_lamports"] ?? "5000000000"));
      const largest = [...out].sort((a, b) => b.amount - a.amount)[0];
      if (total > min && largest !== undefined) {
        const to = out.length === 1 ? short(largest.toUserAccount ?? "") : `${out.length} wallets (the largest ${short(largest.toUserAccount ?? "")})`;
        drafts.push({ ruleId: rule.rule_id, dedupKey: key(rule.rule_id, wallet), text: T.sends({ wallet: short(wallet), amount: sol(total.toString()), to }), eventAt, evidence });
      }
    }
    if (rule.rule_id === "wallet.creates_token" && wallet !== undefined) {
      for (const i of all(tx).filter(i => i.programId === PUMP_PROGRAM)) {
        const d = discriminatorOf(i.data);
        const user = d === DISCRIMINATORS.create ? i.accounts[7] : d === DISCRIMINATORS.createV2 ? i.accounts[5] : undefined;
        const created = i.accounts[0];
        if (user === wallet && created !== undefined) {
          drafts.push({ ruleId: rule.rule_id, dedupKey: key(rule.rule_id, wallet, `|${created}`), text: T.creates({ wallet: short(wallet), mint: short(created) }), eventAt, evidence });
        }
      }
    }
    if (rule.rule_id === "wallet.funds_fresh_wallet" && wallet !== undefined) {
      for (const t of tx.nativeTransfers.filter(t => t.fromUserAccount === wallet && t.toUserAccount !== null && t.toUserAccount !== wallet && t.amount >= checks.minFundingLamports)) {
        const to = t.toUserAccount ?? "";
        const first = await checks.isFirstActivity(to, tx.signature);
        if (first === false) continue;
        const draft: AlertDraft = { ruleId: rule.rule_id, dedupKey: key(rule.rule_id, wallet, `|${to}`), text: T.fundsFresh({ wallet: short(wallet), to: short(to), amount: sol(String(t.amount)) }), eventAt, evidence };
        /* Not known whether it is fresh: no alert claims it is. */
        if (first === null) continue;
        drafts.push(draft);
      }
    }
    if (rule.rule_id === "token.authority_or_metadata_change" && mint !== undefined) {
      for (const i of all(tx)) {
        const bytes = i.data === "" ? new Uint8Array() : base58Bytes(i.data);
        if ((i.programId === TOKEN_PROGRAM || i.programId === TOKEN_2022_PROGRAM) && bytes[0] === 6 && i.accounts[0] === mint) {
          const authority = AUTHORITY_TYPES[bytes[1] ?? 0] ?? "an";
          drafts.push({ ruleId: rule.rule_id, dedupKey: key(rule.rule_id, mint, `|authority|${String(bytes[1])}`), text: T.authority({ mint: short(mint), authority }), eventAt, evidence });
        }
        const metaplexUpdate = i.programId === METAPLEX && (bytes[0] === 15 || bytes[0] === 50 || bytes[0] === 1) && i.accounts.includes(mint);
        const token2022Update = i.programId === TOKEN_2022_PROGRAM && discriminatorOf(i.data) === TOKEN_METADATA_UPDATE && i.accounts[0] === mint;
        if (metaplexUpdate || token2022Update) {
          drafts.push({ ruleId: rule.rule_id, dedupKey: key(rule.rule_id, mint, "|metadata"), text: T.metadata({ mint: short(mint) }), eventAt, evidence });
        }
      }
    }
    if (rule.rule_id === "token.new_pool" && mint !== undefined) {
      for (const i of all(tx)) {
        const anchorCreate = POOL_CREATES[i.programId];
        const created = (anchorCreate !== undefined && discriminatorOf(i.data) === anchorCreate) || (i.programId === "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8" && base58Bytes(i.data)[0] === 1);
        if (created && i.accounts.includes(mint)) {
          drafts.push({ ruleId: rule.rule_id, dedupKey: key(rule.rule_id, mint, `|${i.programId}`), text: T.pool({ mint: short(mint), venue: AMM_PROGRAMS[i.programId] ?? "AMM" }), eventAt, evidence });
        }
      }
    }
  }
  /* One event, one alert per rule and target: a transaction with two matching instructions is still one. */
  return drafts.filter((d, i, list) => list.findIndex(o => o.dedupKey === d.dedupKey) === i);
}
