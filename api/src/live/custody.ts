import { address, getAddressDecoder, getAddressEncoder, getProgramDerivedAddress } from "@solana/kit";
import { z } from "zod";
import type { CustodyFact, SourceRead, TransactionFact, WalletFact } from "../domain/facts.js";
import type { RpcAccount } from "../providers/helius.js";
import { failedRead, SOURCE, type ReadContext } from "./read-context.js";

export const STREAMFLOW = "strmRqUCoQUgGUan5YhzUZa6KqdzwX5L6FpUxfmKg5m";
const bytes = (account: RpcAccount): Buffer | undefined => {
  const data = z.tuple([z.string(), z.literal("base64")]).safeParse(account.data);
  return data.success ? Buffer.from(data.data[0], "base64") : undefined;
};
const addressAt = (b: Buffer, offset: number): string => getAddressDecoder().decode(b.subarray(offset, offset + 32));
const time = (seconds: bigint) => new Date(Number(seconds) * 1000).toISOString().replace(".000Z", "Z");

/** Legacy linear stream layout: streamflow-finance/js-sdk@06daf1a, solana/layout.ts and contractUtils.ts. */
export function decodeStreamflow(contract: string, account: RpcAccount, vault: RpcAccount, mint: string, readAt: string): CustodyFact | null {
  const b = bytes(account), v = bytes(vault);
  if (!["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"].includes(vault.owner)) return null;
  if (account.owner !== STREAMFLOW || account.executable || vault.executable || b === undefined || b.length !== 1104 || v === undefined || v.length < 165) return null;
  if (b.readBigUInt64LE(0) !== 4n || b[8] !== 4) return null;
  if (addressAt(b, 177) !== mint || addressAt(v, 0) !== mint) return null;
  // The legacy escrow token account is its own authority (StreamClient withdraw/cancel accounts).
  if (addressAt(v, 32) !== addressAt(b, 209) || v[108] !== 1) return null;
  const u64 = (offset: number) => b.readBigUInt64LE(offset);
  const flag = (offset: number) => b[offset] === 1;
  if ([457, 458, 459, 460, 461, 462, 539, 540, 545, 671].some(o => (b[o] ?? 2) > 1)) return null;
  const deposited = u64(417), withdrawn = u64(17), period = u64(425), rate = u64(433), cliff = u64(441), cliffAmount = u64(449), end = u64(33), start = u64(409);
  if (end > 8640000000000n || cliff > end || start > end || withdrawn > deposited || cliffAmount > deposited) return null;
  const canceled = u64(25) !== 0n, paused = u64(672) !== 0n || u64(680) !== 0n, changed = u64(688) !== 0n;
  if (u64(313) > u64(305) || u64(397) > u64(389)) return null;
  const fees = u64(305) - u64(313) + u64(389) - u64(397);
  const reconciled = v.readBigUInt64LE(64) === deposited - withdrawn + fees;
  const unsupported = canceled || paused || changed || flag(671) || !reconciled || (period === 0n && cliffAmount < deposited);
  const now = BigInt(Math.floor(Date.parse(readAt) / 1000));
  const elapsed = now > cliff ? now - cliff : 0n;
  const scheduled = now < cliff ? 0n : now >= end ? deposited : cliffAmount + (period === 0n ? 0n : elapsed / period * rate);
  const unlocked = scheduled > deposited ? deposited : scheduled;
  const available = unlocked > withdrawn ? unlocked - withdrawn : 0n;
  const strictLock = !flag(457) && !flag(458) && !flag(459) && !flag(460) && !flag(462) && cliffAmount + 1n >= deposited && end - cliff <= 1n;
  return {
    category: strictLock ? "lock" : "vesting", token_account: addressAt(b, 209), token_authority: addressAt(v, 32), owner_program: vault.owner,
    controller_program: STREAMFLOW, contract, beneficiary: addressAt(b, 113), sender: addressAt(b, 49), start: time(start), cliff: time(cliff), end: time(end),
    escrow_balance_raw: String(v.readBigUInt64LE(64)), protocol_fees_remaining_raw: String(fees), pausable: flag(539), rate_change_allowed: flag(540),
    deposited_raw: String(deposited), withdrawn_raw: String(withdrawn),
    ...(unsupported ? {} : { withdrawable_raw: String(available), locked_raw: String(deposited - unlocked) }),
    cancelable_by_sender: flag(457), cancelable_by_recipient: flag(458), transferable_by_sender: flag(460), transferable_by_recipient: flag(461),
    detail: `Streamflow ${strictLock ? "lock" : "vesting"}; beneficiary ${addressAt(b, 113)}; cliff ${time(cliff)}; end ${time(end)}; sender cancellation ${flag(457) ? "enabled" : "disabled"}; recipient reassignment by sender ${flag(460) ? "enabled" : "disabled"}; schedule rate changes ${flag(540) ? "enabled" : "disabled"}; pausing ${flag(539) ? "enabled" : "disabled"}.${unsupported ? " Unsupported state or an unreconciled escrow balance: current withdrawable and scheduled unvested amounts are unverified." : " Amounts follow the recorded linear schedule at the account read time; cancellation permissions can release funds outside that schedule."}`,
    source: SOURCE.rpc, read_at: readAt,
  };
}

/** Bounded batch reads of contracts explicitly created by an observed Streamflow transaction. */
export async function readCustody(r: ReadContext, transactions: TransactionFact[], mint: string): Promise<{ wallets: WalletFact[]; sourceReads: SourceRead[] }> {
  const candidates = [...new Set(transactions.filter(t => t.moves.some(m => m.asset === mint)).flatMap(t => t.custody_contracts ?? []))].slice(0, 20);
  if (candidates.length === 0) return { wallets: [], sourceReads: [] };
  const wallets: WalletFact[] = [];
  const sourceReads: SourceRead[] = [];
  try {
    const contracts = await r.helius.multipleAccounts(candidates, "base64", r.ctx, r.signal);
    const escrows = contracts.data.value.map(a => {
      const b = a === null || a === undefined ? undefined : bytes(a);
      return a?.owner === STREAMFLOW && b !== undefined && b.length === 1104 ? addressAt(b, 209) : null;
    });
    const addresses = [...new Set(escrows.filter((a): a is string => a !== null))];
    if (addresses.length === 0) throw new Error("The observed Streamflow contracts are unavailable or their layout is unsupported");
    const vaults = await r.helius.multipleAccounts(addresses, "base64", r.ctx, r.signal);
    const readAt = vaults.raw.fetchedAt.toISOString().replace(".000Z", "Z");
    for (let i = 0; i < candidates.length; i++) {
      const contract = candidates[i], account = contracts.data.value[i], escrow = escrows[i];
      const vault = escrow === undefined || escrow === null ? undefined : vaults.data.value[addresses.indexOf(escrow)];
      const custody = contract === undefined || account === null || account === undefined || vault === null || vault === undefined ? null : decodeStreamflow(contract, account, vault, mint, readAt);
      if (custody === null) {
        sourceReads.push({ module: "holders", what: "custody contract", outcome: "not_found", detail: `Contract ${contract ?? "unknown"}: account, mint, vault or supported schedule could not be verified`, source: SOURCE.rpc, read_at: readAt });
        continue;
      }
      if (custody.token_account !== escrow) throw new Error("Streamflow escrow did not match the account read");
      const [expectedEscrow] = await getProgramDerivedAddress({ programAddress: address(STREAMFLOW), seeds: [new TextEncoder().encode("strm"), getAddressEncoder().encode(address(custody.contract ?? ""))] });
      if (custody.token_account !== expectedEscrow) {
        sourceReads.push({ module: "holders", what: "custody authority", outcome: "not_found", detail: `Contract ${contract}: escrow does not match the Streamflow derivation; custody is unverified`, source: SOURCE.rpc, read_at: readAt });
        continue;
      }
      custody.account_reads = [
        { account: custody.contract ?? "", slot: contracts.data.context.slot, read_at: contracts.raw.fetchedAt.toISOString().replace(".000Z", "Z") },
        { account: custody.token_account, slot: vaults.data.context.slot, read_at: readAt },
      ];
      custody.detail += ` Contract read at ${custody.account_reads[0]?.read_at}, slot ${contracts.data.context.slot}; vault read at ${readAt}, slot ${vaults.data.context.slot}. These are separate observations, not an atomic snapshot.`;
      wallets.push({ address: custody.token_authority, labels: [{ label: `Streamflow ${custody.category}`, category: custody.category, label_source: SOURCE.rpc, read_at: readAt }], custody });
      if (custody.locked_raw === undefined) sourceReads.push({ module: "holders", what: "current custody amounts", outcome: "not_found", detail: custody.detail, source: SOURCE.rpc, read_at: readAt });
      r.raws.set(`account:${contract}:${contracts.data.context.slot}`, contracts.raw);
    }
  } catch (error) {
    sourceReads.push(failedRead(r, "holders", "Streamflow custody conditions", error));
  }
  return { wallets, sourceReads };
}
