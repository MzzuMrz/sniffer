# Market data providers for pump.fun / PumpSwap tokens — research notes

Access date for every source below: **2026-11-12**. Nothing here comes from memory; every row cites the page it was read from.

Legend
- **[VERIFIED]** = the official page was loaded and says so, or the behaviour was observed in a live unauthenticated call made on 2026-11-12.
- **[INFERRED]** = deduced from verified facts (arithmetic on a live response, absence from an endpoint list, etc.). The basis is stated.
- "Live sample" = one graduated pump.fun mint (PumpSwap pool, quote SOL) and one pre-migration bonding-curve mint, both picked from DexScreener's public boosts feed. Addresses are not reproduced here; see the shape files.
- No API key was used anywhere. Key-gated endpoints were read from docs only.

Cross-provider numbers observed for the same graduated token within ~5 minutes (price was moving, so compare orders of magnitude, not decimals):

| Metric | DexScreener | Jupiter | GeckoTerminal (public) | DexPaprika |
|---|---|---|---|---|
| Liquidity USD | 280,448.90 (`liquidity.usd`) | 136,449.86 (`liquidity`) | 271,860.03 (`reserve_in_usd` of pool); 140,027.83 (`total_reserve_in_usd` of token) | 131,468.46 (`summary.liquidity_usd`) |
| Market cap USD | 8,672,401 (`marketCap` = `fdv`) | 8,300,109 (`mcap` = `fdv`) | 8,098,183 (`market_cap_usd` = `fdv_usd`) | 7,887,375 (`summary.fdv`) |
| Supply used | not returned | 979,126,964 (`circSupply` = `totalSupply`) | 979,126,964 (`normalized_total_supply`) | 999,426,774 (`total_supply`) |
| Holder count | not available | 43,541 (`holderCount`) | 34,754 (`holders.count`, `last_updated` 3 days old) | not available |
| ATH | not available | not available | max daily `high` 0.0613 on 2026-11-09 (from OHLCV) | `price_stats.ath` 0.06106, `ath_date` 2026-11-09T01:46:47Z |

Takeaways [INFERRED from the table]: "liquidity" differs by a factor of 2 between providers (both sides vs one side); supply differs between providers (so market cap does too); holder counts differ by 25% and one of them is days stale. The backend must store the provider and definition next to each number.

---

## 1. DexScreener API

Base URL `https://api.dexscreener.com`. No API key, no auth header. [VERIFIED — https://docs.dexscreener.com/api/reference, OpenAPI spec linked from that page, and live calls]

| Endpoint | Auth | Cost | Limits | Solana / pump.fun coverage | Fields returned + exact meaning | Where it stops | Terms on displaying data in another product | Source URL | Status |
|---|---|---|---|---|---|---|---|---|---|
| `GET /tokens/v1/{chainId}/{tokenAddresses}` — "Get one or multiple pairs by token address" | none | free | 300 req/min; up to 30 comma-separated addresses | `chainId=solana`. Live: graduated token returned with `dexId: "pumpswap"`; pre-migration token returned with `dexId: "pumpfun"` | Bare array of `Pair`: `chainId`, `dexId`, `url`, `pairAddress`, `labels`, `baseToken{address,name,symbol}`, `quoteToken{...}`, `priceNative` (string), `priceUsd` (string, nullable), `txns{m5,h1,h6,h24}{buys,sells}`, `volume{m5,h1,h6,h24}` (number), `priceChange{...}`, `liquidity{usd,base,quote}` (nullable), `fdv`, `marketCap`, `pairCreatedAt` (integer), `info{imageUrl,websites[],socials[]}`, `boosts{active}`. The OpenAPI schema carries **no descriptions** for any of these. | No historical data, no OHLCV, no holder count, no ATH, no deployer, no supply. One row per pool, not per token | API Terms (last updated 2023-08-18): limited, revocable licence; may not be used to build a product "whose primary purpose is to compete directly with DEX Screener's product or the API Services itself"; may not make "the API Services, or any portion thereof, available for third parties"; commercial use allowed; **no attribution clause in the API terms** | https://docs.dexscreener.com/api/reference ; https://docs.dexscreener.com/api/api-terms-and-conditions | [VERIFIED] |
| `GET /token-pairs/v1/{chainId}/{tokenAddress}` — "Get the pools of a given token address" | none | free | 300 req/min | Live: for the graduated token only the PumpSwap pool came back; the old bonding-curve pair was not listed | Same `Pair` array | Same | Same | https://docs.dexscreener.com/api/reference | [VERIFIED] |
| `GET /latest/dex/pairs/{chainId}/{pairId}` | none | free | 300 req/min | by pool address | `{schemaVersion, pairs[]}` | Same | Same | same | [VERIFIED docs; not called] |
| `GET /latest/dex/search?q=` | none | free | 300 req/min | Live: returned both `pumpswap` and `pumpfun` pairs | `{schemaVersion, pairs[]}` | Same | Same | same | [VERIFIED] |
| `GET /orders/v1/{chainId}/{tokenAddress}` — "Check paid orders for a token" | none | free | 60 req/min | solana | Docs schema: array of `{type: tokenProfile|communityTakeover|tokenAd|trendingBarAd, status: processing|cancelled|on-hold|approved|rejected, paymentTimestamp}`. **Live shape differs**: object `{orders[], boosts[]}`, boosts items `{chainId, tokenAddress, id, amount, paymentTimestamp}` | — | Same | same | [VERIFIED; docs/live mismatch] |
| `GET /token-boosts/latest/v1`, `/token-boosts/top/v1` | none | free | 60 req/min | all chains mixed | `url, chainId, tokenAddress, amount, totalAmount, icon, header, description, links[]` | — | Same | same | [VERIFIED] |
| `GET /token-profiles/latest/v1`, `/token-profiles/recent-updates/v1`, `/community-takeovers/latest/v1`, `/ads/latest/v1`, `/metas/trending/v1`, `/metas/meta/v1/{slug}` | none | free | 60 req/min | — | profile/ads/meta objects | — | Same | same | [VERIFIED docs] |
| WebSockets `wss://api.dexscreener.com/...` | none | free | not stated | — | Only token profiles, boosts, community takeovers, ads. **No price/pair stream** | — | Same | https://docs.dexscreener.com/api/websockets | [VERIFIED] |

Field meanings (what is and is not defined officially)
- `fdv` / `marketCap`: "`FDV = (total supply - burned supply) * price`. In most cases, FDV will be the same as market cap … For tokens that don't burn supply that isn't in circulation, DS will look for self-reported circulating supply from Enhanced Token Info or CoinGecko, and automatically use that amount to calculate market cap instead." [VERIFIED — https://docs.dexscreener.com/token-listing]
- `liquidity.usd`: **not defined in the docs** (NOT FOUND). Live arithmetic on a PumpSwap/SOL pool: `liquidity.base` 59,214,562 × `priceUsd` 0.0003865 = 22,886; `liquidity.quote` 282.8777 SOL × (priceUsd / priceNative = 81.40) = 23,027; sum 45,913 vs reported `liquidity.usd` 45,914.71. So it is **both sides of the pool in USD**. [INFERRED from live response]
- Bonding-curve pairs (`dexId: "pumpfun"`): the `liquidity` key is **absent** (not null, not zero) and there is no `info` block; `fdv`/`marketCap`/`priceUsd`/`volume`/`txns` are present. [VERIFIED live]
- `pairCreatedAt`: milliseconds epoch (live value 1793019918000 = 2026-10-26T13:05:18Z, which equals the graduation time reported by Jupiter and GeckoTerminal). It is the pool creation time, so for a graduated token it is **not** the mint creation time. [VERIFIED live value; meaning INFERRED by matching timestamps]
- `info.socials`: docs schema says `{platform, handle}`; live returns `{url, type}`. `info.header` and `info.openGraph` are returned but undocumented. [VERIFIED live]
- `volume.h24`, `txns`, `priceChange`, `boosts.active`: no definition published (NOT FOUND). Names only.
- Data origin: "All DEX Screener data comes directly from the blockchains it tracks, without the use of any external APIs or data sources." [VERIFIED — https://docs.dexscreener.com/faq]
- Listing rule: "All tokens are listed on DEX Screener automatically as soon as they are added to a liquidity pool and have at least one transaction." [VERIFIED — https://docs.dexscreener.com/token-listing]
- Freshness: not documented. Observed `cache-control: public, max-age=30` on `/tokens/v1` and `max-age=60` on `/latest/dex/search`. [VERIFIED live headers]
- Paid tier: the API terms say "Users have the option to choose between a free and paid version of the API Services, with the specifications, such as rate limiting and requests per second, detailed during the API Services checkout stage." No price or checkout page is linked from the docs. Price: NOT FOUND. [VERIFIED wording]
- 429 behaviour / headers: NOT FOUND in docs. No rate-limit headers were present on 200 responses. [VERIFIED absence in live headers]

---

## 2. Birdeye Data API

Base URL `https://public-api.birdeye.so`. Auth header `X-API-KEY` on every request, chain header `x-chain: solana` (default solana). All tiers need a key, including the free one. Docs moved to `https://data.birdeye.so/docs/` (docs.birdeye.so serves the same index). [VERIFIED — https://data.birdeye.so/docs/authentication , https://data.birdeye.so/docs/guides/api-access/rate-limiting]

### Plans [VERIFIED — https://data.birdeye.so/docs/guides/payment/pricing]

| Package | Price / month | Included CU | Account rate limit | Overage per 1M CU |
|---|---|---|---|---|
| Standard | $0 | 30,000 | 1 rps | none (no additional CUs) |
| Lite | $39 | 2,500,000 | 15 rps | $23 |
| Starter | $99 | 8,000,000 | 15 rps | $19.9 |
| Premium | $199 | 20,000,000 | 50 rps (rate-limit page: 50 rps / 1000 rpm) | $9.9 |
| Business | $499 | 60,000,000 | 100 rps (rate-limit page: 100 rps / 1500 rpm) | $6.9 |
| Business B-15 / B-30 / B-50 | $899 / $1,350 / $2,050 | 150M / 300M / 500M | 150 rps | $4.5 / $4.5 / $3.5 |
| Growth AutoScale | from $699 (100M CU) | — | 150 rps / 9000 rpm | tiered $6.90 → $4.50 → $3.50 |

Inconsistency to be aware of: the FAQ page (https://data.birdeye.so/docs/resources/faqs) lists different numbers (Lite 1.5M CU, Starter 5M, Premium 15M, "Premium Plus $250", Business $699/100M). The pricing page is the one linked from the dashboard docs; treat the FAQ as stale. [VERIFIED both pages say what is quoted]

Rate limit is per account, not per key or endpoint; a secondary per-endpoint ceiling exists (e.g. `/defi/price` 300 rps, `/defi/v3/token/holder` 100 rps, `/defi/token_creation_info` 100 rps, `/defi/token_security` 150 rps, `/defi/v3/token/list/scroll` 2 rps). 429 body: `{"success": false, "message": "Too many requests. Please wait and try again later."}`. Rate-limit response headers: NOT FOUND in docs. [VERIFIED — rate-limiting page, https://data.birdeye.so/docs/guides/error-handling]

### Endpoints

Package access is taken from the endpoint page's own "Accessibility" tab. Where the package matrix page (https://data.birdeye.so/docs/guides/data-accessibility-by-packages) disagrees it is noted.

| Endpoint | Auth | Cost (CU) | Limits | Solana / pump.fun coverage | Fields returned + exact meaning (quoted from the OpenAPI descriptions) | Where it stops | Terms | Source URL | Status |
|---|---|---|---|---|---|---|---|---|---|
| `GET /defi/token_overview?address=` | X-API-KEY | 18 (+3 with `includes=money_flow`) | Endpoint page: Standard, Lite, Starter, Premium, Business, Enterprise. Matrix page leaves **Lite blank** (conflict) | All chains; DEX coverage list includes "Pump.fun" and "Pump AMM" | `price` "Latest token price in USD"; `marketCap` "Current market capitalization based on circulating supply and latest price"; `fdv` "Fully diluted valuation based on total supply and latest price"; `liquidity` "Current token liquidity in USD"; `holder` "Current holder count when holder data is available for the chain"; `totalSupply`, `circulatingSupply`; `numberMarkets`; `lastTradeUnixTime`; `v24hUSD` "Total traded USD volume during the latest 24h window" (+ `vBuy24hUSD`, `vSell24hUSD`, `trade24h`, `uniqueWallet24h`, per frame 1m…24h); `extensions` (socials); `global_fees_paid` | `liquidity` is not defined beyond "in USD" (both sides vs one side: NOT FOUND). No ATH. No creator | See terms block below | https://data.birdeye.so/docs/data-api/stats/get-defi-token-overview | [VERIFIED docs] |
| `GET /defi/v3/token/market-data?address=` | X-API-KEY | 10 | Same access note as above (Lite blank in matrix) | All chains | `price`, `liquidity`, `total_supply`, `circulating_supply`, `market_cap`, `fdv`, `holder` "Current number of holders when holder data is available for the chain" | Cheapest call that carries price + liquidity + mcap + holder count. No volume | same | https://data.birdeye.so/docs/data-api/stats/get-defi-v3-token-market-data | [VERIFIED docs] |
| `GET /defi/price?address=&include_liquidity=true` | X-API-KEY | 3 | All packages; 300 rps endpoint cap | All chains | `value` "Latest token price in the requested quote currency, typically USD"; `updateUnixTime`; `priceChange24h`; `priceInNative`; `liquidity` | "Response may be `null` or omit fields if the token is unknown, unsupported, or not yet indexed" | same | https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-price | [VERIFIED docs] |
| `GET /defi/multi_price` (GET/POST) | X-API-KEY | `ceil(3 * count^0.8)` | Lite and above | — | batch of the above | Not on Standard | same | https://data.birdeye.so/docs/guides/what-is-compute-unit-cost | [VERIFIED docs] |
| `GET /defi/v3/ohlcv?address=&type=&time_from=&time_to=` | X-API-KEY | by rows: ≤100 → 25, ≤300 → 30, ≤1000 → 40, ≤2000 → 75, ≤5000 → 100 | All packages; max 5000 records | All chains; `currency=usd|native` and **`chart_type=price|mcap`** are Solana-only ("mcap mode only applies to token OHLCV on Solana and falls back to price if supply is unavailable") | items `o,h,l,c` (price), `v` token volume, `v_usd`, `unix_time` "candle open time", `type`, `currency`. Intervals `1s,15s,30s,1m,3m,5m,15m,30m,1H,2H,4H,6H,8H,12H,1D,3D,1W,1M` | Retention: "`1s` up to 2 weeks, `15s` and `30s` up to 3 months". Depth for other intervals on pump.fun tokens: NOT FOUND. Empty candles omitted unless `padding=true`. `outlier=true` (default) filters outliers | same | https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-ohlcv | [VERIFIED docs] |
| `GET /defi/v3/price/stats/single?address=&list_timeframe=` | X-API-KEY | 8 | max 3 timeframes; frames `1m…24h, 2d, 3d, 7d` | All chains | per frame `price`, `high`, `low`, `price_change_percent` | Longest window is 7d, **not all-time** | same | https://data.birdeye.so/docs/data-api/stats/get-defi-v3-price-stats-single | [VERIFIED docs] |
| `GET /defi/v3/all-time/trades/single?address=&time_frame=alltime` | X-API-KEY | 10 | All packages | All chains | `total_volume`, `total_volume_usd`, `volume_buy_usd`, `volume_sell_usd`, `total_trade`, `buy`, `sell` | Volume/trade totals only, no price extrema. No public response example | same | https://data.birdeye.so/docs/data-api/alltime-history/get-defi-v3-all-time-trades-single | [VERIFIED docs] |
| `GET /defi/v3/token/holder?address=&mode=token_account|wallet` | X-API-KEY | 30 | All packages; `offset + limit <= 10000`; 100 rps endpoint cap | Solana (and one other chain) | `holder` "Total holder count. In token_account mode this follows the existing token-account holder stats; in wallet mode this is wallet-level holder count"; `top10HoldPercent`; `items[]{owner, token_account, amount, ui_amount}`; wallet mode adds `avgBuyPrice`, `avgSellPrice`, `firstTradeUnixTime`, `lastTradeUnixTime`, and with `get_holder_infos=true` `netWorth`, `solBalance`, `funding.funder` | Whether zero-balance accounts are excluded from `holder`: NOT FOUND | same | https://data.birdeye.so/docs/data-api/holder/get-defi-v3-token-holder | [VERIFIED docs] |
| `GET /holder/v1/distribution?token_address=` | X-API-KEY | 30 | Lite and above | Solana only | `summary{wallet_count,total_holding,percent_of_supply}`, `holders[]{wallet,holding,percent_of_supply}`; `mode=top|percent` | — | same | https://data.birdeye.so/docs/data-api/holder/get-holder-v1-distribution | [VERIFIED docs] |
| `GET /defi/token_security?address=&include=` | X-API-KEY | 30 + 10 per `include` (`holder`, `market`, `liquidity`, `risk_score_history`, `top_holder_list`) | Lite and above | Solana | `creatorAddress` "Wallet or contract address identified as the token creator or deployer"; `creatorBalance`; `creatorPercentage` "Share of total supply held by creatorAddress. Multiply by 100 if you need percent display"; `creationTx`, `creationTime` (unix s), `creationSlot`; `mintTx`, `mintTime`; `top10HolderPercent`, `top10UserPercent`; `freezeable`, `freezeAuthority`; `totalSupply`; `risk_score` | Current creator balance only: **no "dev sold %"** | same | https://data.birdeye.so/docs/data-api/security/get-defi-token-security | [VERIFIED docs] |
| `GET /defi/token_creation_info?address=` | X-API-KEY | 35 | Lite and above | Solana + 5 EVM chains | `txHash`, `slot`, `tokenAddress`, `decimals`, `owner`, `blockUnixTime`, `blockHumanTime` | One mint per call | same | https://data.birdeye.so/docs/data-api/creation-trending/get-defi-token-creation-info | [VERIFIED docs] |
| `GET /defi/v3/token/meme/detail/single?address=` | X-API-KEY | 15 | Lite and above | Solana, BSC, Monad | market fields + `meme_info{source, platform_id, creator, creation_time, graduated, graduated_time, graduated_at{tx_hash,slot,block_time}, progress_percent, pool{real_sol_reserves, token_total_supply,…}}` | — | same | https://data.birdeye.so/docs/data-api/meme/get-defi-v3-token-meme-detail-single | [VERIFIED docs] |
| `GET /defi/v3/token/meme/list?sort_by=&sort_type=&source=pump_dot_fun&creator=` | X-API-KEY | 30 | Lite and above; `limit` default 100; `offset + limit <= 10000` | `source` enum includes `pump_dot_fun`; **`creator` filter = "Creator of the meme token"**; `graduated` filter | per token: `address`, `market_cap`, `fdv`, `liquidity`, `price`, `holder`, volumes per frame, `meme_info` | Current values only; no peak. Whether very old / dead tokens stay in the list: NOT FOUND | same | https://data.birdeye.so/docs/data-api/meme/get-defi-v3-token-meme-list | [VERIFIED docs] |
| `GET /defi/v3/token/txs?address=` | X-API-KEY | 12 | All packages | All chains | trade rows | — | same | https://data.birdeye.so/docs/data-api/transactions/get-defi-v3-token-txs | [VERIFIED docs] |
| `GET /defi/v3/pair/overview/single?address={pool}` | X-API-KEY | 18 | Standard, Starter+ in matrix (Lite blank) | "Solana + Fogo" | `liquidity` "Current pair liquidity in USD", `price`, `volume_24h`, `source` "DEX, AMM, or venue that powers this pair", `created_at`, `base{}`, `quote{}` | Liquidity composition not exposed here | same | https://data.birdeye.so/docs/data-api/stats/get-defi-v3-pair-overview-single | [VERIFIED docs] |
| Liquidity history: `/defi/v3/liquidity/history/token`, `/liquidity/ohlc/token`, `/liquidity/latest/token` | X-API-KEY | dynamic / batch | Lite and above | Solana only | liquidity series | Not read in detail | same | https://data.birdeye.so/docs/guides/data-accessibility-by-packages | [VERIFIED existence only] |
| WebSockets (price, txs, token stats, meme stats, new listing) | X-API-KEY | billed per byte | Premium (500 connections) and Business (2000) | — | — | Not on Standard/Lite/Starter | same | https://data.birdeye.so/docs/guides/payment/pricing | [VERIFIED docs] |

Terms (Birdeye "Terms Of Services", last updated 11-April-2025, operator named in the document as Wings Lab) [VERIFIED — https://data.birdeye.so/docs/resources/terms]
- Clause 10.2.1: you shall not "copy, scrape, extract, download, store, reproduce, replicate, record, or otherwise capture any data, content, or information from the Services … This prohibition includes, without limitation, the use of bots, crawlers, scripts, APIs".
- Clause 10.2.3: you shall not "resell, sublicense, lease, rent, distribute, transfer, share, or otherwise provide access to the Services, or any data, content, or information obtained therefrom, to any third party, whether for commercial or non-commercial purposes, without the prior written consent of Wings Lab."
- Clause 10.2.6: no use "to create a competing product or service".
- Section 7 (Representations and Warranties), clause 7.2.8: "You will only use the Services for your personal own use and will not resell it to a third party".
- Attribution wording ("Powered by Birdeye"): NOT FOUND in the terms. A brand-assets page exists for "Birdeye's clients and data partners" (https://data.birdeye.so/docs/resources/brand-assets) but states no obligation.
- Reading [INFERRED]: these terms are written for the whole website and are much stricter than a normal data-API licence. Showing Birdeye numbers to end users of another product is "providing data to a third party", which needs written consent. Ask Birdeye in writing before shipping.

Freshness: FAQ says "Data is updated in real-time". `token_overview` exposes `lastPriceUpdatedUnixTime` on some chain families. No per-endpoint cache numbers. [VERIFIED wording — https://data.birdeye.so/docs/resources/faqs]

---

## 3. Jupiter (Price API V3, Tokens API V2)

Docs now live at `https://developers.jup.ag/docs/` (dev.jup.ag's llms.txt points there). One host for everything: `https://api.jup.ag`. Header `x-api-key`. [VERIFIED — https://developers.jup.ag/docs/portal/plans , https://developers.jup.ag/docs/portal/rate-limits]

Hosts: `lite-api.jup.ag` is being retired — "Keyless access: Replaces `lite-api.jup.ag` with keyless requests on `api.jup.ag` at 0.5 RPS"; "`lite-api.jup.ag` will be phased out once the new API gateway is stable. The rate limit on `lite-api.jup.ag` will be reduced progressively until it is fully retired." [VERIFIED — https://developers.jup.ag/docs/portal/migration]

Plans [VERIFIED — https://developers.jup.ag/docs/portal/plans , /rate-limits]

| Tier | Price / month | RPS | Requests / min | Credits | Key |
|---|---|---|---|---|---|
| Keyless | $0 | 0.5 | 30 | n/a | no |
| Free | $0 | 1 | 60 | unlimited (rate-limited only) | yes |
| Developer | $25 ($250/yr) | 10 | 600 | 25M / month | yes |
| Launch | $100 ($1,000/yr) | 50 | 3,000 | 100M / month | yes |
| Pro | $500 ($5,000/yr) | 150 | 9,000 | 500M / month | yes |

- "All plans use the same API (`api.jup.ag`) and have the same data freshness and latency."
- Limit is "per organisation, not per API key", "60-second sliding window", one shared bucket for Swap + Price + Tokens.
- Credit cost: `/price/v3` 1; `/tokens/v2/search` 10; `/tokens/v2/tag` 50; `/tokens/v2/{category}/{interval}` 5; `/tokens/v2/recent` 1.
- 429: body message `[API Gateway] Too many requests` (plan limit) or `Too many requests` (firewall rule). Headers on 200 and 429: `x-ratelimit-remaining` (signed, can be negative), `x-ratelimit-current`, `x-ratelimit-reset` ("absolute Unix timestamp, in seconds, at which the oldest request in the sliding window ages out"). "There is no extra cooldown or lockout after a `429`". Every response carries `x-api-gateway-request-id`. [VERIFIED — docs and live headers]
- A missing key is treated as keyless, not 401; an invalid key gives 401. [VERIFIED — https://developers.jup.ag/docs/portal/responses]

| Endpoint | Auth | Cost | Limits | Solana / pump.fun coverage | Fields returned + exact meaning | Where it stops | Terms | Source URL | Status |
|---|---|---|---|---|---|---|---|---|---|
| `GET /price/v3?ids={mints}` | optional `x-api-key` | 1 credit | 50 mints per call; plan RPS | Live: both the graduated token and the bonding-curve token were priced, each with `launchpad: "pump.fun"` | Object keyed by mint: `usdPrice` ("the only price"), `blockId` (slot the price was computed at), `decimals`, `priceChange24h` (percent, not fraction), `liquidity` ("total liquidity in USD across all pools"), `createdAt`. Live also returns `launchpad` (undocumented) | "Tokens without a reliable price are **omitted entirely** from the response" — no null, no error. Omitted when "not been traded recently, in the last 7 days" or flagged by heuristics. No history, no volume, no mcap | SDK & API License Agreement, see below | https://developers.jup.ag/docs/price | [VERIFIED docs + live] |
| `GET /tokens/v2/search?query={mint[,mint…]}` | optional `x-api-key` | 10 credits | 100 mints per call; 20 results for name/symbol search | Live: `launchpad: "pump.fun"`, `graduatedPool`, `graduatedAt` returned | `id` (mint), `name`, `symbol`, `icon`, `decimals`, `tokenProgram`, `createdAt` "Token creation timestamp", `dev` "The token's developer wallet address", `mintAuthority`, `freezeAuthority`, `circSupply`, `totalSupply`, `launchpad`, `partnerConfig`, `graduatedPool`, `graduatedAt`, `holderCount`, `fdv` "Fully diluted valuation in USD", `mcap` "Market cap in USD", `usdPrice`, `priceBlockId`, `liquidity` "Total liquidity in USD", `stats5m/1h/6h/24h{priceChange, holderChange, liquidityChange, volumeChange, buyVolume, sellVolume, buyOrganicVolume, sellOrganicVolume, numBuys, numSells, numTraders, numOrganicBuyers, numNetBuyers}`, `firstPool{id, createdAt}`, `audit{isSus, mintAuthorityDisabled, freezeAuthorityDisabled, topHoldersPercentage, devBalancePercentage, devMints}`, `organicScore` (0-100), `organicScoreLabel`, `isVerified`, `tags`, `updatedAt` | No history, no ATH, no holder list. "the response is subject to changes as we continue to improve". `holderCount` definition: NOT FOUND. 24h volume is not one field: sum `stats24h.buyVolume + sellVolume` [INFERRED] | same | https://developers.jup.ag/docs/api-reference/tokens/search ; https://developers.jup.ag/docs/tokens | [VERIFIED docs + live] |
| `GET /tokens/v2/recent` | optional | 1 | 30 by default | "mints whose first liquidity pool was created most recently" | same token object | discovery only | same | https://developers.jup.ag/docs/api-reference/tokens/recent | [VERIFIED docs] |
| `GET /tokens/v2/tag?query=verified|lst|stocks`, `/tokens/v2/{toporganicscore|toptraded|toptrending}/{5m|1h|6h|24h}` | optional | 50 / 5 | — | — | same token object | not useful for a single case file | same | https://developers.jup.ag/docs/tokens | [VERIFIED docs] |

How price is derived [VERIFIED — https://developers.jup.ag/docs/price]: "Price API V3 prices tokens by using the **last swapped price (across all transactions)**. The swaps are priced by working outwards from a small set of reliable tokens (like SOL) whose price we get from external oracle sources." Heuristics then drop outliers: "Asset origin and launch method; Market liquidity metrics; Market behaviour patterns; Holder distribution statistics; Trading activity indicators; Organic Score".

Live observations [VERIFIED live, keyless]
- `audit.devMigrations` is returned but is not in the published schema. `audit.devMints` = "Number of developer mint events" (docs) — on the sample both were 1. These look like "tokens this dev created / migrated" counters, but that reading is [INFERRED]; the docs give no more.
- `createdAt` and `firstPool.createdAt` both equalled `graduatedAt`, and `firstPool.id` equalled the mint address, for the graduated sample. So `createdAt` was **not** the bonding-curve creation time on that token. Do not use it as mint creation time without cross-checking.
- `liquidity` 136,449.86 while DexScreener reported 280,448.90 and GeckoTerminal's quote-side value was 135,026.29 for the same pool → Jupiter's figure is consistent with **one side (quote) only**, despite the doc wording "total liquidity in USD across all pools". [INFERRED from live numbers]
- `mcap` = `fdv` = `usdPrice × circSupply` (0.008477 × 979,126,964 = 8,300,109). [INFERRED from live numbers]
- Response headers: `cache-control: public, max-age=10` (tokens), `max-age=5` (price).

Terms — "Jupiter API and SDK License Agreement" [VERIFIED — https://developers.jup.ag/docs/legal/sdk-api-license-agreement]
- 2.1: licence "solely for the purpose of Licensee's internal development efforts to develop products or services integrating the API and/or SDK in any manner, including without limitation for any informational, comparison, or testing purpose".
- Restrictions: may not "sell, lease, share, transfer or sublicense the API, SDK or any content obtained through the API, directly or indirectly, to any third party"; may not "use the API in conjunction with, or combine content from the API with, content obtained through scraping or any other means outside the API"; may not "access the API or SDK for competitive analysis or disseminate performance information".
- 8.4: "you shall ensure that the Licensee's Product shall prominently display to end users of such product or service the message "Powered by Jupiter"."
- 3.5: no right to use Jupiter trademarks in "advertising, marketing, promotional, sales or related materials".
- Reading [INFERRED]: attribution "Powered by Jupiter" is mandatory when the data is shown. The "combine content … obtained … by any other means outside the API" clause is broad and, read literally, conflicts with a product that merges Jupiter fields with other providers; get it clarified (legal@jup.ag is the contact listed at https://developers.jup.ag/docs/legal).

---

## 4. GeckoTerminal public API / CoinGecko onchain API

Two hosts serve the same dataset:
- **GeckoTerminal public API** — `https://api.geckoterminal.com/api/v2`, keyless. "This Public API is limited to approximately 10 calls/minute, which may fluctuate based on network traffic." "All endpoints listed below are cached for **1 minute**. All data is updated **as fast as 2-3 seconds** after a transaction is confirmed". "The API is in its Beta release, and is subject to frequent changes." Version header `Accept: application/json;version=20230203`. [VERIFIED — https://api.geckoterminal.com/docs/v2/swagger.json ; the old guide URL https://apiguide.geckoterminal.com/ now 301-redirects to https://docs.coingecko.com/]
- **CoinGecko API `/onchain/*`** — Demo: `https://api.coingecko.com/api/v3/onchain/...` with header `x-cg-demo-api-key`; Paid: `https://pro-api.coingecko.com/api/v3/onchain/...` with `x-cg-pro-api-key`. [VERIFIED — https://docs.coingecko.com/demo/reference/authentication , https://docs.coingecko.com/docs/errors-and-rate-limits]

Plans [VERIFIED — https://www.coingecko.com/en/api/pricing , read through a page-summarising fetch; re-check the numbers in a browser before buying]

| Plan | Monthly | Yearly (per month) | Credits / month | Rate limit / min | Onchain OHLCV history | Licence / attribution |
|---|---|---|---|---|---|---|
| Keyless | $0 | — | — | "IP-based rate limiting — shared across all users on the same IP" | pool OHLCV 6 months | — |
| Demo | $0 | — | 10k | 100 (docs page says "Demo plan: 100 calls/min") | pool OHLCV 6 months; token OHLCV not available | "Attribution required" |
| Basic | $35 | $29 | 100k | 300 | pool OHLCV 6 months | Commercial; attribution "Data provided by CoinGecko" |
| Analyst | $129 | $103.2 | 500k | 500 | token + pool OHLCV "from 2021" | Commercial; attribution |
| Lite | $499 | $399.2 | 2M | 500 | same | Commercial; attribution |
| Pro | $999 | $799.2 | 5M (up to 15M options) | 1,000 | same | Commercial; attribution |
| Enterprise | on request | — | custom | custom | same | custom; "Commercial redistribution license" listed |

- "Each successful request (HTTP 200) deducts 1 credit from your monthly quota." "All requests count toward your per-minute rate limit — including `4xx` and `5xx` errors." [VERIFIED — demo authentication page, errors page]
- Error codes: 429 "Rate limit exceeded"; `10005` "Plan Restricted — Endpoint not available on your plan". Rate-limit headers: NOT FOUND. [VERIFIED — https://docs.coingecko.com/docs/errors-and-rate-limits]
- x402 pay-per-use exists but only for `simple/price`, onchain `token_price` and `search/pools`, marked experimental. [VERIFIED — https://docs.coingecko.com/ai-integration/x402]

| Endpoint (path under `/onchain` on CoinGecko, same path under `/api/v2` on GeckoTerminal public) | Auth | Cost | Limits | Solana / pump.fun coverage | Fields returned + exact meaning | Where it stops | Terms | Source URL | Status |
|---|---|---|---|---|---|---|---|---|---|
| `GET /networks/{network}/tokens/{address}` (`?include=top_pools&include_composition=true`) | none on GT public; key on CoinGecko | free / 1 credit | Cache: 10 s paid, 60 s demo/keyless | `network=solana`. Docs default example is a `…pump` mint. Live: `launchpad_details{graduation_percentage, completed, completed_at, migrated_destination_pool_address}` returned for the graduated sample; pool `dex.id = "pumpswap"` | `price_usd`, `fdv_usd`, `market_cap_usd` ("Unverified token market cap returns `null` … Verified market cap is sourced from CoinGecko and may exceed FDV"), `total_supply`, `normalized_total_supply`, `total_reserve_in_usd` ("represents the total reserve of the requested token only across all its pools, not both tokens in a pair"), `volume_usd.h24`, `last_trade_timestamp`. Included pool: `reserve_in_usd`, `base_token_balance`, `base_token_liquidity_usd`, `quote_token_balance`, `quote_token_liquidity_usd`, `pool_created_at`, `transactions{m5…h24}{buys,sells,buyers,sellers}`, `volume_usd{m5…h24}` | "Returns the top most liquid pool per token". No holder count here, no ATH, no deployer | CoinGecko API Terms (latest version 5 Sept 2025) + attribution guide, see below | https://docs.coingecko.com/reference/token-data-contract-address | [VERIFIED docs + live] |
| `GET /networks/{network}/tokens/{address}/info` | same | same | Cache 60 s | Solana in supported list | `holders{count, distribution_percentage{top_10, 11_20, 21_40, rest}, last_updated}` — "`holders` data is currently in Beta"; "`distribution_percentage` is based on total supply and includes all wallet types (CEX, treasury, etc.)"; `developer_address`, `developer_holding_percentage`; `mint_authority`, `freeze_authority`; `gt_score`, `gt_verified`; socials; `launchpad_details` | Live: `holders.last_updated` was **3 days old** and the count was 25% below Jupiter's. Metadata "is unvetted unless the token is GT Verified" | same | https://docs.coingecko.com/reference/token-info-contract-address | [VERIFIED docs + live] |
| `GET /networks/{network}/pools/{address}` | same | same | Cache 10 s paid / 60 s keyless | Bonding-curve pools "return a `launchpad_details` object with graduation status and migration details" | `reserve_in_usd` "Total reserve in USD", `base_token_price_usd`, `fdv_usd`, `market_cap_usd`, `volume_usd{…}`, `buy_volume_usd`, `sell_volume_usd`, `net_buy_volume_usd`, `locked_liquidity_percentage` ("updated daily"), `pool_created_at`, composition fields with `include_composition=true` | — | same | https://docs.coingecko.com/reference/pool-address | [VERIFIED docs] |
| `GET /networks/{network}/pools/{pool}/ohlcv/{day|hour|minute|second}` | same | same | `limit` max 1000 (default 100); `aggregate` day 1; hour 1/4/12; minute 1/5/15; second 1/15/30; "max 6-month range" per call; page back with `before_timestamp` | Live on the PumpSwap pool: daily series starts on the migration day | `ohlcv_list` = `[timestamp, open, high, low, close, volume]`; `currency=usd|token` | "Basic: past 6 months"; Analyst+ "September 2021 to present". Per pool: bonding-curve phase is a different pool and must be fetched separately [INFERRED from live series start] | same | https://docs.coingecko.com/reference/pool-ohlcv-contract-address | [VERIFIED docs + live] |
| `GET /networks/{network}/tokens/{token}/ohlcv/{timeframe}` | paid key | 1 credit | "only available to **Analyst, Lite, Pro, and Enterprise**" | Solana | same list; "Returns OHLCV data from the **most liquid pool** of the token" | Not on GeckoTerminal public; not on Demo/Basic | same | https://docs.coingecko.com/reference/token-ohlcv-token-address | [VERIFIED docs] |
| `GET /networks/{network}/tokens/{address}/top_holders` | paid key | 1 credit | Analyst+; "Max `holders` value: … 40 for Solana"; Beta; cache 60 s | Solana | `holders[]{rank, address, label, amount, percentage, value, average_buy_price_usd, total_buy_count, total_sell_count, realized_pnl_usd, …}`, `last_updated_at` | Top 40 only | same | https://docs.coingecko.com/reference/top-token-holders-token-address | [VERIFIED docs] |
| `GET /networks/{network}/tokens/{token}/holders_chart?days=7|30|max` | paid key | 1 credit | Analyst+; Beta; `max` = weekly granularity | Solana | `token_holders_list` = `[timestamp, holder_count]` | — | same | https://docs.coingecko.com/reference/token-holders-chart-token-address | [VERIFIED docs] |
| `GET /pools/megafilter` | paid key | 1 credit | Analyst+ | — | pool screening | A creator/deployer filter was not found in the parameter list | same | https://docs.coingecko.com/reference/pools-megafilter | [VERIFIED existence; filter list only skimmed] |
| Other keyless/demo paths: `/networks/{network}/tokens/multi/{addresses}`, `/tokens/{token}/pools`, `/pools/multi/{addresses}`, `/pools/{pool}/trades`, `/pools/{pool}/info`, `/search/pools`, `/simple/networks/{network}/token_price/{addresses}`, `/networks/{network}/new_pools` | none / demo key | free | as above | — | — | — | same | https://docs.coingecko.com/demo/reference/endpoint-overview ; swagger above | [VERIFIED lists] |

Liquidity definition, verified on the live response: pool `reserve_in_usd` 271,860.03 = `base_token_liquidity_usd` 136,833.74 + `quote_token_liquidity_usd` 135,026.29 → **both sides**. Token-level `total_reserve_in_usd` (140,027.83) is the token's own side summed over its pools, per the doc note. [VERIFIED live + docs]

Terms / attribution
- Attribution guide: for onchain data use one of "On-chain data provided by GeckoTerminal", "Powered by GeckoTerminal", "Source: GeckoTerminal", or "Powered by CoinGecko API", with the logo linked to https://www.geckoterminal.com or https://www.coingecko.com/en/api, placed "close to where the data is displayed". Do not imply endorsement. [VERIFIED via page-summarising fetch — https://brand.coingecko.com/resources/attribution-guide]
- API Terms (latest version 5 Sept 2025): 4.3 attribution "Powered by CoinGecko" in a legible font, at least size 10; 6.1 "We do not encourage caching or storage of Data", "You should refresh the cache at least every 24 hours"; 4.1.6 "not permitted to sell, rent, lease, sub-license, re-distribute or syndicate access to the CoinGecko API", while "You are entitled to charge for your services and products that incorporate or integrates our CoinGecko API". [VERIFIED via page-summarising fetch — https://www.coingecko.com/en/api_terms ; quotes should be re-read in a browser before relying on them legally]
- Whether the keyless GeckoTerminal public host may be used commercially: NOT FOUND. The pricing page shows the Demo "License" cell blank and the paid plans as "Commercial".

---

## 5. Other candidates

### 5.1 Solana Tracker Data API — strongest single fit for ATH + deployer lists

Base URL `https://data.solanatracker.io`, header `x-api-key` (key required even on Free). Official TypeScript SDK `@solana-tracker/data-api`. [VERIFIED — https://docs.solanatracker.io/data-api/overview]

Plans (EUR) [VERIFIED — https://docs.solanatracker.io/pricing]: Free €0 / 2,500 requests per month / 3 req/s; Advanced €50 / 200,000 / no rate limit; Pro €200 / 1,000,000; Premium €397 / 10,000,000 (+ WebSocket Datastream); Business €599 / 25,000,000; Enterprise €1,499 / 100,000,000. "Annual billing saves 30%". Over quota or over rate → `429`; "Wait, then retry with exponential backoff" (https://docs.solanatracker.io/quickstart). Rate-limit headers: NOT FOUND.

| Endpoint | Auth | Cost | Limits | Solana / pump.fun coverage | Fields returned + exact meaning | Where it stops | Terms | Source URL | Status |
|---|---|---|---|---|---|---|---|---|---|
| `GET /tokens/{tokenAddress}` | x-api-key | 1 request | plan quota | Solana only; launchpads incl. Pump.fun | `token{name,symbol,mint,decimals,creation{creator,created_tx,created_time}}`, `pools[]{poolId, liquidity{quote,usd}, price{quote,usd}, tokenSupply, lpBurn, marketCap{quote,usd}, market, quoteToken, lastUpdated, createdAt, deployer, txns{buys,sells,total,volume,volume24h}}`, `risk{snipers, bundlers, insiders, top10, dev{percentage,amount}, rugged, risks[], score, jupiterVerified}`, `holders` (integer), `buys`, `sells`, `txns` | Field descriptions are mostly empty in the OpenAPI. `liquidity.usd` definition: NOT FOUND (the example shows `usd` ≈ 1.77 × `quote` for a USDC-quoted pool, so it is more than the quote side alone [INFERRED from the docs example]) | Terms of Service (last updated March 23, 2026) 6.4: "Redistribution, resale, or sublicensing of raw API data is prohibited without prior written authorization. You may display derived data (charts, analytics, aggregations) in your applications, provided that Solana Tracker is not represented as the source in a way that implies endorsement or official partnership." No attribution requirement found | https://docs.solanatracker.io/data-api/tokens/get-token-information ; https://www.solanatracker.io/terms | [VERIFIED docs] |
| `GET /tokens/{tokenAddress}/ath` | x-api-key | 1 | — | — | Docs example: `highest_price`, `highest_market_cap`, `timestamp` (ms epoch), `pool_id`. Schema lists only `highest_price` and `timestamp` | "all-time high price of a token (**since the data API started recording**)" — start date NOT FOUND | same | https://docs.solanatracker.io/data-api/tokens/get-all-time-high-price | [VERIFIED docs] |
| `GET /deployer/{wallet}?page=&limit=&launchpad=pumpfun` | x-api-key | 1 | `limit` default 250, max 500 (100 with `format=full`) | "Retrieves all tokens created by a specific wallet"; launchpad filter e.g. `pumpfun,boop` | per token: `mint`, `poolAddress`, `liquidityUsd`, `marketCapUsd`, `priceUsd`, `market`, `createdAt`, `lastUpdated`, `holders`, `launchpad{name,curvePercentage}`, volumes, `top10`, `dev`, `insiders`, `snipers`, `riskScore`, `tokenDetails{creator,tx,time}` | Current values only (no peak per token: call `/ath` per mint). Docs example envelope is `{status,total,pages,page,data[]}` while the schema says `{total,tokens[]}` | same | https://docs.solanatracker.io/data-api/tokens/get-tokens-by-deployer | [VERIFIED docs] |
| `GET /price?token=&priceChanges=true` | x-api-key | 1 | — | — | `price` "Token price in USD", `priceQuote`, `liquidity` "Liquidity in USD", `marketCap` "Market cap in USD", `lastUpdated` (ms) | — | same | https://docs.solanatracker.io/data-api/price/get-token-price | [VERIFIED docs] |
| `GET /chart/{token}?type=&time_from=&time_to=&marketCap=true` | x-api-key | 1 | intervals `1s … 1mn` | `dynamicPools=true` "Dynamically picks the main pool over time to create the best and most consistent chart" | `oclhv[]{open,close,low,high,volume,time}`; `marketCap=true` "Return chart for market cap instead of pricing"; `removeOutliers` default true | Max rows per call and history depth: NOT FOUND. No public response example | same | https://docs.solanatracker.io/data-api/chart/get-ohlcv-data-for-a-token | [VERIFIED docs] |
| `GET /price/history/range?token=&time_from=&time_to=` | x-api-key | 1 | — | — | "lowest and highest price of a Solana token between two timestamps" | not read in detail | same | https://docs.solanatracker.io/_llms/en/data-api.txt | [VERIFIED existence] |
| `GET /tokens/{token}/holders` (top 100), `/holders/top` (20), `/holders/paginated` (up to 5,000 per page) | x-api-key | 1 | — | — | `total` (holder count), `accounts[]{wallet, amount, value{quote,usd}, percentage}` | Definition of `total` (wallets vs token accounts, zero balances): NOT FOUND | same | https://docs.solanatracker.io/data-api/tokens/get-token-holders-top-100 | [VERIFIED docs] |
| `GET /holders/chart/{token}` | x-api-key | 1 | "up to the 1000 most recent data points" | — | holder count over time | — | same | https://docs.solanatracker.io/_llms/en/data-api.txt | [VERIFIED existence] |
| `GET /trades/{token}/by-wallet/{owner}`, PnL V2 `GET /v2/pnl/wallets/{wallet}/tokens/{token}` | x-api-key | 1 | — | — | a wallet's trades / position in one token → the raw material for "dev sold %" | No ready-made "dev sold %" field | same | https://docs.solanatracker.io/_llms/en/data-api.txt | [VERIFIED existence] |

### 5.2 DexPaprika — free keyless ATH price with date

Base `https://api.dexpaprika.com` (keyless and free key), `https://api-pro.dexpaprika.com` (paid; header `Authorization: <key>` with no scheme word). [VERIFIED — https://docs.dexpaprika.com/knowledge-base/rate-limits , https://docs.dexpaprika.com/api-pro/introduction]

| Tier | Price | Credits | Req / min | Freshness | Pool OHLCV |
|---|---|---|---|---|---|
| Free, no key | $0 | 10,000 per IP, rolling 30 days | 15 (live header said `ratelimit-limit: 10`) | "up to 60 seconds behind" | `1h,6h,12h,24h`, last 24 hours |
| Free key | $0 | 100,000, rolling 30 days | 30 | up to 60 s | `10m`+, last 7 days |
| Dev | $30 / month excl. VAT | 500,000 / month | 120 | real time | all intervals, 30 days |
| Pro | $99 / month ($1,032 billed annually per the docs page; "$86/mo billed annually" on the pricing page) | 5,000,000 / month, then $20 per 1M, cap $2,000 | 500 | real time | all intervals, "history since 2024" / "unlimited" |

[VERIFIED — rate-limits docs page; prices from https://dexpaprika.com/api/pricing raw HTML]

| Endpoint | Auth | Cost | Limits | Solana / pump.fun coverage | Fields returned + exact meaning | Where it stops | Terms | Source URL | Status |
|---|---|---|---|---|---|---|---|---|---|
| `GET /networks/solana/tokens/{mint}` | none | 1 credit | as tier | Live `/networks/solana/dexes` lists `pumpfun` and `pumpswap` | `summary.price_usd`, `summary.fdv`, `summary.liquidity_usd` "Total liquidity (in USD) across all pools for this token", `summary.pools`, `summary.24h{volume, volume_usd, buys, sells, txns, buy_usd, sell_usd, last_price_usd_change}` (also 6h,1h,30m,15m,5m,1m), `total_supply`, `added_at`, `last_updated` ("Keyless and free-key data refreshes about once a minute, paid data is realtime"). **Live only, not in the OpenAPI schema**: `price_stats{high_24h, low_24h, ath, ath_date}` | ATH is a **price**, not a market cap; undocumented field (can change). No holder count, no deployer. Live `liquidity_usd` (131,468) ≈ half of DexScreener's → looks one-sided [INFERRED] | API terms: "you shall duly attribute ownership of the API by displaying prominently the message "Powered by DexPaprika" in a legible font … no smaller than font size 10"; "You are eligible to use the API for Commercial use only in Plans other than "Free"" | https://docs.dexpaprika.com/api-reference/tokens/get-a-tokens-latest-data-on-a-network ; https://dexpaprika.com/api/terms | [VERIFIED docs + live] |
| `GET /networks/{network}/pools/{pool}/ohlcv` | none / key | 1 | per tier table above; out-of-plan → 403 `plan_required` | — | candles | Keyless: 1h candles for 24 hours only | same | https://docs.dexpaprika.com/knowledge-base/rate-limits | [VERIFIED docs] |
| `GET /networks/{network}/tokens/{token}/ohlcv` | paid key | 1 | Dev+ only | — | "USD OHLCV candles for any token, aggregated across every pool it trades in" | paid only | same | same | [VERIFIED docs] |

429 vs 402: "When you exceed the per-minute rate, requests return HTTP 429; retry after a short pause. When the credit allowance runs out, requests return HTTP 402, and retrying will not help." Headers: `ratelimit-limit`, `ratelimit-remaining`, `ratelimit-reset` (seconds), `x-credits-limit`, `x-credits-remaining`, `x-credits-reset`. Official SDK: `npm install dexpaprika-sdk`. [VERIFIED docs + live headers — https://docs.dexpaprika.com/knowledge-base/response-headers , https://docs.dexpaprika.com/get-started/sdk-ts]

Cross-check done: DexPaprika `ath` 0.06106 at 2026-11-09T01:46:47Z vs GeckoTerminal daily candle high 0.0613 on 2026-11-09 for the same token. The two independent sources agree. [VERIFIED live]

### 5.3 Codex (GraphQL, formerly Defined)

[VERIFIED — https://docs.codex.io/concepts/rate-limits , https://docs.codex.io/concepts/compute-units , https://docs.codex.io/extra/faq , https://docs.codex.io/api-reference/queries/filtertokens , https://www.codex.io/pricing (via page-summarising fetch)]
- Plans: "Almost free" $0 + one-time $1 activation, 10,000 CU per rolling 30 days, 5 req/s; Growth from $360/month for 3M CU ($120 per million; tiers 3/5/10/25/50M), 300 req/s, overage $115–138 per 1M; Enterprise custom.
- ATH: `TokenExtrema { athPrice, athPriceTimestamp, athFdv, athFdvTimestamp, athCircMc, athCircMcTimestamp, atl… }` on `token` and `filterTokens` results — **ATH market cap with timestamp as a first-class field**.
- Deployer list: `filterTokens(filters: { creatorAddresses: [...] })` — "Use `creatorAddresses` in `filters` to list the tokens a set of wallets created (up to 25 addresses)"; results carry `marketCap`, `circulatingMarketCap`, `liquidity`, `holders`, `devHeldPercentage`, `top10HoldersPercent`, `launchpad{…}`; limit max 200.
- `marketCap` "is the fully diluted value, price multiplied by total supply"; `circulatingMarketCap` uses circulating supply.
- `holders` query: "Requires a Growth or Enterprise plan"; returns the list plus "the unique count of holders".
- Limits: `getBars`/`getTokenBars` max 1,500 datapoints per call; "Our Solana data begins on March 20th, 2024."
- Pump.fun: filter with `launchpadName: "Pump.fun"`; fields `graduationPercent`, `completed`, `migrated`.
- Terms / attribution: NOT FOUND on the pricing page; terms page not loaded. No public response example (GraphQL) → no shape saved.

### 5.4 Bitquery (GraphQL)

[VERIFIED — https://docs.bitquery.io/docs/blockchain/Solana/Pumpfun/Pump-Fun-API/ ; prices via page-summarising fetch of https://bitquery.io/pricing]
- Has documented queries for: "all Pump.fun tokens created by a specific address", "creation time and dev address", "dev's holdings", "top 10 token holders", "ATH price" (`DEXTradeByTokens` with `dataset: archive`, `Trade.PriceInUSD(maximum: …)` and `quantile(… level: 0.98)`), and states "Market cap = ATH price × 1 billion (Pump.fun tokens have 1B supply)".
- The top-holders query note: "A wallet's holding is the sum of all its balance changes for that mint, so the result equals current balances only for a token launched within the real-time window".
- "Queries on the archive or combined dataset need an archive add-on; the free trial is real-time only." Trial: 7 days, 1,000 API points. Rate limits 30 / 90 / 240 requests per minute on Personal / Pro / Scale. Prices on the pricing page are internally inconsistent (Personal $29/mo annual vs "$49" in headline; Pro $69 annual / $99 monthly; Scale $199 annual / $299 monthly; archive add-on "from $70/mo per chain").
- The same page states: "Pump.fun itself does not run a hosted data API."
- Verdict [INFERRED]: capable but you write and maintain every aggregate yourself, pay per point, and need the archive add-on for anything older than the real-time window. Not the first choice.

### 5.5 Moralis

- Pricing: Starter $149/mo (2,000,000 CU, 40 RPS), Pro $249/mo (100,000,000 CU, 80 RPS), Business $749/mo; "Moralis doesn't have a self-serve free plan." [VERIFIED via page-summarising fetch — https://docs.moralis.com/get-started/pricing.md]
- Solana API index lists token price, OHLC by pair, pairs, pair stats, swaps, token analytics, token score, search. **No Solana holder endpoints, no deployer list and no ATH were found in the index.** A pump.fun tutorial shows `https://solana-gateway.moralis.io/token/mainnet/exchange/pumpfun/new` with `marketCap, priceUsd, volume24h, holders, bondingProgress, isGraduated`. [VERIFIED via page-summarising fetch — https://docs.moralis.com/_llms/data-api.txt and the tutorial page]
- docs.moralis.com returned HTTP 403 (bot block) to direct downloads after the first request, so nothing was read verbatim. Low priority given the price floor and the gaps.

### 5.6 pump.fun's own API

- Official material is on-chain program documentation and SDKs only: https://github.com/pump-fun/pump-public-docs (README loaded) — `@pump-fun/pump-sdk`, `@pump-fun/pump-swap-sdk`, IDLs. No official HTTP market-data API was found there. [VERIFIED README content]
- The `frontend-api*.pump.fun` hosts used by the website: no official documentation found. **Unofficial / undocumented**; not called. [NOT FOUND]
- Relevant official facts for market data:
  - "`effective_quote_reserves = pool_quote_token_account.amount + Pool::virtual_quote_reserves`"; "Use effective quote reserves (not the raw quote-vault token balance) wherever you quote, price, or index a pool." [VERIFIED — README and docs/PUMP_SWAP_README.md]
  - "Starting **September 30**, `Pool::virtual_quote_reserves` on PumpSwap pools can be **negative** … the PumpSwap v2 trades keep the protocol and creator fee inside the pool's quote vault and subtract that amount from `virtual_quote_reserves`, so the waiting fees do not count as liquidity." [VERIFIED — docs/NEGATIVE_VIRTUAL_QUOTE_RESERVES.md]
  - "`create_v2` can pair a new coin with an existing pump coin" (quote mint is not always SOL). [VERIFIED — README]

---

## Explicit answers

### (a) Which source gives holder count for a mint, and how is it defined?

| Source | Field | Definition published | Access |
|---|---|---|---|
| Birdeye | `data.holder` on `/defi/v3/token/holder`, `/defi/token_overview`, `/defi/v3/token/market-data`, meme detail/list | "Total holder count. In token_account mode this follows the existing token-account holder stats; in wallet mode this is wallet-level holder count." | key; free tier allowed for holder/overview/market-data per endpoint pages |
| Jupiter | `holderCount` on `/tokens/v2/search` | none (NOT FOUND) | keyless OK |
| GeckoTerminal / CoinGecko | `holders.count` (+ `last_updated`) on `/tokens/{address}/info`; history via `/holders_chart` | "Beta"; distribution "based on total supply and includes all wallet types" | info: keyless; chart: Analyst+ |
| Solana Tracker | `holders` on `/tokens/{mint}`, `total` on `/tokens/{mint}/holders`; `/holders/chart/{token}` | none (NOT FOUND) | key (free tier exists) |
| Codex | `holders` on `filterTokens` results; `holders` query count | "unique count of holders" | key; `holders` query needs Growth |
| DexScreener, DexPaprika | — | not available | — |

Only Birdeye states what is counted (token accounts by default, wallets with `mode=wallet`). No provider states whether zero-balance accounts, the pool vault, or the bonding-curve account are excluded. Live counts differed by 25% between two providers for the same mint. For a number the product can defend, compute it from chain (token accounts with balance > 0, grouped by owner) and use a provider value only as a cross-check or cheap fallback. [VERIFIED definitions; recommendation INFERRED]

### (b) Which gives peak / ATH market cap with date?

| Source | What it returns | Caveat | Status |
|---|---|---|---|
| Codex | `athFdv` + `athFdvTimestamp`, `athCircMc` + `athCircMcTimestamp`, `athPrice` + `athPriceTimestamp` | paid plan for real use; Solana data starts 2024-03-20 | [VERIFIED docs] |
| Solana Tracker | `/tokens/{mint}/ath` → `highest_price`, `highest_market_cap`, `timestamp`, `pool_id` | "since the data API started recording"; `highest_market_cap` appears in the example but not the schema | [VERIFIED docs] |
| DexPaprika | `price_stats.ath` + `ath_date` (price only) | undocumented field seen live; multiply by supply yourself | [VERIFIED live] |
| Birdeye | compute: `/defi/v3/ohlcv?chart_type=mcap` and take max `h` | you page candles yourself; outlier filter on by default | [VERIFIED docs] |
| GeckoTerminal / CoinGecko | compute: pool OHLCV max `high` × supply | price only; per pool, so fetch the bonding-curve pool and the PumpSwap pool separately; keyless is ~10 calls/min | [VERIFIED docs + live] |
| Bitquery | compute with `maximum`/`quantile` over archive trades | archive add-on; assumes 1B supply | [VERIFIED docs] |
| DexScreener, Jupiter | nothing | no history at all | [VERIFIED] |

Supply caveat [VERIFIED live]: the sample's supply was 979,126,964 (Jupiter, GeckoTerminal) not 1,000,000,000, and a third provider reported 999,426,774. "ATH price × 1B" overstates the peak when tokens were burned, and "ATH price × current supply" is wrong if burns happened after the peak. A provider's ready-made ATH market cap hides which supply it used; none of them document it.

### (c) Which can list all tokens created by a deployer wallet on pump.fun with current / peak market cap?

| Source | Call | Current mcap | Peak mcap | Status |
|---|---|---|---|---|
| Solana Tracker | `GET /deployer/{wallet}?launchpad=pumpfun` (500 per page) | `marketCapUsd`, `liquidityUsd`, `holders` per token | separate `/tokens/{mint}/ath` per token | [VERIFIED docs] |
| Codex | `filterTokens(filters:{creatorAddresses:[…]})` (up to 25 wallets, 200 per page) | `marketCap`, `liquidity`, `holders` | `token.extrema.athFdv` (+timestamp) in the same result set | [VERIFIED docs] |
| Birdeye | `GET /defi/v3/token/meme/list?source=pump_dot_fun&creator={wallet}` (Lite+) | `market_cap`, `liquidity`, `holder` | none; compute via OHLCV `chart_type=mcap` per token | [VERIFIED docs] |
| Bitquery | documented GraphQL query "all Pump.fun tokens created by a specific address" | you join prices yourself | you compute | [VERIFIED docs] |
| Jupiter | no list. Only counters `audit.devMints` / `audit.devMigrations` and the `dev` address per token | — | — | [VERIFIED docs + live] |
| GeckoTerminal | no list. `developer_address` per token only | — | — | [VERIFIED docs + live] |
| DexScreener, DexPaprika | nothing | — | — | [VERIFIED] |

None of these states how complete the list is for old or dead tokens. The authoritative list is on chain (pump.fun `create` / `create_v2` instructions signed by the wallet); a provider list should be reconciled against that for case files where "this dev launched N tokens" is a headline claim. [INFERRED]

Dev sold %: no provider exposes it. Available building blocks: current dev holding (Jupiter `audit.devBalancePercentage`, GeckoTerminal `developer_holding_percentage`, Birdeye `creatorPercentage`, Solana Tracker `risk.dev.percentage`, Codex `devHeldPercentage`) and the dev's trades on the token (Solana Tracker `/trades/{token}/by-wallet/{owner}`, Birdeye `/trader/txs/seek_by_time` or holder wallet mode with `avgSellPrice`). "Sold %" = 1 − current/initial needs the dev's initial buy from trades or chain. [VERIFIED fields; method INFERRED]

### (d) How is liquidity defined for a PumpSwap pool?

There is no single definition; each provider does its own thing.

| Provider | Field | Definition | Basis |
|---|---|---|---|
| DexScreener | `liquidity.usd` (+ `base`, `quote` token amounts) | both sides: base amount × token USD price + quote amount × quote USD price | [INFERRED] arithmetic on live response matches to 0.004% |
| GeckoTerminal / CoinGecko | pool `reserve_in_usd` | both sides: `base_token_liquidity_usd + quote_token_liquidity_usd` | [VERIFIED] live sum matches; composition fields documented |
| GeckoTerminal / CoinGecko | token `total_reserve_in_usd` | one side: "total reserve of the requested token only across all its pools, not both tokens in a pair" | [VERIFIED] docs |
| Jupiter | `liquidity` | documented as "total liquidity in USD across all pools"; live value ≈ quote side only (half of the two-sided figure) | [VERIFIED] wording, [INFERRED] one-sidedness |
| DexPaprika | `summary.liquidity_usd` | documented as "Total liquidity (in USD) across all pools for this token"; live value ≈ half of the two-sided figure | [VERIFIED] wording, [INFERRED] one-sidedness |
| Birdeye | `liquidity` | "Current token liquidity in USD" / "Current pair liquidity in USD"; sides not specified | [VERIFIED] wording; definition NOT FOUND |
| Solana Tracker | `pools[].liquidity{quote, usd}` | not defined; docs example has `usd` ≈ 1.77 × `quote` on a USDC pool | [INFERRED] from docs example |
| pump.fun (official, on chain) | — | price uses `effective_quote_reserves = quote vault balance + virtual_quote_reserves`; the virtual part can be negative because parked fees "do not count as liquidity"; base side is the raw vault balance | [VERIFIED] official docs |

Consequences
- "quote side × 2" equals "both sides" only for a constant-product pool priced at its own spot price, which is the PumpSwap case; the two-sided providers above land within ~3% of 2 × the quote side on the sample. Pick one convention (recommended: quote-side USD, labelled as such, plus the two-sided figure when shown next to DexScreener) and never mix providers in one column. [INFERRED]
- Since 2026-09-30 the quote vault can hold fees that are not liquidity. Whether any third-party provider subtracts `virtual_quote_reserves` is NOT FOUND. For an exact figure read the `Pool` account and both vaults from chain and apply the official formula.
- Pre-migration tokens have no pool: DexScreener omits `liquidity` entirely for `dexId: "pumpfun"`; Jupiter still reports a `liquidity` number for the bonding-curve token (2,445 on the sample), definition unknown. [VERIFIED live]
- The quote asset is usually SOL but can be USDC or another pump coin (seen live: pairs quoted in USDC and in other tokens). USD conversion of the quote side then depends on that token's own price. [VERIFIED live + official README]

---

## Recommended TypeScript client approach per provider

General rule: wrap every provider behind one internal interface that returns `{ value, provider, definition, observedAt }`; validate responses at runtime (schemas drift and several live shapes already disagree with the published specs).

| Provider | Official SDK? | Typed? | Recommendation | 429 behaviour and headers |
|---|---|---|---|---|
| DexScreener | none found in docs (NOT FOUND) | OpenAPI YAML is published (link on the reference page) but has no descriptions and two shapes are wrong vs live (`orders`, `info.socials`) | plain `fetch` + hand-written runtime schema; batch up to 30 mints per `/tokens/v1` call; cache 30 s (matches observed `max-age`) | 429 not documented; no rate-limit headers observed. Client-side token bucket at ≤ 300/min (pairs) and ≤ 60/min (profiles/orders); exponential backoff with jitter on 429/5xx |
| Birdeye | none found in docs (only an MCP server) (NOT FOUND) | OpenAPI is embedded in every endpoint page (`openapi/data/openapi_docs.json` is referenced); can generate types from it | plain `fetch`; headers `X-API-KEY`, `x-chain: solana`, `accept: application/json`; track CU per call from the documented table; prefer `/defi/v3/token/market-data` (10 CU) over `token_overview` (18 CU) for polling | 429 body `{"success":false,"message":"Too many requests…"}`; headers not documented. Docs advise "exponential backoff or retry-after mechanisms". Free tier is 1 rps: serialise calls. 401/403 are entitlement errors, not rate limits — do not retry |
| Jupiter | none for Price/Tokens in the docs read (the docs show raw `fetch`) | OpenAPI embedded per endpoint page; live response has extra undocumented keys → schema must be permissive | plain `fetch` to `https://api.jup.ag` with `x-api-key`; batch 50 mints (price) / 100 mints (tokens); log `x-api-gateway-request-id` | 429 with `x-ratelimit-remaining`, `x-ratelimit-current`, `x-ratelimit-reset` (Unix seconds). Wait until `x-ratelimit-reset` (official snippet: `Number(reset) * 1000 - Date.now()`, fallback 1000 ms). No lockout penalty. Missing mint in the response = "no reliable price", not an error |
| CoinGecko onchain (paid/demo) | yes: `@coingecko/coingecko-typescript` | yes ("Full type safety"); typed errors `Coingecko.RateLimitError`, `NotFoundError`, `APIError` | use the SDK: `new Coingecko({ proAPIKey, environment: 'pro', maxRetries: 2 })`; method names must be copied from each endpoint page's "SDK Examples" (docs warn they are "not always predictable") | SDK retries itself (`maxRetries`); docs say "Never write manual retry loops". All requests incl. 4xx/5xx count toward the per-minute limit. Error code `10005` = plan restricted (do not retry) |
| GeckoTerminal public (keyless) | no SDK for this host | Swagger at https://api.geckoterminal.com/docs/v2/swagger.json | plain `fetch`, header `Accept: application/json;version=20230203`; treat as best-effort fallback only (~10 calls/min, "may fluctuate") | 429 handling not documented; cache ≥ 60 s (server caches 1 minute anyway) |
| Solana Tracker | yes: `@solana-tracker/data-api` (`new Client({ apiKey })`, e.g. `getTokensByDeployer`, `getAthPrice`, `getChartData`, `getPrice`) | SDK is TypeScript; response typing quality not checked | SDK or plain `fetch` with `x-api-key`; note docs example/schema mismatches (`/deployer`, `/ath`) → validate at runtime | 429 for both rate and monthly quota ("Wait, then retry with exponential backoff"); headers not documented. Use `GET /credits` to tell quota exhaustion from burst limiting |
| DexPaprika | yes: `dexpaprika-sdk` (npm) | not checked | plain `fetch` is enough for the one useful call; free host `api.dexpaprika.com`, paid host `api-pro.dexpaprika.com` with `Authorization: <key>` | 429 = per-minute limit, retry after `ratelimit-reset` seconds; **402 = credits exhausted, do not retry**; 403 `plan_required` = not retryable. An HTML body on the pro host means wrong header/host |
| Codex | docs mention "the TypeScript SDK or direct GraphQL over HTTP and WebSockets" (package name not confirmed) | GraphQL schema → codegen | GraphQL with generated types; batch root fields (each is billed separately anyway) | over-limit requests "will be rejected"; quota exhaustion with auto-scale off → HTTP 403 with all keys paused. Headers not read |

Polling budget for the 1-minute freshness target [INFERRED from the verified limits]: one batched DexScreener call covers 30 mints per request at 300 req/min (keyless, both-sided liquidity, 30 s cache); one Jupiter call covers 100 mints (tokens) or 50 (price) but keyless is 30 req/min and Free-with-key 60 req/min; GeckoTerminal keyless (~10/min, 60 s cache) cannot be the primary; Birdeye free (1 rps, 30,000 CU/month ≈ 3,000 market-data calls) is a test tier only.

---

## Missing shapes

No public example and no keyless call possible, so nothing was saved:
- Birdeye `GET /defi/v3/all-time/trades/single` (page has a schema but no response example).
- Solana Tracker `GET /chart/{token}` (OHLCV) and `GET /holders/chart/{token}`, `GET /price/history/range`.
- Codex `filterTokens` / `token.extrema` / `holders` (GraphQL; no example response on the pages read).
- Bitquery pump.fun queries (GraphQL; examples are queries, not responses).
- Moralis Solana and pump.fun endpoints (only seen through a summarising fetch; not verbatim).
- CoinGecko `/onchain/pools/megafilter`.
- DexScreener `GET /latest/dex/pairs/{chainId}/{pairId}` (not called; same `Pair` object as the saved shapes).
- A real 429 body/headers for any provider (none was triggered).

## Could not confirm (ordered by importance)

1. **Birdeye licence for showing its data inside another product.** The published terms prohibit storing and providing data to third parties without written consent; no API-specific display/attribution licence was found. Needs a written answer from Birdeye before any Birdeye number is shown to users.
2. **Jupiter clause on combining API content with content "obtained through scraping or any other means outside the API"** — whether it bans merging Jupiter fields with other providers in one product. Needs clarification; "Powered by Jupiter" attribution is required either way.
3. **Holder-count definition** for Jupiter, Solana Tracker, GeckoTerminal, Codex (wallets vs token accounts; zero balances; pool/bonding-curve accounts). Only Birdeye states token-account vs wallet.
4. **Which supply each provider uses for market cap and ATH market cap** (three different supplies were observed for one token), and whether Solana Tracker's `highest_market_cap` and Codex's `athFdv` use supply at the time of the peak.
5. **Solana Tracker ATH start date** ("since the data API started recording") and completeness of `/deployer/{wallet}` for old or dead tokens; same completeness question for Birdeye `meme/list?creator=` and Codex `creatorAddresses`.
6. **Whether any provider subtracts PumpSwap `virtual_quote_reserves`** (negative since 2026-09-30) from liquidity, and Birdeye's / Solana Tracker's side convention for liquidity.
7. **Jupiter `createdAt`** semantics for pump.fun tokens (equalled graduation time on the sample) and the meaning of `audit.devMints` / undocumented `audit.devMigrations`.
8. **Birdeye access matrix conflict**: `token_overview`, `market-data`, `pair/overview/single`, `price/stats/single` show Lite on the endpoint pages but a blank Lite cell in the package matrix. Also the FAQ plan numbers contradict the pricing page.
9. **OHLCV history depth and bonding-curve coverage** in Birdeye token OHLCV for pump.fun tokens (is the pre-migration phase in the same token series?), and max rows/history for Solana Tracker `/chart`.
10. **DexScreener paid API** (terms mention one "detailed during the API Services checkout stage"): price, limits and where to buy were not found. Also definitions of `volume`, `txns`, `boosts.active`, and 429 behaviour.
11. **CoinGecko**: exact per-plan onchain endpoint access on the pricing page (checkmarks did not render), commercial use of the keyless GeckoTerminal host, and verbatim wording of the API terms and attribution guide (read through a summarising fetch).
12. **DexPaprika** `price_stats.ath` stability (undocumented), and the keyless limit (docs 15/min, live header 10).
13. **Codex** terms/attribution, SDK package name, per-operation CU costs; **Bitquery** real monthly prices (page is self-contradictory); **Moralis** everything beyond the index.

## Pages that did not load

- PAGE DID NOT LOAD: https://apiguide.geckoterminal.com/ — 301 redirect to https://docs.coingecko.com/ (the swagger at https://api.geckoterminal.com/docs/v2/swagger.json loaded and was used instead).
- PAGE DID NOT LOAD: https://docs.moralis.com/get-started/pricing.md and the two pump.fun tutorial `.md` pages via direct download — HTTP 403 (bot block). The same URLs were readable only through a summarising fetch tool, so Moralis content is second-hand.
- PAGE DID NOT LOAD: https://dexpaprika.com/api/pricing and https://dexpaprika.com/api/terms through the fetch tool — HTTP 403; both loaded on a second attempt as raw HTML and were read that way.
- PAGE DID NOT LOAD: https://www.solanatracker.io/terms-of-service — 404 (the terms are at https://www.solanatracker.io/terms, which loaded).
- Rendered only partially: https://www.coingecko.com/en/api/pricing (plan comparison checkmarks missing in the extracted text); CoinGecko docs `.md` pages drop the "Cache / Update Frequency" values, which were recovered from the HTML source of each page.
- Not attempted (no official documentation located): pump.fun `frontend-api*` hosts; Codex terms page; Birdeye `bds.birdeye.so` pricing page (the pricing page under data.birdeye.so/docs was used).

## Shape files written

All under `../shapes/`, each wrapped as `{_source, _accessed, _origin, _notes, response}` with addresses, mints, pools and signatures replaced by placeholders.

Live unauthenticated calls: `dexscreener-tokens.json`, `dexscreener-token-pairs.json`, `dexscreener-search.json`, `dexscreener-orders.json`, `dexscreener-token-boosts-latest.json`, `jupiter-tokens-search.json`, `jupiter-price-v3.json`, `geckoterminal-token.json`, `geckoterminal-token-info.json`, `geckoterminal-pool-ohlcv.json`, `dexpaprika-token.json`.

Official docs examples: `coingecko-onchain-pool.json`, `coingecko-onchain-token-info.json`, `coingecko-onchain-token-ohlcv.json`, `coingecko-onchain-top-holders.json`, `coingecko-onchain-holders-chart.json`, `birdeye-token-overview.json`, `birdeye-token-market-data.json`, `birdeye-price.json`, `birdeye-ohlcv-v3.json`, `birdeye-price-stats.json`, `birdeye-token-security.json`, `birdeye-token-holder.json`, `birdeye-holder-distribution.json`, `birdeye-token-creation-info.json`, `birdeye-meme-detail.json`, `birdeye-meme-list.json`, `birdeye-token-txs-v3.json`, `birdeye-pair-overview.json`, `solanatracker-token.json`, `solanatracker-ath.json`, `solanatracker-deployer.json`, `solanatracker-price.json`, `solanatracker-holders.json`.
