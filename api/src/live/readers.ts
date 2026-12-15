import { getAddressDecoder } from "@solana/kit";
import { z } from "zod";
import { isDayCapRefusal } from "../providers/errors.js";
import type { ModuleId } from "../contract/index.js";
import type { AccountRead, HistoryRead, HoldingFact, LabelFact, LaunchWindowFact, MarketReading, SourceRead, TokenFact, TransactionFact, WalletFact } from "../domain/facts.js";
import { addressSchema } from "../domain/primitives.js";
import type { DexPair } from "../providers/dexscreener.js";
import type { FullTransaction, HeliusClient, RpcAccount } from "../providers/helius.js";
import type { CallContext } from "../providers/meter.js";
import type { RawRef } from "../providers/raw-store.js";
import {
  AMM_PROGRAMS,
  METAPLEX_PROGRAM,
  PUMP_AMM_PROGRAM,
  PUMP_PROGRAM,
  SYSTEM_PROGRAM,
  WSOL_MINT,
  TOKEN_2022_PROGRAM,
  TOKEN_PROGRAM,
  base64Bytes,
  decodeBondingCurve,
  decodeMetaplexMetadata,
  isProgramDerived,
  pumpAddresses,
} from "./pump.js";
import { readHistory } from "./history.js";
import { initializesMint, isPumpMigration, lpBurned, pumpCreate, toTransactionFact } from "./transactions.js";
import { launchpadOf } from "./launchpads.js";
import { readLaunchWindow } from "./launch-window.js";

export { SOURCE, failedRead, type ReadContext } from "./read-context.js";
import { SOURCE, failedRead, type ReadContext } from "./read-context.js";

const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/* ---- token ---------------------------------------------------------------------------------- */

const parsedMint = z
  .object({
    program: z.string(),
    parsed: z.object({
      type: z.literal("mint"),
      info: z
        .object({
          decimals: z.number().int().min(0).max(255),
          supply: z.string().regex(/^\d+$/),
          mintAuthority: z.string().nullable().optional(),
          freezeAuthority: z.string().nullable().optional(),
          extensions: z.array(z.object({ extension: z.string(), state: z.unknown().optional() }).loose()).optional(),
        })
        .loose(),
    }),
  })
  .loose();
const tokenMetadataState = z
  .object({ mint: z.string().optional(), updateAuthority: z.string().nullable().optional(), name: z.string(), symbol: z.string(), uri: z.string().optional() })
  .loose();
const metadataPointerState = z.object({ authority: z.string().nullable().optional(), metadataAddress: z.string().nullable().optional() }).loose();

/** The curve's first transactions, read to find the create: also the launch window (ADR 0033). */
const LAUNCH_PAGE = 10;

export type TokenRead =
  | {
      ok: true;
      token: TokenFact;
      /** The URI the onchain metadata points to (off-chain JSON with the creator's links), if any. */
      metadataUri: string | null;
      accountReads: AccountRead[];
      transactions: TransactionFact[];
      wallets: WalletFact[];
      sourceReads: SourceRead[];
      /** What the curve's first page shows around the create (ADR 0033), from the read above: no extra request. Null off pump.fun. */
      launchWindow: LaunchWindowFact | null;
    }
  | { ok: false; reason: "not_found" | "unavailable"; detail: string; sourceReads: SourceRead[] };

const base64Data = (account: RpcAccount | null): Uint8Array | null => {
  const parsed = z.tuple([z.string(), z.literal("base64")]).safeParse(account?.data);
  return parsed.success ? base64Bytes(parsed.data[0]) : null;
};

/**
 * Whether `mint` is a token mint account on chain (hardening B12: a live case is opened only for
 * one). One standard call (1 credit), counted against the day's cap. Null: the chain did not answer.
 */
export async function isMintAccount(helius: HeliusClient, mint: string, ctx: CallContext): Promise<boolean | null> {
  try {
    const accounts = await helius.multipleAccounts([mint], "jsonParsed", ctx);
    const account = accounts.data.value[0];
    return account !== null && account !== undefined && (account.owner === TOKEN_PROGRAM || account.owner === TOKEN_2022_PROGRAM) && parsedMint.safeParse(account.data).success;
  } catch (error) {
    /* The day's credit cap is not a passing failure: the caller says when it resets (C29). */
    if (isDayCapRefusal(error)) throw error;
    return null;
  }
}

/**
 * The token: mint, metadata, bonding curve and canonical pool in one read at one slot. A pump.fun
 * coin (its bonding curve exists) then reads its create transaction (first successful transaction of
 * the curve) and, if the pool exists, the migration (first transaction of the pool authority that
 * emits the migration event) with its LP burn. Any other token reads the transaction that created
 * its mint (ADR 0036). Without the mint read there is no token: `unavailable` with the provider's failure.
 */
export async function readToken(r: ReadContext, mint: string, module: ModuleId): Promise<TokenRead> {
  const pump = await pumpAddresses(mint);
  let accounts;
  try {
    accounts = await r.helius.multipleAccounts([mint, pump.metadata, pump.bondingCurve, pump.pool, pump.lpMint], "jsonParsed", r.ctx, r.signal);
  } catch (error) {
    return { ok: false, reason: "unavailable", detail: errorText(error), sourceReads: [failedRead(r, module, "mint, metadata and bonding curve accounts", error)] };
  }
  const slot = accounts.data.context.slot;
  const [mintAccount, metaplexAccount, curveAccount, firstPool] = accounts.data.value;
  const sourceReadsEarly: SourceRead[] = [];
  const readAt = iso(accounts.raw.fetchedAt);
  const parsed = parsedMint.safeParse(mintAccount?.data);
  if (mintAccount === null || mintAccount === undefined || !parsed.success) {
    return { ok: false, reason: "not_found", detail: "no token mint at this address", sourceReads: [] };
  }
  const info = parsed.data.parsed.info;
  const program = mintAccount.owner;
  if (mintAccount.executable || ![TOKEN_PROGRAM, TOKEN_2022_PROGRAM].includes(program) || BigInt(info.supply) === 0n) {
    const detail = BigInt(info.supply) === 0n ? "The mint has zero current supply; supply percentages have no defined denominator and this report cannot be calculated." : "The account is not a non-executable mint owned by SPL Token or Token-2022.";
    return { ok: false, reason: "unavailable", detail, sourceReads: [{ module, what: "mint supply and owner", outcome: "not_found", detail, source: SOURCE.rpc, read_at: readAt }] };
  }
  const extensions = info.extensions ?? [];
  r.raws.set(`account:${mint}:${slot}`, accounts.raw);

  let name = "";
  let symbol = "";
  let isMutable: boolean | undefined;
  let metadataUri: string | null = null;
  let metadataAccount = mint;
  let invalidUtf8 = false;
  /* A Token-2022 mint keeps its metadata in its own extension; one without it (as many created
     before the extension existed) has a Metaplex account like any SPL token, read in the same call. */
  const extension = program === TOKEN_2022_PROGRAM ? tokenMetadataState.safeParse(extensions.find(e => e.extension === "tokenMetadata")?.state) : undefined;
  const pointer = metadataPointerState.safeParse(extensions.find(e => e.extension === "metadataPointer")?.state);
  const pointerTarget = pointer.data?.metadataAddress;
  const externalPointer = pointerTarget !== null && pointerTarget !== undefined && pointerTarget !== mint;
  if (extension?.success === true && !externalPointer && (extension.data.mint === undefined || extension.data.mint === mint)) {
    const metadata = extension.data;
    name = metadata.name;
    metadataUri = metadata.uri === undefined || metadata.uri.trim() === "" ? null : metadata.uri.trim();
    symbol = metadata.symbol;
    const pointerLocked = !pointer.success || ((pointer.data.authority ?? null) === null && (pointer.data.metadataAddress ?? mint) === mint);
    isMutable = !((metadata.updateAuthority ?? null) === null && pointerLocked);
  } else {
    const data = !externalPointer && metaplexAccount?.owner === METAPLEX_PROGRAM && !metaplexAccount.executable ? base64Data(metaplexAccount) : null;
    if (data !== null) r.raws.set(`account:${pump.metadata}:${slot}`, accounts.raw);
    const metadata = data === null ? null : decodeMetaplexMetadata(data);
    metadataAccount = externalPointer ? pointerTarget : pump.metadata;
    if (metadata !== null) {
      name = metadata.name;
      metadataUri = metadata.uri.trim() === "" ? null : metadata.uri.replace(/\0+$/, "").trim();
      symbol = metadata.symbol;
      isMutable = metadata.isMutable;
      invalidUtf8 = metadata.invalidUtf8;
    }
  }
  const accountReads: AccountRead[] = [
    {
      account: mint,
      kind: "mint",
      slot,
      outcome: "ok",
      observed: {
        ...(info.mintAuthority === undefined ? {} : { mint_authority: info.mintAuthority }),
        ...(info.freezeAuthority === undefined ? {} : { freeze_authority: info.freezeAuthority }),
        owner_program: program,
        extensions: extensions.map(e => e.extension),
      },
      source: SOURCE.rpc,
      read_at: readAt,
    },
    isMutable === undefined
      ? { account: metadataAccount, kind: "metadata", slot: null, outcome: "error", detail: externalPointer ? "an external Token-2022 metadata pointer whose account layout was not verified" : "no valid inline or Metaplex metadata found for this mint", observed: {}, source: SOURCE.rpc, read_at: readAt }
      : { account: metadataAccount, kind: "metadata", slot, outcome: "ok", observed: { is_mutable: isMutable, name, symbol, ...(invalidUtf8 ? { invalid_utf8: true } : {}) }, source: SOURCE.rpc, read_at: readAt },
  ];

  /* Not a pump.fun coin: there is no curve to read the launch from, so the mint's own creation (ADR 0036). */
  if (curveAccount === null || curveAccount === undefined || curveAccount.owner !== PUMP_PROGRAM) {
    return readCreation(r, mint, module, { info, program, name, symbol, metadataUri, accountReads, readAt });
  }
  const curveData = base64Data(curveAccount);
  const curve = curveData === null ? { complete: false, creator: null, quoteMint: WSOL_MINT } : decodeBondingCurve(curveData);
  /* The canonical pool depends on the quote mint: SOL for most coins, sometimes USDC or another coin. */
  let pool = pump;
  let poolAccount = firstPool;
  let quoteSymbol = "SOL";
  if (curve.quoteMint !== WSOL_MINT) {
    pool = await pumpAddresses(mint, curve.quoteMint);
    try {
      const more = await r.helius.multipleAccounts([pool.pool, pool.lpMint, curve.quoteMint], "jsonParsed", r.ctx, r.signal);
      poolAccount = more.data.value[0] ?? null;
      const quoteInfo = parsedMint.safeParse(more.data.value[2]?.data);
      const quoteMeta = tokenMetadataState.safeParse(quoteInfo.success ? quoteInfo.data.parsed.info.extensions?.find(e => e.extension === "tokenMetadata")?.state : undefined);
      quoteSymbol = quoteMeta.success && quoteMeta.data.symbol.trim() !== "" ? quoteMeta.data.symbol.trim() : `${curve.quoteMint.slice(0, 4)}…`;
    } catch (error) {
      poolAccount = null;
      sourceReadsEarly.push(failedRead(r, module, "the coin's pool, quoted in another token", error));
    }
  }
  const migrated = poolAccount !== null && poolAccount !== undefined && poolAccount.owner === PUMP_AMM_PROGRAM;

  const sourceReads: SourceRead[] = [...sourceReadsEarly];
  const known = (address: string) => address === pump.bondingCurve || address === pool.pool;
  const transactions: TransactionFact[] = [];

  /* The create: the curve's history starts with it. */
  let createTx: FullTransaction | undefined;
  let createPage;
  try {
    createPage = await r.helius.transactions(pump.bondingCurve, { sortOrder: "asc", limit: LAUNCH_PAGE, succeededOnly: true }, r.ctx, r.signal);
    createTx = createPage.data.data.find(tx => pumpCreate(tx, mint) !== null);
  } catch (error) {
    sourceReads.push(failedRead(r, module, "the create transaction", error));
  }
  const create = createTx === undefined ? null : pumpCreate(createTx, mint);
  const createFact =
    createTx === undefined ? null : toTransactionFact(createTx, { mint, isKnownAccount: known, source: SOURCE.history, readAt: createPage === undefined ? readAt : iso(createPage.raw.fetchedAt) });
  if (createTx === undefined || create === null || createFact === null || createPage === undefined) {
    return {
      ok: false,
      reason: "unavailable",
      detail: sourceReads.length > 0 ? (sourceReads[0]?.detail ?? "") : "the create transaction of this coin was not found in the first transactions of its bonding curve",
      sourceReads: sourceReads.length > 0 ? sourceReads : [{ module, what: "the create transaction", outcome: "not_found", detail: "not in the first 10 transactions of the bonding curve", source: SOURCE.history, read_at: readAt }],
    };
  }
  transactions.push(createFact);
  r.raws.set(`tx:${createFact.signature}`, createPage.raw);

  /* The migration: only the pool authority's history, which only migrations touch. */
  let migration: { at: string; signature: string; burned: boolean } | null = null;
  if (migrated) {
    try {
      const page = await r.helius.transactions(pool.poolAuthority, { sortOrder: "asc", limit: 20, succeededOnly: true }, r.ctx, r.signal);
      const tx = page.data.data.find(tx => isPumpMigration(tx, mint));
      const fact = tx === undefined ? null : toTransactionFact(tx, { mint, isKnownAccount: known, source: SOURCE.history, readAt: iso(page.raw.fetchedAt) });
      if (tx !== undefined && fact !== null) {
        migration = { at: fact.at, signature: fact.signature, burned: lpBurned(tx, pool.lpMint) > 0n };
        transactions.push(fact);
        r.raws.set(`tx:${fact.signature}`, page.raw);
      } else {
        sourceReads.push({ module, what: "the migration transaction", outcome: "not_found", detail: "the pool exists but no migration event was found in the pool authority's first 20 transactions", source: SOURCE.history, read_at: readAt });
      }
    } catch (error) {
      sourceReads.push(failedRead(r, module, "the migration transaction", error));
    }
  }

  if (curve.complete && !migrated) {
    sourceReads.push({
      module,
      what: "the migration",
      outcome: "not_found",
      detail: "the bonding curve is complete but no canonical PumpSwap pool exists for it (coins that completed before PumpSwap migrated to Raydium); where the liquidity went is not read",
      source: SOURCE.rpc,
      read_at: readAt,
    });
  }

  const token: TokenFact = {
    mint,
    name: name.trim() === "" ? mint.slice(0, 4) : name.trim(),
    symbol: symbol.trim() === "" ? mint.slice(0, 4) : symbol.trim(),
    decimals: info.decimals,
    supply_raw: info.supply,
    token_program: program === TOKEN_2022_PROGRAM ? TOKEN_2022_PROGRAM : TOKEN_PROGRAM,
    launchpad: "pump.fun",
    created_at: createFact.at,
    create_signature: createFact.signature,
    creator: create.user,
    bonding_curve: pump.bondingCurve,
    migrated_at: migration?.at ?? null,
    migrate_signature: migration?.signature ?? null,
    pool: migrated ? pool.pool : null,
    lp_burned: migration === null ? null : migration.burned,
    links: {},
    source: SOURCE.rpc,
    read_at: readAt,
  };
  const label = (text: string, category: string, source: string): LabelFact => ({ label: text, category, label_source: source, read_at: readAt });
  const wallets: WalletFact[] = [
    { address: pump.bondingCurve, labels: [label(`pump.fun bonding curve (${token.symbol})`, "launchpad", "pump-program-pda")] },
    ...(migrated ? [{ address: pool.pool, labels: [label(`PumpSwap ${token.symbol}/${quoteSymbol} pool`, "pool", "pump-amm-pool-account")] }] : []),
  ];
  /*
   * The launch window, from the page read to find the create (the same request: recorded answers keep
   * working). The transactions behind what it flags join the facts, so the findings can cite them.
   */
  const windowRead = readLaunchWindow(createPage.data.data, {
    mint,
    creator: create.user,
    bondingCurve: pump.bondingCurve,
    createSignature: createFact.signature,
    pageLimit: LAUNCH_PAGE,
    readAt: iso(createPage.raw.fetchedAt),
  });
  let launchWindow: LaunchWindowFact | null = null;
  if (windowRead !== null) {
    const sameSlot = windowRead.txs.filter(t => t.role === "buy" && t.slot === windowRead.create.slot && t.buyer !== null && t.buyer !== create.user);
    const flagged = new Set([...windowRead.findings.cosigned_buys, ...windowRead.findings.creator_paid_fee_for, ...sameSlot.map(t => t.signature)]);
    for (const tx of createPage.data.data) {
      if (!flagged.has(tx.transaction.signatures[0] ?? "") || transactions.some(t => t.signature === tx.transaction.signatures[0])) continue;
      const fact = toTransactionFact(tx, { mint, isKnownAccount: known, source: SOURCE.history, readAt: iso(createPage.raw.fetchedAt) });
      if (fact !== null) { transactions.push(fact); r.raws.set(`tx:${fact.signature}`, createPage.raw); }
    }
    launchWindow = {
      create_slot: windowRead.create.slot,
      complete: windowRead.complete,
      cosigned_buys: windowRead.findings.cosigned_buys,
      creator_paid_fee_for: windowRead.findings.creator_paid_fee_for,
      same_slot_buyers: windowRead.findings.same_slot_buyers,
      same_slot_signatures: sameSlot.map(t => t.signature),
      next_slot_buyers: windowRead.findings.next_slot_buyers,
      read_at: windowRead.read_at,
      source: SOURCE.history,
    };
  }
  return { ok: true, token, metadataUri, accountReads, transactions, wallets, sourceReads, launchWindow };
}

/**
 * A token that is not a pump.fun coin (ADR 0036): its creation is the transaction that initialized
 * the mint, among the mint's first transactions, and its deployer is the wallet that signed and
 * paid for it (a launchpad that pays for its users' creations shows up there instead of them). The
 * launchpad is the known launchpad program that ran in that transaction, if any. Curve, migration,
 * launch window and LP burn are pump.fun's: not read, and the overview and security modules say so.
 */
async function readCreation(
  r: ReadContext,
  mint: string,
  module: ModuleId,
  read: { info: { decimals: number; supply: string }; program: string; name: string; symbol: string; metadataUri: string | null; accountReads: AccountRead[]; readAt: string },
): Promise<TokenRead> {
  let page;
  try {
    page = await r.helius.transactions(mint, { sortOrder: "asc", limit: LAUNCH_PAGE, succeededOnly: true }, r.ctx, r.signal);
  } catch (error) {
    return { ok: false, reason: "unavailable", detail: errorText(error), sourceReads: [failedRead(r, module, "the creation transaction", error)] };
  }
  const createTx = page.data.data.find(tx => initializesMint(tx, mint));
  const signature = createTx?.transaction.signatures[0];
  const creator = createTx?.transaction.message.accountKeys[0]?.pubkey;
  if (createTx === undefined || createTx.blockTime === null || signature === undefined || creator === undefined) {
    const detail = `not in the first ${LAUNCH_PAGE} transactions of the mint`;
    return {
      ok: false,
      reason: "unavailable",
      detail: `the transaction that created this mint was ${detail}`,
      sourceReads: [{ module, what: "the creation transaction", outcome: "not_found", detail, source: SOURCE.history, read_at: read.readAt }],
    };
  }
  const pageReadAt = iso(page.raw.fetchedAt);
  const fact = toTransactionFact(createTx, { mint, isKnownAccount: () => false, source: SOURCE.history, readAt: pageReadAt });
  /* A creation that moved nothing the engine reads is not a fact; the token still keeps its signature and time. */
  if (fact !== null) r.raws.set(`tx:${fact.signature}`, page.raw);
  const launchpad = launchpadOf(createTx);
  const token: TokenFact = {
    mint,
    name: read.name.trim() === "" ? mint.slice(0, 4) : read.name.trim(),
    symbol: read.symbol.trim() === "" ? mint.slice(0, 4) : read.symbol.trim(),
    decimals: read.info.decimals,
    supply_raw: read.info.supply,
    token_program: read.program === TOKEN_2022_PROGRAM ? TOKEN_2022_PROGRAM : TOKEN_PROGRAM,
    launchpad,
    created_at: iso(new Date(createTx.blockTime * 1000)),
    create_signature: signature,
    creator,
    bonding_curve: null,
    migrated_at: null,
    migrate_signature: null,
    pool: null,
    lp_burned: null,
    links: {},
    source: SOURCE.rpc,
    read_at: read.readAt,
  };
  /* What is not read is said where it matters: the token's launch facts and its security checks. */
  const sourceReads: SourceRead[] =
    module === "overview" || module === "security"
      ? [
          {
            module,
            what: launchpad === null ? "the launch" : `the launch on ${launchpad}`,
            outcome: "not_queried",
            detail: "Sniffer reads the bonding curve, the migration, the launch window and the LP burn of pump.fun coins only, and this token has no pump.fun bonding curve",
            source: SOURCE.rpc,
            read_at: read.readAt,
          },
        ]
      : [];
  return { ok: true, token, metadataUri: read.metadataUri, accountReads: read.accountReads, transactions: fact === null ? [] : [fact], wallets: [], sourceReads, launchWindow: null };
}

/* ---- market --------------------------------------------------------------------------------- */

const usd = (value: number): string => (Number.isFinite(value) && value >= 0 ? value.toFixed(2).replace(/\.?0+$/, "") || "0" : "0");

/** Price-related figures from DexScreener: market cap and liquidity of the deepest pool, 24 h volume of all. */
export async function readMarket(r: ReadContext, mint: string, module: ModuleId): Promise<{ readings: MarketReading[]; sourceReads: SourceRead[] }> {
  let pairs: DexPair[];
  let fetchedAt: Date;
  try {
    const answer = await r.dex.pairs(mint, r.ctx, r.signal);
    pairs = answer.data.filter(p => p.chainId === "solana" && (p.baseToken.address === mint || p.quoteToken.address === mint));
    fetchedAt = answer.raw.fetchedAt;
  } catch (error) {
    return { readings: [], sourceReads: [failedRead(r, module, "price, volume and liquidity", error)] };
  }
  const readAt = iso(fetchedAt);
  if (pairs.length === 0) {
    return { readings: [], sourceReads: [{ module, what: "price, volume and liquidity", outcome: "not_found", detail: "DexScreener lists no pool for this mint", source: SOURCE.market, read_at: readAt }] };
  }
  const main = [...pairs].sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0];
  const readings: MarketReading[] = [];
  const marketCap = main?.marketCap ?? main?.fdv;
  if (marketCap !== undefined) readings.push({ field: "market_cap_usd", value: usd(marketCap), source: SOURCE.market, read_at: readAt });
  const volume = pairs.reduce((sum, p) => sum + (p.volume?.h24 ?? 0), 0);
  readings.push({ field: "volume_24h_usd", value: usd(volume), source: SOURCE.market, read_at: readAt });
  const liquidity = main?.liquidity?.usd;
  if (liquidity !== undefined && main !== undefined) {
    const pool = addressSchema.safeParse(main.pairAddress);
    readings.push({ field: "liquidity_usd", value: usd(liquidity), ...(pool.success ? { pool: pool.data } : {}), source: SOURCE.market, read_at: readAt });
  }
  return { readings, sourceReads: [] };
}

/** The holder count Jupiter gives for the mint: one call, for the overview (third-party, cited). */
export async function readHolderCount(r: ReadContext, mint: string, module: ModuleId): Promise<{ readings: MarketReading[]; sourceReads: SourceRead[] }> {
  const jupiter = r.jupiter;
  if (jupiter === undefined) {
    const detail = "Jupiter is off in this deployment until its terms allow this use";
    return { readings: [], sourceReads: [{ module, what: "the holder count", outcome: "not_queried", detail, source: SOURCE.jupiter, read_at: iso(new Date()) }] };
  }
  try {
    const answer = await jupiter.search(mint, r.ctx, r.signal);
    const token = answer.data.find(t => t.id === mint);
    const readAt = iso(answer.raw.fetchedAt);
    if (token?.holderCount === undefined || token.holderCount === null) {
      return { readings: [], sourceReads: [{ module, what: "the holder count", outcome: "not_found", detail: "Jupiter has no holder count for this mint", source: SOURCE.jupiter, read_at: readAt }] };
    }
    return { readings: [{ field: "holder_count", value: String(token.holderCount), source: SOURCE.jupiter, read_at: readAt }], sourceReads: [] };
  } catch (error) {
    return { readings: [], sourceReads: [failedRead(r, module, "the holder count", error)] };
  }
}

/* ---- holders -------------------------------------------------------------------------------- */

export type HoldersRead = { holdings: HoldingFact[]; count: number; readAt: string; pages: number; complete: boolean };

/**
 * Every token account of the mint, owner and amount, summed per owner (getProgramAccountsV2 with a
 * data slice: one credit per 10,000 accounts). Stops after `maxPages`; `complete` says whether it did.
 */
export async function readHolders(r: ReadContext, mint: string, tokenProgram: string, maxPages: number): Promise<HoldersRead> {
  const byOwner = new Map<string, bigint>();
  const seen = new Map<string, string>();
  const cursors = new Set<string>();
  let key: string | null = null;
  let pages = 0;
  let fetchedAt = r.now();
  do {
    const page = await r.helius.tokenAccountsPage(tokenProgram, mint, key, r.ctx, r.signal);
    pages += 1;
    fetchedAt = pages === 1 || page.raw.fetchedAt < fetchedAt ? page.raw.fetchedAt : fetchedAt;
    for (const { pubkey, account } of page.data.accounts) {
      const previous = seen.get(pubkey);
      if (previous !== undefined && previous !== account.data[0]) throw new Error(`Holder account ${pubkey} changed between pages; a consistent balance was not established`);
      if (previous !== undefined) continue;
      seen.set(pubkey, account.data[0]);
      const bytes = base64Bytes(account.data[0]);
      if (bytes.length < 40) throw new Error(`Holder account ${pubkey} is missing its owner or balance bytes`);
      const owner = ownerOf(bytes);
      const amount = new DataView(bytes.buffer, bytes.byteOffset + 32, 8).getBigUint64(0, true);
      if (amount > 0n) byOwner.set(owner, (byOwner.get(owner) ?? 0n) + amount);
    }
    key = page.data.paginationKey ?? null;
    if (key !== null && cursors.has(key)) throw new Error("Holder pagination repeated its cursor; coverage could not be established");
    if (key !== null) cursors.add(key);
  } while (key !== null && pages < maxPages);
  const readAt = iso(fetchedAt);
  const holdings = [...byOwner.entries()]
    .sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))
    .map(([owner, raw]) => ({ owner, raw: raw.toString(), source: SOURCE.rpc, read_at: readAt }));
  return { holdings, count: holdings.length, readAt, pages, complete: key === null };
}

const addressDecoder = getAddressDecoder();
const ownerOf = (bytes: Uint8Array): string => addressDecoder.decode(bytes.subarray(0, 32));

/**
 * Labels that come from the chain itself: an owner whose account belongs to an AMM program is that
 * AMM's pool; an address with no private key (a PDA) or owned by any other program is a
 * program-controlled account. Neither is a person (rule 3). Third-party labels (exchanges, bridges)
 * are not read here: the Wallet API is not available on this plan.
 */
export async function readOwnerLabels(
  r: ReadContext,
  owners: string[],
  readAt: string,
  module: ModuleId = "holders",
): Promise<{ wallets: WalletFact[]; sourceReads: SourceRead[] }> {
  const wallets: WalletFact[] = [];
  if (owners.length === 0) return { wallets, sourceReads: [] };
  try {
    for (let i = 0; i < owners.length; i += 100) {
      const batch = owners.slice(i, i + 100);
      const answer = await r.helius.accountOwners(batch, r.ctx, r.signal);
      batch.forEach((owner, index) => {
        const account = answer.data.value[index];
        const program = account?.owner;
        const amm = program === undefined ? undefined : AMM_PROGRAMS[program];
        const label = (text: string, category: string): LabelFact => ({ label: text, category, label_source: "onchain-account-owner", read_at: readAt });
        if (amm !== undefined) wallets.push({ address: owner, labels: [label(`${amm} pool account`, "pool")] });
        else if (isProgramDerived(owner)) wallets.push({ address: owner, labels: [label("program address; controlling authority and lock terms unverified", "program")] });
        else if (program !== undefined && program !== SYSTEM_PROGRAM && account?.executable !== true) {
          wallets.push({ address: owner, labels: [label(`account owned by program ${program.slice(0, 4)}…${program.slice(-4)}`, "program")] });
        }
      });
    }
    return { wallets, sourceReads: [] };
  } catch (error) {
    return { wallets, sourceReads: [failedRead(r, module, module === "holders" ? "owners of the largest holders' accounts" : "owners of the wallets the trace reached", error)] };
  }
}

/* ---- case wallets: funding and token activity ----------------------------------------------- */

export type WalletActivity = { transactions: TransactionFact[]; wallets: WalletFact[]; historyReads: HistoryRead[]; sourceReads: SourceRead[] };

/**
 * For each wallet: its first transactions (where its funding is) and its latest transactions that
 * moved the case token (direct transfers between holders, buys). Both from getTransactionsForAddress.
 * The first page is a stretch of history read in full (`historyReads`): the transactions in it that
 * move SOL in or out are kept, so the trace can conclude over it. The token page is filtered by
 * Helius to the token accounts and is not a stretch of the wallet's whole history.
 */
export async function readWalletActivity(
  r: ReadContext,
  wallets: string[],
  mint: string,
  isKnownAccount: (address: string) => boolean,
  options: { firstTransactions: number; tokenTransactions: number; concurrency: number },
  /** The deployer and the create time: its funding is what came in right before, not its first transactions. */
  creator?: { address: string; createdAt: string },
  module: ModuleId = "holders",
): Promise<WalletActivity> {
  const transactions = new Map<string, TransactionFact>();
  const labeled = new Map<string, WalletFact>();
  const historyReads: HistoryRead[] = [];
  const sourceReads: SourceRead[] = [];
  const keep = (facts: (TransactionFact | null)[], raw: RawRef) => {
    for (const fact of facts) {
      if (fact === null || transactions.has(fact.signature)) continue;
      transactions.set(fact.signature, fact);
      r.raws.set(`tx:${fact.signature}`, raw);
    }
  };
  const failures: { wallet: string; error: unknown }[] = [];
  await pool(wallets, options.concurrency, async wallet => {
    try {
      const beforeCreate = creator !== undefined && wallet === creator.address;
      const first = await readHistory(
        r,
        wallet,
        beforeCreate ? { order: "desc", until: creator.createdAt, limit: options.firstTransactions } : { order: "asc", limit: options.firstTransactions },
        { mint, isKnownAccount },
      );
      for (const fact of first.transactions) if (!transactions.has(fact.signature)) transactions.set(fact.signature, fact);
      for (const w of first.wallets) labeled.set(w.address, w);
      historyReads.push(first.read);
      const recent = await r.helius.transactions(
        wallet,
        { sortOrder: "desc", limit: options.tokenTransactions, succeededOnly: true, tokenAccounts: true },
        r.ctx,
        r.signal,
      );
      const recentAt = iso(recent.raw.fetchedAt);
      keep(
        recent.data.data
          .map(tx => toTransactionFact(tx, { mint, isKnownAccount, source: SOURCE.history, readAt: recentAt }))
          .filter(fact => fact !== null && fact.moves.some(m => m.asset === mint)),
        recent.raw,
      );
    } catch (error) {
      failures.push({ wallet, error });
    }
  });
  if (failures.length > 0) {
    const first = failures[0];
    sourceReads.push({
      ...failedRead(r, module, `funding and token transfers of ${failures.length} of ${wallets.length} wallets`, first?.error),
    });
  }
  return { transactions: [...transactions.values()].sort((a, b) => a.at.localeCompare(b.at)), wallets: [...labeled.values()], historyReads, sourceReads };
}

/** Runs `task` over `items` with at most `limit` running at once. */
export async function pool<T>(items: readonly T[], limit: number, task: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      if (item !== undefined) await task(item);
    }
  });
  await Promise.all(workers);
}

const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));

