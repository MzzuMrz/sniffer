import type { Context } from "./context.js";

/** All amounts are raw integers; attribution is an interval, never an ownership assertion. */
export function creatorActivity(ctx: Context) {
  const bought = ctx.buys(m => m.to === ctx.deployer).reduce((s, m) => s + BigInt(m.raw), 0n);
  const sold = ctx.sells(m => m.from === ctx.deployer).reduce((s, m) => s + BigInt(m.raw), 0n);
  const transfers = ctx.tokenTransfers(m => m.from === ctx.deployer && m.tx.at >= ctx.createdAt);
  const recipients = [...new Set(transfers.map(m => m.to))].map(address => ({ address,
    raw: String(transfers.filter(m => m.to === address).reduce((s, m) => s + BigInt(m.raw), 0n)),
    signatures: [...new Set(transfers.filter(m => m.to === address).map(m => m.tx.signature))],
    custody: ctx.facts.wallets.find(w => w.address === address)?.custody ?? null,
  }));
  let returnedLower = 0n;
  const inventory = new Map<string, { lower: bigint; upper: bigint; depth: number; since: string }>();
  const gaps = new Set<string>();
  const receiverSales: { signature: string; address: string; lower_raw: string; upper_raw: string }[] = [];
  for (const tx of ctx.txs.filter(t => t.at >= ctx.createdAt)) {
    // Live pre/post token balances describe individual transaction accounts, not a wallet's inventory.
    const balances = new Map(tx.account_token_balances === undefined
      ? (tx.token_balances ?? []).filter(b => b.asset === ctx.mint).map(b => [b.owner, BigInt(b.pre)] as const)
      : tx.account_token_balances.filter(b => b.asset === ctx.mint && b.pre !== null).map(b => [b.account, BigInt(b.pre ?? "0")] as const));
    for (const m of tx.moves.filter(m => m.asset === ctx.mint)) {
      const raw = BigInt(m.raw);
      const fromKey = m.source_account ?? m.from, toKey = m.destination_account ?? m.to;
      const inv = m.from === ctx.deployer ? { lower: raw, upper: raw, depth: 0, since: tx.at } : inventory.get(fromKey);
      const pre = balances.get(fromKey);
      if (inv !== undefined && m.from !== ctx.deployer) {
        const coveredTo = ctx.readForward(m.from, inv.since);
        if (coveredTo === undefined || (coveredTo !== null && coveredTo < tx.at)) { inv.lower = 0n; gaps.add(m.from); }
        if (pre !== undefined) { inv.lower = min(inv.lower, pre); inv.upper = min(inv.upper, pre); }
      }
      const lower = inv === undefined ? 0n : pre === undefined ? 0n : max(0n, raw - max(0n, pre - inv.lower));
      const upper = inv === undefined ? 0n : min(raw, inv.upper);
      const sale = m.operation === "sell" || (m.operation === undefined && tx.kind === "swap" && ctx.isKnownAccount(m.to));
      if (inv !== undefined && m.from !== ctx.deployer) {
        inv.lower = max(0n, inv.lower - raw);
        inv.upper = pre === undefined ? inv.upper : min(inv.upper, max(0n, pre - raw));
        if (pre === undefined) gaps.add(m.from);
        if (sale && upper > 0n) receiverSales.push({ signature: tx.signature, address: m.from, lower_raw: String(lower), upper_raw: String(upper) });
      }
      if (inv !== undefined && m.from !== ctx.deployer && m.to === ctx.deployer) returnedLower += lower;
      if (!sale && inv !== undefined && upper > 0n && m.to !== ctx.deployer) {
        if (ctx.isKnownAccount(m.to) || inv.depth >= 3) gaps.add(m.to);
        else {
          const dest = inventory.get(toKey) ?? { lower: 0n, upper: 0n, depth: inv.depth + 1, since: tx.at };
          dest.lower += m.from === ctx.deployer ? raw : lower;
          dest.upper += upper;
          inventory.set(toKey, dest);
          if (ctx.readForward(m.to, tx.at) !== null) gaps.add(m.to);
        }
      }
      if (pre !== undefined) balances.set(fromKey, max(0n, pre - raw));
      const toPre = balances.get(toKey);
      if (toPre !== undefined) balances.set(toKey, toPre + raw);
    }
  }
  // Marginal sale bounds can overlap when inventory is mixed. Cap the joint upper bound by exports less only provable returns.
  const netOrigin = max(0n, transfers.reduce((s, m) => s + BigInt(m.raw), 0n) - returnedLower);
  let receiverUpper = min(netOrigin, receiverSales.reduce((s, x) => s + BigInt(x.upper_raw), 0n));
  const tokenTxs = ctx.txs.filter(tx => tx.moves.some(m => m.asset === ctx.mint));
  const uncertainOrder = !ctx.closedWorld && tokenTxs.some((tx, i) => tokenTxs.some((other, j) => i !== j && tx.slot === other.slot && (tx.transaction_index === undefined || other.transaction_index === undefined)));
  if (uncertainOrder) {
    // No same-slot ordering means the provenance path cannot be reconstructed. Keep a conservative joint bound.
    for (const r of recipients) gaps.add(r.address);
    receiverSales.length = 0;
    for (const sale of ctx.sells(m => m.from !== ctx.deployer && m.tx.at >= ctx.createdAt)) receiverSales.push({ signature: sale.tx.signature, address: sale.from, lower_raw: "0", upper_raw: sale.raw });
    receiverUpper = min(transfers.reduce((sum, m) => sum + BigInt(m.raw), 0n), receiverSales.reduce((sum, m) => sum + BigInt(m.upper_raw), 0n));
  }
  const coverageComplete = ctx.readForward(ctx.deployer, ctx.createdAt) === null && !ctx.txs.some(tx => (tx.parsing_gaps?.length ?? 0) > 0);
  return { bought_raw: String(bought), direct_sold_raw: String(sold), transferred_raw: String(transfers.reduce((s, m) => s + BigInt(m.raw), 0n)),
    direct_sales_complete: coverageComplete, recipients, receiver_sales: receiverSales,
    receiver_sold_lower_raw: String(receiverSales.reduce((s, x) => s + BigInt(x.lower_raw), 0n)),
    receiver_sold_upper_raw: String(receiverUpper),
    unresolved_recipients: [...gaps], attribution: "token_provenance_bounds_not_common_ownership" as const,
  };
}
const max = (a: bigint, b: bigint) => a > b ? a : b;
const min = (a: bigint, b: bigint) => a < b ? a : b;

export function creatorSolLedger(ctx: Context) {
  const lastFunding = ctx.solTransfers(m => m.to === ctx.deployer && m.tx.at < ctx.createdAt && !ctx.isDust(m.raw)).at(-1);
  const from = lastFunding?.tx.at ?? ctx.createdAt;
  const endMs = Math.min(Date.parse(ctx.facts.cutoff), Math.max(Date.parse(ctx.createdAt) + 86400000, ...ctx.moves(m => m.from === ctx.deployer && m.tx.at >= ctx.createdAt).map(m => Date.parse(m.tx.at))));
  const to = new Date(endMs).toISOString().replace(".000Z", "Z");
  let previous: { post: bigint; tx: (typeof ctx.txs)[number] } | undefined;
  const uncertain = new Set<string>();
  const rows = ctx.txs.filter(tx => tx.at >= from && tx.at <= to).flatMap(tx => {
    const balance = tx.native_balances?.find(b => b.account === ctx.deployer);
    if (balance === undefined) return [];
    const row = tx.native_accounting?.find(r => r.account === ctx.deployer);
    const ordered = previous === undefined || previous.tx.slot !== tx.slot || (previous.tx.transaction_index !== undefined && tx.transaction_index !== undefined && previous.tx.transaction_index < tx.transaction_index);
    if (!ordered) { uncertain.add(tx.signature); if (previous !== undefined) uncertain.add(previous.tx.signature); }
    const discontinuity = previous === undefined || !ordered ? 0n : BigInt(balance.pre) - previous.post;
    previous = { post: BigInt(balance.post), tx };
    return [{ signature: tx.signature, at: tx.at, protocol_actions: tx.protocol_actions ?? [], pre: balance.pre, post: balance.post, change: String(BigInt(balance.post) - BigInt(balance.pre)),
      unexplained: row?.unexplained ?? String(BigInt(balance.post) - BigInt(balance.pre)), discontinuity: String(discontinuity),
      transfer_in: row?.transfer_in ?? "0", transfer_out: row?.transfer_out ?? "0", rent_paid: row?.rent_paid ?? "0", close_received: row?.close_received ?? "0", fees: row?.fees ?? "0", wrapped: row?.wrapped ?? "0",
    }];
  });
  let coveredUntil = Date.parse(from);
  for (const read of (ctx.facts.history_reads ?? []).filter(r => r.wallet === ctx.deployer && r.includes_failed === true && (r.gaps?.length ?? 0) === 0)
    .sort((a, b) => (a.from === null ? -Infinity : Date.parse(a.from)) - (b.from === null ? -Infinity : Date.parse(b.from)))) {
    const start = read.from === null ? -Infinity : Date.parse(read.from);
    const end = Math.min(Date.parse(read.read_at), read.to === null ? Infinity : Date.parse(read.to));
    if (start <= coveredUntil && end > coveredUntil) coveredUntil = end;
  }
  const complete = (ctx.closedWorld || coveredUntil >= Date.parse(to)) && uncertain.size === 0 && !ctx.txs.some(tx => tx.at >= from && tx.at <= to && (tx.parsing_gaps?.length ?? 0) > 0);
  return { from, to, complete, opening_raw: uncertain.has(rows[0]?.signature ?? "") ? null : rows[0]?.pre ?? null, closing_raw: uncertain.has(rows.at(-1)?.signature ?? "") ? null : rows.at(-1)?.post ?? null, rows,
    unresolved: rows.filter(r => r.unexplained !== "0" || r.discontinuity !== "0" || uncertain.has(r.signature)).map(r => r.signature),
  };
}
