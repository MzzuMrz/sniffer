# Third-party token-security and holder-cluster APIs for Solana (pump.fun tokens)

Access date for every URL in this file: **2026-11-12**.

Marking: **[VERIFIED]** = the official page (or the official page's own data endpoint) was loaded today and says so, or it was observed in a live unauthenticated call. **[INFERRED]** = deduced, or taken from a non-official / archived source (source named).

How pages were read: official docs were downloaded as raw Markdown / OpenAPI JSON where the site offers it (`.md`, `llms.txt`, `openapi.json`, `swagger/doc.json`), so field names and prices below are copied from the source text, not from memory.

Live unauthenticated calls made (no API key used anywhere): `GET api.rugcheck.xyz/v1/stats/recent` (to pick a pump.fun mint), `GET api.rugcheck.xyz/v1/tokens/{mint}/report`, `GET api.rugcheck.xyz/v1/tokens/{mint}/insiders/graph`, `GET api.gopluslabs.io/api/v1/solana/token_security?contract_addresses={mint}`. Two public pricing-data endpoints used by the vendors' own pricing pages were also read: `api.fluxrpc.com/v1/plans?api_type=rugcheck` and `shop.bubblemaps.io/api-subscriptions/plans`.

---

## 0. Short answer

| Need | Best documented option today | Why | Main blocker |
|---|---|---|---|
| Token security checks, free | **RugCheck** `GET /v1/tokens/{id}/report` (no key) and **GoPlus** Solana token security (no key needed in practice) | Both answered a live unauthenticated call for a pump.fun mint | Neither publishes terms covering display in another product (RugCheck: no terms page exists; GoPlus: none found) |
| Holder clusters with a real API | **InsightX** DEX Metrics (`/clusters`, `/bundlers`, `/insiders`, `/snipers`) and **Bubblemaps** Data API (`/v0/tokens/map`) | Both have full official docs, field definitions, pricing | InsightX terms forbid exposing API data "in raw or substantially similar form"; Bubblemaps terms page did not load |
| Third-party score to show next to its source | RugCheck `score` / `score_normalised`, InsightX `results.simple.score` (0-100, 100 = safe), Bubblemaps `bubblemaps_score` (0-100, 100 = more decentralized), Solana Tracker `risk.score` (0-10, 10 = riskiest), Birdeye `risk_score` / `token_rating`, Solsniffer Snifscore | See per-provider sections | Scales point in opposite directions; RugCheck does not document its scale at all |

---

## 1. InsightX (Atlas / Atlas Live, Scanner, DEX Metrics)

Docs index: https://docs.insightx.network/llms.txt . Base URL `https://api.insightx.network` [VERIFIED, https://docs.insightx.network/reference/introduction].

### 1.1 General facts

| Topic | Finding | Source | Mark |
|---|---|---|---|
| Auth | Every request needs header `X-API-Key` (UUID). Missing header gives 401 `Missing X-API-Key`. WebSocket: `wss://api.insightx.network/ws/?api-key=...` | https://docs.insightx.network/reference/auth | VERIFIED |
| Key signup | "Sign up and create your API key at the InsightX Hub. Free and paid plans are available." Hub: https://hub.insightx.network/ | https://docs.insightx.network/reference/introduction | VERIFIED |
| Plans | Free: $0/month, 5 requests/minute, 1,000 requests/month, 1 WebSocket connection, 1 WebSocket topic, community support. Pro: price "Custom", 150 req/min, 500,000 req/month, 5 WS connections, 40 topics, SLA. Enterprise: all custom. "All plans include full access to every API endpoint". Free: "no credit card required". | https://docs.insightx.network/reference/plans | VERIFIED |
| Pro price in money | NOT FOUND (page says "Custom") | same | VERIFIED that it is not published |
| Rate-limit mechanics | Counters are per account, not per key. Headers `X-RateLimit-Minute-Remaining`, `X-Quota-Month-Remaining`; 429 with `Retry-After` on the minute limit. Free tier has an extra per-IP limit (`X-RateLimit-IP-Minute-Remaining`, `X-RateLimit-IP-Month-Remaining`). | https://docs.insightx.network/reference/auth | VERIFIED |
| Solana coverage | Network id `sol`. Scanner: `sol, eth, base, bsc, sui`. Cluster / sniper / bundler / insider / distribution / overview metrics: "All networks" in the support table, but the DEX Metrics overview page says bundlers and insiders are "Available for Solana" and the overview endpoint returns 0 for snipers/bundlers/dev/insiders on EVM. DEX Trades: `sol, sui`. | https://docs.insightx.network/reference/supported-networks ; https://docs.insightx.network/reference/dex-metrics-api-overview | VERIFIED (the two pages disagree slightly on non-Solana coverage; irrelevant for Solana) |
| Roadmap | "Coming soon": token creator metrics (deployer history, past launches, risk signals), holder PnL, decentralization score. So deployer history is NOT available today. | https://docs.insightx.network/reference/upcoming-api-endpoints | VERIFIED |
| "Atlas API" (snapshot data) | Listed in the product table and roadmap as available since August 2025, but its docs page returns "Page not found" and it is absent from the docs index. | https://docs.insightx.network/reference/atlas-api-overview (404) | VERIFIED that the page is missing |

### 1.2 Endpoints

All rows: auth = `X-API-Key`; cost = counts as 1 request against plan quota (Free 1,000/month, 5/min) [VERIFIED plans page; per-endpoint weighting is not mentioned anywhere, so "1 request each" is INFERRED].

| Endpoint | Fields returned + exact meaning | Where it stops | Source | Mark |
|---|---|---|---|---|
| `GET /scanner/v1/tokens/{network}/{token_address}` | Top level: `network{name,symbol}`, `token{address,name,symbol,logo,decimals,total_supply,additional_info,age,socials[]}`, `extensions{token2022,metaplex_metadata,uri_metadata}`, `results{generated_at,simple,advanced}`. `results.simple.score`: "Safety score from 0 (dangerous) to 100 (safe)"; "A score below 60 generally indicates significant risks were found". `simple.message`: label such as "OK", "Caution", "High Risk". `simple.reasons[]`: findings that contributed, e.g. "Mint authority not renounced". Solana `results.advanced`: `honeypot.score` 0-100 (0 none; 30 permanent delegate set; 50 custom transfer hook; 90 transfer tax above 20% with high max; 100 multiple top holder accounts frozen) and `honeypot.message`; booleans `renounced` (mint authority revoked), `mintable`, `freezable`, `drainable` (permanent delegate), `pausable`, `transfer_paused`, `metadata_mutable`; `authorities{mint_authority,freeze_authority,update_authority,pause_authority,transfer_fee_config_authority,withdraw_withheld_authority,transfer_hook_authority,delegate_authority,mint_close_authority,metadata_pointer_authority}` (null = revoked); `tax{pct,max_amount}`; `top_accounts_frozen[]` (checked among top 20 token accounts); `creator{address,balance}`; `locked_liquidity[]{pair_address,dex,total_locked,locks[]{percentage,type: "burn" or "vested"}}` sorted by 24h volume; `locked_liquidity_weighted` (volume-weighted locked % 0-100); `holder_count`; `top_holders[]{address,token_account,balance}` (top 20). | The score formula is not published ("derived from the advanced indicators"). No holder-concentration percentage field (only raw top-20 balances). No deployer history. Docs example leaves `advanced` empty. | https://docs.insightx.network/reference/scanner-api-overview ; https://docs.insightx.network/reference/scanner-solana-indicators | VERIFIED |
| `GET /dex-metrics/v1/{network}/{token_address}/clusters` | `total_cluster_pct` = "the total percentage of supply held by wallets that belong to a cluster". `clusters[]{pct, tags[], cluster_addresses[]{address,balance,percentage,tags[]}}`. Tags: `wallet`, `smart_contract`, `funding_address` ("Address that funded other wallets in the cluster -- a strong signal of common ownership"), `intermediary`, `volume_bot`, `exchange`, `team`, `liquidity_pool`, `vesting`, `presale`, `burn`. Cluster-level tags are inherited from any member. | **No edges.** The response lists members and tags but not which wallet is linked to which, nor the transfer / funding transaction behind a link, nor timestamps, nor a confidence value. Cluster definition is only described in prose: "based on funding patterns, intermediary wallets, and transfer behaviour". Empty response `{total_cluster_pct: 0.0, clusters: []}` means "no cluster data or snapshot exists", which is indistinguishable from "no clusters found". | https://docs.insightx.network/reference/dex-metrics-clusters ; https://docs.insightx.network/reference/dex-metrics-api-overview | VERIFIED |
| `GET /dex-metrics/v1/{network}/{token_address}/snipers` | `total_sniper_pct` (current supply % held by snipers), `count{total,sold_partially,sold_fully,bought_more}`, `snipers[]{address,balance,percentage}`. Definition: "wallets that executed buy transactions within the first 3 blocks after the token's first DEX event". Balances are current, not the original purchase. | The same docs set also says "within the first minute of trading" in the endpoint summary, so the definition is stated two ways. No buy transaction signature returned. | https://docs.insightx.network/reference/dex-metrics-snipers ; https://docs.insightx.network/llms.txt | VERIFIED |
| `GET /dex-metrics/v1/{network}/{token_address}/bundlers` | `total_bundlers_pct`, `bundlers[]{address,balance,percentage,reasons[] or null,slot or null}`. Definition: "coordinated multi-wallet swaps within a single transaction or very tight block window". `reasons` example: "multi-wallet swap in single tx". `slot` = block when bundling was detected. | No transaction signature, no bundle id grouping wallets together. | https://docs.insightx.network/reference/dex-metrics-bundlers | VERIFIED |
| `GET /dex-metrics/v1/{network}/{token_address}/insiders` | `total_insiders_pct`, `insiders[]{address,balance,percentage}`. Definition: "wallets linked to the token creator or deployer"; creator resolved from on-chain data or external sources "(e.g. Solscan)". | The linking rule is not specified. No per-wallet reason. | https://docs.insightx.network/reference/dex-metrics-insiders | VERIFIED |
| `GET /dex-metrics/v1/{network}/{token_address}` (overview) | `cluster_pct`, `snipers_pct`, `bundlers_pct`, `dev_pct` (deployer/creator), `insiders_pct` (excluding dev), `top10_pct` (top 10 holders "excluding known liquidity pools"). | Percentages only. | https://docs.insightx.network/reference/dex-metrics-overview-endpoint | VERIFIED |
| `GET /dex-metrics/v1/{network}/{token_address}/distribution` | `gini` (0-1), `hhi` (0-1), `nakamoto` (min holders to exceed 50%), `top_10_holder_concentration` (% excluding known LPs). | Computed on raw holders, not on clustered entities (nothing says otherwise). | https://docs.insightx.network/reference/dex-metrics-distribution | VERIFIED |
| `GET /labels/v1/{network}/{addresses}` | Up to 100 comma-separated addresses. `[{address,label,tags[],smart_contract}]`. Tags: `cex, dex, market-maker, bridge, lending, staking, nft, governance, token`. Unknown addresses come back with empty label/tags. | Entity labels only, no risk labels. | https://docs.insightx.network/reference/labels-api-overview | VERIFIED |
| WebSocket streams (clusters, bundlers, insiders, snipers, dex trades, scanner) | Clusters event has the same structure as REST plus `total_supply`. DEX Metrics stream networks: `sol, eth, base, bsc`. | Free plan: 1 connection, 1 topic. | https://docs.insightx.network/reference/dex-metrics-clusters ; https://docs.insightx.network/reference/supported-networks | VERIFIED |

### 1.3 Atlas Live (the embeddable holder map)

| Topic | Finding | Source | Mark |
|---|---|---|---|
| What it shows | "Each node represents a wallet, and the connecting lines trace the flow of tokens between them in real time." | https://docs.insightx.network/docs/introduction | VERIFIED |
| Proxies | "Proxy nodes highlight wallets that are connected through shared activity. This includes similar funding patterns, intermediary wallets, coordinated behavior and newly created wallets." Funding address = "the first address to send funds to another wallet". | https://docs.insightx.network/docs/proxy-examples | VERIFIED |
| Behavioral nodes | Mixer Funded ("Funds with a hidden origin"), Volume bot, Fresh Wallet ("New low-activity wallets"), Coordinated Fundings ("Funded in similar timeframes"). | https://docs.insightx.network/docs/behavioural-nodes | VERIFIED |
| Integration | iframe (web), mobile, Telegram mini app. Query params: `embed_id` ("Required to authenticate embeds outside localhost. Issued to partners only."), `preview`. Chain id for Solana: `sol`. | https://docs.insightx.network/docs/implementation ; https://docs.insightx.network/docs/query-parameters ; https://docs.insightx.network/docs/supported-chains | VERIFIED |
| Cost / access | Free on `127.0.0.1`, `localhost`, `0.0.0.0` only. Production needs domain whitelisting, "only after a payment has been confirmed". "fixed-price monthly subscription"; "All prices are quoted individually". Not tied to holding their token. | https://docs.insightx.network/docs/whitelisted-domains-for-developers ; https://docs.insightx.network/docs/how-to-get-whitelisted ; https://docs.insightx.network/docs/pricing | VERIFIED |
| Embed price | NOT FOUND (quote only) | https://docs.insightx.network/docs/pricing | VERIFIED that it is not published |

### 1.4 Terms on displaying InsightX data or scores in another product

Source: https://insightx.network/policies/terms-of-service , "Last updated: May 4, 2026", section "API USAGE". All quotes [VERIFIED].

- Allowed: "You may use the API to build, operate, and make available applications, products, or services to end users, including for commercial purposes".
- Not allowed: "resell, sublicense, or redistribute the API or API Data"; "expose API Data in raw or substantially similar form"; "create a competing product or service that replicates or substitutes the API".
- Allowed: "process, transform, and derive insights from API Data ... including for commercial purposes", provided it does not "enable third parties to independently access, extract, or reuse API Data outside of your application".
- Caching: "for reasonable periods solely to improve the performance and functionality of your application".
- Needs prior written consent: "redistribute, publish, or make API Data available to any third party as a standalone service".
- Forbidden: benchmarking or competitive analysis; using API data "to train, develop, or improve artificial intelligence or machine learning models".
- Ownership: API Data "remains the exclusive property of InsightX". Trademarks: the Terms "do not confer on you any rights to use 'InsightX' and any other trade marks ... logos".
- Attribution requirement: none stated in the Terms. NOT FOUND.

Reading for our use [INFERRED from the clauses above]: showing a third-party InsightX score or cluster summary inside a commercial product is permitted in principle, but showing the cluster member list verbatim is close to "raw or substantially similar form", and a holder-cluster research product could be argued to be a "competing product". Naming InsightX as the source uses their name, which the Terms do not license. This needs written confirmation from InsightX before launch.

---

## 2. Solsniffer

| Endpoint | Auth | Cost | Limits | Solana coverage | Fields + meaning | Where it stops | Terms on display | Source | Mark |
|---|---|---|---|---|---|---|---|---|---|
| API reference (endpoints, parameters, response fields) | NOT FOUND | - | - | Solana only (product is Solana-specific) | NOT FOUND. No public API reference could be loaded. The user guide only says "Solsniffer offers its data as an API service." | Everything about the API surface is unconfirmed. | - | https://solsniffer.gitbook.io/solsniffer-user-guide/product-snif-tokens/token-sniffer ; PAGE DID NOT LOAD: https://www.solsniffer.com/api-service (HTTP 403, Cloudflare challenge) | VERIFIED that it is not in the public guide |
| Access token | "The Customer shall obtain Access Token for all required API access via the Solsniffer API Services page" | - | - | - | - | - | - | Archived copy of https://solsniffer.com/terms (web.archive.org snapshot 2026-10-14) | INFERRED (archive copy; live page returned 403) |
| API plans | - | Free: 100 API calls/month. Starter $47/mo, 5,000 calls/month. Boost $197/mo, 30,000 calls/month. Pro $997/mo, 230,000 calls/month. Enterprise on request. Yearly billing "Save 7%". Every tier lists: Snifscore, Security features, Liquidity pool, Token data, Socials, Top Holders. Marketing text: "Get up to 100 tokens data at a time". | Rate limit per second: NOT FOUND | - | - | **Stale**: this is a snapshot from 2025-08-10; today's prices are unconfirmed. | - | web.archive.org snapshot 20250810170804 of https://solsniffer.com/api-service | INFERRED (15-month-old archive copy) |

Snifscore meaning and inputs:

| Claim | Source | Mark |
|---|---|---|
| "Solsniffer computes Snifscores for every token by collecting, organizing, and interpreting data from different providers with our proprietary algorithm." | https://solsniffer.gitbook.io/solsniffer-user-guide/product-snif-tokens/token-sniffer | VERIFIED |
| "Solsniffer is equipped with +22 indicators, with +40 indicators being developed. Each security indicator has its own logic." The list of indicators is not published in the guide. | https://solsniffer.gitbook.io/solsniffer-user-guide/product-snif-tokens/security-analysis | VERIFIED |
| Score is shown as N/100 (examples "53/100", "85/100", "100/100" on the API marketing page). Direction of the scale (100 = safest) is not stated in any page that loaded. | web.archive.org snapshot 20250810170804 of https://solsniffer.com/api-service | INFERRED |
| Exact inputs and weights of Snifscore | NOT FOUND ("proprietary algorithm") | - |

Holder clusters in Solsniffer (product, not confirmed in the API): "The top 50 holders are represented by bubbles". "Clusters of wallets are tagged by identifying the wallets who have outgoing and incoming transfers with a top holder of the token. The size of the cluster is calculated based on the total amount of token owned by the entirety of the holdings of all wallets inside a cluster." [VERIFIED, https://solsniffer.gitbook.io/solsniffer-user-guide/product-snif-tokens/holders-analysis]

Terms (archived copy of https://solsniffer.com/terms, snapshot 2026-10-14, "Last updated: September 26th, 2024") [INFERRED, archive copy]:
- "you may not share the API Credentials with any third party".
- "by using the Solsniffer API, you do not acquire ownership of any rights in the Solsniffer APIs or the content that is accessed through the Solsniffer APIs."
- Solsniffer may monitor use and audit the developer's app for compliance.
- Data is provided "as is"; "no representation ... that the Data is reliable, accurate or complete".
- No clause was found that explicitly allows or forbids displaying the Snifscore in another product, and no attribution clause. NOT FOUND.

---

## 3. GoPlus Security

| Endpoint | Auth | Cost | Limits | Solana coverage | Fields + meaning | Where it stops | Terms on display | Source | Mark |
|---|---|---|---|---|---|---|---|---|---|
| `GET https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses={mint}` ("Token Security API for Solana (Beta)") | `Authorization: Bearer <token>` header is defined but NOT marked required in the OpenAPI spec. A live call with no header returned HTTP 200, `code: 1`, `message: "ok"`. Token is obtained from the "Access Token API" (`getAccessTokenUsingPOST`). | Free tier exists (see pricing below). CU cost of one Solana token-security call: NOT FOUND. | Free: 150K CU/month, 30k CU/day, 150 CU/min. Whether unauthenticated calls share the Free quota or have a separate IP limit: NOT FOUND. No rate-limit headers were returned on the live call. | SPL and SPL-2022 ("Analyzes token security specifically for the Solana SPL and SPL-2022"). Still labelled Beta. Supported lockers on Solana: Raydium, StreamFlow. | See field table below. | No score and no verdict (only per-item flags). No clusters, no insiders/snipers/bundlers, no deployer history. `is_locked` only recognises lockers GoPlus has indexed. Top 10 holders only. | No terms-of-use page found. Marketing: "an open, license-free Web3.0 security data API service". Attribution requirement: NOT FOUND (the "Usage Guidelines" link points to a Notion logo-standards page that did not load). | https://docs.gopluslabs.io/reference/solanatokensecurityusingget ; https://docs.gopluslabs.io/docs/getting-started ; https://docs.gopluslabs.io/reference/supported-locker-1 ; https://gopluslabs.io/en/security-api ; live call | VERIFIED (except items marked NOT FOUND) |

Pricing [VERIFIED, https://gopluslabs.io/en/security-api]:

| Plan | Price | API CU / month | CU / day | CU / min | Batch call | SLA |
|---|---|---|---|---|---|---|
| Free Version | Free | 150K | 30k | 150 | Not enabled | Not enabled |
| Test Package | $199/month | 6M | 1.2M | 1125 | Enabled | Not enabled |
| Beginner Package | $399/month | 16M | 3.2M | 3.75k | Enabled | Not enabled |
| Growth Package | $799/month | 37.5M | 7.5M | 5.25k | Enabled | 99.5% |
| Pro Package | $1,899/month | 150M | 15M | 12k | Enabled | 99.9% |
| Ultra Package | $3,499/month | 375M | 30M | 22.5k | Enabled | 99.95% |
| Enterprise Edition | contact | Custom | Custom | Custom | Enabled | 99.99% |

The same page contradicts itself on batch: the table says batch is enabled from Test Package up, the Q&A says "only for Pro, Ultra or Enterprise Packages". A separate agent-oriented variant exists with wallet-signature auth and prepaid CU packages paid via x402 (https://docs.gopluslabs.io/reference/security-api-for-ai-agent) [VERIFIED].

Fields of `result[<mint>]` (descriptions quoted from the OpenAPI spec at https://docs.gopluslabs.io/reference/solanatokensecurityusingget and the table at https://docs.gopluslabs.io/reference/response-detail-1) [VERIFIED]:

| Field | Meaning |
|---|---|
| `mintable{status, authority[]{address, malicious_address}}` | "Whether the token is mintable." `status` "1" = "the function is available". `malicious_address` 1 = address flagged malicious. |
| `freezable{status, authority[]}` | "Whether the developer can block any other users from trading." |
| `closable{status, authority[]}` | "Whether the developer can close the token programme at any time. If the programme is closed, all the assets would be eliminated." |
| `metadata_mutable{status, metadata_upgrade_authority[]}` | "Whether the metadata is mutable." |
| `balance_mutable_authority{status, authority[]}` | "Whether the developer can temper with users token balance." |
| `transfer_fee{current_fee_rate{fee_rate, maximum_fee}, scheduled_fee_rate[]{epoch, fee_rate, maximum_fee}}` | Transfer fee config. **Unit conflict in the official docs**: OpenAPI says `fee_rate` is "a ratio, e.g., 0.02 means 2%"; the Response Detail page says "part per ten thousand, e.g., 200 means 2%" and `maximum_fee` in lamports. |
| `transfer_fee_upgradable{status, authority[]}` | "Whether the transfer fee of the token can be upgraded". |
| `transfer_hook[]{address, malicious_address}` | "If there is any external hook in the token programme. (Notice: Hook may block user from trading)". |
| `transfer_hook_upgradable{status, authority[]}` | "Whether the transfer hook is upgradable." |
| `default_account_state` | "0" Uninitialized, "1" Initialized, "2" Frozen. |
| `default_account_state_upgradable{status, authority[]}` | "whether the default account state can be upgradable." |
| `none_transferable` (spec) / `non_transferable` (Response Detail page and live response) | "1" = non-transferable. |
| `creators[]{address, malicious_address}` | "Contains information about the token creators." (Empty array in the live call for a pump.fun token.) |
| `holders[]{token_account, balance, percent, tag, is_locked, locked_detail[]{amount, end_time, opt_time}}` | "List of top 10 addresses holding the token and their balances." `is_locked`: only lockers / black-hole addresses GoPlus has included. Live response also has `account` (owner) next to `token_account`, and `percent` as a fraction (for example "0.0332"). |
| `lp_holders[]{token_account, balance, percent, tag, is_locked, locked_detail[]}` | "List of top10 liquidity holders ... of the largest main token (SOL, USDC, USDT) liquidity pool." |
| `dex[]{dex_name, type, id, tvl, lp_amount, fee_rate, price, open_time, burn_percent, day/week/month{volume, price_min, price_max}}` | DEX pool info; `burn_percent` = "Percentage of burned LP"; `type` "standard" or "concentrated". |
| `metadata{name, symbol, description, uri}` | Token metadata. |
| `total_supply` | In Response Detail page and live response; missing from the OpenAPI schema. |
| `holder_count` | Present in the live response only; not documented. |
| `trusted_token` | "1" = famous and trustworthy. "a value other than '1' does not indicate that the token is untrustworthy". |

---

## 4. RugCheck

Swagger: https://api.rugcheck.xyz/swagger/doc.json (host `api.rugcheck.xyz`, API description: "The RugCheck API provides token scoring across multiple markets"). Auth scheme: header `Authorization`, "JWT token for authentication" [VERIFIED].

| Endpoint | Auth | Cost | Limits | Solana coverage | Fields + meaning | Where it stops | Source | Mark |
|---|---|---|---|---|---|---|---|---|
| `GET /v1/tokens/{id}/report` ("Get full token report") | None in swagger; live call without any header returned 200. Query `refresh`: "Force report regeneration (paid API keys only)". | Free | Live response headers: `x-rate-limit-limit: 15`, `x-rate-limit-remaining: 14` (window length not stated). 429 "Rate limit exceeded" is documented. | Solana (site title also names Fogo). Observed on a pump.fun Token-2022 mint. | Swagger defines NO 200 schema. Observed top-level keys: `mint, tokenProgram, creator, creatorBalance, token{mintAuthority,supply,decimals,isInitialized,freezeAuthority}, token_extensions{...17 Token-2022 extension slots}, tokenMeta{name,symbol,uri,mutable,updateAuthority}, topHolders[]{address,amount,decimals,pct,uiAmount,uiAmountString,owner,insider}, freezeAuthority, mintAuthority, risks[], score, score_normalised, fileMeta, lockerOwners, lockers, lockerScanStatus, markets[]{pubkey,marketType,mintA,mintB,mintLP,liquidityA,liquidityB,...,lp{lpLocked,lpUnlocked,lpLockedPct,lpLockedUSD,lpTotalSupply,quoteUSD,baseUSD,...}}, totalMarketLiquidity, totalStableLiquidity, totalLPProviders, totalHolders, price, rugged, tokenType, transferFee{pct,maxAmount,authority}, knownAccounts{<address>:{name,type}}, events[], verification{jup_verified,jup_strict,validated,links,...}, validation, graphInsidersDetected, insiderNetworks[]{id,size,type,tokenAmount,currentHolding,activeAccounts}, detectedAt, creatorTokens, launchpad{name,logo,url,platform}, deployPlatform`. | Field meanings are not documented anywhere official. For the sampled token `risks` was `[]`, `creatorTokens` was `null`, `lockers` `{}`, so the item shapes of risks (live), creator history and lockers were not observed. Top 20 holders only. | swagger + live call (shape saved) | VERIFIED (keys observed); meanings INFERRED from names |
| `GET /v1/tokens/{id}/report/summary` | None in swagger. Query `cacheOnly`, `refresh` (paid keys only). | Free | Not called | Solana | `dto.TokenCheckSummary`: `score` (integer), `score_normalised` (integer), `risks[]`, `lpLockedPct` (number), `tokenProgram`, `tokenType`, `mint` ("Only used on bulk responses"), `error`. `rugcheck_api.Risk`: `name, value, description, score (integer), level (string)`. | Level vocabulary and score scale are not documented. | swagger | VERIFIED |
| `GET /v1/tokens/{id}/insiders/graph` | None; live call returned 200 | Free | `x-rate-limit-limit: 15`; `cache-control: public, max-age=120` | Solana | Swagger defines no 200 schema. Observed: array of networks `{net_id, network_type ("transfer" seen), nodes[]{id, participant, holdings}, links[]{source, target}, relatedMint}`. | Links are bare `source -> target` pairs: no amount, no timestamp, no transaction signature, no link type per edge. | swagger + live call (shape saved) | VERIFIED |
| `GET /v1/tokens/{id}/insiders/networks` | None in swagger | Free | Not called | Solana | No 200 schema. Not observed. | - | swagger | VERIFIED that it exists; shape unknown |
| `GET /v1/tokens/{id}/lockers`, `/lockers/flux` | `ApiKeyAuth` | Needs key | - | Solana | `dto.VaultResponse{total{pct, totalUSDC}}` | - | swagger | VERIFIED |
| `POST /v1/bulk/tokens/report`, `POST /v1/bulk/tokens/summary` | `ApiKeyAuth` | Paid plans ("Bulk token reports" is a paid feature; "Check up to 1,000 tokens in a single request") | 429 documented | Solana | Summary returns `{reports[] of TokenCheckSummary}` | - | swagger ; https://rugcheck.xyz/api (page text read from its script bundle) | VERIFIED |
| `GET /v1/stats/new_tokens`, `/recent`, `/trending`, `/verified`, `/rugs/ticker`, `/rugs/stream` (SSE), `/rugs/top-liquidity`, `/search`, `/tokens/{id}/votes`, `/tokens/{id}/metadata` | None | Free | - | Solana | `rugcheck_api.Token{mint, creator, mintAuthority, freezeAuthority, program, symbol, decimals, createAt, updatedAt, events[]}` for new tokens | - | swagger | VERIFIED |

Risk score meaning: **not officially documented.** Swagger gives only types. The About page says the system collects on-chain data, attributes it to "risk metrics" and delivers "a scoring system that treats every token exactly the same", and that RugCheck will not adjust a score for a single project [VERIFIED, https://rugcheck.xyz/about, text read from the page's script bundle]. In the live sample a token with an empty `risks` list had `score: 1` and `score_normalised: 1`. That higher = riskier and that `score` is the sum of per-risk `score` values is [INFERRED] from the Risk schema and from Solana Tracker's docs, which describe a RugCheck-style list of `{name, description, level: "warning" or "danger", score}` (https://docs.solanatracker.io/data-api/risk).

Insider network meaning (from the RugCheck token page UI text) [VERIFIED, https://rugcheck.xyz/tokens/<mint> script chunk `tdp-insiders`]:
- "Insider Holding - Accounts received large amounts of this token for free. They can sell at any time, causing the price to crash."
- "Insider Trading - Accounts received SOL for free and used it to trade heavily - a possible fake volume bot inflating trade activity."

Pricing [VERIFIED, plan data served to https://rugcheck.xyz/api from https://api.fluxrpc.com/v1/plans?api_type=rugcheck]:

| Plan | Price / month | RPS | API keys | Features listed on the page |
|---|---|---|---|---|
| Free | $0 | 3 | 3 | "Single reports only", "Only cached results", no websocket, Discord support |
| Basic | $40 | 10 | 20 | Bulk token reports, request fresh reports, websocket support |
| Business | $100 | 100 | 20 | + insider detection websocket, priority support |
| Pro | $500 | 500 | 20 | + dedicated priority support |

Also listed: a hidden "Basic (Bundle)" at $12/month for FluxRPC subscribers, and yearly variants (not fully read). How the keyless limit (`x-rate-limit-limit: 15`) relates to the Free plan's 3 rps: NOT FOUND.

Terms on displaying RugCheck data/scores: **NOT FOUND.** The site's route table contains `/privacy` but no terms page (`/`, `/integrations`, `/api`, `/blog`, `/docs`, `/about`, `/privacy`, `/tokens/...`) [VERIFIED from https://rugcheck.xyz/js/app.*.js]. The About page says "Looking to integrate RugCheck into your product? Reach out" and the API page lists partners (Solscan, Raydium, Meteora, GeckoTerminal, Dexscreener, CoinMarketCap, Jupiter) [VERIFIED]. So there is precedent for display in other products but no published licence or attribution rule; ask them in writing.

---

## 5. Bubblemaps

Two separate B2B products: iFrame integration and Data API [VERIFIED, https://docs.bubblemaps.io/introduction].

| Endpoint / product | Auth | Cost | Limits | Solana coverage | Fields + meaning | Where it stops | Source | Mark |
|---|---|---|---|---|---|---|---|---|
| iFrame `https://iframe.bubblemaps.io/map?chain=solana&address={mint}&partnerId={id}` | `partnerId` (not a secret; unlocks specific domains) | `partnerId=demo` works only on `localhost` / `0.0.0.0`. Real partner id is issued by Bubblemaps after they whitelist your domains. Token companies showing their own map: no subscription, possible one-time fees. "Exchanges & Analytics Platforms": "multiple subscription plans ... Please get in touch". Price: NOT FOUND. | - | `solana` is in the chain list | Visual widget only, no data out | Cannot restyle beyond a custom colour theme set by Bubblemaps; no programmatic access to what the user sees | https://docs.bubblemaps.io/iframe/quickstart ; https://docs.bubblemaps.io/iframe/pricing | VERIFIED |
| `GET https://api.bubblemaps.io/v0/tokens/map/{chain}/{token_address}` | Header `X-ApiKey` (key from https://pro.bubblemaps.io) | 25 credits base; `limit=250` +50; `limit=500` +100; `return_nodes=true` +25; `refresh=true` +25; `timestamp=` (history mode) +50 | Monthly credits per plan; 429 when exhausted; plus "a 10k calls/minute rate limit ... at the IP level". Query time: mostly under 15 s, up to a minute. | `solana` in `ChainIdV0` | `metadata{dt_update, ts_update}`; `metrics{supply_stats, scores}`; `nodes{top_holders[]{address, address_details{label, degree, is_supernode, is_contract, is_cex, is_dex, is_paid_label, entity_id, inward_relations, outward_relations, first_activity_date}, holder_data{amount, rank, share}, is_shown_on_map}, magic_nodes[], time_nodes[]{id, address, relationships[]}}`; `relationships[]{from_address, to_address, rel_type: "GROUPED_TRANSFER", data{total_value, total_transfers, first_date, last_date, token_key{chain, address}}}`; `clusters[]{share, amount, holder_count, holders[], magic_node_count, magic_nodes[], time_node_count, time_nodes[]{id, address}}`. Shares are in [0,1]. Default 80 holders (same as the iFrame). | Relationships are grouped per `(from, to, token)`: totals and first/last dates, **no individual transaction signatures**. Relationships between two supernodes are ignored. CEX, DEX, contracts and hypernodes (>200k transfers) are hidden and excluded from clusters and score. Only transfers of "indexed" tokens create links (plus the token itself). API is "still an early version" (path `v0`, version 0.3.2). | https://docs.bubblemaps.io/data/api/tokens/map ; https://docs.bubblemaps.io/data/api/authentication ; https://docs.bubblemaps.io/data/api/token-model | VERIFIED |
| `GET /v0/tokens/metrics/{chain}/{token_address}` | `X-ApiKey` | 25 credits | same | yes | `supply_stats{cexs, dexs, contracts, fresh_wallets, top_10_adjusted, bundles}`: `fresh_wallets` = supply held by "wallets that are less than 10 days old"; `top_10_adjusted` = "10 largest entities, whether they're standalone holders or clusters"; `bundles` = "Total supply held by the 10 largest clusters". `scores{bubblemaps_score, gini_index, herfindahl_hirschman_index, nakamoto_coefficient}`; Gini/HHI computed on "clustered entities, normalized to exclude CEXs/DEXs holdings". | `bubblemaps_score` can be null. Note "bundles" here means clusters, not same-transaction bundles. | https://docs.bubblemaps.io/data/api/tokens/metrics | VERIFIED |
| `GET /v0/tokens/top-holders/{chain}/{token_address}` | `X-ApiKey` | 1 credit; `limit=250` +10; `limit=500` +25; `return_metadata=true` +25 | same | yes | Top holders, optional labels, history via `timestamp` | - | https://docs.bubblemaps.io/data/api/tokens/top-holders | VERIFIED |
| `POST /v0/relationships/subgraph` | `X-ApiKey` | 10 credits + 1 per requested address | same | yes | "all the transfers between a given list of addresses", grouped as `GROUPED_TRANSFER` | Supernode-to-supernode links ignored; indexed tokens only unless `context_token_key` is set | https://docs.bubblemaps.io/data/api/relationships/subgraph | VERIFIED |
| Address metadata, token metadata, search, screenshot, supported chains | `X-ApiKey` | address metadata 1 credit; supported chains 0.01 credit | same | yes | labels and flags per address | - | https://docs.bubblemaps.io/llms.txt | VERIFIED |

Data API plans [VERIFIED, plan data served to the Pro pricing page from https://shop.bubblemaps.io/api-subscriptions/plans]: **Starter** $170/month, 100,000 credits/month (yearly $1,632, 20% off). **Standard** $850/month, 750,000 credits/month (yearly $8,160). Enterprise: "Custom credits", "Contact Sales" [VERIFIED from the page's script bundle at https://pro.bubblemaps.io]. A free API tier: NOT FOUND (none in the plan list). At 25 credits per map, Starter is about 4,000 default maps per month [INFERRED, arithmetic].

Concept definitions [VERIFIED]:

| Concept | Definition | Source |
|---|---|---|
| Bubble | "Each bubble represents a top ... holder (ranks #1 to #250)"; size = amount held. Contracts and exchanges hidden by default. | https://wiki.bubblemaps.io/bubblemaps-v2/how-does-it-work |
| Link | "If two bubbles are linked, it means there has been an on-chain transfer between those holders. In V2, these transfers can involve any token and, in some cases, even cross-chain transfers." | same |
| Cluster | "connections between multiple holders"; "when bubbles are linked and form clusters, it means they have sent funds to each other. And if they're connected, the key question is - why?" (the wiki itself says a link is not proof of common ownership) | same |
| Magic Nodes | Adds non-holder addresses that connect holders: "Multiple holders receiving gas fees from the same external address", "Multiple holders sending funds to the same deposit address". Shown with dotted borders. | https://wiki.bubblemaps.io/bubblemaps-v2/magic-nodes |
| Time Nodes | A CEX/DEX is "split into multiple abstract nodes, each representing a specific time window. Other wallets are only connected if they interacted with the same exchange during that window." | https://wiki.bubblemaps.io/bubblemaps-v2/time-nodes |
| Time Travel | "rewind and explore how a token's distribution looked at any point in its history, from launch to today". API equivalent: `timestamp` parameter (+50 credits). | https://wiki.bubblemaps.io/bubblemaps-v2/time-travel ; https://docs.bubblemaps.io/data/api/tokens/map |
| Supernode | "Addresses with very high transaction volume (like hot wallets)"; two supernodes never show a link. | https://wiki.bubblemaps.io/bubblemaps-v2/how-does-it-work |
| Bubblemaps Score | 0 (less decentralized) to 100 (more decentralized); "Analyzes the top 250 holders, excluding CEXs, DEXs, contracts"; more and bigger clusters lower it; "The score only considers holders and clusters detected by Bubblemaps. Anything we don't detect won't affect the score". | https://wiki.bubblemaps.io/bubblemaps-v2/bubblemaps-score |
| Freshness | A map is "guaranteed to have been refreshed within the last six hours"; API cache TTL "depends on token age", update time in `X-Dt-Update`. | https://wiki.bubblemaps.io/bubblemaps-v2/how-does-it-work ; https://docs.bubblemaps.io/data/api/tokens/map |

Terms on display: PAGE DID NOT LOAD: https://bubblemaps.notion.site/Bubblemaps-Terms-Conditions-6b2610c5432b48fc932cfa859ab33ecf (Notion page renders only with JavaScript). Redistribution, attribution and display rules for Data API output: NOT FOUND. What is known: the Data API is positioned for exactly this ("Directly access our data and present it the way you want within your service") [VERIFIED, https://docs.bubblemaps.io/introduction]; the iFrame is domain-locked to a partner id.

---

## 6. Other candidates with real official docs (one row each)

| Provider | Endpoint | Auth | Cost | Limits | Solana coverage | Fields + meaning | Where it stops | Terms on display | Source | Mark |
|---|---|---|---|---|---|---|---|---|---|---|
| **Solana Tracker** (Data API) | `GET https://data.solanatracker.io/tokens/{token}` returns a `risk` object; bundler / first-buyer endpoints under `/v2/pnl/tokens/{token}/first-buyers` | Header `x-api-key` | Free €0: 2,500 requests/month. Advanced €50: 200,000. Pro €200: 1,000,000. Premium €397: 10M + WebSocket Datastream. Prices in EUR. | Free: 3 req/sec | Solana only | `risk{score (0-10, higher = riskier), rugged, risks[]{name, description, value, level: "warning" or "danger", score}, snipers{count,totalBalance,totalPercentage,wallets[]}, insiders{...}, bundlers{...}, top10, dev{percentage,amount}, jupiterVerified}`. Internal weights are published (for example Freeze Authority Enabled 7500, Mint Authority Enabled 2500, "LP not burned or not locked" 4000, Top 10 holders own more than 15% 5000). | Its own computed score. No cluster graph. One factor says "Rugcheck considers the token unsafe", so part of the data depends on RugCheck. The docs themselves say "a score is a screening signal, not a guarantee". | Terms page not checked | https://docs.solanatracker.io/data-api/risk ; https://docs.solanatracker.io/guides/token-safety ; https://docs.solanatracker.io/pricing | VERIFIED |
| **Birdeye Data** | `GET https://public-api.birdeye.so/defi/token_security` (+ `include=holder,market,liquidity,risk_score_history,top_holder_list` on Solana); `GET /token/v1/holder-profile` (breakdown by tag such as bundler, sniper, insider, dev); `GET wallet/v2/funded-by` | Header `X-API-KEY`, `x-chain` | 30 CU base, +10 CU per `include` component. Token Security is available on Lite ($39/month, 2.5M CU), Starter ($99), Premium ($199), Business ($499+), Enterprise; **not** on the free Standard package (30,000 CU, 1 rps). | Lite/Starter 15 rps | "All supported chains except Sui"; Solana gets extra fields | On Solana "risk_score and token_rating are always included directly in data". Full response schema not read (it is a `$ref` in the docs page). | Own score. No cluster graph. | Restrictive: users "will not resell it to a third party"; must not "resell, sublicense, lease, rent, distribute, transfer, share, or otherwise provide access to the Services, or any data, content, or information obtained therefrom, to any third party ... without the prior written consent of Wings Lab"; must not use it "to create a competing product". | https://data.birdeye.so/docs/data-api/security/get-defi-token-security ; https://data.birdeye.so/docs/guides/payment/pricing ; https://data.birdeye.so/docs/resources/terms ; https://data.birdeye.so/docs/llms.txt | VERIFIED |
| **Webacy** | `GET https://api.webacy.com/holder-analysis/{address}` (early holder analysis, sniper and coordinated-buy detection) | API key (Developer Portal); or pay per request in USDC on Base via x402 | Usage-based; plan prices only visible after login. NOT FOUND publicly. | Demo (free) key: 500 requests/month, 1 rps, burst 2 | Solana: "initial 10-hours window after mint with sniper detection"; only tokens launched within the last 12 months | Returns explicit `data_availability` (`unsupported_token_age`, `provider_unavailable`) with a message "safe to surface to end users" so that "no data" is not confused with zero. Other fields not read. | Depends on an upstream data provider with retention limits. No general holder-cluster graph. | Not checked | https://docs.webacy.com/api-reference/holder-analysis/get-detailed-early-holder-analysis-for-a-token ; https://docs.webacy.com/rate-limits ; https://docs.webacy.com/pricing | VERIFIED |
| **GMGN** (Agent API / OpenAPI) | Skills `gmgn-market` / `token` / `portfolio` via an API key created at https://gmgn.ai/ai | API key bound to an uploaded public key; IPv4 only; IP whitelist | NOT FOUND | NOT FOUND | Multi-chain incl. Solana | Marketing only: "instantly identifying Snipers, Insiders, Bundled wallets". No endpoint or field reference in the official docs pages read. | No REST reference published in docs.gmgn.ai; aimed at AI-agent skills | NOT FOUND | https://docs.gmgn.ai/index/gmgn-agent-api ; https://docs.gmgn.ai/index/cooperation-api-data-crawling-ip-whitelist | VERIFIED (that this is all the docs say) |

Not evaluated (no official page was loaded in this session, so nothing is claimed): DexScreener (its API reference page loaded but was not reviewed for security fields), De.Fi, Moralis (PAGE DID NOT LOAD, 403), Bitquery, Arkham, Nansen, "Trench" bundle checkers.

---

## 7. Product landscape: what a user sees today for a Solana token

"inferred" inside a cell means deduced from the cited page rather than stated by it.

| Product | Holder map / clusters (how links are defined) | Security checks | Deployer / dev history | Funding trace | Social history (renames, deleted posts) | Evidence level / caveats shown? | Own score or verdict? | Saved cases / notes / alerts | API available | Price to user |
|---|---|---|---|---|---|---|---|---|---|---|
| **Bubblemaps** (V2 app) | Yes. Top 250 holders as bubbles; link = any on-chain transfer between two holders, any token; Magic Nodes add shared non-holder intermediaries; Time Nodes link wallets that used the same exchange in the same time window; Time Travel for past states. | None (no mint/freeze/LP checks described) | No | Partly: transfer table per link (tokens, dates); shared funder shown only via Magic Nodes | No | Yes, in the wiki: links raise the question "why?"; score "only considers holders and clusters detected by Bubblemaps". Whether the app UI shows a caveat next to a cluster: not confirmed. | Yes: Bubblemaps Score 0-100 (decentralization, not safety) | Shareable permalinks that keep map settings; spreadsheet export; "Intel Desk" community case pages with voting. Private notes or alerts: not described. | Yes: paid Data API (from $170/month) and partner iFrame | Free ("We've decided to make Bubblemaps V2 free"); P&L, cross-chain analytics, AI cluster interpretation and top-1,000-holder maps reserved for holders of their token |
| **InsightX** (Atlas, Scanner) | Yes. Node = wallet, line = token flow, updated live; "proxy" nodes for shared funding, intermediaries, coordinated behaviour, new wallets; behavioural labels (Mixer Funded, Volume bot, Fresh Wallet, Coordinated Fundings) | Yes: scanner with mint/freeze/permanent delegate/pause/metadata mutability, transfer tax, honeypot, frozen top accounts, LP lock %, top holders | Creator address and balance only; deployer history is on the roadmap ("Coming soon") | Yes, as a concept: "Funding Address Tracing" (first address to fund a wallet) | No | Not confirmed. API returns tags and percentages without confidence or evidence per link. | Yes: scanner safety score 0-100 with label ("OK", "Caution", "High Risk") and reasons | Not described in docs | Yes: free tier (1,000 requests/month) plus custom-priced Pro; partner-only embed | App price NOT FOUND (app pages not loaded); API free tier $0 |
| **RugCheck** | Yes, narrower: "Insider Networks" graph (nodes with holdings, source-target links; network type "transfer" observed); top holders list with `insider` flag | Yes: mint authority, freeze authority, metadata mutability, transfer fee, Token-2022 extensions, LP locked %, lockers, top holders, `rugged` flag, list of risks | Yes, some: "Creator Tokens" section and `creatorTokens` field (null in our sample), creator balance | Indirect: insider definitions mention accounts that "received SOL for free" | No (has `verification.links`, community votes; no rename or deleted-post history) | Short explanations per insider type. No per-link evidence or confidence. About page stresses the algorithm "treats every token exactly the same". | Yes: risk `score` / `score_normalised` plus risk list with levels | Community votes and token reports; live rug ticker; saved cases/notes not described | Yes: keyless public report endpoints; paid plans $40 / $100 / $500 per month | Free site (inferred: no paywall mentioned on About/API pages) |
| **Solsniffer** | Yes: top 50 holders as bubbles; cluster = wallets with "outgoing and incoming transfers with a top holder"; "See transfers" lists transaction hashes for a selected wallet | Yes: "+22 indicators" (list not published in the guide); token data, deployment date, owner address, socials | Owner address shown; history of past tokens not described | No (transfers of a selected wallet only) | No | Not described | Yes: Snifscore (N/100, proprietary) | "History" of previously requested holder analyses; Telegram bot `/scan`; notes/alerts not described (the API marketing page mentions "Customizable security alerts") | Yes, key required; public reference NOT FOUND | NOT FOUND (site returned 403). API: free 100 calls/month per a 2025 archive copy |
| **GMGN** (trading terminal) | No own map described: "the bubble maps button ... will take you directly to their website". Wallet tags instead: Suspected Insider = "Multiple position holders share the same creation time, funding source and transfer time"; Bundled Tx Wallet; DEV team = "Creator and bundled buyers"; Sniper; Fresh Wallet; Scammer ("Wallet who often buys RUG tokens") | Yes (Solana): MintDisable, Top10 hold (< 30% = "Yes"), Blacklist, Burnt (LP burn %), Rug probability, Rug History. Insider holding ratio, first 70 buyers and their status (Hold / Buy More / Sell Part / Sell All / Transferred) | Yes: "Rug History: Display which rug pull tokens may have been previously launched by the creator"; Dev trade marks on the chart; "Dev Sell" auto-trading trigger | Only as an input to the "Suspected Insider" tag (same funding source); no trace view described | Partly: X Tracker tracks "Tweet, Reply, Retweet, Quote, Update Bio" of followed accounts; icon for "Update DEXScreener Social Infos". Token renames or deleted posts: not described | Yes, explicit disclaimers: "Token security checks are for reference only and cannot guarantee 100% accuracy"; insider/sniper holdings "cannot guarantee real-time accuracy"; on Solana it is "temporarily impossible to distinguish between transferred and sold tokens" | Yes: "Rug probability" (derived from how many holders "frequently buy rug pull tokens") | Watchlist, followed wallets, Telegram wallet alerts, new-token alerts; notes: custom wallet nicknames | Agent API / OpenAPI with key; no public field reference | Free to browse (inferred); "GMGN only charges a 1% handling fee for a single transaction" |

Sources for the table: Bubblemaps https://wiki.bubblemaps.io/bubblemaps-v2/how-does-it-work , /magic-nodes , /time-nodes , /time-travel , /bubblemaps-score , /premium , https://wiki.bubblemaps.io/intel-desk/how-does-it-work . InsightX https://docs.insightx.network/docs/introduction , /docs/proxy-examples , /docs/behavioural-nodes , /reference/scanner-solana-indicators , /reference/upcoming-api-endpoints , /reference/plans . RugCheck https://api.rugcheck.xyz/swagger/doc.json , live report, https://rugcheck.xyz/about , https://rugcheck.xyz/api , token page script chunks. Solsniffer https://solsniffer.gitbook.io/solsniffer-user-guide/product-snif-tokens/holders-analysis , /token-sniffer , /security-analysis , /telegram-bot . GMGN https://docs.gmgn.ai/index/ca-security-checks , /insider-traders-snipers-first-70-buyers , /featured-icon-definition , /token-page-chart-multicharts-activity-trading-system , /gmgn-fees-settings , /x-tracker (title line in https://docs.gmgn.ai/index/llms.txt) , /follow-monitor-square-follow-watchlist. All [VERIFIED] unless the cell says "inferred" or "not described/not confirmed".

Observations across the five [INFERRED from the table]:
- Every one of them shows its own score or verdict. None was found presenting a third-party score with its source.
- None publishes per-link evidence (transaction signature + rule that created the link) through an API. Bubblemaps comes closest (grouped transfers with counts and first/last dates); RugCheck gives bare source-target pairs; InsightX gives members and tags without edges.
- "Insider", "sniper", "bundler" and "cluster" mean different things per vendor (InsightX sniper = first 3 blocks; GMGN insider = holds tokens without having bought; RugCheck insider = received tokens or SOL for free; Bubblemaps "bundles" = supply in the 10 largest clusters). Numbers from different vendors are not comparable.
- No product was found showing token rename history or deleted posts.

---

## 8. Missing shapes

No public example and no free unauthenticated response, so nothing was saved:

1. **Solsniffer** token endpoint: no public API reference could be loaded at all.
2. **Bubblemaps** `GET /v0/tokens/map`, `/v0/tokens/metrics`, `/v0/tokens/top-holders`, `POST /v0/relationships/subgraph`: docs publish an OpenAPI schema (https://docs.bubblemaps.io/openapi.json) but no example response; all endpoints need `X-ApiKey`.
3. **RugCheck** `GET /v1/tokens/{id}/report/summary`: schema only in swagger, not called (kept to two token calls). `GET /v1/tokens/{id}/insiders/networks`: no schema, not called. A populated `risks[]` item, `creatorTokens[]` item and `lockers` entry: the sampled token had none.
4. **InsightX** scanner with a populated `results.advanced` (Solana): docs example leaves it `{}`; field tables only.
5. **InsightX** "Atlas API" snapshot endpoints: docs page is 404.
6. **GoPlus**: populated `creators[]`, `lp_holders[]`, `transfer_hook[]`, `locked_detail[]` and a non-empty `transfer_fee`: empty in the sampled token.
7. **Birdeye** `GET /defi/token_security`, **Webacy** `GET /holder-analysis/{address}`: key-gated; examples not extracted.
8. **GMGN**: no published response reference.

## 9. Could not confirm (ordered by importance)

1. **Whether any provider's terms allow showing its score or data next to its name in our product.** RugCheck: no terms page exists. GoPlus: none found. Bubblemaps: terms page did not load. Solsniffer: archived terms are silent. InsightX: terms were read and are the only clear ones; they allow building commercial apps but forbid exposing data "in raw or substantially similar form" and competing products, and grant no right to use their name or logo.
2. **Attribution rules** ("powered by", logo use) for all five: NOT FOUND anywhere.
3. **RugCheck score scale and direction** (`score` vs `score_normalised`, maximum, level vocabulary): undocumented. Must be known before the number is shown to users.
4. **Solsniffer API**: endpoints, auth header, response fields, Snifscore direction, current prices and rate limits.
5. **RugCheck keyless limits**: `x-rate-limit-limit: 15` window length; whether keyless use is permitted for production; relation to the Free plan (3 rps, "Only cached results").
6. **GoPlus keyless use**: whether calls without a token are officially supported, their limit, and the CU cost of one Solana token-security call.
7. **How each vendor defines a cluster link precisely** (thresholds, time windows, minimum transfer size): InsightX and RugCheck give prose only; Bubblemaps gives the rule (any transfer of an indexed token) but not the "supernode" threshold ("threshold may vary").
8. **InsightX Pro and Atlas Live embed prices**, and Bubblemaps iFrame subscription prices: quote only.
9. **InsightX sniper definition**: "first 3 blocks" vs "first minute" appear in the same docs set.
10. **GoPlus `transfer_fee.fee_rate` unit**: ratio vs basis points, two official pages disagree.
11. **Solsniffer current API pricing**: only a 2025-08-10 archive copy was readable.
12. **Bubblemaps free API tier**: none listed; not confirmed absent.
13. **User-facing price of InsightX app and Solsniffer site**.
14. **RugCheck yearly plan prices** (present in the plan feed, not fully read).

## 10. Pages that did not load

| URL | Result |
|---|---|
| https://www.solsniffer.com/ , /api-service , /terms , /pricing , /sitemap.xml , /docs , /api-docs , /swagger | HTTP 403 (Cloudflare "Just a moment..." challenge) for both curl and the fetch tool |
| https://solsniffer.com/api/v2/docs , /api/v2/openapi.json , /api/v2/api-docs | HTTP 404 |
| https://bubblemaps.notion.site/Bubblemaps-Terms-Conditions-6b2610c5432b48fc932cfa859ab33ecf | Loaded as an empty Notion shell (needs JavaScript) |
| https://inky-punch-9d2.notion.site/Company-Logo-Design-Standards-Document-f2894d62866044929a52ffc260167b1f (GoPlus "Usage Guidelines") | Empty Notion shell |
| https://pro.bubblemaps.io/ and /api/plans | JavaScript-only shell; plan data was read from the page's own data endpoint instead |
| https://rugcheck.xyz/ , /api , /about , /terms | JavaScript-only shell; text was read from the page's script chunks. `/terms` is not a defined route |
| https://gopluslabs.io/terms | HTTP 404 |
| https://insightx.network/terms , /terms-of-service , /terms-and-conditions | HTTP 404 (the real URL is /policies/terms-of-service, which loaded) |
| https://docs.insightx.network/reference/atlas-api-overview | "Page not found" |
| https://fluxbeam.gitbook.io/fluxrpc-docs/rugcheck-api/introduction | Redirected to docs.fluxbot.xyz, "Page Not Found" |
| https://docs.moralis.com/data-api/solana/token/advanced-signals/snipers.md | HTTP 403 |

## 11. Shape files written

Directory: `../shapes/`

| File | Origin |
|---|---|
| `rugcheck-token-report.json` | live unauthenticated call |
| `rugcheck-token-insiders-graph.json` | live unauthenticated call |
| `goplus-solana-token-security.json` | live unauthenticated call |
| `insightx-scanner-token.json` | official docs example |
| `insightx-dex-metrics-clusters.json` | official docs example |
| `insightx-dex-metrics-snipers.json` | official docs example |
| `insightx-dex-metrics-bundlers.json` | official docs example |
| `insightx-dex-metrics-insiders.json` | official docs example |
| `insightx-dex-metrics-overview.json` | official docs example |
| `insightx-dex-metrics-distribution.json` | official docs example |
| `insightx-labels.json` | official docs example |
| `solanatracker-token-risk.json` | official docs example (candidate provider) |

All addresses, mints, token names, symbols and metadata URIs are replaced with placeholders; arrays are trimmed to at most 2 items.
