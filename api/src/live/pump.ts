import {
  address,
  getAddressDecoder,
  getAddressEncoder,
  getBase58Encoder,
  getBase64Encoder,
  getProgramDerivedAddress,
  getU16Encoder,
  isOffCurveAddress,
} from "@solana/kit";

/*
 * pump.fun on-chain primitives (docs/backend/research/onchain-primitives.md): program ids, the PDAs
 * derived from a mint, and decoders for the accounts and instructions phase 1 reads. Addresses,
 * PDAs and byte codecs come from @solana/kit (ADR 0005).
 */

export const PUMP_PROGRAM = "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P";
export const PUMP_AMM_PROGRAM = "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA";
export const METAPLEX_PROGRAM = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const SYSTEM_PROGRAM = "11111111111111111111111111111111";
export const WSOL_MINT = "So11111111111111111111111111111111111111112";

/** AMM programs whose accounts hold a token's liquidity, by display name. */
export const AMM_PROGRAMS: Record<string, string> = {
  [PUMP_AMM_PROGRAM]: "PumpSwap",
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": "Raydium AMM",
  CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: "Raydium CPMM",
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: "Raydium CLMM",
  LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo: "Meteora DLMM",
  Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB: "Meteora pools",
  cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG: "Meteora DAMM v2",
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: "Orca Whirlpool",
};

/** Instruction discriminators (first 8 bytes of instruction data), hex. */
export const DISCRIMINATORS = {
  create: "181ec828051c0777",
  createV2: "d6904cec5f8b31b4",
  migrate: "9beae792ec9ea21e",
  migrateV2: "bbcb121fceedfe29",
  /** Anchor self-CPI prefix of an emitted event. */
  eventCpi: "e445a52e51cb9a1d",
  completeMigrationEvent: "bde95db95c94ea94",
} as const;

export type PumpAddresses = {
  mint: string;
  bondingCurve: string;
  poolAuthority: string;
  /** Canonical PumpSwap pool of the mint against SOL. */
  pool: string;
  lpMint: string;
  /** Metaplex metadata PDA (legacy SPL Token coins). */
  metadata: string;
};

const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);

/** `quote`: the coin's quote mint (SOL unless the bonding curve says otherwise). */
export async function pumpAddresses(mint: string, quote: string = WSOL_MINT): Promise<PumpAddresses> {
  const enc = getAddressEncoder();
  const mintAddress = address(mint);
  const pda = async (program: string, seeds: (string | Uint8Array | ReadonlyUint8Array)[]) =>
    (await getProgramDerivedAddress({ programAddress: address(program), seeds: seeds.map(s => (typeof s === "string" ? utf8(s) : s)) }))[0];
  const bondingCurve = await pda(PUMP_PROGRAM, ["bonding-curve", enc.encode(mintAddress)]);
  const poolAuthority = await pda(PUMP_PROGRAM, ["pool-authority", enc.encode(mintAddress)]);
  const pool = await pda(PUMP_AMM_PROGRAM, [
    "pool",
    getU16Encoder().encode(0),
    enc.encode(poolAuthority),
    enc.encode(mintAddress),
    enc.encode(address(quote)),
  ]);
  const lpMint = await pda(PUMP_AMM_PROGRAM, ["pool_lp_mint", enc.encode(pool)]);
  const metadata = await pda(METAPLEX_PROGRAM, ["metadata", enc.encode(address(METAPLEX_PROGRAM)), enc.encode(mintAddress)]);
  return { mint, bondingCurve, poolAuthority, pool, lpMint, metadata };
}
type ReadonlyUint8Array = ReturnType<ReturnType<typeof getAddressEncoder>["encode"]>;

/** Whether an address has no private key (a PDA): a program, not a person, controls it. */
export const isProgramDerived = (value: string): boolean => isOffCurveAddress(address(value));

export const base64Bytes = (data: string): Uint8Array => new Uint8Array(getBase64Encoder().encode(data));
export const base58Bytes = (data: string): Uint8Array => new Uint8Array(getBase58Encoder().encode(data));
export const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString("hex");
const addressAt = (bytes: Uint8Array, offset: number): string => getAddressDecoder().decode(bytes.subarray(offset, offset + 32));

/**
 * The bonding curve account (offsets from the IDL; trailing fields may be missing in old accounts).
 * `quoteMint` is SOL unless the curve names another mint (USDC, another pump coin).
 */
export function decodeBondingCurve(data: Uint8Array): { complete: boolean; creator: string | null; quoteMint: string } {
  if (data.length < 49) return { complete: false, creator: null, quoteMint: WSOL_MINT };
  const quote = data.length >= 115 ? addressAt(data, 83) : SYSTEM_PROGRAM;
  return {
    complete: data[48] === 1,
    creator: data.length >= 81 ? addressAt(data, 49) : null,
    quoteMint: quote === SYSTEM_PROGRAM ? WSOL_MINT : quote,
  };
}

/** Metaplex Token Metadata (`MetadataV1`): name, symbol, uri and whether it can still change. */
export function decodeMetaplexMetadata(data: Uint8Array): { name: string; symbol: string; uri: string; isMutable: boolean; updateAuthority: string; invalidUtf8: boolean } | null {
  if (data.length < 65 || data[0] !== 4) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const updateAuthority = addressAt(data, 1);
  let offset = 65, invalidUtf8 = false;
  const text = (): string | null => {
    if (offset + 4 > data.length) return null;
    const length = view.getUint32(offset, true);
    offset += 4;
    if (length > data.length - offset) return null;
    const bytes = data.subarray(offset, offset + length);
    offset += length;
    try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes).replace(/\0+$/, ""); }
    catch {
      invalidUtf8 = true;
      return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes).replace(/\0+$/, "");
    }
  };
  const name = text(), symbol = text(), uri = text();
  if (name === null || symbol === null || uri === null || offset + 3 > data.length) return null;
  offset += 2; // seller_fee_basis_points
  const hasCreators = data[offset++] === 1;
  if (hasCreators) {
    if (offset + 4 > data.length) return null;
    const count = view.getUint32(offset, true);
    offset += 4 + count * 34;
  }
  offset += 1; // primary_sale_happened
  if (offset >= data.length) return null;
  return { name, symbol, uri, isMutable: data[offset] === 1, updateAuthority, invalidUtf8 };
}

/** The first 8 bytes of base58 instruction data, as hex. */
export const discriminatorOf = (data: string | undefined): string => (data === undefined || data === "" ? "" : hex(base58Bytes(data).subarray(0, 8)));

/** Whether base58 instruction data is a pump event of the given discriminator (self-CPI). */
export const isEvent = (data: string | undefined, event: string): boolean => {
  if (data === undefined || data === "") return false;
  const bytes = base58Bytes(data);
  return hex(bytes.subarray(0, 8)) === DISCRIMINATORS.eventCpi && hex(bytes.subarray(8, 16)) === event;
};
