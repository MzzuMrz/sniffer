import { z } from "zod";
import type { Fetched, ProviderHttp } from "./http.js";
import type { CallContext } from "./meter.js";

/*
 * Helius over JSON-RPC: standard Solana methods and the Helius ones phase 1 needs. Every answer is
 * validated here (research/clients.md: answers drift from the published schemas). Credits follow
 * https://www.helius.dev/docs/billing/credits.md as research/notes/helius-rpc.md records it:
 * standard methods and getProgramAccountsV2 1, getTransfersByAddress 10, getTransactionsForAddress
 * 10 per 100 full transactions (minimum 10) or 10 flat for signatures. Failed answers are recorded
 * with 0 credits.
 */

export const PROVIDER = "helius";

const accountSchema = z
  .object({
    lamports: z.number(),
    owner: z.string(),
    data: z.unknown(),
    executable: z.boolean(),
    space: z.number().optional(),
  })
  .loose();
export type RpcAccount = z.infer<typeof accountSchema>;

const multipleAccountsSchema = z.object({
  context: z.object({ slot: z.number() }).loose(),
  value: z.array(accountSchema.nullable()),
});
export type MultipleAccounts = z.infer<typeof multipleAccountsSchema>;

const tokenSupplySchema = z.object({
  context: z.object({ slot: z.number() }).loose(),
  value: z.object({ amount: z.string(), decimals: z.number() }).loose(),
});

const instructionSchema = z
  .object({
    programId: z.string(),
    program: z.string().optional(),
    parsed: z.unknown().optional(),
    accounts: z.array(z.string()).optional(),
    data: z.string().optional(),
    stackHeight: z.number().nullable().optional(),
  })
  .loose();
export type ParsedInstruction = z.infer<typeof instructionSchema>;

const tokenBalanceSchema = z
  .object({
    accountIndex: z.number(),
    mint: z.string(),
    owner: z.string().optional(),
    programId: z.string().optional(),
    uiTokenAmount: z.object({ amount: z.string(), decimals: z.number() }).loose(),
  })
  .loose();
export type TokenBalance = z.infer<typeof tokenBalanceSchema>;

export const fullTransactionSchema = z
  .object({
    slot: z.number(),
    blockTime: z.number().nullable(),
    transactionIndex: z.number().optional(),
    transaction: z
      .object({
        signatures: z.array(z.string()).min(1),
        message: z
          .object({
            accountKeys: z.array(z.object({ pubkey: z.string(), signer: z.boolean(), writable: z.boolean() }).loose()),
            instructions: z.array(instructionSchema),
          })
          .loose(),
      })
      .loose(),
    meta: z
      .object({
        err: z.unknown(),
        fee: z.number(),
        innerInstructions: z.array(z.object({ index: z.number(), instructions: z.array(instructionSchema) }).loose()).nullable().optional(),
        logMessages: z.array(z.string()).nullable().optional(),
        /* Lamports of each account key before and after: a bridge moves SOL without a transfer instruction. */
        preBalances: z.array(z.number()).optional(),
        postBalances: z.array(z.number()).optional(),
        preTokenBalances: z.array(tokenBalanceSchema).nullable().optional(),
        postTokenBalances: z.array(tokenBalanceSchema).nullable().optional(),
      })
      .loose()
      .nullable(),
  })
  .loose();
export type FullTransaction = z.infer<typeof fullTransactionSchema>;

const fullPageSchema = z.object({ data: z.array(fullTransactionSchema), paginationToken: z.string().nullable().optional() });
const signaturePageSchema = z.object({
  data: z.array(z.object({ signature: z.string(), slot: z.number(), blockTime: z.number().nullable(), err: z.unknown() }).loose()),
  paginationToken: z.string().nullable().optional(),
});
export type SignaturePage = z.infer<typeof signaturePageSchema>;

const programAccountsSchema = z.object({
  accounts: z.array(z.object({ pubkey: z.string(), account: z.object({ data: z.tuple([z.string(), z.literal("base64")]) }).loose() })),
  paginationKey: z.string().nullable().optional(),
});
export type ProgramAccountsPage = z.infer<typeof programAccountsSchema>;

export type HeliusTtl = { chain: number; history: number };

/* ---- Parsed Events (REST): decoded transactions, and scans of a wallet's history ----------------- */

const parsedAccountSchema = z.object({ name: z.string().nullable().optional(), pubkey: z.string(), isSigner: z.boolean().optional() }).loose();
const parsedInstructionSchema = z
  .object({
    programId: z.string(),
    programName: z.string().nullable().optional(),
    instructionName: z.string().nullable().optional(),
    rawAccounts: z.array(z.string()).optional(),
    decoded: z.object({ args: z.unknown().optional(), accounts: z.array(parsedAccountSchema).optional() }).loose().nullable().optional(),
  })
  .loose();
export const parsedTransactionSchema = z
  .object({
    signature: z.string(),
    parserStatus: z.string(),
    parsed: z
      .object({
        slot: z.number(),
        blockTime: z.number().nullable(),
        fee: z.number(),
        feePayer: z.string(),
        transactionStatus: z.string().optional(),
        nativeTransfers: z.array(z.object({ fromUserAccount: z.string().nullable(), toUserAccount: z.string().nullable(), amount: z.number() }).loose()).nullable().optional(),
        tokenTransfers: z
          .array(
            z
              .object({
                fromUserAccount: z.string().nullable(),
                toUserAccount: z.string().nullable(),
                /* A JSON number: exact up to 2^53 (a pump.fun supply is 10^15). */
                rawTokenAmount: z.union([z.number(), z.string()]),
                mint: z.string(),
              })
              .loose(),
          )
          .nullable()
          .optional(),
        summary: z.object({ type: z.string(), parsedData: z.unknown().optional() }).loose().nullable().optional(),
        instructions: z.array(parsedInstructionSchema).optional(),
      })
      .loose()
      .nullable()
      .optional(),
  })
  .loose();
export type ParsedTransaction = z.infer<typeof parsedTransactionSchema>;

const scanSchema = z.object({
  data: z.array(parsedTransactionSchema).optional(),
  paginationToken: z.string().nullable().optional(),
  scan: z
    .object({
      /** windowEnd: the whole window was scanned; limit, budget or deadline: it stopped before. */
      stoppedOn: z.string(),
      scannedTransactions: z.number(),
      matchedTransactions: z.number(),
      scannedThrough: z.object({ slot: z.number(), blockTime: z.number().nullable() }).loose().nullable().optional(),
      creditsCharged: z.number(),
    })
    .loose(),
});
export type ScanPage = z.infer<typeof scanSchema>;

export type ScanRequest = {
  address: string;
  match: { programs?: { programId: string; instructions: string[] }[]; mints?: { mint: string }[] };
  sortOrder: "asc" | "desc";
  limit: number;
  /** Transactions scanned at most (1 credit per 1,000, plus 10 per request). */
  maxScanned: number;
  tokenAccounts?: "balanceChanged";
  /** Only history older than this transaction (newest first) or newer than it (oldest first). */
  beforeSignature?: string;
  afterSignature?: string;
  paginationToken?: string;
};

export type GtfaOptions = {
  sortOrder: "asc" | "desc";
  limit: number;
  /** Only transactions that did not fail. */
  succeededOnly?: boolean;
  /** Include transactions that only touched the wallet's token accounts. */
  tokenAccounts?: boolean;
  /** Only transactions at or before this unix time (seconds). */
  until?: number;
  /** Only transactions at or after this unix time (seconds). */
  since?: number;
  paginationToken?: string;
};

export class HeliusClient {
  constructor(
    private readonly http: ProviderHttp,
    private readonly apiKey: string,
    private readonly rpcUrl: string,
    private readonly ttl: HeliusTtl,
  ) {}

  private url(): string {
    const url = new URL(this.rpcUrl);
    url.searchParams.set("api-key", this.apiKey);
    return url.toString();
  }

  private call<T>(
    method: string,
    params: unknown,
    schema: z.ZodType<T>,
    credits: (data: T) => number,
    estimate: number,
    ttlMs: number,
    ctx: CallContext,
    signal?: AbortSignal,
  ): Promise<Fetched<T>> {
    return this.http.request(
      {
        provider: PROVIDER,
        endpoint: method,
        url: this.url(),
        method: "POST",
        body: { jsonrpc: "2.0", id: 1, method, params },
        query: { method, params },
        ttlMs,
        schema,
        credits,
        estimate,
        jsonRpc: true,
      },
      ctx,
      signal,
    );
  }

  /** Up to 100 accounts in one call, at one slot. `jsonParsed` parses mints and token accounts. */
  multipleAccounts(addresses: string[], encoding: "jsonParsed" | "base64", ctx: CallContext, signal?: AbortSignal) {
    return this.call("getMultipleAccounts", [addresses, { encoding, commitment: "confirmed" }], multipleAccountsSchema, () => 1, 1, this.ttl.chain, ctx, signal);
  }

  /** Which program owns each address (data sliced to nothing). */
  accountOwners(addresses: string[], ctx: CallContext, signal?: AbortSignal) {
    return this.call(
      "getMultipleAccounts",
      [addresses, { encoding: "base64", dataSlice: { offset: 0, length: 0 }, commitment: "confirmed" }],
      multipleAccountsSchema,
      () => 1,
      1,
      this.ttl.chain,
      ctx,
      signal,
    );
  }

  tokenSupply(mint: string, ctx: CallContext, signal?: AbortSignal) {
    return this.call("getTokenSupply", [mint, { commitment: "confirmed" }], tokenSupplySchema, () => 1, 1, this.ttl.chain, ctx, signal);
  }

  /** Full transactions of an address, parsed, in the order asked. */
  transactions(address: string, options: GtfaOptions, ctx: CallContext, signal?: AbortSignal) {
    const filters = {
      ...(options.succeededOnly === true ? { status: "succeeded" } : {}),
      ...(options.tokenAccounts === true ? { tokenAccounts: "balanceChanged" } : {}),
      ...(options.until === undefined && options.since === undefined
        ? {}
        : { blockTime: { ...(options.since === undefined ? {} : { gte: options.since }), ...(options.until === undefined ? {} : { lte: options.until }) } }),
    };
    return this.call(
      "getTransactionsForAddress",
      [
        address,
        {
          transactionDetails: "full",
          encoding: "jsonParsed",
          maxSupportedTransactionVersion: 1,
          sortOrder: options.sortOrder,
          limit: options.limit,
          ...(Object.keys(filters).length === 0 ? {} : { filters }),
          ...(options.paginationToken === undefined ? {} : { paginationToken: options.paginationToken }),
        },
      ],
      fullPageSchema,
      page => Math.max(10, Math.ceil(page.data.length / 100) * 10),
      Math.max(10, Math.ceil(options.limit / 100) * 10),
      this.ttl.history,
      ctx,
      signal,
    );
  }

  /**
   * A page of full transactions (10 credits per 100) of which only `keep` is stored and validated: a
   * job that needs a few fields of thousands of transactions (the survival study's creations, ADR 0038)
   * keeps them, not megabytes of pages. `keep` gets the JSON-RPC result (`{ data, paginationToken }`).
   */
  transactionsKept<T>(
    address: string,
    options: { since: number; until: number; limit: number; paginationToken?: string },
    keep: (result: unknown) => unknown,
    schema: z.ZodType<T>,
    ctx: CallContext,
    signal?: AbortSignal,
  ) {
    const params = [
      address,
      {
        transactionDetails: "full",
        encoding: "jsonParsed",
        maxSupportedTransactionVersion: 1,
        sortOrder: "asc",
        limit: options.limit,
        filters: { status: "succeeded", blockTime: { gte: options.since, lte: options.until } },
        ...(options.paginationToken === undefined ? {} : { paginationToken: options.paginationToken }),
      },
    ];
    const credits = Math.max(10, Math.ceil(options.limit / 100) * 10);
    return this.http.request(
      {
        provider: PROVIDER,
        endpoint: "getTransactionsForAddress",
        url: this.url(),
        method: "POST",
        body: { jsonrpc: "2.0", id: 1, method: "getTransactionsForAddress", params },
        query: { method: "getTransactionsForAddress", params, kept: true },
        ttlMs: this.ttl.history,
        schema,
        credits: () => credits,
        estimate: credits,
        jsonRpc: true,
        keep,
      },
      ctx,
      signal,
    );
  }

  /** Signatures only (10 credits flat, up to 1,000), optionally within a time window (unix seconds). */
  signatures(
    address: string,
    options: { sortOrder: "asc" | "desc"; limit: number; from?: number; to?: number },
    ctx: CallContext,
    signal?: AbortSignal,
  ) {
    const window = options.from === undefined || options.to === undefined ? {} : { filters: { blockTime: { gte: options.from, lte: options.to } } };
    return this.call(
      "getTransactionsForAddress",
      [address, { transactionDetails: "signatures", sortOrder: options.sortOrder, limit: options.limit, ...window }],
      signaturePageSchema,
      () => 10,
      10,
      this.ttl.history,
      ctx,
      signal,
    );
  }

  /**
   * Parsed Events scan: the transactions of a wallet's history that match programs and instructions
   * or mints, decoded, newest or oldest first. 10 credits plus 1 per 1,000 transactions scanned
   * (the answer says what it charged). `scan.stoppedOn` says whether the whole history was scanned.
   */
  scan(request: ScanRequest, ctx: CallContext, signal?: AbortSignal) {
    const url = new URL("/v1/parsed-events/scan", this.rpcUrl);
    url.searchParams.set("api-key", this.apiKey);
    const body = {
      address: request.address,
      sortOrder: request.sortOrder,
      limit: request.limit,
      ...(request.tokenAccounts === undefined ? {} : { tokenAccounts: request.tokenAccounts }),
      ...(request.beforeSignature === undefined ? {} : { beforeSignature: request.beforeSignature }),
      ...(request.afterSignature === undefined ? {} : { afterSignature: request.afterSignature }),
      ...(request.paginationToken === undefined ? {} : { paginationToken: request.paginationToken }),
      match: request.match,
      returnShape: "transactions",
      budget: { maxScannedTransactions: request.maxScanned },
    };
    return this.http.request(
      {
        provider: PROVIDER,
        endpoint: "parsed-events/scan",
        url: url.toString(),
        method: "POST",
        body,
        query: body,
        ttlMs: this.ttl.history,
        schema: scanSchema,
        credits: page => page.scan.creditsCharged,
        estimate: 10 + Math.ceil(request.maxScanned / 1000),
      },
      ctx,
      signal,
    );
  }

  /**
   * Every token account of a mint: owner and raw amount only (data slice 32..72). On SPL Token the
   * `dataSize: 165` filter is needed: without it Helius pages through the whole program, returning
   * empty pages with a pagination key (seen live). Token-2022 accounts vary in size.
   */
  tokenAccountsPage(tokenProgram: string, mint: string, paginationKey: string | null, ctx: CallContext, signal?: AbortSignal) {
    return this.call(
      "getProgramAccountsV2",
      [
        tokenProgram,
        {
          encoding: "base64",
          filters: [
            ...(tokenProgram === "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" ? [{ dataSize: 165 }] : []),
            { memcmp: { offset: 0, bytes: mint } },
          ],
          dataSlice: { offset: 32, length: 40 },
          limit: 10_000,
          ...(paginationKey === null ? {} : { paginationKey }),
        },
      ],
      programAccountsSchema,
      () => 1,
      1,
      this.ttl.chain,
      ctx,
      signal,
    );
  }
}
