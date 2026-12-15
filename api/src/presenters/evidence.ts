import type { Evidence } from "../domain/analysis.js";
import type { TransactionFact } from "../domain/facts.js";
import { clock, list, screenDateTime, share, short, sol, tokens, word } from "../format/index.js";
import { quote, verbatim } from "../text/policy.js";
import { template } from "../text/templates.js";
import type { Presenting } from "./context.js";

/**
 * EVIDENCE in contract shape: per alias, its kind, when, what it shows and the reference to the
 * transaction or the capture. Account reads are not shown until contract-changes.md C15.
 */
const T = {
  transfer: template(
    "present.evidence.transfer",
    (p: { from: string; to: string; amount: string }) => `${p.from} -> ${p.to} · ${p.amount}`,
    [{ from: "5Lf1…a9F3", to: "D3a9…7e2c", amount: "24.00 SOL" }, { from: "3a7F…91c2", to: "Hq7m…c2Pv", amount: "2.1% GRAIN" }],
  ),
  create: template(
    "present.evidence.create",
    (p: { launchpad?: string; symbol?: string; creator: string }) =>
      `${p.launchpad === undefined ? "mint creation" : `${p.launchpad} create`}${p.symbol === undefined ? "" : ` of ${p.symbol}`}, creator ${p.creator}`,
    [{ launchpad: "pump.fun", creator: "D3a9…7e2c" }, { launchpad: "pump.fun", symbol: "MOSS", creator: "D3a9…7e2c" }, { launchpad: "MetaDAO", creator: "LRrT…tARt" }, { creator: "LRrT…tARt" }],
  ),
  migrate: template(
    "present.evidence.migrate",
    (p: { venue: string; burned: boolean }) => `migration to ${p.venue}${p.burned ? ", LP burned" : ""}`,
    [{ venue: "PumpSwap", burned: true }],
  ),
  trade: template(
    "present.evidence.trade",
    (p: { wallet: string; side: "buys" | "sells"; what: string; sol: string; payer?: string }) =>
      `${p.wallet} ${p.side} ${p.what} for ${p.sol}${p.payer === undefined ? "" : `; fee paid by ${p.payer}`}`,
    [
      { wallet: "D3a9…7e2c", side: "sells", what: "2.0%", sol: "38.40 SOL" },
      { wallet: "8Pnb…DRmC", side: "sells", what: "4.8%", sol: "9.30 SOL", payer: "AEds…7x2Q" },
    ],
  ),
  generic: template("present.evidence.generic", (p: { kind: string }) => `${p.kind} transaction`, [{ kind: "swap" }]),
  tradeNoSol: template(
    "present.evidence.trade_no_sol",
    (p: { wallet: string; side: "buys" | "sells"; what: string }) =>
      `${p.wallet} ${p.side} ${p.what}; the economic quote could not be isolated and is not stated`,
    [{ wallet: "D3a9…7e2c", side: "sells", what: "2.0%" }],
  ),
  liquidity: template(
    "present.evidence.liquidity",
    (p: { wallet: string; adds: boolean; pair: string }) => `${p.wallet} ${p.adds ? "adds" : "removes"} ${p.pair} liquidity`,
    [{ wallet: "9cTe…4b7W", adds: true, pair: "GRAIN/SOL" }],
  ),
  bridge: template(
    "present.evidence.bridge",
    (p: { wallet: string; amount: string }) => `${p.wallet} -> bridge deposit · ${p.amount}`,
    [{ wallet: "9cTe…4b7W", amount: "91.00 SOL" }],
  ),
  buys: template(
    "present.evidence.buys",
    (p: { count: string; venue: "bonding-curve" | "pool"; share: string }) => `${p.count} ${p.venue} buys, ${p.share} of supply`,
    [{ count: "three", venue: "bonding-curve", share: "18.4%" }],
  ),
  withdrawals: template(
    "present.evidence.withdrawals",
    (p: { count: string; service: string; wallets: string; amount: string }) =>
      `${p.count} withdrawals from ${p.service} to ${p.wallets} · ${p.amount}`,
    [{ count: "two", service: verbatim("Exchange hot wallet 3"), wallets: "B7f3…5c8R and 22c8…7f15", amount: "30.00 SOL" }],
  ),
  post: template(
    "present.evidence.post",
    (p: { account: string; text: string }) => `post by account ${p.account}: ${quote(p.text)}`,
    [{ account: "1749203381", text: "fair launch. no team wallets." }],
  ),
  deletedPost: template(
    "present.evidence.deleted_post",
    (p: { day: string; text: string }) => `post captured by archive, deleted by ${p.day}: ${quote(p.text)}`,
    [{ day: "03-20", text: "dev wallet locked" }],
  ),
  unreachablePost: template(
    "present.evidence.unreachable_post",
    (p: { text: string }) => `post captured by archive, not reachable now: ${quote(p.text)}`,
    [{ text: "dev bought nothing. fair launch." }],
  ),
  capturedPost: template(
    "present.evidence.captured_post",
    (p: { who: string; day: string; text: string }) => `post by ${p.who} in an archive capture of ${p.day}: ${quote(p.text)}`,
    [{ who: "@graincoinsol", day: "2026-03-13", text: "fair launch. no team wallets." }],
  ),
  missingLaterPost: template(
    "present.evidence.missing_later_post",
    (p: { who: string; day: string; later: string; text: string }) =>
      `post by ${p.who} in an archive capture of ${p.day}; a capture of the same URL on ${p.later} no longer shows it: ${quote(p.text)}`,
    [{ who: "@graincoinsol", day: "2026-03-13", later: "2026-03-20", text: "dev wallet locked" }],
  ),
  profile: template(
    "present.evidence.profile",
    (p: { account: string; username: string }) => `profile of account ${p.account} as @${p.username}`,
    [{ account: "1749203381", username: "mossmarkets" }],
  ),
  oneTx: template("present.evidence.ref_tx", (p: { signature: string }) => p.signature, [{ signature: "2pXa…kW7c" }]),
  manyTx: template("present.evidence.ref_txs", (p: { n: number }) => `${p.n} transactions`, [{ n: 3 }]),
  capture: template(
    "present.evidence.ref_capture",
    (p: { index?: number; total: number }) => (p.index === undefined ? "archive capture" : `archive capture ${p.index} of ${p.total}`),
    [{ index: 1, total: 23 }, { total: 23 }],
  ),
  priorCase: template(
    "present.evidence.prior_case",
    (p: { role: string; symbol: string }) =>
      `in an earlier Sniffer case, ${p.symbol}: the transaction that shows this address as ${p.role === "creator" ? "its creator" : p.role === "creator_funder" ? "its creator's funder" : p.role === "group_funder" ? "the funder of a group of linked wallets" : "a member of a group of linked wallets"}`,
    [{ role: "creator", symbol: "$MOSS" }, { role: "creator_funder", symbol: "$MOSS" }, { role: "group_funder", symbol: "$TALLOW" }, { role: "group_member", symbol: "$TALLOW" }],
  ),
  span: template("present.evidence.span", (p: { from: string; to: string }) => `${p.from} to ${p.to}`, [{ from: "2026-03-12 17:07", to: "17:10" }]),
};

export type ContractEvidence = { kind: "tx" | "social"; at: string; text: string; ref: string; movements?: (TransactionFact["moves"][number] & { signature: string })[] };

export function presentEvidence(p: Presenting): Record<string, ContractEvidence> {
  const out: Record<string, ContractEvidence> = {};
  for (const e of p.analysis.evidence) {
    if (e.kind === "account") continue;
    out[e.alias] = e.kind === "tx" ? txEvidence(p, e) : socialEvidence(p, e);
  }
  return out;
}

function txEvidence(p: Presenting, e: Extract<Evidence, { kind: "tx" }>): ContractEvidence {
  /* A transaction of an earlier case (cross-case memory, ADR 0032): what that case saw, not a move of this token. */
  if (e.subject["kind"] === "prior_case") {
    const signature = e.signatures[0] ?? "";
    return {
      kind: "tx",
      at: screenDateTime(e.at),
      text: T.priorCase({ role: String(e.subject["role"] ?? ""), symbol: String(e.subject["symbol"] ?? "") }),
      ref: T.oneTx({ signature: short(signature) }),
    };
  }
  const txs = e.signatures.map(signature => {
    const tx = p.facts.transactions.find(t => t.signature === signature);
    if (tx === undefined) throw new Error(`evidence ${e.alias} cites ${signature}, which is not in the facts`);
    return tx;
  });
  const first = txs[0];
  if (first === undefined) throw new Error(`evidence ${e.alias} has no transaction`);
  const at = e.at_end === undefined ? screenDateTime(e.at) : T.span({ from: screenDateTime(e.at), to: clock(e.at_end) });
  const ref = txs.length === 1 ? T.oneTx({ signature: short(first.signature) }) : T.manyTx({ n: txs.length });
  const kind = e.subject["kind"];
  let text: string;
  if (kind === "buys") text = groupedBuys(p, txs);
  else if (kind === "withdrawals") text = groupedWithdrawals(p, txs);
  else {
    /* A transaction whose moves do not fit its kind's description is still cited, by its kind. */
    try {
      text = oneTx(p, first);
    } catch {
      text = `${T.generic({ kind: first.kind.replace("_", " ") })} The detailed interpretation could not be established; inspect the cited transaction and decoded movements. No amount is inferred from its kind.`;
    }
  }
  return { kind: "tx", at, text, ref, ...(p.facts.history_reads !== undefined || txs.some(tx => tx.moves.some(m => m.instruction !== undefined)) ? { movements: txs.flatMap(tx => tx.moves.map(m => ({ ...m, signature: tx.signature }))) } : {}) };
}

function groupedBuys(p: Presenting, txs: TransactionFact[]): string {
  const mint = p.facts.token.mint;
  const bought = txs.flatMap(tx => tx.moves.filter(m => m.asset === mint && (m.operation === "buy" || (m.operation === undefined && p.isKnown(m.from)))));
  const raw = bought.reduce((sum, m) => sum + BigInt(m.raw), 0n);
  const curve = p.facts.token.bonding_curve !== null && bought.every(m => m.from === p.facts.token.bonding_curve);
  return T.buys({ count: word(txs.length), venue: curve ? "bonding-curve" : "pool", share: share(raw, p.supply) });
}

function groupedWithdrawals(p: Presenting, txs: TransactionFact[]): string {
  const moves = txs.flatMap(tx => tx.moves.filter(m => m.asset === "SOL" && p.isService(m.from)));
  const service = moves[0]?.from ?? "";
  const raw = moves.reduce((sum, m) => sum + BigInt(m.raw), 0n);
  return T.withdrawals({
    count: word(txs.length),
    service: p.named(service),
    wallets: list([...new Set(moves.map(m => short(m.to)))]),
    amount: sol(raw),
  });
}

function oneTx(p: Presenting, tx: TransactionFact): string {
  if (tx.execution_status === "failed") return `Failed transaction; its instructions did not commit. Network fee paid by ${short(tx.fee_payer)}: ${sol(BigInt(tx.fee_lamports))}.`;
  if (tx.moves.length === 0 && tx.kind === "transfer") return `Transaction with no decoded transfer. Network fee paid by ${short(tx.fee_payer)}: ${sol(BigInt(tx.fee_lamports))}. ${tx.parsing_gaps?.join(" ") ?? "Balance observations are retained separately."}`;
  const mint = p.facts.token.mint;
  const symbolOf = (asset: string): string =>
    asset === mint ? p.symbol() : (p.facts.launches.find(l => l.mint === asset)?.symbol ?? short(asset));
  // Decimals belong to the asset. Unread foreign mints stay in base units.
  const preciseNative = (raw: string, symbol: string): string => {
    const n = BigInt(raw), fraction = String(n % 1_000_000_000n).padStart(9, "0").replace(/0+$/, "");
    return `${n / 1_000_000_000n}${fraction ? `.${fraction}` : ""} ${symbol}`;
  };
  const tokenAmount = (raw: string, asset: string): string => asset === "So11111111111111111111111111111111111111112"
    ? preciseNative(raw, "WSOL")
    : asset === mint ? `${tokens(raw, p.facts.token.decimals)} ${symbolOf(asset)}`
      : `${raw} base units of ${symbolOf(asset)} (decimals not read)`;
  const nativeAmount = (raw: string): string => BigInt(raw) > 0n && BigInt(raw) < 5_000_000n ? preciseNative(raw, "SOL") : sol(raw);
  const tokenMoves = tx.moves.filter(m => m.asset !== "SOL");
  const solMoves = tx.moves.filter(m => m.asset === "SOL");
  const payer = tx.fee_payer;

  if (tx.trades !== undefined && tx.trades.length > 0 && tx.kind === "swap") {
    const trades = tx.trades.map(t => {
      const launch = p.facts.launches.find(l => l.mint === t.mint && l.creator === t.trader);
      const what = t.mint === mint ? `${share(t.token_raw, p.supply)} of current supply` : launch === undefined ? `${t.token_raw} base units of ${symbolOf(t.mint)}` : `${share(t.token_raw, BigInt(launch.dev_bought_raw))} of the creator's observed initial ${symbolOf(t.mint)} purchase`;
      return t.quote_raw === null ? T.tradeNoSol({ wallet: short(t.trader), side: t.side === "buy" ? "buys" : "sells", what })
        : T.trade({ wallet: short(t.trader), side: t.side === "buy" ? "buys" : "sells", what, sol: t.quote_asset === "SOL" ? `${sol(t.quote_raw)}${t.basis === "pump_event" && t.side === "sell" ? " quoted by the trade event" : ""}` : tokenAmount(t.quote_raw, t.quote_asset), ...(t.trader === payer ? {} : { payer: short(payer) }) });
    });
    const credits = (tx.native_accounting ?? []).flatMap(r => r.protocol_credit === undefined ? [] :
      [`Verified native settlement to ${short(r.account)}: ${preciseNative(r.protocol_credit, "SOL")} after protocol and creator fees. Network fees are accounted separately.`]);
    return [...trades, ...credits].join("; ");
  }
  if (tx.kind === "transfer" && tx.moves.some(m => m.instruction !== undefined)) {
    return tx.moves.map(m => T.transfer({ from: `${short(m.from)}`, to: `${short(m.to)}`, amount: m.asset === "SOL" ? nativeAmount(m.raw) : tokenAmount(m.raw, m.asset) })).join("; ");
  }
  switch (tx.kind) {
    case "create": {
      const launch = p.facts.launches.find(l => l.create_signature === tx.signature);
      const created = tx.signature === p.facts.token.create_signature ? mint : launch?.mint ?? tokenMoves[0]?.asset ?? mint;
      /* An earlier launch of the deployer is a pump.fun create: those are the only launches read (ADR 0036). */
      const launchpad = created === mint ? p.facts.token.launchpad : "pump.fun";
      const creation = T.create({
        ...(launchpad === null ? {} : { launchpad }),
        ...(created === mint ? {} : { symbol: symbolOf(created) }),
        creator: short(created === mint ? p.facts.token.creator : launch?.creator ?? payer),
      });
      const purchases = tx.initial_supply_raw === undefined ? [] : (tx.trades ?? []).filter(t => t.mint === created && t.side === "buy").map(t => {
        const what = `${share(t.token_raw, BigInt(tx.initial_supply_raw ?? "0"))} of initial ${symbolOf(t.mint)} supply`;
        return t.quote_raw === null ? T.tradeNoSol({ wallet: short(t.trader), side: "buys", what }) : T.trade({ wallet: short(t.trader), side: "buys", what, sol: t.quote_asset === "SOL" ? sol(t.quote_raw) : tokenAmount(t.quote_raw, t.quote_asset) });
      });
      if (purchases.length === 0 && p.facts.history_reads !== undefined && launch !== undefined) {
        const received = tx.moves.filter(m => m.asset === created && m.to === launch.creator).reduce((sum, m) => sum + BigInt(m.raw), 0n);
        if (received > 0n) purchases.push(`${short(launch.creator)} receives ${String(received)} base units of ${symbolOf(created)} in this transaction`);
      }
      return [creation, ...purchases].join("; ");
    }
    case "migrate": {
      const venue = (p.labelOf(p.facts.token.pool ?? "") ?? "the pool").split(" ")[0] ?? "the pool";
      return T.migrate({ venue, burned: p.facts.token.lp_burned === true });
    }
    case "swap": {
      /* The trader is the wallet on the other side of the pool or curve; it may not pay the fee. */
      const sold = tokenMoves.find(m => !p.isKnown(m.from));
      const got = sold === undefined ? tokenMoves.find(m => !p.isKnown(m.to)) : undefined;
      const trader = sold?.from ?? got?.to ?? payer;
      const token = sold ?? got;
      const solMove = sold !== undefined ? solMoves.find(m => m.to === trader && m.from === sold.to) : solMoves.find(m => m.from === trader && m.to === got?.from);
      if (token === undefined) throw new Error(`swap ${tx.signature} moves no token`);
      const prior = p.facts.history_reads === undefined ? undefined : p.facts.launches.find(l => l.mint === token.asset && l.creator === trader);
      const what = token.asset === mint ? share(token.raw, p.supply) : prior === undefined ? symbolOf(token.asset) : `${share(token.raw, BigInt(prior.dev_bought_raw))} of the creator's observed initial ${symbolOf(token.asset)} purchase (${token.raw} base units)`;
      /* A sale on the pump.fun curve pays SOL without a transfer instruction: no SOL leg to quote. */
      if (solMove === undefined) {
        return T.tradeNoSol({
          wallet: short(trader),
          side: sold !== undefined ? "sells" : "buys",
          what,
        });
      }
      return T.trade({
        wallet: short(trader),
        side: sold !== undefined ? "sells" : "buys",
        what,
        sol: sol(solMove.raw),
        ...(trader === payer ? {} : { payer: short(payer) }),
      });
    }
    case "liquidity_add":
    case "liquidity_remove":
      return T.liquidity({ wallet: short(payer), adds: tx.kind === "liquidity_add", pair: `${p.symbol()}/SOL` });
    case "bridge_deposit": {
      const out = solMoves.find(m => m.from === payer);
      return T.bridge({ wallet: short(payer), amount: sol(out?.raw ?? "0") });
    }
    case "transfer": {
      const move = tokenMoves[0] ?? solMoves.sort((a, b) => Number(BigInt(b.raw) - BigInt(a.raw)))[0];
      if (move === undefined) throw new Error(`transfer ${tx.signature} moves nothing`);
      const amount =
        move.asset === "SOL"
          ? sol(move.raw)
          : move.asset === mint
            ? `${share(move.raw, p.supply)} ${p.symbol()}`
            : tokenAmount(move.raw, move.asset);
      return T.transfer({ from: p.named(move.from), to: p.named(move.to), amount });
    }
  }
}

function socialEvidence(p: Presenting, e: Extract<Evidence, { kind: "social" }>): ContractEvidence {
  const subject = e.subject;
  const account = String(subject["account_id"] ?? "");
  let text: string;
  if (subject["kind"] === "profile") text = T.profile({ account, username: String(subject["username"] ?? "") });
  else {
    const body = String(subject["text"] ?? "");
    const deletedAt = subject["deleted_at"];
    const who = account === "" || account === "null" ? `@${String(subject["username"] ?? "unknown")}` : `account ${account}`;
    const capturedAt = String(subject["captured_at"] ?? "").slice(0, 10);
    if (subject["state"] === "deleted" && typeof deletedAt === "string") text = T.deletedPost({ day: deletedAt.slice(5, 10), text: body });
    else if (subject["state"] === "captured") text = T.capturedPost({ who, day: capturedAt, text: body });
    else if (subject["state"] === "missing_later") text = T.missingLaterPost({ who, day: capturedAt, later: String(subject["missing_at"] ?? "").slice(0, 10), text: body });
    else if (subject["state"] === "online") text = T.post({ account, text: body });
    else text = T.unreachablePost({ text: body });
  }
  const captures = [...(p.facts.social?.captures ?? [])].sort((a, b) => a.captured_at.localeCompare(b.captured_at));
  const index = captures.findIndex(c => c.capture_url === e.capture_url);
  return {
    kind: "social",
    at: screenDateTime(e.at),
    text,
    ref: T.capture({ ...(index < 0 ? {} : { index: index + 1 }), total: captures.length }),
  };
}
