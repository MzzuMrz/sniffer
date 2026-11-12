# On-chain primary-source research: pump.fun token facts via standard Solana JSON-RPC

Access date for every URL and every live call below: **2026-11-12**.
Live calls: `https://api.mainnet-beta.solana.com` (unauthenticated, ~0.8 req/s, node `apiVersion` 4.4.0 / one node 4.3.0-beta.2).

Legend
- **[VERIFIED-DOC]** official docs / IDL / source repo loaded and read on the access date.
- **[VERIFIED-LIVE]** observed on mainnet in the live inspection (section 7).
- **[INFERRED]** deduced by me, or not from an official source (source named).

Source set (short names used below)

| Short | URL | Pin |
|---|---|---|
| PUMP-DOCS | https://github.com/pump-fun/pump-public-docs | commit `639b87fb45c3adeffa6f7c4a1bf0cb85e392bf22` (2026-10-13) |
| PUMP-IDL | https://github.com/pump-fun/pump-public-docs/blob/main/idl/pump.json | same commit |
| AMM-IDL | https://github.com/pump-fun/pump-public-docs/blob/main/idl/pump_amm.json | same commit |
| PUMP-README-2025-11 | https://github.com/pump-fun/pump-public-docs/blob/bec9a97a5ce4586c7c889647122be0e9ca12f620/README.md | commit of 2025-11-07 |
| PUMP-IDL-2025-04 | https://raw.githubusercontent.com/pump-fun/pump-public-docs/df5013e0/idl/pump.json | commit of 2025-04-04 |
| PUMP-SDK-NPM | https://registry.npmjs.org/@pump-fun/pump-sdk (tarball `pump-sdk-4.3.1.tgz`) | `latest` = 4.3.1, published 2026-10-22 |
| AGAVE-UI | https://github.com/anza-xyz/agave/blob/master/account-decoder-client-types/src/token.rs | master @ `91aa53d267cc` |
| T22-EXT | https://github.com/solana-program/token-2022/blob/main/interface/src/extension/mod.rs | main @ `58ac9918b66e` |
| TOKEN-STATE | https://github.com/solana-program/token/blob/main/interface/src/state.rs | main @ `ebff90aee6fa` |
| MPL-SRC | https://github.com/metaplex-foundation/mpl-token-metadata/tree/main/programs/token-metadata/program/src (`lib.rs`, `pda.rs`, `state/metadata.rs`, `state/data.rs`, `state/creator.rs`, `state/mod.rs`) | main @ `7ce760f9e010` |
| SOL-DOCS-SRC | https://github.com/solana-foundation/solana-com/tree/main/apps/docs/content/docs/en (the `.mdx` sources of solana.com/docs; each file declares its `url:`) | main @ `ea7971b5f4f6` |

Note on SOL-DOCS-SRC: the rendered pages on `solana.com/docs/...` did **not** load (HTTP 429, "Vercel Security Checkpoint"), so I read the same content from the official docs repository instead. Listed again under "Pages that did not load".

---

## 0. Headline findings (things that differ from what an older integration would assume)

1. pump.fun coins exist in **two generations**: legacy `create` (SPL Token mint + Metaplex metadata PDA) and `create_v2` (Token-2022 mint with metadata embedded in the mint, no Metaplex account). Both were observed live. [VERIFIED-DOC PUMP-README-2025-11] [VERIFIED-LIVE]
2. `getTransaction` with `maxSupportedTransactionVersion: 0` **fails** on today's create transactions that are **version 1** (`-32015`). Use `maxSupportedTransactionVersion: 1` (JSON integer). [VERIFIED-LIVE] [VERIFIED-DOC SOL-DOCS-SRC `rpc/http/gettransaction.mdx`]
3. `BondingCurve.creator` and `CreateEvent.creator` are **not always a person**: on a holder-rewards coin they are a pump PDA (`["holder-rewards", mint]`); `creator` can also be rewritten later (fee sharing, `set_creator`, `admin_cto`). The human creator must be read from the **create instruction** (`user` signer + `creator` argument). [VERIFIED-DOC] [VERIFIED-LIVE]
4. Migration today is `migrate_v2` (not `migrate`) and includes a PumpSwap `init_boost` step that moves part of the SOL out of the pool vault into a "boost vault" and gives the pool a positive `virtual_quote_reserves`. Real pool SOL < priced SOL. [VERIFIED-LIVE] [VERIFIED-DOC AMM-IDL]
5. `getTokenLargestAccounts` is **not usable** on the free public endpoint (HTTP 429, header `x-ratelimit-method-limit: 0`). [VERIFIED-LIVE]
6. The **bonding-curve PDA** has a short, bounded signature history (create → trades → migration), so it is a far cheaper way to find the create transaction than paging the mint. [VERIFIED-LIVE]

---

## 1. SPL Token mint account

### 1.1 Fact: mint authority, freeze authority, supply, decimals

- **RPC**: `getAccountInfo(<mint>, {"encoding":"jsonParsed"})`
- **Field paths** (all under `result.value`):
  - `owner` → token program that owns the mint (see 1.2)
  - `data.program` → `"spl-token"` or `"spl-token-2022"`
  - `data.parsed.type` → `"mint"`
  - `data.parsed.info.mintAuthority` → base58 string or `null`
  - `data.parsed.info.freezeAuthority` → base58 string or `null`
  - `data.parsed.info.supply` → **string** of base units (u64)
  - `data.parsed.info.decimals` → number
  - `data.parsed.info.isInitialized` → bool
  - `data.parsed.info.extensions` → array, **only present for Token-2022 mints that have extensions** (key is omitted when empty)
  - `data.space` / `space` → 82 for a plain mint
- **[VERIFIED-DOC]** The JSON shape is `UiMint { mint_authority: Option<String>, supply: String, decimals: u8, is_initialized: bool, freeze_authority: Option<String>, extensions: Vec<UiExtension> }` with `serde(rename_all = "camelCase")` and `skip_serializing_if = "Vec::is_empty"` on `extensions`. `Option::None` serialises as JSON `null`. Source: AGAVE-UI.
- **[VERIFIED-DOC]** On-chain struct: `Mint { mint_authority: COption<Pubkey>, supply: u64, decimals: u8, is_initialized: bool, freeze_authority: COption<Pubkey> }`, `Mint::LEN = 82`. Source comment: "If no mint authority is present then the mint has a fixed supply and no further tokens may be minted." Source: TOKEN-STATE.
- **[VERIFIED-DOC]** `null` = revoked: "setting an authority to `None` permanently" revokes it (SetAuthority). Source: SOL-DOCS-SRC `tokens/basics/set-authority.mdx` (url `/docs/tokens/basics/set-authority`).
- **[VERIFIED-LIVE]** Legacy pump mint: `owner = TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`, `program = "spl-token"`, `space = 82`, `decimals = 6`, `mintAuthority = null`, `freezeAuthority = null`, no `extensions` key. Token-2022 pump mint: `owner = TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`, `program = "spl-token-2022"`, `space = 416`, `decimals = 6`, both authorities `null`, `extensions = [metadataPointer, tokenMetadata]`.
- **[INFERRED]** Raw byte offsets if you read base64 instead: `mint_authority` 0..36 (4-byte tag + 32), `supply` 36..44, `decimals` 44, `is_initialized` 45, `freeze_authority` 46..82. Derived from field order and `LEN = 82`; I did not read the `Pack` implementation.

Pitfalls
- `supply` is a string; do not parse as float. Total supply at creation is 1,000,000,000 × 10^6 (`Global.token_total_supply = 1000000000000000`, [VERIFIED-LIVE]); live `supply` was **lower** on both inspected coins (999,203,433.930456 and 936,391,684.020386) because tokens get burned after launch. Do not assume 1e15.
- `value` is `null` if the address does not exist. A mint address ending in `pump` is only a vanity suffix; confirm provenance via the bonding-curve PDA (4.5).
- pump sets the mint authority to the pump PDA `["mint-authority"]` during creation and revokes it in the same instruction (`setAuthority … newAuthority: null`), and never sets a freeze authority. [VERIFIED-LIVE in both create transactions]

### 1.2 Fact: owner program (Token vs Token-2022)

- **RPC**: same call; `result.value.owner`.
- `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` = SPL Token; `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` = Token-2022. [VERIFIED-DOC: both ids appear as fixed `address` values in PUMP-IDL (`create.token_program`, `create_v2.token_program`)] [VERIFIED-LIVE]
- Pitfall: in `getTransaction` jsonParsed output, Token-2022 instructions are labelled `"program": "spl-token"` with `"programId": "Tokenz…"`. Use `programId`, never the `program` label, to tell the programs apart. [VERIFIED-LIVE]
- Pitfall: associated token accounts are derived with the token program id in the seeds, so the ATA of the same wallet/mint differs between the two programs. [VERIFIED-DOC PUMP-README-2025-11: "The user token account should also be derived with Token2022"]

Shape: `../shapes/solana-rpc-getAccountInfo-mint.json`

---

## 2. Token-2022 extensions that matter for a risk read

- **RPC**: `getAccountInfo(<mint>, jsonParsed)` → `result.value.data.parsed.info.extensions[]`
- **Shape of each element**: `{"extension": "<camelCaseName>", "state": {…}}`; unit variants have no `state`. [VERIFIED-DOC AGAVE-UI: `#[serde(rename_all = "camelCase", tag = "extension", content = "state")] pub enum UiExtension`] [VERIFIED-LIVE for `metadataPointer`, `tokenMetadata`, `immutableOwner`]
- The `extension` strings below are the serde-camelCase form of the `UiExtension` variant names in AGAVE-UI. Only the three named above were seen live; the rest are **[VERIFIED-DOC source]** for variant and field names, with the exact string derived from the serde rule.
- All `Option<String>` authority fields serialise as `null` when unset.

| Risk topic | `extension` string | `state` fields (camelCase in JSON) | What it lets an authority do | Source |
|---|---|---|---|---|
| Transfer fee | `transferFeeConfig` | `transferFeeConfigAuthority`, `withdrawWithheldAuthority`, `withheldAmount`, `olderTransferFee{epoch,maximumFee,transferFeeBasisPoints}`, `newerTransferFee{…}` | "applies a fee to each transfer for that mint"; the transferred amount is reduced by the fee, withheld on the destination account, withdrawable by the withdraw authority. Config authority can change the fee (takes effect via `newerTransferFee.epoch`). | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/transfer-fees.mdx` |
| Transfer hook | `transferHook` | `authority`, `programId` | Mint "execute[s] custom instruction logic on every token transfer" via CPI to `programId`; a hook program can make transfers fail. `authority` can change the program. | AGAVE-UI; T22-EXT ("Mint requires a CPI to a program implementing the transfer hook interface"); SOL-DOCS-SRC `tokens/extensions/transfer-hook.mdx` |
| Permanent delegate | `permanentDelegate` | `delegate` | "can authorize transfers and burns for any token account for that mint… token account owners cannot revoke" it. | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/permanent-delegate.mdx` |
| Default account state | `defaultAccountState` | `accountState` (`"uninitialized"` / `"initialized"` / `"frozen"`) | New token accounts "start frozen… cannot be used until the mint's freeze authority thaws them". Only dangerous together with a non-null `freezeAuthority`. | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/default-state.mdx` |
| Non-transferable | `nonTransferable` (no `state`) | — | Holders "cannot move them to another token account" (mint/burn/close still possible). | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/non-transferrable-tokens.mdx` |
| Confidential transfers | `confidentialTransferMint` | `authority`, `autoApproveNewAccounts`, `auditorElgamalPubkey` | Amounts/balances can be hidden; "Only transfer amounts and token balances are private. Token account addresses remain public." Makes holder analysis incomplete. Related: `confidentialTransferFeeConfig`, `confidentialMintBurn`. | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/confidential-transfer/index.mdx` |
| Mint close authority | `mintCloseAuthority` | `closeAuthority` | "lets a designated authority close a mint account… once the mint's total supply reaches zero. Without this extension, a mint account cannot be closed." | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/close-mint.mdx` |
| Pausable | `pausableConfig` | `authority`, `paused` | Pause authority can "pause and resume token activity for the entire mint"; while paused the program rejects transfers, mints, burns. | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/pausable.mdx` |
| Metadata pointer | `metadataPointer` | `authority`, `metadataAddress` | `authority` can repoint to another metadata account. | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/metadata.mdx` |
| Token metadata | `tokenMetadata` | `updateAuthority`, `mint`, `name`, `symbol`, `uri`, `additionalMetadata` (array of `[key, value]` pairs) | `updateAuthority` can change name/symbol/uri; `null` = locked. | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/metadata.mdx` |
| Scaled UI amount | `scaledUiAmountConfig` | `authority`, `multiplier` (string), `newMultiplierEffectiveTimestamp`, `newMultiplier` (string) | Authority can "apply an updatable multiplier to the UI amount displayed for token balances" (raw `amount` unchanged; `uiAmount` values change). | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/scaled-ui-amount/index.mdx` |
| Permissioned burn (new) | `permissionedBurnConfig` | `authority` | "requires a configured burn authority to co-sign every burn for the mint". | AGAVE-UI; SOL-DOCS-SRC `tokens/extensions/permissioned-burn.mdx` |
| Interest bearing | `interestBearingConfig` | `rateAuthority`, `initializationTimestamp`, `preUpdateAverageRate`, `lastUpdateTimestamp`, `currentRate` | Display-only accrual; same UI-amount caveat as scaled UI. | AGAVE-UI |
| Parser fallback | `unparseableExtension` (no `state`) | — | The RPC node could not parse an extension (e.g. node older than the extension). Treat as "unknown extension present", never as "safe". | AGAVE-UI |

Complete on-chain extension list (for an allow-list check): `Uninitialized, TransferFeeConfig, TransferFeeAmount, MintCloseAuthority, ConfidentialTransferMint, ConfidentialTransferAccount, DefaultAccountState, ImmutableOwner, MemoTransfer, NonTransferable, InterestBearingConfig, CpiGuard, PermanentDelegate, NonTransferableAccount, TransferHook, TransferHookAccount, ConfidentialTransferFeeConfig, ConfidentialTransferFeeAmount, MetadataPointer, TokenMetadata, GroupPointer, TokenGroup, GroupMemberPointer, TokenGroupMember, ConfidentialMintBurn, ScaledUiAmount, Pausable, PausableAccount, PermissionedBurn`. [VERIFIED-DOC T22-EXT `pub enum ExtensionType`]

What pump coins carry
- **[VERIFIED-LIVE]** A `create_v2` mint had exactly `metadataPointer {authority: null, metadataAddress: <the mint itself>}` and `tokenMetadata {updateAuthority: null, additionalMetadata: []}`. In the create transaction the only Token-2022 mint instructions were `initializeMetadataPointer`, `initializeMint2`, `initializeTokenMetadata`, `updateTokenMetadataAuthority(newAuthority: null)`, `mintTo`, `setAuthority(mintTokens → null)`.
- **[VERIFIED-DOC]** PUMP-DOCS `docs/instructions/COIN_CREATION.md`: mint is a "New Token-2022 mint account… initialized with `decimals = 6`, `mint_authority`, `token_program`, and metadata pointer set to `mint`."
- **[INFERRED]** Recommended rule: for a pump Token-2022 mint, any extension other than `metadataPointer` / `tokenMetadata` is anomalous and should be surfaced. This is based on one live sample plus the doc sentence above; pump does not publish an explicit "these are the only extensions" guarantee.
- Pitfall: PUMP-SDK-NPM 4.3.1 ships `src/transferFee.ts` and adds a `quote_transfer_fee` field to `TradeEvent`/`BuyEvent` (not in PUMP-DOCS IDL of 2026-10-13). This concerns **quote** mints (a pump coin can now be paired with another token), so a Token-2022 transfer fee on the quote side is something pump now accounts for. [VERIFIED-DOC PUMP-SDK-NPM, diffed against PUMP-IDL]

---

## 3. Metadata mutability

### 3.1 Which metadata does a pump coin use?

| Coin generation | Mint program | Metadata location | Evidence |
|---|---|---|---|
| Legacy `create` | SPL Token | Metaplex Token Metadata PDA | [VERIFIED-DOC PUMP-IDL: `create` accounts 6–7 are `mpl_token_metadata` and `metadata`] [VERIFIED-LIVE] |
| `create_v2` | Token-2022 | Embedded in the mint (`tokenMetadata` extension, pointer = mint) | [VERIFIED-DOC PUMP-README-2025-11: "This instruction will use the Token2022 program for token creations and to host the metadata, instead of Metaplex."] [VERIFIED-LIVE: Metaplex PDA of a `create_v2` coin returned `value: null`] |

- **Today**: coins are created with `create_v2`. The coin created on the access date used `create_v2`, and `Global.create_v2_enabled = true`. [VERIFIED-LIVE] `create_v2` was announced as live from "12:00 UTC, 11 November 2025". [VERIFIED-DOC PUMP-README-2025-11]
- Whether the legacy `create` instruction still accepts new coins today: **NOT FOUND**. The 2025-11 note says it "will also be active and will be deprecated at a later time (to be announced)"; the current IDL still lists `create`; I found no deprecation announcement.
- **Decision rule**: read `owner` of the mint first. Tokenkeg → go to 3.2. Tokenz → go to 3.3 (and optionally confirm the Metaplex PDA is `null`).

### 3.2 Metaplex Token Metadata account (legacy coins)

- **Program id**: `metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s` [VERIFIED-DOC MPL-SRC `lib.rs` `declare_id!`; also fixed address in PUMP-IDL]
- **PDA**: `find_program_address(["metadata", <metaplex program id bytes>, <mint bytes>], metaplex program id)` [VERIFIED-DOC MPL-SRC `pda.rs` `find_metadata_account`, `PREFIX = "metadata"`] [VERIFIED-LIVE: my derivation equals the `metadata` account passed in the live `create` instruction]
- **RPC**: `getAccountInfo(<metadata pda>, {"encoding":"base64"})`.
  - **Pitfall [VERIFIED-LIVE]**: requesting `jsonParsed` does **not** parse this account; `data` comes back as `["<base64>", "base64"]`. You must Borsh-decode it.
- **Layout** [VERIFIED-DOC MPL-SRC `state/metadata.rs`, `state/data.rs`, `state/creator.rs`, `state/mod.rs`] [VERIFIED-LIVE by decoding a 607-byte account]:
  1. `key: u8` (`Key::MetadataV1` = 4)
  2. `update_authority: Pubkey` (32)
  3. `mint: Pubkey` (32)
  4. `data.name: String` (u32 LE length + bytes; live: length 32, NUL-padded)
  5. `data.symbol: String` (live: length 10, NUL-padded)
  6. `data.uri: String` (live: length 200, NUL-padded)
  7. `data.seller_fee_basis_points: u16`
  8. `data.creators: Option<Vec<Creator>>` (1-byte tag, u32 count, each `address: Pubkey, verified: bool, share: u8`)
  9. `primary_sale_happened: bool`
  10. **`is_mutable: bool`**
  11. `edition_nonce: Option<u8>`, `token_standard: Option<TokenStandard>`, then collection / uses / … (not needed)
- **Facts** → field: mutable? → `is_mutable`; who can change it → `update_authority`; declared creator → `data.creators[0].address`.
- **[VERIFIED-LIVE]** on a pump coin of 2025-03-31: `update_authority` = pump mint-authority PDA `TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM` (seeds `["mint-authority"]` under the pump program), **`is_mutable = false`**, `creators = [{<creator wallet>, verified: false, share: 100}]`, `seller_fee_basis_points = 0`, `token_standard = 2` (`Fungible`).
- Pitfalls: strings are NUL-padded — strip `\u0000`. `is_mutable` sits **after** variable-length fields, so there is no fixed offset; decode sequentially. `creators[].verified` was `false` (the creator did not sign as a Metaplex creator) — it is still the address pump recorded. I inspected one legacy coin; older legacy coins may differ (see "Could not confirm").
- Human-readable docs for these fields: PAGE DID NOT LOAD (see end). Source code used instead.

### 3.3 Token-2022 embedded metadata (`create_v2` coins)

- **RPC**: `getAccountInfo(<mint>, jsonParsed)` → `…info.extensions[]`:
  - element with `extension == "tokenMetadata"` → `state.updateAuthority` (`null` = nobody can update name/symbol/uri), `state.name`, `state.symbol`, `state.uri`, `state.additionalMetadata`
  - element with `extension == "metadataPointer"` → `state.authority` (`null` = pointer cannot be changed), `state.metadataAddress` (must equal the mint)
- **Immutable iff** `tokenMetadata.state.updateAuthority == null` **and** `metadataPointer.state.authority == null` **and** `metadataPointer.state.metadataAddress == <mint>`. [INFERRED rule from the field semantics in SOL-DOCS-SRC `tokens/extensions/metadata.mdx`: the pointer stores "An authority that can update the pointer" and "The address of the account that stores the token's metadata"; `UpdateAuthority` can "clear the update authority".]
- **[VERIFIED-LIVE]** all three conditions held on the `create_v2` coin inspected; the create transaction shows `initializeTokenMetadata(updateAuthority = pump mint-authority PDA)` immediately followed by `updateTokenMetadataAuthority(newAuthority: null)`.
- Pitfall (both generations): `uri` points to off-chain JSON (IPFS gateway URL in both samples). On-chain immutability says nothing about the off-chain content.

Shape: `../shapes/solana-rpc-getAccountInfo-metadata.json`

---

## 4. pump.fun program

### 4.1 Program ids and official sources

| Program | Id | Source |
|---|---|---|
| Pump (bonding curve) | `6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P` | [VERIFIED-DOC PUMP-DOCS `docs/PUMP_PROGRAM_README.md`: "deployed at address … on both Mainnet and Devnet"; PUMP-IDL `address`] [VERIFIED-LIVE] |
| PumpSwap / Pump AMM | `pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA` | [VERIFIED-DOC `docs/PUMP_SWAP_README.md`; AMM-IDL `address`] [VERIFIED-LIVE] |
| Pump Fees | `pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ` | [VERIFIED-DOC PUMP-IDL fixed `fee_program` address] [VERIFIED-LIVE] |
| Mayhem | `MAyhSmzXzV1pTf7LsNkrNwkWKTo4ougAJ1PPg47MD4e` | [VERIFIED-DOC `docs/instructions/COIN_CREATION.md`, PUMP-README-2025-11] [VERIFIED-LIVE] |

- **Official public IDL exists**: `idl/pump.json`, `idl/pump_amm.json`, `idl/pump_fees.json` (+ `.ts`) in PUMP-DOCS. Anchor IDL spec 0.1.0, program `version 0.1.0`. [VERIFIED-DOC]
- **Official SDKs** named by PUMP-DOCS README: `@pump-fun/pump-sdk` 4.1.0, `@pump-fun/pump-swap-sdk` 2.1.0, crate `pump-rust-client` 0.4.1. npm `latest` on the access date: `@pump-fun/pump-sdk` **4.3.1** (2026-10-22), `@pump-fun/pump-swap-sdk` **2.2.0**. The npm tarball contains `src/idl/*.json` and `src/pda.ts`. Its IDL is slightly **newer** than the docs repo: same instruction set, but `TradeEvent`, and AMM `BuyEvent`/`SellEvent`/`DepositEvent`/`WithdrawEvent` gained a trailing `quote_transfer_fee`. [VERIFIED-DOC PUMP-SDK-NPM; diff done locally]
- The npm `repository` field points to `github.com/pump-fun/pump-sdk`, which returned **404** (not public). The org page `github.com/pump-fun` returned 200.
- **Pitfall — the IDL moves fast.** The docs repo has ~40 commits between 2025-04 and 2026-10 and every struct only **appends** fields ("accounts written before a field existed are shorter; read the missing trailing fields as `0` / `false` / `Pubkey::default()`" — `docs/PUMP_PROGRAM_README.md`). Decode tolerant of both shorter (old) and longer (newer than your IDL) data. [VERIFIED-DOC] [VERIFIED-LIVE: 2025 events/accounts were shorter]

Global constants [VERIFIED-DOC `docs/PUMP_PROGRAM_README.md`, `docs/PUMP_SWAP_README.md`] [VERIFIED-LIVE by derivation and account read]
- Pump `Global` PDA `["global"]` = `4wTV1YmiEkRvAtNtsSGPtUrqRYQMe5SKy2uB4Jjaxnjf`
- Pump AMM `GlobalConfig` PDA `["global_config"]` = `ADyA8hdefvWN2dbGGWFotbzWxrAvLW83WG6QCVXvJKqw`
- Live `Global` values: `initial_virtual_token_reserves 1073000000000000`, `initial_virtual_sol_reserves 30000000000`, `initial_real_token_reserves 793100000000000`, `token_total_supply 1000000000000000`, `fee_basis_points 95`, `creator_fee_basis_points 5`, `pool_migration_fee 15000001`, `enable_migrate true`, `create_v2_enabled true`, `mayhem_mode_enabled true`, `is_holder_reward_enabled true`, `buyback_basis_points 5000`, `max_curve_depth 2`, `withdraw_authority 39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg`. (The README example still shows `fee_basis_points 100`; live is 95 — the README JSON is a stale example.)

### 4.2 `create` (legacy) — [VERIFIED-DOC PUMP-IDL] [VERIFIED-LIVE]

- Discriminator: `[24, 30, 200, 40, 5, 28, 7, 119]` = hex `181ec828051c0777`
- Args (Borsh, after the 8 bytes): `name: string, symbol: string, uri: string, creator: pubkey`
- Accounts in order:

| # | Name | Flags / seeds |
|---|---|---|
| 1 | `mint` | writable, **signer** |
| 2 | `mint_authority` | PDA `["mint-authority"]` |
| 3 | `bonding_curve` | writable, PDA `["bonding-curve", mint]` |
| 4 | `associated_bonding_curve` | writable, ATA(bonding_curve, mint) under SPL Token |
| 5 | `global` | PDA `["global"]` |
| 6 | `mpl_token_metadata` | `metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s` |
| 7 | `metadata` | writable, Metaplex PDA |
| 8 | `user` | writable, **signer** |
| 9 | `system_program` | |
| 10 | `token_program` | `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` |
| 11 | `associated_token_program` | `ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL` |
| 12 | `rent` | `SysvarRent111111111111111111111111111111111` |
| 13 | `event_authority` | PDA `["__event_authority"]` |
| 14 | `program` | pump program |

- Log line: `Program log: Instruction: Create`. [VERIFIED-LIVE]
- Old transactions may carry fewer arg bytes; the 2025-03 sample already had the `creator` arg.

### 4.3 `create_v2` (Token-2022) — [VERIFIED-DOC PUMP-IDL, `docs/instructions/COIN_CREATION.md`] [VERIFIED-LIVE]

- Discriminator: `[214, 144, 76, 236, 95, 139, 49, 180]` = hex `d6904cec5f8b31b4`
- Uses Token-2022; live since "12:00 UTC, 11 November 2025" [VERIFIED-DOC PUMP-README-2025-11].
- Args: `name: string` (max 32 chars), `symbol: string` (max 13), `uri: string` (max 200), `creator: pubkey` (must not be default), `is_mayhem_mode: bool`, then trailing optional `is_cashback_enabled: OptionBool` (deprecated, must be false/omitted), `creator_fee_bps: OptionU64`, `is_holder_reward: OptionBool`. "The trailing optional arguments (6-8) may be left off the end of the instruction data."
- Encoding pitfall: `OptionBool` / `OptionU64` are **tuple structs** in the IDL (one unnamed field), i.e. a bare `bool` / `u64`, not a Borsh `Option`. [VERIFIED-DOC PUMP-IDL types] [VERIFIED-LIVE: 161-byte data decoded cleanly this way]
- Accounts in order:

| # | Name | Flags / seeds |
|---|---|---|
| 1 | `mint` | writable, **signer** (new Token-2022 mint) |
| 2 | `mint_authority` | PDA `["mint-authority"]` |
| 3 | `bonding_curve` | writable, PDA `["bonding-curve", mint]` |
| 4 | `associated_bonding_curve` | writable, ATA(bonding_curve, mint) under Token-2022 |
| 5 | `global` | PDA `["global"]` |
| 6 | `user` | writable, **signer** ("Transaction signer and payer") |
| 7 | `system_program` | |
| 8 | `token_program` | `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` |
| 9 | `associated_token_program` | |
| 10 | `mayhem_program_id` | `MAyhSmzXzV1pTf7LsNkrNwkWKTo4ougAJ1PPg47MD4e` (writable) |
| 11 | `global_params` | Mayhem PDA `["global-params"]` |
| 12 | `sol_vault` | Mayhem PDA `["sol-vault"]` |
| 13 | `mayhem_state` | Mayhem PDA `["mayhem-state", mint]` |
| 14 | `mayhem_token_vault` | ATA(sol_vault, mint) under Token-2022 |
| 15 | `event_authority` | PDA `["__event_authority"]` |
| 16 | `program` | pump program |
| 17–19 | remaining: `quote_mint`, `associated_quote_bonding_curve`, `quote_token_program` | optional, only for a non-SOL quote; more remaining accounts when the quote is itself a pump coin (`docs/instructions/CREATE_WITH_PUMP_COIN_QUOTE.md`) |

- Log line: `Program log: Instruction: CreateV2`. [VERIFIED-LIVE]
- The Mayhem accounts are passed on **every** `create_v2`, including non-mayhem coins (`is_mayhem_mode = false` in the live sample). Presence of the Mayhem program in `accountKeys` does not mean the coin is in mayhem mode. [VERIFIED-LIVE]

**Mayhem mode** — what the docs give: a boolean chosen at `create_v2` (`is_mayhem_mode`), stored on `BondingCurve.is_mayhem_mode` and `Pool.is_mayhem_mode`, cannot be set on legacy `create` coins, requires a different (reserved) fee recipient on trades, is not allowed with a pump-coin quote, and "mayhem coins (and the mayhem agent) do not get a synthetic migration". [VERIFIED-DOC PUMP-README-2025-11, `docs/FEE_RECIPIENTS.md`, `docs/SYNTHETIC_MIGRATION.md`, `docs/instructions/CREATE_WITH_PUMP_COIN_QUOTE.md`] A description of what the mayhem program/agent actually does to the coin: **NOT FOUND** in PUMP-DOCS.

**Quote asset** — a coin is no longer necessarily SOL-paired: `BondingCurve.quote_mint` is `Pubkey::default()` (`11111111111111111111111111111111`) for SOL, otherwise USDC or another pump coin (up to depth 2 since 2026-10-13). [VERIFIED-DOC PUMP-DOCS README] One of three migrations sampled on the access date was pump-coin-quoted. [VERIFIED-LIVE]

### 4.4 `CreateEvent` — [VERIFIED-DOC PUMP-IDL] [VERIFIED-LIVE]

- Event discriminator: `[27, 114, 169, 77, 222, 235, 99, 118]` = hex `1b72a94ddeeb6376`
- Fields in order: `name: string, symbol: string, uri: string, mint: pubkey, bonding_curve: pubkey, user: pubkey, creator: pubkey, timestamp: i64, virtual_token_reserves: u64, virtual_sol_reserves: u64, real_token_reserves: u64, token_total_supply: u64, token_program: pubkey, is_mayhem_mode: bool, is_cashback_enabled: bool, quote_mint: pubkey, virtual_quote_reserves: u64, creator_fee_bps: u64, is_holder_reward: bool, depth: u8`
- 2025-03 sample: event ended after `timestamp` (older, shorter). 2026-11 sample: all fields present. [VERIFIED-LIVE]

**Where events are found in `getTransaction` output** [VERIFIED-LIVE, both generations]
1. As a **self-CPI inner instruction**: `meta.innerInstructions[].instructions[]` entry with `programId == pump program`, exactly 1 account (the `event_authority` PDA), and base58 `data` = `e445a52e51cb9a1d` (8 bytes, constant wrapper) + 8-byte event discriminator + Borsh payload.
2. As a log line `Program data: <base64>` in `meta.logMessages`, where the base64 = 8-byte event discriminator + Borsh payload.
- Prefer (1): logs can be truncated by the runtime on large transactions ([INFERRED]; none of my samples were truncated). The value `e445a52e51cb9a1d` is as observed live; I did not look up its definition in Anchor's source.
- pump instructions are never `parsed` by the RPC: they appear as `{programId, accounts: [..], data: "<base58>", stackHeight}`. Match on the first 8 bytes of the decoded data.

### 4.5 Creator identity — fact: "who created this coin?"

- **Primary answer**: in the create transaction, find the instruction with `programId == pump` and discriminator `create` / `create_v2`:
  - `accounts[7]` (0-based, `create`) or `accounts[5]` (0-based, `create_v2`) = **`user`** — the wallet that signed and paid.
  - the **`creator` argument** in the instruction data = the address the submitter declared as creator.
- **Are `user` and `creator` always the same? No.** [VERIFIED-DOC `docs/PUMP_PROGRAM_README.md`]: "In general, `user` and `creator` are the same pubkey, but they can be different, for example, on the `free coin creation` flow, when the first coin buyer also creates the coin on-chain. In this case, `creator` pubkey is the original coin creator, while `user` pubkey is the first buyer. This is also the reason why `creator` pubkey is not required to be a signer for this instruction."
  - Consequence: `creator` is **unauthenticated** — anyone can name any address as creator. `user` is authenticated (signer). Store both and flag when they differ.
- **`user` vs fee payer**: `accountKeys[0]` is the fee payer. In both live samples fee payer == `user` (2 signatures: fee payer/user and the mint keypair). The IDL only requires `user` and `mint` to be signers; nothing requires `user` to be the fee payer, so a third signer paying fees is possible. [INFERRED from PUMP-IDL; not observed]
- **Do not use `BondingCurve.creator` or `CreateEvent.creator` as "the person"**:
  - Holder-rewards coins: "the program records a pump.fun controlled address as the coin's creator instead" [VERIFIED-DOC `docs/HOLDER_REWARDS_README.md`]. Live: instruction arg `creator` = signer wallet, but `CreateEvent.creator` = `BondingCurve.creator` = `Pool.coin_creator` = PDA `["holder-rewards", mint]` under the pump program (seed from PUMP-SDK-NPM `src/pda.ts` `holderRewardsPda`; I derived it and it matched). [VERIFIED-LIVE]
  - Fee sharing: `create_fee_sharing_config` updates the curve's `creator` to the `sharing_config` PDA (`["sharing-config", mint]` under Pump Fees). [VERIFIED-DOC `docs/instructions/CREATOR_FEE_SHARING.md`]
  - Admin paths exist that rewrite it: `set_creator`, `set_metaplex_creator`, `admin_cto`, `migrate_bonding_curve_creator` (PUMP-IDL), and for coins created before creator fees (before 2025-05-12) pump's backend set `creator` after the fact from Metaplex metadata or "our coins storage". [VERIFIED-DOC `docs/PUMP_CREATOR_FEE_README.md`]
  - So `BondingCurve.creator` means "where creator fees currently go".
- **Is this mint a pump coin at all?** `getAccountInfo(bonding_curve_pda)`: exists, `owner == pump program`, data starts with the `BondingCurve` discriminator. [INFERRED rule; consistent with live samples]

### 4.6 Bonding curve account — [VERIFIED-DOC PUMP-IDL, `docs/PUMP_PROGRAM_README.md`] [VERIFIED-LIVE]

- **Address**: PDA `["bonding-curve", mint]` under the pump program. (PUMP-SDK-NPM also defines a `bondingCurveV2Pda` with seed `"bonding-curve-v2"`; not used by `create_v2`, `buy_v2`, `buy_v3` or `migrate_v2` in the IDL — purpose NOT FOUND.)
- **RPC**: `getAccountInfo(<pda>, {"encoding":"base64"})` (not parsed by RPC). Token holdings of the curve: ATA(bonding_curve, mint) under the mint's token program.
- **Account discriminator**: `[23, 183, 248, 55, 96, 216, 172, 96]` = hex `17b7f83760d8ac60`
- **Layout** (offsets computed by me from the IDL field order and checked against the 166-byte live account):

| Offset | Field | Type | Notes |
|---|---|---|---|
| 0 | discriminator | 8 bytes | |
| 8 | `virtual_token_reserves` | u64 | |
| 16 | `virtual_quote_reserves` | u64 | was `virtual_sol_reserves` |
| 24 | `real_token_reserves` | u64 | |
| 32 | `real_quote_reserves` | u64 | was `real_sol_reserves` |
| 40 | `token_total_supply` | u64 | |
| 48 | `complete` | bool | |
| 49 | `creator` | pubkey | see 4.5 |
| 81 | `is_mayhem_mode` | bool | |
| 82 | `is_cashback_coin` | bool | deprecated mode |
| 83 | `quote_mint` | pubkey | default = SOL |
| 115 | `creator_fee_bps` | u64 | |
| 123 | `can_edit_creator_fee` | bool | "reserved, always false" |
| 124 | `is_holder_reward` | bool | |
| 125 | `creator_fee` | u64 | fees kept on curve (v3 trades) |
| 133 | `protocol_fees` | u64 | |
| 141 | `depth` | u8 | |
| 142 | `initial_virtual_quote_reserves` | u64 | |
| 150 | `post_complete_base_out` | u64 | synthetic migration |
| 158 | `post_complete_quote_in` | u64 | |

- Sizes seen: created with `space 49` in 2025-03 (later extended to 150); created with `space 166` in 2026-11. Read missing trailing fields as zero. [VERIFIED-LIVE]
- `complete`: "set to `true` at the end of a `buy` instruction, when `real_token_reserves == 0`". [VERIFIED-DOC]
- **Pitfall [VERIFIED-LIVE]**: after migration the curve account still exists with `complete = true` but **all four reserve fields are 0**. You cannot read historical curve state from it; use events. `complete == true` alone does not tell you whether migration already happened (a completed curve waits for a separate permissionless migrate call) — check the pool PDA (5.3).

### 4.7 `buy` / `sell` and `TradeEvent` — [VERIFIED-DOC PUMP-IDL] [VERIFIED-LIVE for `buy`, `buy_v2`]

Trade instructions on the curve (all in the pump program):

| Instruction | Discriminator (hex) | Args |
|---|---|---|
| `buy` | `66063d1201daebea` | `amount: u64, max_sol_cost: u64, track_volume: OptionBool, partial_fill: OptionBool` |
| `sell` | `33e685a4017f83ad` | `amount: u64, min_sol_output: u64` |
| `buy_exact_sol_in` | `38fc74089edfcd5f` | `spendable_sol_in: u64, min_tokens_out: u64, track_volume, partial_fill` |
| `buy_v2` | `b817ee6167c5d33d` | `amount: u64, max_sol_cost: u64, partial_fill: OptionBool` |
| `sell_v2` | `5df6823ce7e940b2` | `amount: u64, min_sol_output: u64` |
| `buy_v3` | `07051dc4f5176550` | `amount: u64, max_sol_cost: u64, partial_fill: OptionBool` |
| also in IDL | — | `buy_exact_quote_in_v2`, `buy_exact_quote_in_v3`, `sell_v3`, `multi_hop_curve_swap` (discriminators in PUMP-IDL; not copied here) |

- `buy` accounts (16): `global, fee_recipient, mint, bonding_curve, associated_bonding_curve, associated_user, user(signer), system_program, token_program, creator_vault, event_authority, program, global_volume_accumulator, user_volume_accumulator, fee_config, fee_program`.
- `sell` accounts (14): `global, fee_recipient, mint, bonding_curve, associated_bonding_curve, associated_user, user(signer), system_program, creator_vault, token_program, event_authority, program, fee_config, fee_program`.
- `buy_v2` has 27 accounts with `user` at index 13 (0-based); `buy_v3` has 17 with `user` at index 8. Full lists: PUMP-IDL, `docs/instructions/BUY.md`, `SELL.md`, `TRADE_V3.md`.
- Old transactions pass fewer accounts (12 for `buy` in 2025-03, with the Rent sysvar in the slot that later became `creator_vault`) and omit trailing args. [VERIFIED-LIVE]
- **Do not branch on instruction variant to get trade data — read the `TradeEvent`.**

`TradeEvent` — discriminator `[189, 219, 127, 211, 78, 230, 97, 238]` = hex `bddb7fd34ee661ee`. Fields in order:
`mint: pubkey, sol_amount: u64, token_amount: u64, is_buy: bool, user: pubkey, timestamp: i64, virtual_sol_reserves: u64, virtual_token_reserves: u64, real_sol_reserves: u64, real_token_reserves: u64, fee_recipient: pubkey, fee_basis_points: u64, fee: u64, creator: pubkey, creator_fee_basis_points: u64, creator_fee: u64, track_volume: bool, total_unclaimed_tokens: u64, total_claimed_tokens: u64, current_sol_volume: u64, last_update_timestamp: i64, ix_name: string, mayhem_mode: bool, cashback_fee_basis_points: u64, cashback: u64, buyback_fee_basis_points: u64, buyback_fee: u64, shareholders: vec<{address: pubkey, share_bps: u16}>, quote_mint: pubkey, quote_amount: u64, virtual_quote_reserves: u64, real_quote_reserves: u64, holder_rewards_bps: u64, holder_rewards: u64, creator_fee_unclaimed: u64` (+ `quote_transfer_fee` in PUMP-SDK-NPM 4.3.1).

- The reserves in the event are the state **after** the trade. [VERIFIED-LIVE: first buy shows `virtual_sol_reserves` = initial 30 SOL + `sol_amount`]
- `sol_amount` excludes fees (live: buyer transferred `sol_amount` to the curve plus separate fee transfers).
- 2025-03 sample: event ended after `real_token_reserves`. 2026-11 sample: full; `ix_name` was `"buy"` even though the instruction was `buy_v2`. [VERIFIED-LIVE]
- Non-SOL-quoted coins: use `quote_mint` / `quote_amount`; `sol_amount` semantics for those were not checked.
- Completing v3 buy emits `TradeEvent` → `CompleteEvent` → `PostCompleteBuyEvent`; "the buyer's total is the `TradeEvent` amounts plus the `PostCompleteBuyEvent` amounts". [VERIFIED-DOC `docs/SYNTHETIC_MIGRATION.md`] Live: migrated coin had `post_complete_base_out = 903712870390`, `post_complete_quote_in = 372855672` on the curve.
- `CompleteEvent` — discriminator hex `5f72619cd42e9808`; fields `user, mint, bonding_curve, timestamp, quote_mint`. [VERIFIED-DOC] [VERIFIED-LIVE]

### 4.8 Listing early buys on the curve

1. Derive `bonding_curve = PDA(["bonding-curve", mint], pump)`.
2. `getSignaturesForAddress(bonding_curve, {"limit":1000})`; repeat with `"before": <last signature of previous page>` until a page has < 1000 items. Results are newest → oldest [VERIFIED-DOC SOL-DOCS-SRC `rpc/http/getsignaturesforaddress.mdx`: "ordered from **newest** to **oldest**", limit "between 1 and 1,000", default 1000, does not accept `processed`].
3. Reverse the full list. Sort ties inside one slot by `transactionIndex` ascending.
4. Drop entries with `err != null`.
5. For each kept signature: `getTransaction(sig, {"encoding":"jsonParsed","maxSupportedTransactionVersion":1})`, then collect every pump self-CPI event (4.4) whose discriminator is `TradeEvent` and whose `mint` is your mint, from **all** inner-instruction groups.

Pitfalls
- **Failed transactions are in the list**: 104 of 232 on the 2025 coin. [VERIFIED-LIVE]
- **Volume**: the 2026-11-12 coin had **7,915** curve signatures in the ~2 h between creation and migration → 8 paging calls + thousands of `getTransaction` calls for a full replay. For "first N buyers" you still must page to the end first (no oldest-first option in this method). [VERIFIED-LIVE]
- **Same-slot ordering**: `slot`/`blockTime` are not unique; the create and other transactions shared a slot. `transactionIndex` is present in live `getSignaturesForAddress` items and in `getTransaction` results, but is **not documented** in SOL-DOCS-SRC for `getSignaturesForAddress` — treat as available-on-this-node, not guaranteed. [VERIFIED-LIVE]
- **Trades via routers/bots** are nested CPIs: the pump instruction is in `innerInstructions`, not top level. Scanning for the event self-CPI everywhere handles this. [INFERRED]
- **One transaction can hold several trades** and the create transaction usually holds the creator's first buy (both live samples: create + ATA create + buy in one transaction).
- The trade `user` in the event is the wallet that signed the pump instruction; with routers it can be an intermediary PDA/wallet. [INFERRED]
- The curve PDA is also referenced by non-trade transactions (`extend_account`, creator changes, fee sweeps, failed attempts after migration — live list had failures dated months after migration).

Shape: `../shapes/solana-rpc-getSignaturesForAddress-pump-bonding-curve.json`, `../shapes/pump-bonding-curve-account.json`

---

## 5. Migration

### 5.1 What happens — [VERIFIED-DOC] [VERIFIED-LIVE]

- "When the coin hits a certain market cap the liquidity from the bonding curve is migrated to PumpSwap… The LP tokens received from the PumpSwap pool are then burnt." (`docs/PUMP_PROGRAM_README.md`)
- "`migrate(user, mint)` allows any `user` to migrate the liquidity of a completed bonding curve… idempotent… permisionless."
- Two instructions exist in PUMP-IDL:

| Instruction | Discriminator (hex) | Accounts | Seen live |
|---|---|---|---|
| `migrate` | `9beae792ec9ea21e` | 25 in IDL (24 passed in the 2025-03 sample; `rent` added later); SOL-only (`wsol_mint` fixed) | 2025-03-31, log `Instruction: Migrate` |
| `migrate_v2` | `bbcb121fceedfe29` | 27 in IDL + 2 remaining = 29 passed; has `base_mint`, `quote_mint`, both token programs | 3 of 3 sampled on 2026-11-12, log `Instruction: MigrateV2` |

- Neither takes arguments. Key account positions (0-based) — `migrate`: `mint` 2, `bonding_curve` 3, `user` 5, `pool` 9, `pool_authority` 10, `lp_mint` 15, `user_pool_token_account` 16. `migrate_v2`: `base_mint` 2, `quote_mint` 3, `bonding_curve` 4, `user` 7, `pool` 10, `pool_authority` 11, `lp_mint` 15, `user_pool_token_account` 16, `pool_base_token_account` 17, `pool_quote_token_account` 18.
- Since when `migrate_v2` is the one used: **NOT FOUND** in docs (first mentioned in the 2026-10-07 commit about synthetic migration).

### 5.2 Event

- `CompletePumpAmmMigrationEvent` (pump program) — discriminator `[189, 233, 93, 185, 92, 148, 234, 148]` = hex `bde95db95c94ea94`; fields `user: pubkey, mint: pubkey, mint_amount: u64, sol_amount: u64, pool_migration_fee: u64, bonding_curve: pubkey, timestamp: i64, pool: pubkey, quote_mint: pubkey`. [VERIFIED-DOC PUMP-IDL] [VERIFIED-LIVE]
- Inside the same instruction PumpSwap emits `CreatePoolEvent` (AMM-IDL; fields incl. `creator` = pool authority, `base_mint`, `quote_mint`, `base_amount_in`, `quote_amount_in`, `minimum_liquidity`, `initial_liquidity`, `lp_token_amount_out`, `pool`, `lp_mint`, `coin_creator`, `is_mayhem_mode`, `is_holder_reward`) and, in 2026 samples, `InitBoostEvent` (`timestamp, mint, bonding_curve, pool, virtual_quote_reserves: i128, real_quote_reserves_after: u64`). [VERIFIED-LIVE]
- Live numbers (2026-11-12 SOL coin): `mint_amount 205996287129610`, `sol_amount 85363217520`, `pool_migration_fee 15000001`. (2025 coin: `206900000000000` / `84990359145`.)

### 5.3 Pool PDA and "has it migrated?"

- `pool_authority = PDA(["pool-authority", mint], pump program)`
- `pool = PDA(["pool", u16le(0), pool_authority, base_mint, quote_mint], pump AMM program)`; canonical index 0 (`CANONONICAL_POOL_INDEX == 0` in `docs/PUMP_SWAP_README.md`; `CANONICAL_POOL_INDEX = 0` in PUMP-SDK-NPM `src/pda.ts`). `quote_mint` = wrapped SOL `So11111111111111111111111111111111111111112` for SOL coins, else the curve's `quote_mint`.
- `lp_mint = PDA(["pool_lp_mint", pool], pump AMM program)` (Token-2022 mint, 9 decimals, mint authority = the pool).
- [VERIFIED-DOC PUMP-IDL `migrate`/`migrate_v2` seeds, `docs/PUMP_SWAP_CREATOR_FEE_README.md`: "Canonical Pump pools are pools which have a `Pool::creator` defined as a Pump program PDA" with those seeds] [VERIFIED-LIVE: derived addresses matched the docs example pool and both live migrations]
- **Fact "migrated to PumpSwap"** → `getAccountInfo(pool)` exists, `owner == pAMM…`, `Pool.creator == pool_authority`, `Pool.base_mint == mint`. No transaction history needed.
- Pitfall: anyone can create **non-canonical** PumpSwap pools for the same mint (different `creator`/`index`). Only the PDA above is the migration pool. [VERIFIED-DOC]
- Pitfall: a **no-op** `migrate_v2` exists in the wild: one sampled transaction called `migrate_v2` successfully with 55,575 CU and zero inner instructions (idempotent call on an already-migrated curve). Identify the real migration by the presence of `CompletePumpAmmMigrationEvent`, not by the instruction. [VERIFIED-LIVE]
- **Finding the migration transaction cheaply**: `getSignaturesForAddress(pool_authority)` — that PDA is only touched by migration attempts (12 signatures on the 2025 coin, 9 failed). Take the oldest with `err == null` that contains the event. [VERIFIED-LIVE] The pump `withdraw_authority` wallet receives lamports in every migration, so its signature list is a live feed of migrations across all coins. [VERIFIED-LIVE]

`Pool` account — discriminator `[241, 154, 109, 4, 17, 177, 109, 188]` = hex `f19a6d0411b16dbc`. Offsets (computed from AMM-IDL, checked against live 287/300/301-byte accounts): 8 `pool_bump: u8`, 9 `index: u16`, 11 `creator`, 43 `base_mint`, 75 `quote_mint`, 107 `lp_mint`, 139 `pool_base_token_account`, 171 `pool_quote_token_account`, 203 `lp_supply: u64`, 211 `coin_creator`, 243 `is_mayhem_mode`, 244 `is_cashback_coin`, 245 `virtual_quote_reserves: i128`, 261 `creator_fee_bps: u64`, 269 `can_edit_creator_fee`, 270 `is_holder_reward`, 271 `protocol_fees: u64`, 279 `creator_fees: u64`.

### 5.4 LP tokens — burned, and how to verify

What the migrate instruction does with LP [VERIFIED-LIVE, identical pattern in the 2025 `migrate` and the 2026 `migrate_v2`]:
1. PumpSwap `create_pool` mints `lp_token_amount_out` LP to `user_pool_token_account` = ATA(pool_authority, lp_mint) under Token-2022.
2. Still inside the pump instruction: Token-2022 **`burn`** of exactly that amount from that account (authority = pool_authority), then `closeAccount` of the LP token account.
3. `minimum_liquidity` (100) is never minted (`initial_liquidity − lp_token_amount_out = 100`).

Verification recipe (RPC only)
- **A. In the migration transaction**: in the inner instructions of the pump `migrate`/`migrate_v2` instruction find `{programId: Tokenz…, parsed.type: "burn", parsed.info.mint == lp_mint, parsed.info.authority == pool_authority, parsed.info.amount == <amount of the preceding mintTo on lp_mint>}`.
- **B. Current state**:
  - `getTokenSupply(lp_mint)` → `result.value.amount`. `"0"` = no LP token exists at all (2026 coin).
  - `getAccountInfo(ATA(pool_authority, lp_mint, Token-2022))` → `null` (closed).
  - `Pool.lp_supply` is **not** the circulating LP: it "is the total supply of the `lp_mint` without burns and lock-ups" [VERIFIED-DOC `docs/PUMP_SWAP_README.md`]. So `Pool.lp_supply − getTokenSupply(lp_mint)` = burned.
- **C. Third-party LPs**: anyone may `deposit` into a canonical pool afterwards and hold withdrawable LP. 2025 coin live: `Pool.lp_supply 4194352106721`, LP mint supply `919287139`, held by a single non-pump account. To list LP holders without `getTokenLargestAccounts`: `getProgramAccounts(Tokenz…, {"encoding":"jsonParsed","filters":[{"memcmp":{"offset":0,"bytes":"<lp_mint>"}}]})` — worked on the public RPC for an LP mint (5 accounts). [VERIFIED-LIVE] **[INFERRED]** the withdrawable fraction of the pool is roughly `lp_mint.supply / Pool.lp_supply`; I did not read the `withdraw` math.
- LP is **burned, not locked**; there is no locker account. [VERIFIED-DOC + VERIFIED-LIVE]

### 5.5 Pool liquidity pitfalls (new in 2026)

- **Boost**: in all three 2026 `migrate_v2` samples the pump instruction CPIs PumpSwap `init_boost` (discriminator hex `8ce9215e845ac28f`) right after `create_pool`. Live effect on the SOL coin: 17.584505866 SOL moved from the pool quote vault to `boost_vault` = ATA(`PDA(["boost_vault", pool], pAMM)`, quote mint); pool quote vault left with 67.778711654 SOL; `Pool.virtual_quote_reserves` set to 17584505866. AMM-IDL also has `boost_buy_and_burn(quote_amount_in, min_base_amount_burned)` signed by `GlobalConfig.boost_authority`, emitting `BoostBuyAndBurnEvent {… base_amount_burned, boost_vault_remaining}`. [VERIFIED-LIVE] [VERIFIED-DOC AMM-IDL] There is **no prose doc** for boost in PUMP-DOCS ("see the existing docs" in `docs/VIRTUAL_QUOTE_RESERVES_FEE_ADJUSTMENT.md` points to nothing I could find) — purpose **[INFERRED]**: pump-controlled SOL used later to buy and burn the coin, which would also explain the coin's `supply` being below 1e15.
- **Pricing uses effective reserves**: `effective_quote_reserves = pool_quote_token_account.amount + Pool.virtual_quote_reserves`; `virtual_quote_reserves = boost_reserves − protocol_fees − creator_fees` and can be negative. [VERIFIED-DOC `docs/PUMP_SWAP_README.md`, `docs/NEGATIVE_VIRTUAL_QUOTE_RESERVES.md`, `docs/VIRTUAL_QUOTE_RESERVES_FEE_ADJUSTMENT.md`] Live: 2025 pool `virtual_quote_reserves = −752854` with `creator_fees = 752854`. Note `PUMP_SWAP_README.md` still says the field "is `0` on all pools today" — stale.
- For a "real liquidity" fact report the vault balance: `getAccountInfo(Pool.pool_quote_token_account, jsonParsed)` → `…info.tokenAmount.amount` (or `getTokenAccountsByOwner(pool, {"mint": quote})`, which worked live), and separately the virtual part.

### 5.6 Historic Raydium migration and telling them apart

- [VERIFIED-DOC `docs/PUMP_PROGRAM_README.md`]: "`withdraw(withdraw_authority, mint)` is a now-disabled instruction which allowed the `withdraw_authority` pubkey to withdraw the liquidity of a completed bonding curve and migrate it to Raydium from an off-chain server." `Global.enable_migrate` "is used to enable the new `migrate` instruction and disable the deprecated `withdraw` instruction. Currently, it is set to `true`."
- [VERIFIED-DOC `docs/PUMP_CREATOR_FEE_README.md`]: creator fees are not paid for "coins already migrated to Raydium, as that program is not under our control."
- `withdraw` is **absent from the current IDL**. In PUMP-IDL-2025-04 its discriminator is `[183, 18, 70, 156, 148, 109, 161, 34]` = hex `b712469c946da122`, accounts `global, last_withdraw, mint, bonding_curve, associated_bonding_curve, associated_user, user, system_program, token_program, rent, event_authority, program`. [VERIFIED-DOC]
- **Decision rule [INFERRED, not tested live]**: curve `complete == true` and
  - canonical PumpSwap pool PDA exists → PumpSwap migration;
  - pool PDA does not exist and the curve history contains a successful pump `withdraw` (disc `b712469c946da122`) → Raydium-era migration; the pool was then created off-chain-driven in a separate transaction by the withdraw authority, so pump's instruction does not name the Raydium pool;
  - neither → completed but not yet migrated.
- Raydium program id, Raydium pool derivation, what happened to Raydium LP tokens, and the PumpSwap cut-over date: **NOT FOUND** in official pump sources. (Earliest PumpSwap migration I observed: 2025-03-31; docs repo initial commit 2025-04-04.) I did not inspect a Raydium-era coin.

### 5.7 Creator fees / creator vault (relevant to "where does the creator earn")

- Curve: `creator_vault = PDA(["creator-vault", BondingCurve.creator], pump)`; lamports accrue there on each trade; collected with `collect_creator_fee` signed by the creator. Introduced on mainnet "Monday, May 12, 11:00 AM UTC" (2025). [VERIFIED-DOC `docs/PUMP_CREATOR_FEE_README.md`, PUMP-IDL] [VERIFIED-LIVE: two transfers to the creator vault in the 2026 buy]
- PumpSwap: `coin_creator_vault_authority = PDA(["creator_vault", Pool.coin_creator], pAMM)` (note underscore vs hyphen) with a quote-mint ATA; only canonical pools get creator fees. [VERIFIED-DOC `docs/PUMP_SWAP_CREATOR_FEE_README.md`]
- v3/v2 trades keep fees on the curve/pool (`BondingCurve.creator_fee`, `Pool.creator_fees`) until a permissionless sweep. [VERIFIED-DOC PUMP-DOCS README, `docs/instructions/SWEEP_FEES.md`]
- The vault is keyed by **creator**, not by coin: one vault aggregates all coins of that creator.

Shape: `../shapes/solana-rpc-getTransaction-pump-migrate.json`

---

## 6. Finding the create transaction from RPC only

### 6.1 Recommended: page the bonding-curve PDA, not the mint

1. `bonding_curve = PDA(["bonding-curve", mint], pump)`.
2. Page `getSignaturesForAddress(bonding_curve)` to the end (4.8).
3. The oldest entry with `err == null` (lowest `slot`, then lowest `transactionIndex`) is the create transaction. Confirm: it contains a pump instruction with discriminator `181ec828051c0777` or `d6904cec5f8b31b4` whose `accounts[0] == mint`.
- Why it works: the curve account is created inside `create`/`create_v2` (live: `createAccount newAccount = <curve>` as an inner instruction), so nothing can reference a meaningful curve earlier; and its history stops growing at migration.
- Cost observed: 2025 coin → **1 call** (232 signatures). 2026 coin → **8 calls** (7,915 signatures). [VERIFIED-LIVE]
- Caveat [INFERRED]: any transaction can list any address as an account, so a junk transaction could reference the PDA before creation; hence "confirm" in step 3 and skip non-matching/failed entries.

### 6.2 The literal approach: page the mint

- `getSignaturesForAddress(mint)` paged to the oldest signature works the same way but the mint is referenced by **every** `transferChecked`, ATA creation and swap forever.
- Cost observed: 2025 coin → **45 pages (45,000 signatures) only got back to 2025-04-29**, still a month short of the 2025-03-31 creation; I stopped there. [VERIFIED-LIVE]
- Other pitfalls: sequential only (each page needs the previous page's last signature — no parallelism, no jump-to-oldest); pages can include failed transactions; public nodes may not retain full history for very old signatures [INFERRED]; SPL Token `transfer` (unchecked) does not reference the mint, so mint history is not a complete transfer log anyway [INFERRED from the instruction account lists seen live].

### 6.3 Alternatives

- **Pool-authority / mint-authority tricks**: `pool_authority` PDA history gives the migration (5.3), not the creation.
- **`mayhem_state` PDA** `["mayhem-state", mint]` (Mayhem program) is passed to every `create_v2`; whether it has an even shorter history than the curve was not tested.
- **Event stream**: subscribe to pump program logs and index `CreateEvent` going forward (standard `logsSubscribe`); not tested here.
- **Vanity check is not provenance**: do not infer "pump coin" or creation from the `pump` suffix.

### 6.4 `getTransaction` settings and pitfalls

- Always pass `"maxSupportedTransactionVersion": 1`. [VERIFIED-DOC SOL-DOCS-SRC `rpc/http/gettransaction.mdx`: "Set it to `0` to fetch legacy and v0 transactions. Set it to `1` to also fetch v1 transactions — the value must be the JSON integer `1`… If you omit this parameter, only legacy transactions will be returned—any versioned transaction will result in an error."] [VERIFIED-LIVE: with `0`, error `-32015` "Transaction version (1) is not supported by the requesting client. Please try the request again with the following configuration parameter: \"maxSupportedTransactionVersion\": 1"]
- `result.version` is `"legacy"`, `0` or `1`. Seen live: `legacy` (2025 migration), `0` (2025 create, 2026 migrations), `1` (2026 create).
- v1 messages: `transaction.message` has `transactionConfig {computeUnitLimit, heapSize, loadedAccountsDataSizeLimit, priorityFee}` and no `addressTableLookups`; no ComputeBudget instructions. `meta.costUnits` present on 2026 transactions. [VERIFIED-LIVE]
- v0 with lookup tables: with `jsonParsed`, `accountKeys[]` already includes looked-up addresses, each `{pubkey, signer, writable, source: "transaction" | "lookupTable"}`. With `json` encoding you would have to merge `meta.loadedAddresses` yourself. [VERIFIED-LIVE for jsonParsed; `json` behaviour not tested]
- Signers: `accountKeys[].signer == true`. Fee payer = index 0.
- Top-level keys seen: `blockTime, meta, slot, transaction, transactionIndex, version`. `meta` keys: `computeUnitsConsumed, costUnits, err, fee, innerInstructions, logMessages, postBalances, postTokenBalances, preBalances, preTokenBalances, rewards, status`.

Shape: `../shapes/solana-rpc-getTransaction-pump-create.json`

---

## 7. Live inspection log

Endpoint `https://api.mainnet-beta.solana.com`, no key, sequential, ≥1.2 s between calls. Command form for every call:

```bash
curl -sS -m 60 https://api.mainnet-beta.solana.com -X POST -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"<METHOD>","params":<PARAMS>}'
```

PDAs were derived locally (SHA-256 + ed25519 off-curve check) and cross-checked against addresses printed in PUMP-DOCS. pump/AMM data was decoded locally with the official IDL JSON.

### 7.1 Coin A — legacy generation, migrated to PumpSwap in 2025

Mint `7LSsEoJGhLeZzGvDofTdNg7M3JttxQqGWNLo6vWMpump`. Public source of the address: the example `Pool` account in PUMP-DOCS `docs/PUMP_SWAP_README.md` (`base_mint`).

| # | Call | Result |
|---|---|---|
| 1 | `getAccountInfo [mint, {"encoding":"jsonParsed"}]` | owner Tokenkeg…, `program "spl-token"`, space 82, decimals 6, `mintAuthority null`, `freezeAuthority null`, `supply "999203433930456"`, no `extensions` |
| 2 | `getSignaturesForAddress [mint, {"limit":1000}]` | 1000 items; newest 2026-11-12, oldest of page 2026-07-15 |
| 3 | derived | curve `3MUkKMbuornHohtAtzrToSzqkj1gEEhQqYVz8sZnmQg1` (bump 254); Metaplex PDA `DmwqzAppxfZoXLB3CXRxMxMWTkG2DSWeMfup9JBg7Kzx`; pool authority `9XDYTfQKwW8sHPqnFdUreMmtmffmkHVPGTNV2e3LKxNW`; pool `GseMAnNDvntR5uFePZ51yZBXzNSn7GdFPkfHwfr6d77J`; LP mint `6dpnPD6UWDw5hbJEuPQwnCCMba1JYwHANKuL6GQ6otAH` — pool, pool creator and LP mint equal the values printed in the docs example |
| 4 | `getSignaturesForAddress [curve, {"limit":1000}]` | **232** items, single page; 104 with `err != null`; oldest two share slot 330415943 (`transactionIndex` 10 and 1526) |
| 5 | `getTransaction ["64aiyxEirauvgQbbQovRAWQvUscF1Qmz9s8mjWWEEWVkTcFfyxoYHvsLb5AESTRrL7MthLb1oo38NdKm95dkFmeU", {"encoding":"jsonParsed","maxSupportedTransactionVersion":0}]` | **create tx**. slot 330415943, blockTime 1743438863 (2025-03-31), version 0, 1 signer-wallet `5L5k7gtNLbeXdzpvNrFshg1E1id1ceUDfc6vPUTxp98q` (fee payer = `user` = `creator` arg) + mint as second signer. Top-level: ComputeBudget ×2, pump `create` (14 accounts, disc `181ec828051c0777`), ATA `createIdempotent`, pump `buy` (12 accounts). Programs: ComputeBudget, pump, System, SPL Token, ATA, Metaplex. Log instruction names: Create, InitializeMint2, GetAccountDataSize, InitializeImmutableOwner, InitializeAccount3, MintTo, SetAuthority, (ATA) GetAccountDataSize, InitializeImmutableOwner, InitializeAccount3, Buy, Transfer. Inner of `create`: createAccount(mint, 82 bytes, owner Tokenkeg) → initializeMint2(decimals 6, mintAuthority = pump PDA) → createAccount(curve, 49 bytes) → ATA create → Metaplex CPI (144-byte data) → mintTo 1000000000000000 → setAuthority(mintTokens → null) → pump self-CPI `CreateEvent`. Creator's buy: `TradeEvent` sol_amount 1000000000, token_amount 34612903225806 |
| 6 | `getAccountInfo [curve, {"encoding":"base64"}]` | owner pump, 150 bytes; decoded: all reserves 0, `token_total_supply 1000000000000000`, `complete true`, `creator 5L5k7g…`, flags false, `quote_mint` default |
| 7 | `getAccountInfo [metadata PDA, {"encoding":"jsonParsed"}]` | owner Metaplex, 607 bytes, **returned as base64** (not parsed); decoded: key 4, update_authority `TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM`, `is_mutable false`, creators `[{5L5k7g…, verified false, share 100}]`, token_standard 2 |
| 8 | `getAccountInfo [pool, base64]` | owner pAMM, 300 bytes; `index 0`, `creator` = pool authority, `lp_supply 4194352106721`, `coin_creator 5L5k7g…`, `virtual_quote_reserves −752854`, `creator_fees 752854` |
| 9 | `getAccountInfo [LP mint, jsonParsed]` | owner Tokenz…, decimals 9, `mintAuthority` = pool, `supply "919287139"` |
| 10 | `getSignaturesForAddress [pool authority, {"limit":1000}]` | 12 items, 9 failed (3 succeeded: the migration, one transaction one slot later and one in 2025-12, neither inspected) |
| 11 | `getTransaction ["3xP4ZANkJexrT75PmWKEAA5bjhNnzJcK6JkV1pxwkHJZmMtt4KpB9tj3aw9fK6N7wRCCPGakkzYzhB76TRLXPGHN", {…,"maxSupportedTransactionVersion":0}]` | **migration tx**. slot 330423899, blockTime 1743442059 (53 min after create), version legacy. Same transaction: final `buy` (emits `CompleteEvent` + `TradeEvent` with `real_token_reserves 0`) then pump `migrate` (24 accounts). Inner: 4× ATA createIdempotent, transfer 206900000000000 tokens, syncNative, CPI pAMM `create_pool(index 0, base 206900000000000, quote 84990359145)`, LP `mintTo 4193388284700`, `CreatePoolEvent`, closeAccount ×2, **Token-2022 `burn 4193388284700`** of LP, closeAccount(LP ATA), `CompletePumpAmmMigrationEvent` |
| 12 | `getAccountInfo [ATA(pool authority, LP mint), jsonParsed]` | `value: null` |
| 13 | `getProgramAccounts [Tokenz…, {jsonParsed, memcmp offset 0 = LP mint}]` | 5 token accounts; one non-zero holding all 919287139 |
| 14 | `getTokenSupply [LP mint]` | `amount "919287139"` |
| 15 | mint paging, 45 × `getSignaturesForAddress [mint, {"limit":1000,"before":…}]` | 45,000 signatures, reached only blockTime 1745956880 (2025-04-29); creation not reached |

### 7.2 Coin B — `create_v2` generation, created and migrated on 2026-11-12

Found from chain only: `getSignaturesForAddress ["39azUYFWPz3VHgKCf3VChUwbpURdCHRxjWVowf5jUJjg", {"limit":25}]` (pump `withdraw_authority`, named in PUMP-DOCS), then `getTransaction` on three of the results. Mint `3tM2sPnYv5RytAUZHShFHzc9gUcSSDtfEemLWnhSpump`.

| # | Call | Result |
|---|---|---|
| 1 | `getTransaction ["nuYyniCCS7bgKr6aHZQcuYSqo4eYSDTkFVhWH8u2b8ogNzMV87A5UFiZW4MXuvGjrnkN3RyxAU1GbtC5mhLPoc1", {…,"maxSupportedTransactionVersion":0}]` | **migration tx**. slot 468632750, blockTime 1794509624, version 0 with lookup table (11 of 29 keys `source: "lookupTable"`). Top-level: ComputeBudget ×2, pump `migrate_v2` (29 accounts, disc `bbcb121fceedfe29`). Inner (50 instructions): ATA creations, transferChecked of base, syncNative, CPI pAMM `create_pool(index 0, base 205996287129610, quote 85363217520, coin_creator = holder-rewards PDA, is_holder_reward true)`, LP `mintTo 4193388351407`, `CreatePoolEvent`, CPI pAMM `init_boost` (17584505866 lamports of wSOL moved pool vault → boost vault, `InitBoostEvent`), closeAccount ×2, **Token-2022 `burn 4193388351407`** LP, closeAccount(LP ATA), `CompletePumpAmmMigrationEvent`. Log names: MigrateV2, …, CreatePool, InitializeMint2, …, MintTo, InitBoost, CloseAccount, Burn, CloseAccount |
| 2 | `getTransaction ["hZ6Nu5m5CGratc39WoQ3Tx5Z2duV59RhCpAwxVU3vAG3Cx2Rkx7eER8yBF7pq271Lih5CA461RLqUXmtARtxJU5", …]` | another coin: successful `migrate_v2`, 55,575 CU, **no inner instructions** (idempotent no-op) |
| 3 | `getTransaction ["2LQpoYwXkHYZFBu5yhG34exT15Q5cKhuZs28imD1Pb9C2bYC28ZEQqEFaNqGSMXvP4sDbns6jRsoogKX1YrcC61L", …]` | another coin: `migrate_v2` where `quote_mint` is another pump coin (pump-coin-quoted pair) |
| 4 | `getAccountInfo [mint, jsonParsed]` | owner Tokenz…, `program "spl-token-2022"`, space 416, decimals 6, both authorities `null`, `supply "936391684020386"`, extensions `metadataPointer{authority null, metadataAddress = mint}`, `tokenMetadata{updateAuthority null, additionalMetadata []}` |
| 5 | derived | curve `8DWZs2rHCiNa2JX5nnHbd87k6v5HD8MRh8iPPhqURMy4`; pool authority `6wEcQcKwwdRCdokSoyGtWtQPyQBUQhV8KLwJJaHap3Vd`; pool `HePvL3uwEmmgPB7U3VRYNDMC6jsBf8FpQXkC919tMYN5`; LP mint `6yWW1LeuqqaohB7xvZQmPE6ryKMUMkBsbvHeGwkJnzJv` — all equal the accounts in tx #1 |
| 6 | 8 × `getSignaturesForAddress [curve, {"limit":1000[,"before":…]}]` | **7,915** signatures; oldest page tail: slot 468597993 idx 183 (create), 468597993 idx 254, then slot 468597994 |
| 7 | `getTransaction ["2efKXQFuLH7R4md3VLhY9M5Qd4QrzGwfm7KyppFcvSntqdWrmMJwkmBMSQ2gqszhkFxoPireEi8UtfzKX62HcryM", {…,"maxSupportedTransactionVersion":0}]` | **error** `{"code":-32015,"message":"Transaction version (1) is not supported by the requesting client. Please try the request again with the following configuration parameter: \"maxSupportedTransactionVersion\": 1"}` |
| 8 | same with `"maxSupportedTransactionVersion":1` | **create tx**. slot 468597993, blockTime 1794502146, **version 1**, 2 signatures; signers: `5YastnoFsq2qGVxYi32mLBhhYrbQ9XBnSEbYEeASyZ75` (fee payer = `user`) and the mint. 36 account keys. Top-level: System transfer, pump `create_v2` (16 accounts, disc `d6904cec5f8b31b4`, args creator = `5Yastn…`, is_mayhem_mode false, is_cashback false, creator_fee_bps 0, is_holder_reward true), ATA `createIdempotent`, pump `buy_v2` (27 accounts), System transfer. Programs: System, pump, Token-2022, ATA, Pump Fees (CPI `GetFeesWithQuoteMint`); Mayhem program only as an account. Log names: CreateV2, InitializeMint2, GetAccountDataSize, InitializeImmutableOwner, InitializeAccount3, MintTo, SetAuthority, …, BuyV2, GetFeesWithQuoteMint, TransferChecked. Inner of `create_v2`: createAccount(mint, 234 bytes, owner Tokenz) → initializeMetadataPointer → initializeMint2 → createAccount(curve, 166 bytes) → ATA create → System transfer to mint (rent top-up) → initializeTokenMetadata → updateTokenMetadataAuthority(null) → mintTo 1000000000000000 → setAuthority(mintTokens → null) → `CreateEvent` (`user 5Yastn…`, **`creator 6xs1Eznpx5A8BT1ej4RzV4MWo7E8kEmUShMqmQDm67QD`** = PDA `["holder-rewards", mint]`, `token_program` Tokenz, `is_holder_reward true`). `TradeEvent`: sol_amount 1459349242, token_amount 49774765656712, `fee_basis_points 95`, `creator_fee_basis_points 30`, `ix_name "buy"` |
| 9 | `getAccountInfo [curve, base64]` | 166 bytes; reserves 0, `complete true`, `creator` = holder-rewards PDA, `is_holder_reward true`, `initial_virtual_quote_reserves 30000000000`, `post_complete_base_out 903712870390`, `post_complete_quote_in 372855672` |
| 10 | `getAccountInfo [pool, base64]` | 301 bytes; `lp_supply 4193388351507`, `virtual_quote_reserves 17571687938`, `protocol_fees 7791289`, `creator_fees 5026639` |
| 11 | `getAccountInfo [LP mint, jsonParsed]`, `getTokenSupply [LP mint]` | supply `"0"` |
| 12 | `getAccountInfo [Metaplex PDA of mint, jsonParsed]` | `value: null` |
| 13 | `getTokenAccountsByOwner [pool, {"mint": wSOL}, {"encoding":"jsonParsed"}]` | 1 account, 41.824162526 wSOL at read time |
| 14 | `getAccountInfo [Global]`, `[AMM GlobalConfig]` (base64) | decoded values in 4.1; `GlobalConfig.boost_enabled true`, `lp_fee_basis_points 20`, `protocol_fee_basis_points 5` |

### 7.3 Blocked / rate-limited methods

| Method | Endpoint | Result |
|---|---|---|
| `getTokenLargestAccounts` (both mints and both LP mints, 5 attempts during the session, incl. one after a 20 s pause) | api.mainnet-beta.solana.com | HTTP **429**, body `{"jsonrpc":"2.0","error":{"code": 429,"message":"Too many requests for a specific RPC call"}, "id": 1 }`; headers `retry-after: 10`, `x-ratelimit-tier: free`, **`x-ratelimit-method-limit: 0`**, `x-ratelimit-method-remaining: -1`. Other headers on that response: `x-ratelimit-rps-limit: 250`, `x-ratelimit-conn-limit: 40`. |
| `getTokenLargestAccounts` | solana-rpc.publicnode.com (unauthenticated) | HTTP **403**, `{"jsonrpc":"2.0","error":{"code":-32602,"message":"Indexed requests require a personal token. Get one at: https://www.allnodes.com/publicnode"},"id":1}` |
| every other method used (`getAccountInfo`, `getSignaturesForAddress`, `getTransaction`, `getTokenSupply`, `getTokenAccountsByOwner`, `getProgramAccounts` with one memcmp filter on a small mint) | api.mainnet-beta.solana.com | HTTP 200 every time, ~100 calls at ≤0.8 req/s |

- **Consequence**: top-holder concentration cannot be read from the free public RPC with the standard method. `getProgramAccounts` filtered by mint worked for a 5-account LP mint; I did **not** try it on a coin mint with thousands of holders (size/timeout unknown).

---

## 8. Shape files written

Directory `../shapes/`. Two requested names already existed (written by someone else), so I used distinct names and did not touch the existing files.

| File | Origin |
|---|---|
| `solana-rpc-getAccountInfo-mint.json` | live (Token-2022 pump mint; legacy mint under `_also_observed_legacy_spl_token_mint`) |
| `solana-rpc-getAccountInfo-metadata.json` | live (Metaplex PDA, base64 + `_decoded`; `null` result for a `create_v2` coin under `_also_observed_create_v2_coin`) |
| `solana-rpc-getTransaction-pump-create.json` | live (`create_v2`, v1 transaction; the `-32015` error under `_error_with_maxSupportedTransactionVersion_0`) |
| `solana-rpc-getSignaturesForAddress-pump-bonding-curve.json` | live (requested name `solana-rpc-getSignaturesForAddress.json` already existed) |
| `solana-rpc-getTokenLargestAccounts-public-rpc.json` | **official docs example** + the two live error bodies (requested name already existed; live call blocked) |
| `pump-bonding-curve-account.json` | live (base64 + `_decoded` via official IDL) |
| `solana-rpc-getTransaction-pump-migrate.json` | live (`migrate_v2`) |

Extra underscore-prefixed keys (`_decoded`, `_also_observed_*`, `_error_*`, `_live_error_*`) sit beside the required wrapper keys; `_decoded` content is my decoding, not RPC output. Wallets, mints, signatures, token name/symbol/URI and blockhash are placeholders; pump instruction `data` and base64 account data are replaced by descriptive placeholders that keep length and discriminator.

---

## 9. Could not confirm (ordered by importance)

1. **Top holders via public RPC**: `getTokenLargestAccounts` is blocked on the free endpoint; no live shape. Whether `getProgramAccounts` by mint is viable for a coin with many holders was not tested.
2. **Legacy coins older than 2025-03** (before creator fees, before PumpSwap): not inspected. Unknown whether their Metaplex metadata is also `is_mutable = false` with the pump PDA as update authority, and whether their `create` data lacks the `creator` arg. One legacy sample only.
3. **Raydium-era migrations**: only doc statements. No live sample; Raydium program id, pool discovery, LP fate, and the exact PumpSwap cut-over date are NOT FOUND in official pump sources. The decision rule in 5.6 is untested.
4. **Whether legacy `create` still mints new coins today**, and any date for its deprecation: NOT FOUND.
5. **Boost**: no official prose. That boost SOL is used for buy-and-burn, and that this explains `supply < 1e15`, is inferred from IDL names and one sample. Who can trigger it and on what schedule: only `GlobalConfig.boost_authority` as signer is known.
6. **Mayhem mode behaviour** (what the mayhem program/agent does): NOT FOUND. No mayhem coin inspected.
7. **Guarantee that pump Token-2022 mints never carry other extensions**: one sample + one doc sentence; no explicit statement.
8. **`transactionIndex` in `getSignaturesForAddress`**: present live, absent from the official method docs; availability on other RPC providers unknown.
9. **`user` ≠ fee payer** and **`user` ≠ `creator` arg** cases: documented/possible, not observed live (both samples had them equal).
10. **Since when `migrate_v2` replaced `migrate`**, and whether `migrate` is still callable: NOT FOUND.
11. **Anchor's definition of the event self-CPI prefix `e445a52e51cb9a1d`**: value taken from live data only.
12. **Raw (non-jsonParsed) Token-2022 mint TLV layout** and SPL `Mint` byte offsets: not read from source; use jsonParsed.
13. **LP withdrawable share formula** (`lp_mint.supply / Pool.lp_supply`): inferred.
14. **`sol_amount` semantics in `TradeEvent` for non-SOL-quoted coins**, and USDC/pump-coin-quoted create flows: not inspected.
15. **`bondingCurveV2Pda` (`"bonding-curve-v2"`)** in the npm SDK: purpose unknown.
16. **Published rate limits of the public endpoint**: the official page did not load; only response headers observed.

## 10. Pages that did not load

- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/getsignaturesforaddress — HTTP 429 ("Vercel Security Checkpoint"), via both WebFetch and curl
- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/gettokenlargestaccounts — HTTP 429
- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/gettransaction — HTTP 429
- PAGE DID NOT LOAD: https://solana.com/docs/rpc/http/getaccountinfo — HTTP 429
- PAGE DID NOT LOAD: https://solana.com/docs/tokens/extensions — HTTP 429
- PAGE DID NOT LOAD: https://solana.com/llms.txt — HTTP 429
  - Workaround used for all of the above: the `.mdx` sources in https://github.com/solana-foundation/solana-com (SOL-DOCS-SRC), which loaded.
- PAGE DID NOT LOAD: https://developers.metaplex.com/token-metadata/accounts — 308 redirect to https://metaplex.com/docs/token-metadata/accounts, which returned HTTP 404. Workaround: MPL-SRC source code.
- PAGE DID NOT LOAD: https://github.com/pump-fun/pump-sdk — HTTP 404 (npm `repository` target; not public). Workaround: npm tarball.
- Not attempted: spl.solana.com (the needed facts were covered by the solana-program repositories and SOL-DOCS-SRC).
