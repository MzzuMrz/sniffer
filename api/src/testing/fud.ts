import { getAddressDecoder } from "@solana/kit";
import { z } from "zod";
import { caseFactsSchema, type CaseFacts } from "../domain/facts.js";
import { txKey } from "../domain/evidence-key.js";
import { fullTransactionSchema } from "../providers/helius.js";
import fixture from "../live/fixtures/fud-case.json" with { type: "json" };
import { toTransactionFact } from "../live/transactions.js";
import { readLaunchWindow } from "../live/launch-window.js";
import { decodeStreamflow, STREAMFLOW } from "../live/custody.js";

export function fudFacts(): CaseFacts {
  const txs = fixture.transactions.map(t => fullTransactionSchema.parse(t));
  const transactions = txs.flatMap(t => {
    const tx = toTransactionFact(t, { mint: fixture.mint, isKnownAccount: a => a === fixture.pool || a === fixture.curve, source: "helius-history", readAt: fixture.readAt });
    return tx === null ? [] : [tx];
  });
  const signature = (alias: string) => fixture.aliases.find(a => a.alias === alias)?.signatures[0] ?? "";
  const create = transactions.find(t => t.signature === signature("E-01"));
  if (create === undefined) throw new Error("FUD create missing");
  const window = readLaunchWindow(txs, { mint: fixture.mint, creator: fixture.creator, bondingCurve: fixture.curve, createSignature: create.signature, pageLimit: 100, readAt: fixture.readAt });
  const rawPage = fixture.accounts.find(a => a.query.method === "getProgramAccountsV2");
  const page = z.object({ accounts: z.array(z.object({ account: z.object({ data: z.tuple([z.string(), z.string()]) }) })) }).parse(rawPage?.body);
  const held = new Map<string, bigint>();
  for (const item of page.accounts) {
    const data = Buffer.from(item.account.data[0], "base64");
    const owner = getAddressDecoder().decode(data.subarray(0, 32));
    const amount = data.readBigUInt64LE(32);
    if (amount > 0n) held.set(owner, (held.get(owner) ?? 0n) + amount);
  }
  const wallets: CaseFacts["wallets"] = [[fixture.curve, "launchpad"], [fixture.pool, "pool"], ["5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9", "high_activity"]].map(([address, category]) => ({ address: address ?? "", labels: [{ label: category ?? "", category: category ?? "", label_source: "helius-rpc", read_at: fixture.readAt }] }));
  const account = z.object({ lamports: z.number(), data: z.tuple([z.string(), z.string()]), owner: z.string(), executable: z.boolean() });
  const accounts = fixture.custody_accounts.flatMap(r => {
    const body = z.object({ value: z.array(account) }).parse(r.body);
    const query = z.object({ params: z.tuple([z.array(z.string()), z.unknown()]) }).parse(r.query);
    return body.value.map((value, i) => ({ address: query.params[0][i] ?? "", value, readAt: r.readAt }));
  });
  for (const row of accounts.filter(a => a.value.owner === STREAMFLOW)) {
    const b = Buffer.from(row.value.data[0], "base64");
    const escrow = getAddressDecoder().decode(b.subarray(209, 241));
    const vault = accounts.find(a => a.address === escrow);
    if (vault === undefined) throw new Error("FUD escrow missing");
    const custody = decodeStreamflow(row.address, row.value, vault.value, fixture.mint, vault.readAt);
    if (custody === null) throw new Error("FUD custody decode failed");
    wallets.push({ address: custody.token_authority, labels: [{ label: "Streamflow vesting", category: "vesting", label_source: "helius-rpc", read_at: custody.read_at }], custody });
  }
  const read = { source: "helius-rpc", read_at: fixture.readAt };
  return caseFactsSchema.parse({
    case_id: "p1cabrvkcdyh", cutoff: "2026-12-09T21:00:00Z", token: { mint: fixture.mint, name: "FUD", symbol: "FUD", decimals: 6, supply_raw: "989450931716591", token_program: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", launchpad: "pump.fun", created_at: create.at, create_signature: create.signature, creator: fixture.creator, bonding_curve: fixture.curve, migrated_at: create.at, migrate_signature: signature("E-02"), pool: fixture.pool, lp_burned: true, links: { x: "https://x.com/FUDmarkets" }, ...read },
    transactions, wallets, holdings: [...held].map(([owner, raw]) => ({ owner, raw: String(raw), ...read })),
    history_reads: [], inflow_summaries: [], account_reads: [], source_reads: [], market: [{ field: "holder_count", value: String(held.size), ...read }], scores: [], launches: [], social: null, snapshots: [], offchain_claims: [],
    aliases: fixture.aliases.filter(a => a.signatures.length > 0).map(a => ({ alias: a.alias, key: txKey(a.signatures) })),
    ...(window === null ? {} : { launch_window: { create_slot: window.create.slot, complete: window.complete, ...window.findings, same_slot_signatures: window.txs.filter(t => t.role === "buy" && t.slot === window.create.slot).map(t => t.signature), ...read } }),
  });
}
