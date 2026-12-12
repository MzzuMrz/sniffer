import { capitalized, short } from "../../format/index.js";
import type { Context, Move } from "../context.js";

/**
 * Which wallets are part of the case, and how prose names them. Shared by the rules; not a rule.
 *
 * Case wallets: current holders that are not known accounts, the deployer, the deployer's direct
 * funders that are not services, and wallets that received the token from a case wallet and no
 * longer hold it (they explain where supply went). Links only join case wallets.
 */
export function caseWallets(ctx: Context): Set<string> {
  const wallets = new Set<string>([...ctx.holders(), ctx.deployer]);
  for (const move of directFundersOfDeployer(ctx)) wallets.add(move.from);
  for (const move of ctx.tokenTransfers(m => wallets.has(m.from) && !ctx.isExcludedFromConcentration(m.to))) wallets.add(move.to);
  return wallets;
}

/** A block timestamp alone cannot order two transactions in the same slot. */
export function beforeCreation(ctx: Context, move: Move): boolean {
  if (ctx.closedWorld) return move.tx.at <= ctx.createdAt;
  const create = ctx.txs.find(tx => tx.signature === ctx.facts.token.create_signature);
  if (create === undefined) return move.tx.at < ctx.createdAt;
  return move.tx.slot < create.slot || (move.tx.slot === create.slot && move.tx.transaction_index !== undefined && create.transaction_index !== undefined && move.tx.transaction_index < create.transaction_index);
}

/** SOL transfers into the deployer, up to the create, from wallets that are not services (dust left out). */
export function directFundersOfDeployer(ctx: Context): Move[] {
  return ctx.solTransfers(m => m.to === ctx.deployer && beforeCreation(ctx, m) && !ctx.isService(m.from) && !ctx.isDust(m.raw));
}

/**
 * The transfers of a pair that belong to this launch: the last one up to the create and every one
 * after it. Earlier ones belong to earlier launches (the deployer rules cover those).
 */
export function launchWindow(ctx: Context, moves: readonly Move[]): Move[] {
  const before = moves.filter(m => beforeCreation(ctx, m));
  const last = before.at(-1);
  return last === undefined ? [...moves] : moves.filter(m => m.tx.at >= last.tx.at);
}

/** Funders of two or more case wallets: the hubs of groups. */
export function hubs(ctx: Context, wallets: Set<string>): Set<string> {
  const funded = new Map<string, Set<string>>();
  for (const move of ctx.solTransfers(m => wallets.has(m.from) && wallets.has(m.to) && !ctx.isService(m.from))) {
    const set = funded.get(move.from) ?? new Set<string>();
    set.add(move.to);
    funded.set(move.from, set);
  }
  return new Set([...funded.entries()].filter(([, to]) => to.size >= 2).map(([from]) => from));
}

/** How prose names a wallet: its role when it has one in the case, its short address otherwise. */
export function nameOf(ctx: Context, address: string, options: { capital?: boolean } = {}): string {
  let name: string;
  if (address === ctx.deployer) name = "the deployer";
  else if (directFundersOfDeployer(ctx).some(m => m.from === address)) name = new Set(directFundersOfDeployer(ctx).map(m => m.from)).size === 1 ? "the funder" : `${short(address)} (prelaunch funder)`;
  else name = short(address);
  return options.capital === true ? capitalized(name) : name;
}

/** Facts list for explain: short signatures. */
export const signaturesOf = (moves: readonly Move[]): string[] => [...new Set(moves.map(m => m.tx.signature))];
