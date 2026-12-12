import { z } from "zod";
import type { TransactionFact } from "../domain/facts.js";
import type { FullTransaction, ParsedInstruction } from "../providers/helius.js";

const SYSTEM = "11111111111111111111111111111111";
const TOKEN_PROGRAMS = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]);
const WSOL = "So11111111111111111111111111111111111111112";
const parsed = z.object({ type: z.string(), info: z.record(z.string(), z.unknown()) });

/** Reconcile parsed native movements against actual balances. Program-owned direct debits remain explicit residuals. */
export function nativeAccounting(tx: FullTransaction, instructions: ParsedInstruction[]): NonNullable<TransactionFact["native_accounting"]> {
  const keys = tx.transaction.message.accountKeys.map(k => k.pubkey);
  const safe = (n: number | undefined): n is number => n !== undefined && Number.isSafeInteger(n) && n >= 0;
  const balance = new Map(keys.flatMap((key, i) => { const n = tx.meta?.preBalances?.[i]; return safe(n) ? [[key, BigInt(n)] as const] : []; }));
  if (tx.meta?.err !== null) instructions = [];
  const nativeTokens = new Set([...(tx.meta?.preTokenBalances ?? []), ...(tx.meta?.postTokenBalances ?? [])].filter(b => b.mint === WSOL).map(b => keys[b.accountIndex] ?? ""));
  const owners = new Map([...(tx.meta?.preTokenBalances ?? []), ...(tx.meta?.postTokenBalances ?? [])].map(b => [keys[b.accountIndex] ?? "", b.owner]));
  for (const i of instructions) {
    if (!TOKEN_PROGRAMS.has(i.programId)) continue;
    const init = z.object({ type: z.enum(["initializeAccount", "initializeAccount2", "initializeAccount3"]), info: z.object({ account: z.string(), mint: z.string(), owner: z.string() }) }).safeParse(i.parsed);
    if (init.success && init.data.info.mint === WSOL) { nativeTokens.add(init.data.info.account); owners.set(init.data.info.account, init.data.info.owner); }
  }
  type Entry = { transfer_in: bigint; transfer_out: bigint; rent_paid: bigint; close_received: bigint; wrapped: bigint; fees: bigint };
  const rows = new Map<string, Entry>();
  const row = (address: string) => { const r = rows.get(address) ?? { transfer_in: 0n, transfer_out: 0n, rent_paid: 0n, close_received: 0n, wrapped: 0n, fees: 0n }; rows.set(address, r); return r; };
  const move = (from: string, to: string, raw: bigint) => { balance.set(from, (balance.get(from) ?? 0n) - raw); balance.set(to, (balance.get(to) ?? 0n) + raw); };
  for (const instruction of instructions) {
    const p = parsed.safeParse(instruction.parsed);
    if (!p.success) continue;
    const { type, info } = p.data;
    const from = String(info["source"] ?? ""), to = String(info["destination"] ?? info["newAccount"] ?? "");
    if (instruction.programId === SYSTEM && ["transfer", "transferWithSeed", "createAccount", "createAccountWithSeed"].includes(type) && typeof info["lamports"] === "number" && safe(info["lamports"])) {
      const raw = BigInt(info["lamports"]);
      move(from, to, raw);
      if (type.startsWith("createAccount")) row(from).rent_paid += raw;
      else if (nativeTokens.has(to) && owners.get(to) === from) row(from).wrapped += raw;
      else { row(from).transfer_out += raw; row(to).transfer_in += raw; }
    } else if (TOKEN_PROGRAMS.has(instruction.programId) && ["transfer", "transferChecked"].includes(type) && nativeTokens.has(from) && nativeTokens.has(to)) {
      const amount = z.object({ amount: z.string() }).safeParse(info["tokenAmount"]);
      const raw = typeof info["amount"] === "string" ? BigInt(info["amount"]) : amount.success ? BigInt(amount.data.amount) : 0n;
      move(from, to, raw);
    } else if (TOKEN_PROGRAMS.has(instruction.programId) && type === "closeAccount" && typeof info["account"] === "string") {
      const account = info["account"];
      const raw = balance.get(account);
      if (raw === undefined || raw < 0n) continue;
      move(account, to, raw);
      row(to).close_received += raw;
    }
  }
  const payer = keys[0];
  if (payer !== undefined) row(payer).fees = BigInt(tx.meta?.fee ?? 0);
  return keys.flatMap((account, i) => {
    const pre = tx.meta?.preBalances?.[i], post = tx.meta?.postBalances?.[i];
    if (!safe(pre) || !safe(post) || (pre === post && !rows.has(account))) return [];
    const r = row(account);
    const explained = r.transfer_in - r.transfer_out - r.rent_paid + r.close_received - r.wrapped - r.fees;
    return [{ account, transfer_in: String(r.transfer_in), transfer_out: String(r.transfer_out), rent_paid: String(r.rent_paid), close_received: String(r.close_received), wrapped: String(r.wrapped), fees: String(r.fees), unexplained: String(BigInt(post) - BigInt(pre) - explained) }];
  });
}
