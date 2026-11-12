# Helius + standard Solana JSON-RPC: research notes

Access date for every URL below: **2026-11-12**.

Marking: **[VERIFIED]** = I loaded the official page (or its official machine-readable `.md` / `llms.txt` twin, or the official GitHub source) today and it says so. **[INFERRED]** = deduced, or from a non-official / indirect source (named). **[LIVE]** = observed in an unauthenticated call to the public Solana endpoint today (treated as verified observation, not as documented guarantee).

How pages were loaded: Helius docs publish a Markdown twin of every page (`https://www.helius.dev/docs/<path>.md`) and index files (`.../llms.txt`); those were fetched directly. `solana.com/docs/*` returned HTTP 429 (Vercel Security Checkpoint) on every attempt, so Solana facts come from the docs source repository `github.com/solana-foundation/solana-com` (the `.mdx` files that render solana.com/docs) and are marked accordingly. No API key was used; no key-gated endpoint was called.

Short URL prefixes used in tables: `H/` = `https://www.helius.dev/docs/`, `S/` = `https://github.com/solana-foundation/solana-com/blob/main/apps/docs/content/docs/en/`.

---

## 0. Headline findings (things that differ from what an older memory would say)

1. **Enhanced Transactions API is legacy / maintenance mode** and costs **100 credits per request**. Its successor is **Parsed Events** (`/v1/parsed-events/*`), **10 credits per request**, all plans. [VERIFIED] H/enhanced-transactions.md, H/parsed-events.md, H/billing/credits.md
2. **There is no `PUMP_FUN` source in the published enums.** The webhook transaction-types page lists only **`PUMP_AMM`** (types `CREATE_POOL`, `DEPOSIT`, `WITHDRAW`, `BUY`, `SELL`). The Enhanced Transactions API reference `source` enum contains neither `PUMP_FUN` nor `PUMP_AMM`. In Parsed Events, pump.fun shows up as `parsedData.protocol: "pump_fun"`, `programName: "pump"`, instruction names `buy`/`sell`/`create`/`create_v2` etc. [VERIFIED] H/webhooks/transaction-types.md, H/api-reference/enhanced-transactions/gettransactionsbyaddress.md, H/api-reference/parsed-events/scan.md
3. **`getTokenLargestAccountsV2` does not exist** in the Helius docs (404, and the string appears in no index). `getProgramAccountsV2`, `getTokenAccountsByOwnerV2`, `getTransactionsForAddress`, `getTransfersByAddress` do exist. [VERIFIED] H/api-reference/rpc/http/llms.txt; 404 at H/api-reference/rpc/http/gettokenlargestaccountsv2.md
4. **Wallet API is Beta, 100 credits per request for every endpoint**, and **identity + funded-by return 403 on the Free plan**. [VERIFIED] H/wallet-api/overview.md, H/billing/credits.md
5. **Plans changed**: Free $0 / 1M credits, Developer $49 / 10M, Business $499 / 100M, Professional $999 / 200M. [VERIFIED] H/billing/plans.md
6. **Public Solana endpoint**: docs now name it `https://api.mainnet.solana.com`; `api.mainnet-beta.solana.com` still answers [LIVE]. `getTokenLargestAccounts` is rate-limited to zero there (`x-ratelimit-method-limit: 0`, HTTP 429) [LIVE].
7. **Official docs contradict themselves** in four places that matter for cost and reliability (details in "Could not confirm"): credit cost of `getTransaction`/`getSignaturesForAddress` (1 vs 10), plan gating of `getTransactionsForAddress`, webhook retry policy (3 tries/1 s vs "24-hour exponential backoff"), and SOL mint notation in Wallet History.

---

## 1. Helius RPC: plans, credits, rate limits, history depth, Helius-only methods

### 1.1 Plans

| Item | Free | Developer | Business | Professional | Source | Status |
|---|---|---|---|---|---|---|
| Price / month (USD) | $0 | $49 | $499 | $999 | H/billing/plans.md | [VERIFIED] |
| Monthly credits | 1M | 10M | 100M | 200M | H/billing/plans.md, H/billing/credits.md | [VERIFIED] |
| RPC rate limit | 10 req/s | 50 req/s | 200 req/s | 500 req/s | H/billing/rate-limits.md | [VERIFIED] |
| DAS & Enhanced APIs | 2 req/s | 10 req/s | 50 req/s | 100 req/s | H/billing/rate-limits.md | [VERIFIED] |
| Wallet API (all endpoints, shared) | 2/s | 10/s | 50/s | 100/s | H/billing/rate-limits.md | [VERIFIED] |
| `getProgramAccounts` special limit | 5/s | 25/s | 50/s | 75/s | H/billing/rate-limits.md | [VERIFIED] |
| Max webhooks | 5 | 50 | 50 | 50 | H/billing/rate-limits.md | [VERIFIED] |
| Addresses per webhook | 100k | 100k | 100k | 100k | H/billing/rate-limits.md | [VERIFIED] |
| LaserStream WSS standard Solana methods | yes | yes | yes | yes | H/billing/plans.md | [VERIFIED] |
| LaserStream WSS Helius extensions (`transactionSubscribe`, enhanced `accountSubscribe`) | no | yes | yes | yes | H/billing/plans.md | [VERIFIED] |
| LaserStream gRPC | no | Devnet | Devnet + Mainnet | Devnet + Mainnet | H/billing/plans.md | [VERIFIED] |
| LaserStream WSS concurrent connections | 5 | 150 | 250 | 1,000 | H/billing/rate-limits.md | [VERIFIED] |
| Parsed Streams concurrent connections / subs per connection | 5 / 25 | 10 / 25 | 50 / 25 | 50 / 25 | H/billing/rate-limits.md | [VERIFIED] |
| Autoscaling default / max extra credits per month | n/a | 0 (off) / 50M | 50M / 200M | "unlimited autoscaling" | H/billing/additional-credits.md, H/billing/llms.txt | [VERIFIED] |
| Support | Community | Chat | Priority chat | Slack/Telegram | H/billing/plans.md | [VERIFIED] |

- Additional credits: **$5 USD per million** on all plans (autoscaling for card plans, prepaid for crypto plans). [VERIFIED] H/billing/additional-credits.md. The pricing page (https://www.helius.dev/pricing, read through a summarising fetch tool) shows "Extra credits: Not offered" for Free. [INFERRED: tool summary of the official page, not raw text]
- Extra 100 RPS for $100/month: Professional only. [VERIFIED] H/billing/rate-limits.md
- "Agent" plan = Free plan features, signed up through CLI with a one-time $10 USDC payment. [VERIFIED] H/billing/plans.md
- RPC limits apply to all RPC methods combined; DAS limits are independent of RPC limits. [VERIFIED] H/faqs/rpc.md, H/faqs/das-api.md
- Out of credits → requests fail with **429 "max usage reached"** unless autoscaling/prepaid credits are present. [VERIFIED] H/faqs/billing.md
- Enterprise: custom. Dedicated nodes "start at $2,900/mo". [INFERRED: tool summary of https://www.helius.dev/pricing]

### 1.2 Credit cost per method

| Call | Credits | Source | Status |
|---|---|---|---|
| Standard RPC call (getAccountInfo, getMultipleAccounts, getTokenSupply, getTokenLargestAccounts, getTokenAccountsByOwner, getBalance …) | 1 | H/billing/credits.md; method list in H/api-reference/rpc/http/llms.txt | [VERIFIED] |
| `getProgramAccounts` | 10 | H/billing/credits.md | [VERIFIED] |
| `getProgramAccountsV2` | 1 | H/billing/credits.md | [VERIFIED] |
| `getTokenAccountsByOwnerV2` | 1 | H/api-reference/rpc/http/llms.txt | [VERIFIED] |
| `getTransaction`, `getSignaturesForAddress`, `getBlock`, `getBlocks`, `getBlockTime`, `getInflationReward` | **1** per H/billing/credits.md ("Historical data queries … cost 1 credit each") **but 10** per H/api-reference/rpc/http/llms.txt ("Credits Per Method" table) | both | **CONFLICT** between two official pages; see Could not confirm |
| `getSignatureStatuses` | 1 (credits page); "1 or 10 (10 if `searchTransactionHistory: true`)" (http llms.txt) | both | CONFLICT |
| `getTransactionsForAddress` (GTFA) | full: 10 credits per 100 returned txs, rounded up, 10 minimum (1,000 txs = 100); signatures-only: 10 flat regardless of count; failed responses free | H/billing/credits.md, H/rpc/gettransactionsforaddress.md | [VERIFIED] |
| `getTransfersByAddress` | 10 per request (max 100 transfers) | H/billing/credits.md | [VERIFIED] |
| DAS (any method: getAsset, getAssetBatch, getTokenAccounts, searchAssets …) | 10 | H/billing/credits.md | [VERIFIED] |
| Priority Fee API | 1 | H/billing/credits.md | [VERIFIED] |
| Parsed Events (parse, history, IDL) | 10 per request | H/billing/credits.md | [VERIFIED] |
| Parsed Events scan | 10 + 1 per history page scanned (page = up to 1,000 txs) | H/billing/credits.md, H/api-reference/parsed-events/scan.md | [VERIFIED] |
| Enhanced Transactions (legacy) | 100 per request | H/billing/credits.md | [VERIFIED] |
| Wallet API (identity, batch identity, balances, balance-at, history, transfers, funded-by) | 100 per request each | H/billing/credits.md | [VERIFIED] |
| Webhook event delivered | 1 per event, charged whether or not your endpoint succeeds | H/billing/credits.md, H/faqs/webhooks.md | [VERIFIED] |
| Webhook create / edit / delete | 100 per request | H/billing/credits.md | [VERIFIED] |
| Parsed Streams | 1 per delivered event | H/billing/credits.md | [VERIFIED] |
| LaserStream WSS / gRPC | 2 per 0.1 MB uncompressed | H/billing/credits.md | [VERIFIED] |
| ZK Compression | 10 (`getValidityProof` 100) | H/billing/credits.md | [VERIFIED] |

Batch limits: `getTransaction` max 100 items per JSON-RPC batch; GTFA and getTransfersByAddress: no batching; other historical methods 10 per batch. [VERIFIED] H/billing/rate-limits.md

### 1.3 Archival / history depth

| Claim | Source | Status |
|---|---|---|
| "Standard RPC plans provide access to all historical Solana data." Dedicated nodes keep ~48 h. | H/faqs/rpc.md | [VERIFIED] |
| Own archival system, "Data spans Solana genesis to present". | H/rpc/historical-data.md | [VERIFIED] |
| GTFA retention: Mainnet unlimited, Devnet 2 weeks, Testnet unsupported. Same table for the legacy enhanced history endpoint. | H/rpc/gettransactionsforaddress.md, H/enhanced-transactions/transaction-history.md | [VERIFIED] |
| `tokenAccounts` filter (GTFA, Enhanced history, Parsed Events history, Wallet history) cannot see token-account activity before slot **111,491,819 (~December 2022)** because token balances had no `owner` field. | H/rpc/gettransactionsforaddress.md, H/wallet-api/history.md | [VERIFIED] |
| Archival data included on every plan incl. Free. | https://www.helius.dev/pricing | [INFERRED: tool summary] |

### 1.4 Helius-specific RPC methods

| Method | Auth | Cost | Limits | Fields + exact meaning | Where it stops | Source | Status |
|---|---|---|---|---|---|---|---|
| `getTransactionsForAddress` (JSON-RPC POST `https://mainnet.helius-rpc.com/?api-key=`) | api-key query param | see 1.2 | up to 1,000 per call in both modes; `sortOrder` asc/desc; `paginationToken` "slot:position"; commitment finalized (default) or confirmed, no processed; filters: `slot`, `blockTime` (gte/gt/lte/lt, `eq` only for blockTime), `signature`, `status` (succeeded/failed/any), `tokenAccounts` (none default / balanceChanged / all), `tokenTransfer` {with, direction, mint, amount (raw)}; `encoding` json/jsonParsed/base58/base64; `maxSupportedTransactionVersion` (omitted = legacy only; set 1 for legacy+v0+v1) | signatures mode: `signature`, `slot`, `transactionIndex` (0-based index in block), `err`, `memo`, `blockTime` (unix s or null), `confirmationStatus`. full mode: `slot`, `transactionIndex`, `blockTime`, `transaction`, `meta` (same shape as getTransaction). `paginationToken` null = end | One address per request, no batch. tokenAccounts filter blind before Dec 2022. A published list of core addresses is special-cased: System Program, Compute Budget, Memo and Vote are slot-scan only (max 100 slots, not indexed); BPF loaders, Config, sysvars etc. return empty; Stake, Address Lookup Table, BPF Upgradeable Loader go to the old archival. The Token programs and pump programs are not on that list. Raw, not parsed. | H/rpc/gettransactionsforaddress.md, H/api-reference/rpc/http/gettransactionsforaddress.md | [VERIFIED] |
| plan gating of GTFA | | | | H/api-reference/rpc/http/llms.txt says "Developer plan+ only"; the guide, credits page and plans page do not gate it; pricing page summary said "not gated by plan" | | | **CONFLICT** |
| `getTransfersByAddress` | same | 10 / request | 1–100 per call (default 100); `paginationToken`; `sortOrder`; params `with`, `direction` in/out/any, `mint`, `solMode` merged (default) / separate, `filters` amount/blockTime/slot | `signature`, `slot`, `blockTime`, `type` (transfer, mint, burn, wrap, unwrap, changeOwner, withdrawWithheldFee), `fromUserAccount`/`toUserAccount` (owner wallets, null when side missing), `fromTokenAccount`/`toTokenAccount` (omitted for native SOL), `mint`, `amount` (raw string), `decimals`, `uiAmount` (string), `confirmationStatus`, `transactionIdx`, `instructionIdx`, `innerInstructionIdx`; Token-2022 fee rows add `feeAmount`, `feeUiAmount` | **Developer plan or higher.** Failed txs excluded; "hidden SOL movements inferred only from balance changes are not supported in V1" (so a pump.fun sell payout that is not a transfer instruction would be missing); pass owner wallet, not ATA; no batching | H/rpc/gettransfersbyaddress.md | [VERIFIED] |
| `getProgramAccountsV2` | same | 1 | `limit` 1–10,000; `paginationKey`; `changedSinceSlot`; filters `dataSize`, `memcmp`; encodings base58/base64/base64+zstd/jsonParsed | `result.accounts[] {pubkey, account{lamports, owner, data, executable, rentEpoch, space}}`, `result.paginationKey` (null = end; fewer than limit does NOT mean end) | | H/api-reference/rpc/http/llms.txt | [VERIFIED] |
| `getTokenAccountsByOwnerV2` | same | 1 | cursor pagination, `changedSinceSlot` | | | H/api-reference/rpc/http/llms.txt | [VERIFIED] |
| `getTokenLargestAccountsV2` | | | | **NOT FOUND** (404; absent from all indexes) | | H/api-reference/rpc/http/gettokenlargestaccountsv2.md | [VERIFIED absent] |
| `getTokenAccounts` | this is a DAS method, see section 2 | | | | | | |

Endpoints: Mainnet `https://mainnet.helius-rpc.com/?api-key=KEY`; Gatekeeper `https://beta.helius-rpc.com/?api-key=KEY` (same key, same methods, same price, mainnet only, lower latency); Devnet `https://devnet.helius-rpc.com/?api-key=KEY`. [VERIFIED] H/api-reference/endpoints.md, H/llms.txt

---

## 2. Helius DAS API

Endpoint: JSON-RPC POST to `https://mainnet.helius-rpc.com/?api-key=KEY`; params are a named object. All DAS methods cost **10 credits**. DAS rate limit bucket (2/10/50/100 req/s). "DAS API methods return up to 1,000 records per call." Pages start at 1. [VERIFIED] H/billing/credits.md, H/das/pagination.md, H/api-reference/das/llms.txt

| Method | Cost | Limits / pagination | Fields + exact meaning (fungible SPL token) | Where it stops | Source | Status |
|---|---|---|---|---|---|---|
| `getAsset` `{id, options:{showFungible, showUnverifiedCollections, showCollectionMetadata}}` | 10 | single asset | `interface`; `id` = mint; `content.json_uri`, `content.files[]`, `content.metadata {name, symbol, description, token_standard, attributes}`, `content.links`; `authorities[] {address, scopes[]}` ("List of authorities associated with the asset"); `compression{…}`; `grouping[]`; `royalty{…}`; `creators[] {address, share, verified}`; `ownership {frozen, delegated, delegate, ownership_model, owner}`; `supply {print_max_supply, print_current_supply, edition_nonce}` (NFT edition supply, not token supply); **`mutable`** ("Whether the asset is mutable"); `burnt`; **`token_info {supply` ("Total token supply", raw integer)`, decimals, token_program, mint_authority, freeze_authority, symbol, price_info {price_per_token, currency}}`**; `mint_extensions` (only for Token-2022 mints, parsed extensions e.g. `transfer_fee_config`) | `price_info` only for "the top 10k tokens by 24h volume"; price cached up to 600 s; currency shown as "USDC". The API reference schema does not list `price_info`/`symbol` under `token_info`; they appear only in guide snippets. The reference example is an NFT. `mutable` semantics for a Token-2022 mint with on-mint metadata are not documented. | H/api-reference/das/getasset.md, H/das/get-tokens.md, H/das/fungible-token-extension.md, H/faqs/das-api.md | [VERIFIED] |
| `getAssetBatch` `{ids:[…]}` | 10 per request | up to 1,000 ids | array of the getAsset shape | | H/api-reference/das/llms.txt | [VERIFIED] |
| `getTokenAccounts` `{mint | owner, page, limit, cursor, before, after, options:{showZeroBalance}}` | 10 per request | up to 1,000 per call (general DAS rule); page-based or cursor | `total` ("number of results found for the request", i.e. this page), `limit`, `page` or `cursor`, `last_indexed_slot` ("All data up to and including this slot is guaranteed to have been indexed"), `token_accounts[] {address` (token account)`, mint, owner` (wallet)`, amount` (raw integer "Number of tokens in the account")`, delegated_amount, frozen, burnt}` | No "total holders" count across pages. Page-based pagination gets slow on big sets; keyset only when sorting by id. Indexing latency "2–3 seconds". | H/api-reference/das/gettokenaccounts.md, H/das/get-tokens.md | [VERIFIED] |
| `searchAssets` `{ownerAddress (required), tokenType (required: fungible / nonFungible / regularNft / compressedNft / all), page, limit, sortBy, …, options:{showNativeBalance, showZeroBalance, showGrandTotal …}}` | 10 per request | up to 1,000 per call | items in getAsset shape; for fungibles `token_info` adds per-owner `balance`, `associated_token_address`, `price_info.total_price` | It is owner-centric: not a way to list holders of a mint | H/api-reference/das/searchassets.md, H/das/fungible-token-extension.md | [VERIFIED] |

### How to list ALL holders of a mint, and cost

| Option | Calls for ~2,300 token accounts | Credits | Notes | Status |
|---|---|---|---|---|
| DAS `getTokenAccounts {mint, limit:1000, cursor}` | 3 | 3 × 10 = **30** | Returns owner + raw amount directly. Docs: "you can query by `mint` alone to list every account holding a token across all owners". | [VERIFIED] H/das/get-tokens.md, H/das/pagination.md |
| `getProgramAccountsV2` on the token program with memcmp(mint) | 1 call of up to 10,000 (possibly a 2nd call until `paginationKey` is null) | **1–2** | Must decode token account bytes yourself (or `jsonParsed`). Must query the right program (Token vs Token-2022: pump.fun mints seen today are Token-2022). | cost/limit [VERIFIED] H/billing/credits.md, H/api-reference/rpc/http/llms.txt; "possibly a 2nd call" [INFERRED] |
| standard `getProgramAccounts` with filters | 1 | **10** | 5/25/50/75 req/s special limit | [VERIFIED] H/billing/credits.md |
| `getTokenLargestAccounts` | 1 | 1 | top 20 token accounts only; returns token-account addresses, not owners | [VERIFIED] H/faqs/das-api.md, S/rpc/http/gettokenlargestaccounts.mdx |

Zero-balance token accounts: DAS hides them unless `options.showZeroBalance` is set [VERIFIED param exists, H/api-reference/das/gettokenaccounts.md]; default value not stated on the page [NOT FOUND].

---

## 3. Parsed transactions: Parsed Events (current) and Enhanced Transactions (legacy)

### 3.1 Parsed Events (recommended by Helius for new builds)

Base `https://mainnet.helius-rpc.com`, auth `?api-key=`, **mainnet only** (per SDK README), all plans incl. Free, 10 credits/request. Request bodies reject unknown fields. [VERIFIED] H/parsed-events.md, H/parsed-events/quickstart.md, https://github.com/helius-labs/helius-sdk/blob/main/README.md

| Endpoint | Cost | Limits | Fields + exact meaning | Where it stops | Source | Status |
|---|---|---|---|---|---|---|
| `POST /v1/parsed-events/transactions` body `{transactions:[sig…], commitment, rawTransaction}` | 10 / request | max 100 signatures; commitment confirmed (default) or finalized | array of `TransactionResult` in input order: `signature`, `parserStatus` OK/ERROR, `parsed` or `parserError {code,message}`, optional `rawTransaction` | missing txs come back as item-level ERROR | H/parsed-events/quickstart.md | [VERIFIED] |
| `POST /v1/parsed-events/transaction-history` body `{address (required), limit, paginationToken, beforeSignature, afterSignature, sortOrder, commitment, status, tokenAccounts, rawTransaction, slot{gt,gte,lt,lte}, time{…}}` | 10 / request | `limit` 1–100 (default 100); `status` default **succeeded** (pass `any` for failed too); `tokenAccounts` default **none** | `{data: TransactionResult[], paginationToken}`; missing token = end | no server-side type/program filter; one address per call; program-wide history not supported | H/parsed-events/quickstart.md, H/parsed-events/guides/fetch-pumpfun-mints.md | [VERIFIED] |
| `POST /v1/parsed-events/scan` body = history fields + `match {programs:[{programId, instructions[], discriminators[], scope}], mints:[{mint, scope}]}`, `returnShape` transactions/signatures/count, `budget.maxScannedTransactions` | 10 + 1 per history page scanned (≤1,000 txs/page); default budget 10,000 txs ⇒ ≤ 20 credits; response reports `scan.creditsCharged` | up to 20 programs, 20 mints, 50 instruction names per program; `limit` 1–100 (transactions shape only); budget 1–10,000 | `data`, `paginationToken`, `scan {stoppedOn: windowEnd/limit/budget/deadline, scannedTransactions, matchedTransactions, scannedThrough{slot,blockTime}, creditsCharged}` | a partial scan is still HTTP 200, keep calling while `paginationToken` is present; 503 at capacity; native SOL pseudo-mint match "catches SOL a program pays out without a transfer instruction, such as a Pump.fun sell" | H/api-reference/parsed-events/scan.md | [VERIFIED] |
| `GET /v1/parsed-events/idl/{programId}` and `/idl/{programId}/{slot}` | 10 | | IDL versions / IDL at slot | | H/parsed-events.md | [VERIFIED] |

`parsed` object: `slot`, `blockTime` (unix or null), `fee` (lamports), `feePayer` (first account key), `transactionStatus` OK/ERROR, `error`, `decodedError {instructionIndex, programId, programName, code, name, msg}`, `nativeTransfers[] {fromUserAccount, toUserAccount, amount (lamports)}` (System `transfer`, `create_account`, plus synthetic `close_account` SOL), `tokenTransfers[] {fromUserAccount, toUserAccount, fromTokenAccount, toTokenAccount, rawTokenAmount (raw integer), decimals, tokenStandard, mint}` (transfer, transfer_checked, transfer_checked_with_fee, burn, burn_checked, mint_to, mint_to_checked; zero-amount omitted), `summary {type, description, parsedData}` or null, `instructions[] {instructionIndex, innerInstructionIndex, stackHeight, programId, rawAccounts[], rawData, summary, programName, instructionName, decoded{args, accounts[{name,pubkey,isSigner,isWritable}]}}`. Summary types currently: `add_liquidity`, `create_account`, `create_token_account`, `remove_liquidity`, `swap`, `transfer`. Swap amounts in `parsedData` are venue-reported, not what the wallet actually received. [VERIFIED] H/parsed-events/parsed-response.md

Pump.fun / PumpSwap specifics [VERIFIED] H/api-reference/parsed-events/scan.md, H/parsed-streams.md, H/parsed-events/guides/fetch-pumpfun-mints.md:
- Program IDs printed in the docs: Pump.fun `6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P`, PumpSwap `pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA`.
- Instruction names: `buy`, `sell`, variants `buy_exact_sol_in`, `buy_v2`, `sell_v2`; launches via `create` and `create_v2`. "List every instruction name you want to match." Confirm names with Parsed Streams `describeProgram`.
- Docs example of a buy: `summary.parsedData {type:"swap", protocol:"pump_fun", kind:"buy", in_amount, actual_out_amount, input_mint, output_mint, inner_swaps:[]}`, `programName:"pump"`, fee program `programName:"pump_fees"`. The `protocol` value for PumpSwap is **NOT FOUND** in the docs.
- One token's trades: scan with `address = <MINT>` and `match.programs = [{programId: pump, instructions:[buy,sell]}]`.
- A deployer's launches: page the wallet's history and pick `create`/`create_v2` (guide), or scan the wallet with those instruction names.
- "an unrecognized build of the Pump.fun program would otherwise show up as `mint: null`, with only `rawData` and `rawAccounts`": always check `decoded` is present.

### 3.2 Enhanced Transactions API (legacy, maintenance mode, 100 credits/request)

| Endpoint | Limits | Fields | Where it stops | Source | Status |
|---|---|---|---|---|---|
| `POST https://mainnet.helius-rpc.com/v0/transactions?api-key=` body `{transactions:[…]}` | up to 100 signatures; commitment finalized (default) / confirmed | array of: `description`, `type`, `source`, `fee` (lamports), `feePayer`, `signature`, `slot`, `timestamp`, `nativeTransfers[] {fromUserAccount,toUserAccount,amount (lamports)}`, `tokenTransfers[] {fromUserAccount,toUserAccount,fromTokenAccount,toTokenAccount,tokenAmount (decimal-adjusted),mint,tokenStandard}`, `accountData[] {account,nativeBalanceChange,tokenBalanceChanges[{mint,rawTokenAmount{tokenAmount,decimals},tokenAccount,userAccount}]}`, `events {…}`, `transactionError` | "not receiving new parser types or feature work" | H/enhanced-transactions/parse-transactions.md, H/webhooks.md, H/parsed-events/guides/migrate-from-enhanced-transactions.md | [VERIFIED] |
| `GET https://mainnet.helius-rpc.com/v0/addresses/{address}/transactions?api-key=` | `limit` 1–100 (default 10); `before-signature` / `after-signature`; `sort-order`; `type`, `source` filters; `token-accounts` none (default)/balanceChanged/all; `gt/gte/lt/lte-time` or `-slot` (cannot mix time and slot) | same item shape | Type filtering is done at runtime over ~50 txs at a time; when nothing matches it returns an **error containing a continuation signature** that you must feed back. FAQ: "If a transaction type isn't yet supported, it may not appear in results." | H/enhanced-transactions/transaction-history.md, H/faqs/enhanced-transactions.md | [VERIFIED] |

Note: docs now show host `mainnet.helius-rpc.com` for `/v0/*`; the older `api.helius.xyz` host is not mentioned on these pages (Wallet API still uses `api.helius.xyz`). [VERIFIED] same pages

`type` / `source` values relevant to pump.fun:
- Webhook transaction-types page (the list FAQ calls "the full list of supported types"): source **`PUMP_AMM`** → `CREATE_POOL`, `DEPOSIT`, `WITHDRAW`, `BUY`, `SELL`. No `PUMP_FUN`. [VERIFIED] H/webhooks/transaction-types.md
- API reference `source` enum for the history endpoint: 90-odd values (JUPITER, RAYDIUM, ORCA, SYSTEM_PROGRAM, SOLANA_PROGRAM_LIBRARY, …) with **neither PUMP_FUN nor PUMP_AMM**. `type` enum includes SWAP, TRANSFER, TOKEN_MINT, BURN, CREATE_POOL, DEPOSIT, WITHDRAW, UNKNOWN but **not BUY / SELL**. [VERIFIED] H/api-reference/enhanced-transactions/gettransactionsbyaddress.md
- Whether the live API returns `source: "PUMP_FUN"` for bonding-curve trades: **could not confirm** (not in docs; cannot call the key-gated API).

Known gaps (all [VERIFIED] on the pages named): TOKEN_MINT "only triggers for specific programs like Candy Machine V1, and Solana Program Library" (H/faqs/webhooks.md); unsupported types fall to UNKNOWN or go missing under a type filter (H/faqs/enhanced-transactions.md); ATA activity before Dec 2022 missing with token-accounts filter (H/enhanced-transactions/transaction-history.md).

---

## 4. Webhooks and streaming

### 4.1 Webhooks

| Item | Value | Source | Status |
|---|---|---|---|
| Management API | `POST/GET https://mainnet.helius-rpc.com/v0/webhooks?api-key=`; `GET/PUT/PATCH/DELETE …/v0/webhooks/{webhookID}`; PATCH `{active:true|false}` toggles | H/api-reference/webhooks/llms.txt | [VERIFIED] |
| Create params | `webhookURL` (public HTTPS, no localhost), `webhookType` enhanced / raw / discord / enhancedDevnet / rawDevnet / discordDevnet, `accountAddresses` (max 100,000), `transactionTypes` (empty = all), `authHeader`, `encoding`, `txnStatus` | H/api-reference/webhooks/llms.txt, H/faqs/webhooks.md | [VERIFIED] |
| Types | Enhanced (parsed, filter by transaction type), Raw (all txs for the addresses, no type filter, lower latency, includes failed txs), Discord | H/webhooks.md, H/faqs/webhooks.md | [VERIFIED] |
| Enhanced webhooks and failed txs | "Enhanced webhooks do not send failed transactions, but raw webhooks do" | H/faqs/webhooks.md | [VERIFIED] |
| Limits | 5 webhooks Free, 50 on paid; 100,000 addresses per webhook | H/billing/rate-limits.md | [VERIFIED] |
| Cost | 1 credit per event sent (even if your endpoint fails); 100 credits per create/edit/delete (also from dashboard) | H/billing/credits.md, H/faqs/webhooks.md | [VERIFIED] |
| Ack | must return `200` within **1 second** | H/faqs/webhooks.md | [VERIFIED] |
| Retries | FAQ: retried on 5xx, 4xx except 403, timeout, connection/DNS error; "up to **3 times** with a **1-second gap**"; "If all retry attempts fail, the event is **permanently lost**"; custom policies for enterprise. | H/faqs/webhooks.md | [VERIFIED] |
| Retries (conflicting page) | "24-hour retry with exponential backoff" | H/api-reference/webhooks/llms.txt (last_updated 2026-05-18) | [VERIFIED text; CONFLICTS with FAQ] |
| Delivery semantics | at-least-once at best: "Helius may deliver the same webhook event multiple times"; dedupe on signature | H/faqs/webhooks.md | [VERIFIED] |
| Authenticity | Helius echoes your `authHeader` value in the `Authorization` header. No signature/HMAC scheme is documented. | H/faqs/webhooks.md | [VERIFIED] |
| Auto-disable | ≥95% failure rate over 7 days (paid) or 24 h (Free), checked every 4 h; 24 h grace after re-enable; email on Dev+ | H/webhooks.md | [VERIFIED] |
| Latency | "200-500ms from confirmation" | H/api-reference/webhooks/llms.txt | [VERIFIED] |
| Payload | enhanced = JSON array of enhanced transactions (shape in `helius-webhook-enhanced-payload.json`) | H/webhooks.md | [VERIFIED] |
| Status | Enhanced Transaction Webhooks are "succeeded" by Parsed Streams for new builds; webhooks themselves are not marked deprecated | H/webhooks.md | [VERIFIED] |

No replay/backfill for missed webhook events is documented [NOT FOUND]; recovery has to be a history poll (GTFA / Parsed Events with `slot.gt` or `afterSignature`). [INFERRED]

### 4.2 Streaming alternatives

| Product | Plan | Cost | Notes | Source | Status |
|---|---|---|---|---|---|
| LaserStream WebSocket, standard Solana subscriptions (`accountSubscribe`, `logsSubscribe`, `signatureSubscribe`, `programSubscribe` …) at `wss://mainnet.helius-rpc.com/?api-key=` | all plans | 2 credits / 0.1 MB | 10-minute inactivity timer, ping every minute | H/api-reference/endpoints.md, H/billing/credits.md | [VERIFIED] |
| LaserStream WebSocket Helius extensions (`transactionSubscribe`, enhanced `accountSubscribe`), formerly "enhanced websockets" | Developer, Business, Professional | 2 credits / 0.1 MB | | H/billing/plans.md | [VERIFIED] |
| Parsed Streams (`parsedTransactionSubscribe`) at `wss://beta.helius-rpc.com/?api-key=` | all plans incl. Free | 1 credit / delivered event | decoded instructions, server-side filter by program / account / instruction name; successor of enhanced webhooks | H/parsed-streams.md, H/billing/credits.md | [VERIFIED] |
| LaserStream gRPC | Mainnet: Business, Professional; Devnet: Developer+ | 2 credits / 0.1 MB | up to 48-hour historical replay, multi-node failover; 10 (Business) / 100 (Professional) connections; 10M pubkeys | H/llms.txt, H/billing/rate-limits.md | [VERIFIED] |

---

## 5. Helius Wallet API (Beta)

Base URL `https://api.helius.xyz`. Auth: `?api-key=` **or** header `X-Api-Key`. "The Wallet API is in Beta. Endpoints and response formats may change." Every request 100 credits. Rate limit shared across all Wallet endpoints: 2/10/50/100 req/s. [VERIFIED] H/wallet-api/overview.md, H/billing/credits.md, H/billing/rate-limits.md

| Endpoint | Free plan | Limits | Fields + exact meaning | Where it stops | Source | Status |
|---|---|---|---|---|---|---|
| `GET /v1/wallet/{wallet}/identity` | **403** | accepts address, `.sol` (SNS) or ANS domain (mainnet only) | `address`, `type` ("Type of entity", e.g. `exchange`, `wallet`), `name` (e.g. "Binance 1"), `category` (e.g. "Centralized Exchange"), `tags[]` | **404** `{error:"No identity information available for this address", code:404}` when unlabeled; domain resolutions cached up to 2 h | H/wallet-api/identity.md, H/api-reference/wallet-api/identity.md | [VERIFIED] |
| `POST /v1/wallet/batch-identity` body `{addresses:[…]}` | **403** | up to 100 entries per request; order preserved | array of identity objects; domain inputs add `inputDomain`; unresolvable domain → `{address:null, type:"unknown", inputDomain, unresolved:true}` | The docs do not show what an unlabeled **address** looks like inside a batch response | H/wallet-api/identity.md | [VERIFIED] |
| `GET /v1/wallet/{wallet}/funded-by` | **403** | one wallet per call | `funder` (address that sent the first SOL transfer), `funderName` (label or null), `funderType` (category or null), `mint` (native SOL pseudo-mint `So1…1111`), `symbol` (always SOL), `amount` (SOL, decimal), `amountRaw` (lamports string), `decimals` 9, `date` ISO 8601, `signature`, `timestamp` unix s, `slot`, `explorerUrl` (orbmarkets.io link) | Limitations quoted: "only tracks the **first SOL transfer**"; wallets created via airdrop / program initialization have no data; "the **immediate** funder, not necessarily the ultimate source"; "**Historical data is only available for wallets created after this feature was deployed.**" (deployment date NOT FOUND). 404 `{error:"No funding transaction found", code:404}`. | H/wallet-api/funded-by.md | [VERIFIED] |
| `GET /v1/wallet/{wallet}/history` | available | `limit` 1–100 (default 100); `before` = `pagination.nextCursor`; `after`; `type` filter; `tokenAccounts` default balanceChanged | `data[] {signature, timestamp (unix s, may be null if very recent), slot, fee (SOL, decimal), feePayer, error, balanceChanges[{mint, amount (decimal-adjusted, signed), decimals}]}`, `pagination {hasMore, nextCursor}` | built on Enhanced Transactions; no raw amounts; pre-Dec-2022 ATA gap; SOL mint notation inconsistent in docs | H/wallet-api/history.md | [VERIFIED] |
| `GET /v1/wallet/{wallet}/transfers` | available | `limit` 1–100 (default 50); `cursor` | `data[] {signature, timestamp, direction in/out, counterparty (sender for in, recipient for out), mint, symbol (may be null), amount (decimal), amountRaw (string), decimals}`, `pagination` | no server-side mint/direction filter (filter client-side) | H/wallet-api/transfers.md | [VERIFIED] |
| `GET /v1/wallet/{wallet}/balances` | available | 100 tokens per page; `showNfts` max 100 first page only | `balances[] {mint, symbol, name, balance (decimal), decimals, pricePerToken, usdValue, logoUri, tokenProgram}`, `nfts[]`, `totalUsdValue` (current page only), `pagination {page, limit, hasMore}` | prices are hourly estimates, may be null | H/wallet-api/balances.md, H/llms.txt | [VERIFIED] |
| `GET /v1/wallet/{wallet}/balance-at` | available | | balance (decimal string) + `balanceRaw` at a timestamp/slot | page not read in detail | H/wallet-api/overview.md | [VERIFIED existence only] |

Mind the `funderType` inconsistency: the response field note and code samples use short values (`exchange`, `defi-protocol`, `flagged`), while the "Supported funder types" table lists the long category names ("Centralized Exchange", …). The docs do not give an authoritative enum. [VERIFIED both appear] H/wallet-api/funded-by.md

### Labels: coverage, categories, source, citation

- **Source of the labels**: "This endpoint uses the same identity system that powers Orb, the Helius Solana block explorer" (https://orbmarkets.io). Categories are "powered by the Orb identity database". [VERIFIED] H/wallet-api/identity.md
- **Coverage**: "32,500+ labels (human-readable primary names, including 3,000+ programs) and 21.5M+ tags (categorical properties like 'Binance deposit address' or 'Seeker Phone')", "continuously growing". [VERIFIED] H/wallet-api/identity.md
- **Account categories** (verbatim list): Centralized Exchange, Cross-chain Bridge, DeFi, Key Opinion Leader, Market Maker, Trading Firm, Validator, Treasury, DAO, NFT, Stake Pool, Multisig, Oracle, Game, Payments, Tools, Airdrop, Governance, Authority, Jito, Memecoin, Casino & Gambling, DePIN, Proprietary AMM, Restaking, Vault, Fees, Fundraise, Genesis Block Distribution, Non-Circulating Supply, Transaction Sending, System, X402, Other. **Malicious**: Exploiter, Hackers & Scams; Hacker; Rugger; Scammer; Spam. **Program categories**: Swap, DeFi, Borrow Lend, NFT, Staking, Bridge, Aggregator, Perpetuals, Oracle, Launchpad, Governance, Game or Casino, Prediction Market, Payments, Privacy, Compression, Infrastructure, Tools, RWA, DePIN, DeSci, Airdrop, Web3, Native, Proprietary AMM, Trading Sniper, Arbitrage or Sandwich Bot, Spam, Other. The funded-by page additionally names "Trading App/Bot". [VERIFIED] H/wallet-api/identity.md, H/wallet-api/funded-by.md
- No explicit "liquidity pool" category: pools would fall under DeFi / Proprietary AMM / Vault, or be unlabeled. [INFERRED from the category list]
- **How labels must be cited**: the docs and the Terms contain **no attribution or citation requirement** for labels. NOT FOUND. A defensible practice is to store and show the provenance yourself ("label: Helius Wallet API / Orb identity database, retrieved <date>"). [INFERRED]
- Methodology, confidence scores, last-updated timestamps per label: NOT FOUND. Docs say "Identity data changes infrequently. Cache locally to reduce API calls." and for funded-by "A wallet's funding source never changes. Cache this data permanently". [VERIFIED] H/wallet-api/identity.md, H/wallet-api/funded-by.md

---

## 6. Helius terms of service

Document: "Cloud Services Agreement", https://www.helius.dev/terms, "Last Updated: September 28, 2026". [VERIFIED: raw HTML fetched and text-extracted]

| Topic | What the terms say | Status |
|---|---|---|
| Licence scope | Non-exclusive, non-transferable licence "to access and use the features and functions of the Services … Such use is limited to Customer's business purposes, **including integration of the Services into Customer's own products and services**." | [VERIFIED] |
| Restrictions (sec. 3.2) | Customer will not "(ii) … sell, resell, sublicense, rent, distribute, or provide the Services to third parties except as expressly authorized; (iii) remove proprietary notices; (iv) copy, modify, or create derivative works of the Services; … (vii) use the Services to develop a competing service; … (xi) use or access the Services in any personal, household, or familial capacity, or for any purpose other than a lawful business purpose." | [VERIFIED] |
| IP | "Helius IP" = "the Services, software, Documentation, websites, technology"; no right "to obtain possession of any source code, data, or other technical material relating to the Services". | [VERIFIED] |
| Displaying / caching / storing / redistributing API output (incl. labels) | **No clause addresses API output data specifically**: no caching limit, no storage limit, no display or attribution requirement, no explicit redistribution grant. NOT FOUND. | [VERIFIED absent by keyword scan of the full text: cache, store, redistribut, display, attribut, label, output] |
| Reading of the above | Showing Helius-derived data inside your own product fits "integration … into Customer's own products". Exposing a raw pass-through of Helius responses or a bulk export of the label database to third parties risks "resell / distribute / provide the Services to third parties" and "competing service". On-chain facts are public; the identity labels are Helius' curated dataset, so bulk redistribution of labels is the sensitive part. Ask Helius in writing if labels will be re-served through your own API. | [INFERRED: my interpretation, not legal advice] |
| Changes | Terms can change; effective 30 days after the "Last Updated" date or on acceptance. | [VERIFIED] |
| Docs-level guidance | Docs actively recommend caching identity and funding results (see section 5). | [VERIFIED] |

---

## 7. Standard Solana JSON-RPC

Source for this section: docs source repo (rendered pages at `https://solana.com/docs/rpc/http/<method>` returned 429). Live observations from `https://api.mainnet-beta.solana.com` (apiVersion 4.4.0).

| Method | Limits | Fields + exact meaning | Where it stops | Source | Status |
|---|---|---|---|---|---|
| `getAccountInfo(pubkey, {encoding, dataSlice, commitment, minContextSlot})` | encodings base58, base64, base64+zstd, binary, jsonParsed; jsonParsed "Falls back to `[data, "base64"]` if no parser found" | `context {apiVersion, slot}`, `value {lamports, owner, data, executable, rentEpoch, space}`. For a mint with jsonParsed: `data.program` (`spl-token-2022` observed), `data.parsed.type:"mint"`, `data.parsed.info {decimals, supply (raw string), isInitialized, mintAuthority (null = revoked), freezeAuthority (null = none), extensions[]}`; Token-2022 pump mint showed extensions `metadataPointer` and `tokenMetadata {name, symbol, uri, updateAuthority, mint, additionalMetadata}` | value null if account missing | S/rpc/http/getaccountinfo.mdx; live call | [VERIFIED source] + [LIVE] |
| `getTokenLargestAccounts(mint)` | "Returns the 20 largest token accounts for an SPL Token mint"; "Array of up to 20" | `value[] {address (token account), amount (raw string), decimals, uiAmount, uiAmountString}` | **top 20 only**, token accounts not owners; **public endpoint: HTTP 429, `x-ratelimit-method-limit: 0`, `retry-after: 10`, body code 429 "Too many requests for a specific RPC call" on two attempts 12 s apart**, i.e. effectively disabled there | S/rpc/http/gettokenlargestaccounts.mdx; live call | [VERIFIED source] + [LIVE] |
| `getTokenSupply(mint)` | | `value {amount (raw string), decimals, uiAmount (float), uiAmountString}` | | S/rpc/http/gettokensupply.mdx; live | [VERIFIED source] + [LIVE] |
| `getProgramAccounts(programId, {filters, dataSlice, encoding, withContext, sortResults, …})` | "Filter results using **up to 4 filter objects**"; filter types `memcmp {offset, bytes, encoding}`, `dataSize`, `tokenAccountState`; dataSlice only with base58/base64/base64+zstd/binary | array of `{pubkey, account{lamports, owner, data, executable, rentEpoch, space}}` | No pagination in the standard method. The official page does **not** say whether public endpoints disable it (NOT FOUND). **Live: a mint-filtered call against the Token-2022 program returned HTTP 200 with 5 accounts** on the public endpoint (headers `x-ratelimit-method-limit: 10`). Whether large mints or the legacy Token program work there was not tested. | S/rpc/http/getprogramaccounts.mdx; live | [VERIFIED source] + [LIVE] |
| `getSignaturesForAddress(address, {limit, before, until, commitment, minContextSlot})` | `limit` "between 1 and 1,000", default 1000; `before` = start searching backwards from this signature; `until` = search until this signature; does not accept `processed` | array "ordered from **newest** to **oldest**": `signature`, `slot`, `err`, `memo`, `blockTime`, `confirmationStatus`; live response also has `transactionIndex` | Only txs that reference the address itself (ATA activity is not included: stated by Helius, H/rpc/historical-data.md). Paginate by passing the last signature as `before`. History depth depends on the node's archive (public endpoint depth NOT FOUND). | S/rpc/http/getsignaturesforaddress.mdx; live | [VERIFIED source] + [LIVE] |
| `getTransaction(sig, {encoding, commitment, maxSupportedTransactionVersion})` | encodings binary, base58, base64, json (default), jsonParsed; does not accept `processed`; `maxSupportedTransactionVersion` values 0, 1 ("Set it to `0` to fetch legacy and v0 transactions. Set it to `1` to also fetch" v1) | live keys: `blockTime, slot, version, transactionIndex, transaction {signatures, message {accountKeys[{pubkey,signer,writable,source}], instructions, addressTableLookups, recentBlockhash}}, meta {err, status, fee, preBalances, postBalances, preTokenBalances, postTokenBalances, innerInstructions, logMessages, computeUnitsConsumed, costUnits, rewards}` | Behaviour when `maxSupportedTransactionVersion` is omitted: Helius docs say omitting it (or 0) "fails on v1 transactions with JSON-RPC error -32015" (H/api-reference/rpc/http/llms.txt); the Solana page text for the omitted case was not read in full | S/rpc/http/gettransaction.mdx; live | [VERIFIED source] + [LIVE] |
| `getMultipleAccounts([pubkeys], cfg)` | "up to a maximum of 100" pubkeys | `value[]` aligned with input, same account object as getAccountInfo, null for missing | | S/rpc/http/getmultipleaccounts.mdx; live | [VERIFIED source] + [LIVE] |

### Public endpoint limits and restrictions

Source: S/references/clusters.mdx (source of https://solana.com/docs/references/clusters). [VERIFIED source repo]

- Endpoint named in the docs: **`https://api.mainnet.solana.com`** ("Solana Labs hosted API node cluster, backed by a load balancer; rate-limited"). The string `mainnet-beta` no longer appears in that file. `https://api.mainnet-beta.solana.com` still answered today [LIVE]; `api.mainnet.solana.com` answered `getHealth` with 200 [LIVE].
- Mainnet rate limits: "Maximum number of requests per 10 seconds per IP: **100**"; "per IP for a single RPC: **40**"; "Maximum concurrent connections per IP: **40**"; "Maximum connection rate per 10 seconds per IP: **40**"; "Maximum amount of data per 30 seconds: **100 MB**".
- "Public endpoint rate limits are subject to change. The specific rate limits listed on this document are not guaranteed to be the most up-to-date."
- "The public RPC endpoints are not intended for production applications. Please use dedicated/private RPC servers when you launch your application … rate limits may change without prior notice. Likewise, high-traffic websites may be blocked without prior notice."
- "403 -- Your IP address or website has been blocked." "429 -- Your IP address is exceeding the rate limits. Slow down! Use the Retry-After HTTP response header".
- Live response headers on the public endpoint: `x-ratelimit-tier: free`, `x-ratelimit-method-limit` / `-remaining` (10 for getProgramAccounts, 0 for getTokenLargestAccounts), `x-ratelimit-rps-limit: 250`, `x-ratelimit-conn-limit: 40`, `x-ratelimit-connrate-limit: 40`, `x-ratelimit-pubsub-limit: 5`; on 429 `retry-after: 10`. [LIVE; undocumented, may change]

---

## 8. TypeScript clients

| Item | Finding | Source | Status |
|---|---|---|---|
| `helius-sdk` version | **3.4.1** (published 2026-11-10); Node >= 20; ships `.d.ts` via `exports` (typed) | https://registry.npmjs.org/helius-sdk, https://github.com/helius-labs/helius-sdk/blob/main/package.json | [VERIFIED] |
| Built on | `@solana/kit` since SDK 2.0.0 ("rewritten from the ground up … to use `@solana/kit` … replacing the dependency on `@solana/web3.js`"). **peerDependency `@solana/kit: ^6.9.0`**, plus `@solana-program/{stake,token,system,compute-budget}` | README + package.json | [VERIFIED] |
| Version tension | `@solana/kit` latest is **8.6.0**, so `^6.9.0` does not accept kit 8.x; meanwhile Helius docs advise "@solana/kit 8.0+" for v1 transactions. Using `helius-sdk` 3.4.1 pins a project to kit 6.x unless the peer range is overridden. | registry.npmjs.org (both packages), H/api-reference/rpc/http/llms.txt | versions [VERIFIED]; consequence [INFERRED] |
| What it wraps | `createHelius({apiKey})`; DAS (`getAsset`, `getAssetBatch`, `getTokenAccounts`, `searchAssets` …), RPC V2 (`getProgramAccountsV2`, `getTokenAccountsByOwnerV2`), priority fee, `helius.parsedEvents` (`parseTransactions`, `getTransactionHistory`, `scan`), `helius.enhanced` (deprecated), `helius.webhooks` (create/get/getAll/update/delete), `helius.ws`, Parsed Streams client, `helius.wallet` (`getIdentity`, `getBatchIdentity`, `getBalances`, `getBalanceAt`, `getHistory`, `getTransfers`, `getFundedBy`), `helius.kitRpc` (a standard kit `Rpc`), staking, ZK compression, admin. LaserStream gRPC is a separate package `helius-laserstream` (2.0.0). | README | [VERIFIED] |
| Auth | API key passed to `createHelius`; SDK builds the Helius URL with `?api-key=`; wallet client uses base `https://api.helius.xyz/v1/wallet` with `api-key` query param | README, https://github.com/helius-labs/helius-sdk/blob/main/src/wallet/utils.ts | [VERIFIED] |
| Retry / rate-limit behaviour | **No built-in retry is documented.** Retries are opt-in through the `transport` hook ("Custom RPC transport (retries, failover)"). "The hook covers JSON-RPC traffic only. WebSocket subscriptions and the REST sub-clients (`webhooks`, `parsedEvents`, `enhanced`, `wallet`, `admin`, `auth`) do not go through this transport." The wallet client's `handleResponse` throws a plain `Error("HTTP error! status: <code> - <body>")` on non-2xx: no typed status, no Retry-After surfaced. | README, src/wallet/utils.ts | [VERIFIED]; "no built-in retry anywhere in the SDK" [INFERRED from README + the one file read] |
| SDK wallet types vs docs | `Identity {address, type, name, category, tags}` has no `inputDomain` / `unresolved` fields that the docs show for batch responses | src/wallet/types.ts | [VERIFIED] |
| `@solana/kit` version | **8.6.0** (2026-10-28), Node >= 20.18, peer `typescript >= 5.4`; `@solana/web3.js` latest is 3.2.1 and itself depends on kit ^8.6.0 | https://registry.npmjs.org/@solana/kit, https://registry.npmjs.org/@solana/web3.js | [VERIFIED] |
| Kit typed RPC | Methods have overloads/conditional types so the return type follows the inputs (`Rpc<SolanaRpcApi>`); calls are `.send()`-based | https://github.com/anza-xyz/kit/blob/main/README.md | [VERIFIED] |
| Kit custom RPC methods | Define a type spec `type MyApi = { method(args): Response }`, then `createJsonRpcApi<MyApi>()` + `createDefaultRpcTransport({url})` + `createRpc({api, transport})`. README's own example is Helius DAS `getAsset`. | README "Creating Your Own API Methods" | [VERIFIED] |
| Kit transport retry on 429 | **No.** The default HTTP transport does a single `fetch`; on `!response.ok` it throws `SolanaError(SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR, {headers, message: statusText, statusCode})`. Retry is something you add by wrapping the transport (README "Retry" example). The error carries `headers`, so `Retry-After` is readable. | https://github.com/anza-xyz/kit/blob/main/packages/rpc-transport-http/src/http-transport.ts, README | [VERIFIED] |
| Helius 429 status + body | HTTP **429**. JSON-RPC: `{"jsonrpc":"2.0","error":{"code":-32005,"message":"Too many requests"},"id":"1"}`. REST (Wallet/Admin): `{"error":"RATE_LIMIT_EXCEEDED","code":429,"details":"Too many requests. Retry after 2 seconds."}`. A second page lists JSON-RPC code `429` instead of `-32005`. | H/billing/rate-limits.md; H/api-reference/rpc/http/llms.txt | [VERIFIED both; minor conflict] |
| Helius 429 headers | Not documented in any reference table. Only evidence: sample code on the auth page reads `response.headers.get('Retry-After')` (Python sample defaults to 60 when absent). `X-RateLimit-*` headers: NOT FOUND. | H/api-reference/authentication.md | [INFERRED from sample code] |
| Helius retry guidance | Retry 408, 429, 500, 502, 503, 504 and network errors; do not retry 400/401/403/404/409/422; start 1 s, double to max 30 s, ±25% jitter, give up after 5 attempts. "Rate limits reset every minute" (error-codes page). | H/billing/rate-limits.md, H/api-reference/common-error-codes.md | [VERIFIED] |

### Plain HTTP with own types vs SDK, for Wallet API / Parsed Events / Enhanced

Recommendation: **plain `fetch` with your own response types and one shared retry/limiter** for the REST products (Wallet API, Parsed Events, webhooks management), and either Kit with a custom API spec or plain JSON-RPC `fetch` for RPC/DAS. [INFERRED from the verified facts below]

1. The SDK's REST sub-clients bypass the `transport` hook, so the SDK gives no place to add retry/backoff or a rate limiter for exactly these calls. [VERIFIED]
2. The SDK's REST error is an untyped `Error` string; you need status code and `Retry-After` to implement the documented backoff. [VERIFIED for wallet client]
3. Wallet API is Beta ("response formats may change") and SDK types already lag the docs (batch identity). Owning the types plus runtime validation makes drift visible. [VERIFIED facts; conclusion INFERRED]
4. 404 is a normal "no label / no funding" answer for identity and funded-by, which a throw-on-non-2xx client turns into exceptions. [VERIFIED]
5. Peer dependency on kit ^6.9.0 would hold the project on an old Kit major. [VERIFIED versions]
6. Different buckets need different limiters: RPC (10/50/200/500 rps), DAS/Enhanced (2/10/50/100), Wallet (2/10/50/100), getProgramAccounts special limit. Which bucket Parsed Events uses is not stated. [VERIFIED limits; bucket for Parsed Events NOT FOUND]

---

## 9. Cost model for one case

Per-call prices (all [VERIFIED] at https://www.helius.dev/docs/billing/credits.md unless noted):

| Call | Credits | Page size | URL |
|---|---|---|---|
| DAS `getAsset` | 10 | 1 | H/billing/credits.md#das-api-credits |
| DAS `getTokenAccounts` | 10 / request | up to 1,000 | H/billing/credits.md, H/das/pagination.md |
| `getProgramAccountsV2` | 1 / request | up to 10,000 | H/billing/credits.md, H/api-reference/rpc/http/llms.txt |
| Parsed Events history | 10 / request | up to 100 | H/billing/credits.md, H/parsed-events/quickstart.md |
| Parsed Events scan | 10 + 1 per 1,000 txs scanned, per request | 100 matches (transactions shape) | H/api-reference/parsed-events/scan.md |
| GTFA full | 10 per 100 txs returned | up to 1,000 | H/billing/credits.md |
| GTFA signatures | 10 flat | up to 1,000 | H/billing/credits.md |
| Enhanced history (legacy) | 100 / request | up to 100 | H/billing/credits.md, H/enhanced-transactions/transaction-history.md |
| Wallet history | 100 / request | up to 100 | H/billing/credits.md, H/wallet-api/history.md |
| Wallet funded-by | 100 / request | 1 wallet | H/billing/credits.md |
| Wallet identity (single) | 100 / request | 1 address | H/billing/credits.md |
| Wallet batch identity | 100 / request | up to 100 addresses | H/billing/credits.md |
| Extra credits | $5 per 1,000,000 | | H/billing/additional-credits.md |

Case = 1 getAsset + holders (~2,300 token accounts) + parsed history of 10 wallets × up to 1,300 txs + funded-by × 15 + identity × 30.

**A. Cheapest documented path with parsed output**

| Step | Working | Credits |
|---|---|---|
| getAsset | 1 × 10 | 10 |
| Holders via DAS getTokenAccounts | ceil(2,300 / 1,000) = 3 requests × 10 | 30 |
| History via Parsed Events transaction-history | per wallet ceil(1,300 / 100) = 13 requests × 10 = 130; × 10 wallets | 1,300 |
| funded-by | 15 × 100 | 1,500 |
| Identity via batch | ceil(30 / 100) = 1 × 100 | 100 |
| **Total** | | **2,940** |

Money: 2,940 × $5 / 1,000,000 = **$0.0147** at the overage rate. Cases per month inside plan credits: Developer 10,000,000 / 2,940 ≈ 3,401; Free 1,000,000 / 2,940 ≈ 340 **but Free cannot run it** (identity and funded-by return 403).

**B. Same case on the legacy / convenience endpoints (worst case)**

| Step | Working | Credits |
|---|---|---|
| getAsset | | 10 |
| Holders (DAS) | | 30 |
| History via Wallet API history **or** Enhanced Transactions | 13 requests × 100 = 1,300 per wallet; × 10 | 13,000 |
| funded-by | 15 × 100 | 1,500 |
| Identity one by one | 30 × 100 | 3,000 |
| **Total** | | **17,540** (= $0.0877; Developer ≈ 570 cases/month) |

**C. Raw-data variant (you parse yourself)**

| Step | Working | Credits |
|---|---|---|
| getAsset | | 10 |
| Holders via getProgramAccountsV2 | 1–2 requests × 1 | 1–2 |
| History via GTFA full | per wallet: page 1 = 1,000 txs = 100 credits, page 2 = 300 txs = 30 credits → 130; × 10 | 1,300 |
| Funder derived from GTFA (`sortOrder: asc`, small `limit`, full) instead of funded-by | 15 × 10 | 150 |
| Identity via batch | | 100 |
| **Total** | | **≈ 1,562** |

The docs themselves show the GTFA "Funding transactions" pattern (oldest-first, inspect first incoming SOL). [VERIFIED] H/rpc/gettransactionsforaddress.md. It also avoids the funded-by coverage gap, at the price of doing the attribution logic yourself. [INFERRED]

**D. Narrowing instead of full history**: Parsed Events scan of a wallet for one mint (`match.mints`, `tokenAccounts: balanceChanged`): scanning 1,300 txs = 2 pages → 10 + 2 = 12 credits per request if it completes in one request; with the `transactions` shape each request returns at most 100 matches, so cost is 12 only when matches ≤ 100, otherwise roughly (10 + pages scanned in that request) per additional request. 10 wallets ≈ 120 credits in the best case. [arithmetic on VERIFIED prices; "completes in one request" INFERRED]

Sensitivities:
- History dominates when using 100-credit endpoints; funded-by dominates in path A (51% of 2,940).
- If `getTransaction` costs 10 rather than 1 (see conflict), a DIY path of `getSignaturesForAddress` + batched `getTransaction` for 13,000 txs would cost up to ~130,000 credits vs 13,000; GTFA avoids the question.
- Wall-clock on Developer (Wallet API 10 req/s; DAS 10 req/s): path A is 13×10 + 3 + 1 + 15 + 1 ≈ 150 requests, i.e. seconds, if Parsed Events shares the 10 req/s bucket. [INFERRED: bucket not stated]
- Webhook watch cost: 1 credit per delivered event + 100 credits per address-list edit. Editing the watch list on every change gets expensive: 100 edits/day = 10,000 credits/day. [arithmetic on VERIFIED prices]

---

## Missing shapes

No official example exists (and none was invented) for:

1. **`getAsset` full response for a fungible pump.fun token** (legacy SPL or Token-2022). Only `token_info` snippets are published; the reference example is an NFT. In particular `mutable`, `authorities`, `content.metadata`, `mint_extensions` for a Token-2022 pump mint are unconfirmed.
2. **`getAssetBatch`** and **`searchAssets`** fungible responses (reference examples not extracted; same item shape as getAsset per docs).
3. **Wallet batch-identity item for an address with no label** (omitted? null? `type:"unknown"`?). Docs only show the unresolved-domain case.
4. **Enhanced Transactions / enhanced webhook payload for a pump.fun bonding-curve trade or a PumpSwap trade** (`type`, `source`, `events.swap` contents). Docs show only an NFT sale and a SOL transfer.
5. **Raw webhook payload** (docs show it as a JS block; not captured).
6. **Parsed Events result for PumpSwap** (`protocol` value) and for pump.fun `create` / `create_v2` / `sell` (decoded args and account names).
7. **Wallet `balance-at`** response.
8. **Helius 429 response headers.**
9. **`getTokenAccountsByOwnerV2`** response (present in docs, not captured because not needed for the case model).
10. **Parsed Streams** notification payload and **`transactionSubscribe`** payload.
11. Live `getTokenLargestAccounts` response (public endpoint returns 429; the shape file uses the official docs example).

## Could not confirm (ordered by importance)

1. **Does Helius label pump.fun bonding-curve trades as `source: "PUMP_FUN"` in Enhanced Transactions / enhanced webhooks?** Published enums contain only `PUMP_AMM` (webhook types page) and nothing pump-related in the API reference enum. Needs one authenticated call on a known pump.fun trade. Until then, do not key logic on `PUMP_FUN`.
2. **funded-by coverage.** "Historical data is only available for wallets created after this feature was deployed" with no date. Old wallets may 404 even though they were funded. Needs testing on old wallets, and a GTFA fallback.
3. **Webhook retry policy**: FAQ (3 attempts, 1 s apart, then lost) vs webhooks API index ("24-hour retry with exponential backoff"). Design for the weaker guarantee and reconcile with history polling.
4. **Credit cost of `getTransaction` / `getSignaturesForAddress` / `getBlock`**: 1 (credits page) vs 10 (RPC HTTP index). Check the dashboard usage after a few calls.
5. **Plan gating of `getTransactionsForAddress`**: "Developer plan+ only" appears only in the RPC HTTP index; other pages do not gate it.
6. **Which rate-limit bucket Parsed Events uses** (RPC vs "DAS & Enhanced") and whether scan has its own limit.
7. **`funderType` / identity `type` value set** (short codes like `exchange`, `defi-protocol` vs long category names). No authoritative enum.
8. **Label citation / redistribution terms.** Neither docs nor Terms state how labels must be attributed or whether they may be re-served. Needs a written answer from Helius if labels are exposed beyond in-product display.
9. **`getAsset.mutable` for Token-2022 mints with on-mint metadata**, and whether `authorities` reflects the metadata update authority for such mints.
10. **Helius 429 headers** (`Retry-After` presence) and exact JSON-RPC error code (-32005 vs 429).
11. **SOL representation in Wallet history `balanceChanges[].mint`** ("SOL" string vs pseudo-mint address).
12. **DAS `getTokenAccounts` maximum `limit`** is taken from the general "up to 1,000 records per call" statement, not from the method's own schema; default of `showZeroBalance` not stated.
13. **Whether public endpoints disable `getProgramAccounts`**: the official page is silent; one small filtered call worked today. Large mints / legacy Token program untested.
14. **Depth of history on the public Solana endpoint** for `getSignaturesForAddress` / `getTransaction`.
15. **helius-sdk with kit 8.x**: peer range says ^6.9.0; not tested whether it works with an override.
16. **Pricing page details**: read through a summarising tool only (HTML not parsed by me); numbers that matter were cross-checked against the docs billing pages, the rest (support SLAs, dedicated node price, "extra credits not offered on Free") are tool-summary level.
17. **Minor doc inconsistency, not relevant to the case**: data add-on 5 TB price is $400 in the plans table and "$500" in the same page's FAQ.

## Pages that did not load

- PAGE DID NOT LOAD: https://solana.com/docs/references/clusters (HTTP 429, "Vercel Security Checkpoint")
- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/gettokenlargestaccounts (429)
- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/getsignaturesforaddress (429)
- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/getprogramaccounts (429)
- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/getmultipleaccounts (429)
- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/gettransaction (429)
- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/gettokensupply (429)
- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/getaccountinfo (429)
- PAGE DID NOT LOAD: https://solana.com/llms.txt (429)
  - Replacement used for all of the above: `https://raw.githubusercontent.com/solana-foundation/solana-com/main/apps/docs/content/docs/en/{references/clusters,rpc/http/<method>}.mdx`
- NOT FOUND (404): https://www.helius.dev/docs/api-reference/rpc/http/gettokenlargestaccountsv2.md
- NOT FOUND (404): https://www.helius.dev/docs/api-reference/wallet-api/batch-identity.md (batch identity is documented inside the identity page)
- NOT FOUND (404): https://www.helius.dev/docs/support/terms.md, https://www.helius.dev/tos, https://www.helius.dev/legal/terms-of-service, https://www.helius.dev/terms-and-conditions (the terms live at https://www.helius.dev/terms)
- Pages fetched but only skimmed by keyword (not read end to end): H/rpc/websocket.md, H/laserstream.md, H/data-streaming.md, H/parsed-streams.md, H/api-reference/das/searchassets.md, H/api-reference/das/getassetbatch.md, H/api-reference/parsed-events/transactions.md, H/api-reference/parsed-events/transaction-history.md, S/rpc/http/gettransaction.mdx, S/rpc/http/getaccountinfo.mdx, https://www.helius.dev/privacy-policy (not read).

## Files written

Notes: `<scratch de la sesión, no versionado>/research/helius-rpc.md`

Shapes (in `../shapes/`): `helius-getAsset.json`, `helius-getTokenAccounts.json`, `helius-getTransactionsForAddress.json`, `helius-getTransfersByAddress.json`, `helius-getProgramAccountsV2.json`, `helius-parsed-events-scan.json`, `helius-enhanced-transactions-parse.json`, `helius-webhook-enhanced-payload.json`, `helius-webhook-create.json`, `helius-wallet-identity.json`, `helius-wallet-batch-identity.json`, `helius-wallet-funded-by.json`, `helius-wallet-history.json`, `helius-wallet-transfers.json`, `helius-wallet-balances.json`, `helius-error-rate-limit.json`, `solana-rpc-getAccountInfo.json`, `solana-rpc-getTokenSupply.json`, `solana-rpc-getTokenLargestAccounts.json`, `solana-rpc-getProgramAccounts.json`, `solana-rpc-getSignaturesForAddress.json`, `solana-rpc-getMultipleAccounts.json`, `solana-rpc-getTransaction.json`.

Raw downloaded pages (for re-checking quotes): `<scratch de la sesión, no versionado>/research/raw/`
