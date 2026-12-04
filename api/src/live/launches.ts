import type { LaunchFact, SourceRead, TokenFact, TransactionFact, WalletFact } from "../domain/facts.js";
import type { ParsedTransaction } from "../providers/helius.js";
import { readMarketHistories, targetsOfLaunches, type HistoryOptions, type MarketHistory } from "./launch-market.js";
import { accountNamed, PARSED_SOURCE, parsedToFact } from "./parsed.js";
import { PUMP_PROGRAM } from "./pump.js";
import { failedRead, SOURCE, type ReadContext } from "./read-context.js";

/**
 * The deployer's earlier launches (04 Deployer research), from Helius Parsed Events:
 * 1. Every pump.fun `create` or `create_v2` instruction in the deployer's history before this
 *    token's create, whose `user` (the signer that pays and creates) is the deployer. A token counts
 *    as the deployer's only through a create it signed.
 * 2. What it did with each allocation: one scan of its history from the oldest of those creates on,
 *    for transactions that move any of those mints: what it sold (swaps), sent (transfers) and
 *    received after the create.
 * 3. What happened to each one's market (ADR 0037): with CoinGecko, its peak market cap and the day of
 *    it, its market cap now and its last active day, every value of a launch from that one source.
 *    Without CoinGecko, or for a launch it does not list, the market cap now from DexScreener (one call
 *    for up to 30 mints). The social accounts of each launch are not read in this phase: a gap.
 * Every limit of the read (scan size, number of launches) is a gap of the module, never silent.
 */

export type LaunchOptions = {
  /** Most recent earlier launches read (the scan of what was done with them takes up to 20 mints). */
  maxLaunches: number;
  /** Transactions one scan reads at most (1 credit per 1,000). */
  maxScanned: number;
  /** Pages of the activity scan (each up to 100 matching transactions). */
  activityPages: number;
  /** How the market history of each launch is read (ADR 0037). */
  history: HistoryOptions;
};

export type LaunchesRead = { launches: LaunchFact[]; transactions: TransactionFact[]; wallets: WalletFact[]; sourceReads: SourceRead[] };

const iso = (seconds: number): string => new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
const readAtOf = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");
const day = (seconds: number | null | undefined): string => (seconds === null || seconds === undefined ? "the start" : iso(seconds).slice(0, 10));

/** Why a Parsed Events scan ended before the start of the history, as the gap says it. */
function stopped(on: string, scanned: number): string {
  const count = scanned.toLocaleString("en-US");
  if (on === "budget") return `the scan of its history reached its limit of ${count} transactions`;
  if (on === "limit") return `the scan returned the most transactions one answer holds, after ${count} scanned`;
  if (on === "deadline") return `Helius ended the scan at its time limit, after ${count} transactions`;
  return `the scan stopped (${on}) after ${count} transactions`;
}

type Create = { mint: string; symbol: string; curve: string | undefined; at: string; signature: string; bought: bigint; fact: TransactionFact | null };

/** The pump.fun create of this transaction, if the deployer signed it as its `user`. */
function createOf(tx: ParsedTransaction, creator: string, readAt: string): Create | null {
  const p = tx.parsed;
  if (p === null || p === undefined || p.blockTime === null || tx.parserStatus !== "OK") return null;
  const ix = (p.instructions ?? []).find(i => i.programId === PUMP_PROGRAM && (i.instructionName === "create" || i.instructionName === "create_v2"));
  if (ix === undefined) return null;
  const v2 = ix.instructionName === "create_v2";
  const user = accountNamed(ix, "user");
  const userKey = user?.pubkey ?? ix.rawAccounts?.[v2 ? 5 : 7];
  const mint = accountNamed(ix, "mint")?.pubkey ?? ix.rawAccounts?.[0];
  if (userKey !== creator || user?.isSigner === false || mint === undefined) return null;
  const args = ix.decoded?.args;
  const symbol = typeof args === "object" && args !== null && "symbol" in args && typeof args.symbol === "string" && args.symbol.trim() !== "" ? args.symbol.trim() : mint.slice(0, 4);
  const bought = (p.tokenTransfers ?? [])
    .filter(t => t.mint === mint && t.toUserAccount === creator)
    .reduce((sum, t) => sum + BigInt(typeof t.rawTokenAmount === "number" ? Math.trunc(t.rawTokenAmount) : t.rawTokenAmount), 0n);
  return { mint, symbol, curve: accountNamed(ix, "bonding_curve")?.pubkey, at: iso(p.blockTime), signature: tx.signature, bought, fact: parsedToFact(tx, "create", readAt) };
}

export async function readLaunches(r: ReadContext, token: TokenFact, options: LaunchOptions): Promise<LaunchesRead> {
  const creator = token.creator;
  const sourceReads: SourceRead[] = [];
  const transactions = new Map<string, TransactionFact>();
  const wallets = new Map<string, WalletFact>();

  /* 1. Creates the deployer signed before this one, newest first. */
  let scan;
  try {
    scan = await r.helius.scan(
      {
        address: creator,
        sortOrder: "desc",
        limit: 100,
        beforeSignature: token.create_signature,
        match: { programs: [{ programId: PUMP_PROGRAM, instructions: ["create", "create_v2"] }] },
        maxScanned: options.maxScanned,
      },
      r.ctx,
      r.signal,
    );
  } catch (error) {
    return { launches: [], transactions: [], wallets: [], sourceReads: [failedRead(r, "deployer", "the deployer's earlier launches", error)] };
  }
  const readAt = readAtOf(scan.raw.fetchedAt);
  const all = (scan.data.data ?? []).map(tx => createOf(tx, creator, readAt)).filter((c): c is Create => c !== null && c.mint !== token.mint);
  if (scan.data.scan.stoppedOn !== "windowEnd") {
    sourceReads.push({
      module: "deployer",
      what: `the deployer's launches before ${day(scan.data.scan.scannedThrough?.blockTime)}`,
      outcome: "truncated",
      detail: stopped(scan.data.scan.stoppedOn, scan.data.scan.scannedTransactions),
      source: PARSED_SOURCE,
      read_at: readAt,
    });
  }
  const creates = all.slice(0, options.maxLaunches);
  const oldestKept = creates.at(-1);
  if (all.length > creates.length && oldestKept !== undefined) {
    sourceReads.push({
      module: "deployer",
      what: `${all.length - creates.length} launches older than ${oldestKept.at.slice(0, 10)}`,
      outcome: "truncated",
      detail: `only the ${options.maxLaunches} most recent earlier launches are read`,
      source: PARSED_SOURCE,
      read_at: readAt,
    });
  }
  for (const c of creates) {
    if (c.fact !== null) {
      transactions.set(c.signature, c.fact);
      r.raws.set(`tx:${c.signature}`, scan.raw);
    }
    if (c.curve !== undefined) wallets.set(c.curve, { address: c.curve, labels: [{ label: `pump.fun bonding curve (${c.symbol})`, category: "launchpad", label_source: PARSED_SOURCE, read_at: readAt }] });
  }
  if (creates.length === 0) return { launches: [], transactions: [...transactions.values()], wallets: [...wallets.values()], sourceReads };

  /* 2. What the deployer did with each allocation: sold, sent, received, from the oldest create on. */
  const flows = new Map(creates.map(c => [c.mint, { sold: [] as { signature: string; at: string; raw: string }[], sent: 0n, received: 0n }]));
  const oldest = creates.at(-1);
  let token_: string | undefined;
  let complete = false;
  let pages = 0;
  let reachedAt: number | null | undefined;
  try {
    while (pages < options.activityPages && oldest !== undefined) {
      const page = await r.helius.scan(
        {
          address: creator,
          sortOrder: "asc",
          limit: 100,
          afterSignature: oldest.signature,
          tokenAccounts: "balanceChanged",
          match: { mints: creates.map(c => ({ mint: c.mint })) },
          maxScanned: options.maxScanned,
          ...(token_ === undefined ? {} : { paginationToken: token_ }),
        },
        r.ctx,
        r.signal,
      );
      pages += 1;
      const pageAt = readAtOf(page.raw.fetchedAt);
      reachedAt = page.data.scan.scannedThrough?.blockTime;
      for (const tx of page.data.data ?? []) {
        const p = tx.parsed;
        if (p === null || p === undefined || p.blockTime === null || tx.parserStatus !== "OK") continue;
        const swap = p.summary?.type === "swap";
        for (const c of creates) {
          const flow = flows.get(c.mint);
          if (flow === undefined || tx.signature === c.signature) continue;
          const amount = (from: boolean) =>
            (p.tokenTransfers ?? [])
              .filter(t => t.mint === c.mint && (from ? t.fromUserAccount === creator && t.toUserAccount !== creator : t.toUserAccount === creator && t.fromUserAccount !== creator))
              .reduce((sum, t) => sum + BigInt(typeof t.rawTokenAmount === "number" ? Math.trunc(t.rawTokenAmount) : t.rawTokenAmount), 0n);
          const out = amount(true);
          const into = amount(false);
          if (out === 0n && into === 0n) continue;
          if (out > 0n && swap) flow.sold.push({ signature: tx.signature, at: iso(p.blockTime), raw: out.toString() });
          else if (out > 0n) flow.sent += out;
          if (into > 0n) flow.received += into;
          /* Only this launch's token moves: the rest of the transaction is not about it. */
          const fact = parsedToFact(tx, swap ? "swap" : "transfer", pageAt);
          if (fact !== null && out > 0n) {
            const own = fact.moves.filter(m => m.asset === c.mint);
            if (own.length > 0) {
              transactions.set(tx.signature, { ...fact, moves: own });
              r.raws.set(`tx:${tx.signature}`, page.raw);
            }
          }
        }
      }
      token_ = page.data.paginationToken ?? undefined;
      if (page.data.scan.stoppedOn === "windowEnd" && token_ === undefined) {
        complete = true;
        break;
      }
      if (page.data.scan.stoppedOn === "windowEnd" && (page.data.data ?? []).length < 100) {
        complete = true;
        break;
      }
    }
    if (!complete) {
      sourceReads.push({
        module: "deployer",
        what: `what the deployer did with its earlier launches after ${day(reachedAt)}`,
        outcome: "truncated",
        detail: `the scan of its history stops after ${pages} page${pages === 1 ? "" : "s"} of up to ${options.maxScanned.toLocaleString("en-US")} transactions`,
        source: PARSED_SOURCE,
        read_at: readAt,
      });
    }
  } catch (error) {
    sourceReads.push(failedRead(r, "deployer", "what the deployer did with its earlier launches", error));
  }

  /* 3. Their markets: CoinGecko's history (ADR 0037), then DexScreener's market cap for any launch without one. */
  const targets =
    r.coingecko === undefined
      ? creates.map(c => ({ mint: c.mint, created_at: c.at, supply: null, pools: [] }))
      : await targetsOfLaunches(r, "deployer", creates.map(c => ({ mint: c.mint, created_at: c.at, curve: c.curve }))).then(read => {
          sourceReads.push(...read.sourceReads);
          return read.targets;
        });
  const history = await readMarketHistories(r, "deployer", targets, "the earlier launches", options.history);
  const histories: Map<string, MarketHistory> = history.histories;
  sourceReads.push(...history.sourceReads);
  const marketCaps = new Map<string, { value: string; read_at: string }>();
  const withoutNow = creates.filter(c => (histories.get(c.mint)?.now ?? null) === null);
  if (withoutNow.length > 0) {
    try {
      const answer = await r.dex.pairsOf(withoutNow.map(c => c.mint), r.ctx, r.signal);
      const at = readAtOf(answer.raw.fetchedAt);
      for (const pair of answer.data) {
        const value = pair.marketCap ?? pair.fdv;
        if (pair.chainId !== "solana" || value === undefined || !Number.isFinite(value) || value < 0) continue;
        const known = marketCaps.get(pair.baseToken.address);
        if (known === undefined || Number(known.value) < value) marketCaps.set(pair.baseToken.address, { value: value.toFixed(2).replace(/\.?0+$/, "") || "0", read_at: at });
      }
    } catch (error) {
      sourceReads.push(failedRead(r, "deployer", "market caps of the earlier launches", error));
    }
  }
  sourceReads.push({ module: "deployer", what: "the social accounts of each launch", outcome: "not_found", detail: "read with social history (stage 7), not live yet", source: PARSED_SOURCE, read_at: readAt });

  const launches: LaunchFact[] = creates.map(c => {
    const flow = flows.get(c.mint) ?? { sold: [], sent: 0n, received: 0n };
    const soldRaw = flow.sold.reduce((sum, s) => sum + BigInt(s.raw), 0n);
    const holds = c.bought + flow.received - soldRaw - flow.sent;
    const cap = marketCaps.get(c.mint);
    const h = histories.get(c.mint);
    const fromHistory = (value: { value: string } | null | undefined) =>
      value === null || value === undefined || h === undefined ? null : { value: value.value, source: h.source, read_at: h.read_at };
    const now = fromHistory(h?.now);
    return {
      mint: c.mint,
      symbol: c.symbol,
      creator,
      created_at: c.at,
      create_signature: c.signature,
      dev_bought_raw: c.bought.toString(),
      dev_holds_raw: (holds > 0n ? holds : 0n).toString(),
      dev_sells: flow.sold.sort((a, b) => a.at.localeCompare(b.at)),
      peak_market_cap_usd: h?.peak === null || h?.peak === undefined ? null : { value: h.peak.value, at: h.peak.at, source: h.source, read_at: h.read_at },
      market_cap_usd: now ?? (cap === undefined ? null : { value: cap.value, source: SOURCE.market, read_at: cap.read_at }),
      ...(h === undefined ? {} : { activity: { last_active_at: h.last_active_at, active_days: h.active_days, path: h.path, pool: h.pool, source: h.source, read_at: h.read_at } }),
      source: PARSED_SOURCE,
      read_at: readAt,
    };
  });
  /* Oldest first, as the deployer module lists them. */
  launches.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { launches, transactions: [...transactions.values()], wallets: [...wallets.values()], sourceReads };
}
