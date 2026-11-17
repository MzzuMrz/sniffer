# Existing Solana / pump.fun tools and how they detect and display "bundles"

Research date: 2026-11-16. Sources are a mix of official docs (marked [DOC]), official blogs/posts ([OFFICIAL BLOG/X]) and third-party guides ([3P]). Third-party guides are mostly written by competing trading tools or bundler vendors and have commercial interests. Several official pages could not be fetched (GMGN blog returned 403; Padre/Terminal docs redirect to the app), so some items rely on search-result summaries of those pages and are marked as such.

## 1. What each tool shows and how it defines a bundle

### Takeaway
There is no shared definition. Tools split into three families: (a) same-slot/same-block buy grouping at or near launch (Trench legacy scanner, Padre/Terminal, GMGN's wallet tag, Bubblemaps "bundle", Webacy), (b) a volume-based "Bundle %" (GMGN Trenches, per its own blog), and (c) relationship/cluster analysis over funding and timing (Trench clusters/BRI, Bubblemaps clusters and Magic Nodes, RugCheck insider graph, GMGN "Suspected Insider"). Most trading terminals (Axiom, Photon, BullX) expose a single "Bundle %" number without documenting how it is computed.

### Cited Findings

**GMGN**
- Wallet tag "Bundled Tx Wallet": a single account combines multiple wallets' transactions into one bundle, processed in the same block; "DEV team" tag = the creator plus bundled buyers [DOC] · [GMGN docs, Featured Icon Definition](https://docs.gmgn.ai/index/featured-icon-definition)
- Other relevant GMGN tags: "Sniper" = wallet that buys in earlier blocks after pool creation; "Suspected Insider" = multiple holders sharing the same creation time, funding source and transfer time; "Insider" = wallet with insider info that owns the token early; "Fresh Wallet"; "Suspected phishing wallet" (tokens spread from one source to fake a wide holder base); a quick-security flag for DEV holding 10% [DOC] · [GMGN docs](https://docs.gmgn.ai/index/featured-icon-definition)
- GMGN's Bundle % in Trenches reportedly measures how much of the token's *trading volume* came from bundled buys, built from a field called `bundler_trader_amount_rate`; it is not the share of supply currently held. GMGN calls it a screening metric ("does this token show a bundling signal", not "is this token safe"). [OFFICIAL BLOG, via search summary; page returned 403 to direct fetch] · [GMGN Blog, What Is a Meme Coin Bundle?](https://gmgn.ai/blog/what-is-a-meme-coin-bundle/)

**Trench.bot / Trench Radar**
- Legacy "Bundle Scanner": targets the "mass snipe" method, where a slot is queued with multiple buys executed as separate transactions within ~0.4 s. Its input is the transactions pump.fun's own UI flags with a warning icon; it regroups them by slot and checks whether those wallets still hold. Data comes only from pump.fun transactions; no funding tracing [DOC] · [Trench docs, Bundle Scanner Guide](https://docs.trench.bot/bundle-tools/bundle-scanner-guide)
- Fields: per slot, unique wallets, SOL spent, current amount held; "Total bundled %" (cumulative, can exceed 100% because sells and rebuys are counted again) and "Current held %" (which the docs tell users to check first). No "number of bundles" or "sold" field is named; sold is implied by the gap [DOC] · [Trench docs](https://docs.trench.bot/bundle-tools/bundle-scanner-guide)
- Only pump.fun launches supported; other launchpads return "Server Error" [DOC] · [Trench docs](https://docs.trench.bot/bundle-tools/bundle-scanner-guide)
- Newer "Clusters" system (now the primary scanner, legacy remains): Bundle Risk Index (BRI) with cluster types Hybrid Strong (timing + funding, "highest risk"), Hybrid Weak, Temporal Only, Funding Only; factor caps Temporal 0-40%, Funding 0-50%, Wallet Composition 0-25%, Behavioral 0-20%; funding lookback up to 100 days; data cached and refreshed every 60 s [DOC] · [Trench docs, Clusters Guide](https://docs.trench.bot/bundle-tools/clusters-guide)
- Clusters announcement: looks at wallet makeup (fresh, snipers, regulars), matching buy sizes and hold/sell timing; claims to catch bundlers splitting funding across CEXes; same data in the Telegram bot @TrenchScannerBot [OFFICIAL, via search summary] · [Trench Radar Telegram](https://t.me/s/trenchradar); bot updates also on [TrenchRadar on X](https://x.com/TrenchRadar/status/1871126739771854919)
- Internal inconsistencies in the BRI docs: factor maxima sum to 135%, not 100%; due-diligence thresholds do not align with tier boundaries; FAQ says "real-time" while technical section says 60 s cache [inferred from DOC] · [Trench docs](https://docs.trench.bot/bundle-tools/clusters-guide)

**Bubblemaps**
- Official distinction (blog, 06 May 2026): a *bundle* is wallets that bought together at launch, same block or a short snipe window ("about when wallets bought"); a *cluster* is wallets linked by funding, transfers or recurring cross-token patterns ("how wallets behave"). Bundles are shown as a badge/analysis tab with % of supply bought at launch; clusters as grouped, similarly colored bubbles. The post calls 10%+ bundled supply a major red flag and warns a token can show no bundle yet have a large cluster [OFFICIAL BLOG] · [Bubblemaps blog](https://blog.bubblemaps.io/whats-the-difference-between-bundle-cluster-2/)
- Magic Nodes: suggested addresses that are not holders but reveal hidden links between holders (e.g. common funders), drawn with dotted borders [DOC + 3P] · [Bubblemaps wiki, How does it work?](https://wiki.bubblemaps.io/bubblemaps-v2/how-does-it-work); [Solana Compass](https://solanacompass.com/projects/bubblemaps)
- V2 is free including Magic Nodes and Time Travel; some premium features require holding BMT [3P] · [CoinCodex](https://coincodex.com/article/68094/bubblemaps-v2-onchain-analytics-launch/)
- Since mid-September 2026, a screened feed that filters out new launches showing insider clusters or bundles ("Filter garbage. Find runners.") [3P coverage of launch] · [HackerNoon](https://hackernoon.com/bubblemaps-rebuilds-its-platform-to-screen-out-rug-pulls-before-traders-ever-see-the-token)
- Public pump.fun investigations: Cupsey side-wallet operation ($1.7M from side wallets, $1.3M from a connected serial deployer) [OFFICIAL BLOG] · [Bubblemaps blog, Cupsey](https://blog.bubblemaps.io/bubblemaps-investigates-millions-of-dollars-extracted-from-followers/); KOL cases (dozens of fresh wallets each holding ~0.5-1% of supply bought at similar times; complaint framed as *concealed supply*, not coordinated buying per se) [3P press] · [crypto.news](https://crypto.news/bubblemaps-hidden-wallets-crypto-influencers/); [KuCoin News](https://www.kucoin.com/news/flash/bubblemaps-accuses-crypto-influencers-of-using-hidden-wallets-to-profit-from-followers). Bubblemaps also runs an [Intel Desk](https://intel.bubblemaps.io/).

**Padre / Terminal (pump.fun)**
- Docs define bundles as trades in the same direction (buy or sell) in the same slot; show a "bundles holding" stat; wallets stop being flagged as bundled after migration (same-slot trades become common), though holdings of pre-migration flagged wallets keep updating live [DOC, via search summary; docs.padre.gg now redirects to the app] · [Padre docs, Trenches](https://docs.padre.gg/app-guide/trenches)
- Pump.fun acquired Padre in October 2025; renamed Terminal at terminal.pump.fun [3P] · [Terminalpedia](https://terminalpedia.com/guides/getting-started/terminal-formerly-padre); [DL News](https://www.dlnews.com/articles/defi/pump-fun-placates-padre-tokenholders-with-airdrop-promise/)
- Pump.fun's own UI marks multi-buy-slot transactions with a warning icon (this is the input Trench's legacy scanner uses) [DOC of Trench] · [Trench docs](https://docs.trench.bot/bundle-tools/bundle-scanner-guide)

**Axiom**
- Pulse filters: "Bundle %" = "percentage of supply held in bundle wallets"; "Insiders %" (private sales, team members); "Snipers %" (early buyers; "may indicate bot activity"); Dev Holding %; Top 10 Holders %; Pro Traders. The page does not define how bundle wallets are detected, nor colors/warnings [DOC] · [Axiom docs, Pulse](https://docs.axiom.trade/axiom/finding-tokens/pulse)

**Photon, BullX**
- No documentation found on how they define or display bundles. Bundler vendors advertise being "undetected on Photon and BullX" (vendor claim, unverified) [3P] · [GitHub, PanoramaSt/pumpfun-bundler](https://github.com/PanoramaSt/pumpfun-bundler); [GitHub, stealth bundler](https://github.com/0xTan1319/pumpfun-stealth-bundler-bubblemap-bypass)

**RugCheck (rugcheck.xyz)**
- API spec exposes `GET /v1/tokens/{id}/insiders/graph` and `GET /v1/tokens/{id}/insiders/networks` (no response schema documented), plus `/report` and `/report/summary` whose `risks` array items have `name`, `level`, `description`, `score`, `value`. No field literally named "bundle" exists in the schema [DOC] · [RugCheck Swagger](https://api.rugcheck.xyz/swagger/doc.json)
- Third-party code models include insider counts ("graph insiders detected") and % supply held by insiders [3P] · [riglr-web-tools rugcheck.rs](https://docs.rs/riglr-web-tools/latest/src/riglr_web_tools/rugcheck.rs.html); [Medium, RugCheck insiders](https://medium.com/@alchemist1411/detecting-insiders-before-the-rug-pull-rugchecks-advanced-analytics-89f311b172fb)

**Solsniffer, Birdeye, DexScreener, Solscan**
- Solsniffer: 0-100 "Sniff Score" from 18+ indicators; bundle detection rated "Partial"/"Limited" by comparison blogs [3P, unverified vs official] · [MadeOnSol comparison](https://madeonsol.com/blog/best-solana-token-scanners-rugcheck-solsniffer-defi); [Stakepoint](https://stakepoint.app/blog/best-solana-rug-checker-tools-2026)
- Birdeye: security panel (mint/freeze authority, LP burn, holder concentration) and a "trust score" that one guide warns does not reflect token safety; DexScreener listed with no dedicated bundle detection (it integrates Bubblemaps) [3P] · [Stakepoint](https://stakepoint.app/blog/best-solana-rug-checker-tools-2026); [Solana Compass](https://solanacompass.com/projects/bubblemaps)
- Solscan: no bundle metric found; guides recommend it or Jito Explorer for manual block inspection [3P] · [Stakepoint](https://stakepoint.app/blog/best-solana-rug-checker-tools-2026)

**Other data providers / Telegram checkers**
- Webacy: `bundled_percentage_supply_bought` counts only buys in blocks with 2+ buys [DOC, via search summary] · [Webacy docs](https://docs.webacy.com/reference/what-is-bundling)
- Many standalone "bundle checker" sites (GateKept, SolBundler, Raiden, ScorpLabs) count buys in the creation slot and sum what those wallets hold [3P] · [GateKept](https://gatekept.io/solana-bundle-checker); [Raiden blog](https://terminal.raiden.wtf/blog/pump-fun-bundle-checker); [SolBundler checker](https://solbundler.app/solana-bundle-checker)

### Inferences
- "Bundle %" across tools is not comparable: GMGN (share of volume), Axiom (share of supply held), Trench (cumulative bought, can exceed 100%, vs current held), Bubblemaps (supply bought at launch). Users likely read them as the same number.
- The only tool that clearly separates "bought" vs "still held" is Trench (and SolanaTracker's API with initial vs current); this initial/current split is the most informative and most common data design.

### Gaps
- Exact GMGN Bundle % formula, window and the Trenches UI text could not be verified directly (403).
- Photon, BullX, Moni: no public documentation of a bundle metric found. Moni was not covered by any source found (it appears focused on social/smart-follower signals, not bundles; unverified).
- Padre/Terminal current docs could not be fetched; definition relies on search summary.

## 2. Limitations, criticism, false positives/negatives, evasion

### Takeaway
Tools themselves admit false positives (unrelated multi-wallet/copy-trade bots in the same slot, shared CEX withdrawals) and false negatives (CEX/mixer funding, buys spread across later slots). A whole vendor market openly sells "stealth"/"Bubblemaps bypass" bundlers, and the main blind spot is that same-block checkers show ~0% when the bundle avoids the creation block.

### Cited Findings
- Trench docs: unrelated buyers can land in the same slot (multi-wallet tools, copy-trading bots, busy tokens); two wallets with low % likely false positives; 3+ wallets holding meaningful supply less likely coincidental; devs can fund via CEX/mixer to stay off Bubblemaps; the scanner does not trace funding; non-bundling devs can still show up [DOC] · [Trench Bundle Scanner Guide](https://docs.trench.bot/bundle-tools/bundle-scanner-guide)
- Trench BRI limitations: on-chain only, incomplete data for recent tokens, sophisticated evasion may go undetected, false positives from shared CEX withdrawals, common bots/wallet services, coincidental timing [DOC] · [Trench Clusters Guide](https://docs.trench.bot/bundle-tools/clusters-guide)
- Trench Radar admits the legacy tool still misclassifies or misses real bundles [OFFICIAL, via search summary] · [Trench Radar Telegram](https://t.me/s/trenchradar)
- "0% but bundled": a bundle that avoids the launch block (nobody buys with the create; a squad buys one by one over the next seconds) looks unbundled to a same-block checker; creation-tx-only checkers see one buyer [3P vendor] · [GateKept](https://gatekept.io/solana-bundle-checker); [SolBundler](https://solbundler.app/solana-bundle-checker)
- Padre/Terminal stops flagging after migration by design [DOC, via summary] · [Padre docs](https://docs.padre.gg/app-guide/trenches)
- Bubblemaps: clusters can form organically (friends funded by the same exchange withdrawal); no visible bundle does not mean no concentrated cluster [OFFICIAL BLOG] · [Bubblemaps blog](https://blog.bubblemaps.io/whats-the-difference-between-bundle-cluster-2/)
- SolanaTracker argues treating every bundled tx as a scam produces false positives; treasury, vesting, team allocations look similar; recommends weighing timing, funding ancestry and current ownership [3P provider] · [SolanaTracker blog, Bundlers](https://www.solanatracker.io/blog/bundlers)
- Evasion vendors: repos advertise "undetectable pumpfun bundler on dexscreener, gmgn, photonsol" and "Bubblemap bypass" [vendor claims, unverified] · [GitHub 0xTan1319](https://github.com/0xTan1319/pumpfun-stealth-bundler-bubblemap-bypass); [GitHub keidev-sol](https://github.com/keidev-sol/Pumpfun-Bubblemap-Bypass-Bundler)
- Sophisticated actors spread transactions across sequential blocks; guides recommend pairing Birdeye with Solscan/Jito Explorer [3P] · [Stakepoint](https://stakepoint.app/blog/best-solana-rug-checker-tools-2026)
- Trust caveat: allegations that a senior Axiom staffer traded memecoins on non-public data (Axiom said it was "shocked and disappointed") [3P news] · [MEXC News](https://www.mexc.com/news/806814)

### Inferences
- Known evasion vectors map to the detection families: same-slot detectors are beaten by slot spreading; timing detectors by jitter; funding detectors by CEX/mixer funding and long-aged wallets. Evidence-based tools that show *which* rule matched (and which did not) are more robust to this than a single %.
- A false "0%" is arguably more harmful than a false positive, because users read it as a clean bill.

### Gaps
- No Reddit/user-forum threads specifically complaining about GMGN's number were surfaced; user sentiment is inferred from vendor blogs, not first-hand complaints.
- No independent benchmark measuring precision/recall of any of these tools was found.

## 3. How results are worded (scores, verdicts, colors) vs an evidence-based approach

### Takeaway
The dominant pattern is a single number plus traffic-light framing: Trench uses VERY HIGH/HIGH/MEDIUM/LOW with red/yellow/orange/green emoji and confidence tiers; RugCheck uses risk entries with level and score; Solsniffer a 0-100 score; terminals expose % filters that act as hide/show gates. Bubblemaps is the most "evidence-shaped" (visual graph you inspect), but still uses red-flag thresholds in its writing. Some vendors (GMGN, Bubblemaps) explicitly say their metric is a signal, not a safety verdict.

### Cited Findings
- Trench BRI labels: 70-100% VERY HIGH (red), 40-69% HIGH (yellow), 20-39% MEDIUM (orange), 0-19% LOW/MINIMAL (green); confidence tiers Very High / High / Medium / Low / Minimal with emoji [DOC] · [Trench Clusters Guide](https://docs.trench.bot/bundle-tools/clusters-guide)
- RugCheck risk objects carry `level` and `score` per risk [DOC] · [RugCheck Swagger](https://api.rugcheck.xyz/swagger/doc.json)
- Solsniffer brackets reported as 80-100 low, 50-79 moderate, 0-49 high risk (single blog, unverified) [3P] · [Stakepoint](https://stakepoint.app/blog/best-solana-rug-checker-tools-2026)
- Axiom frames filters as ceilings to hide coins; copy like "Lower values indicate more decentralization", "High sniper percentage may indicate bot activity" [DOC] · [Axiom Pulse](https://docs.axiom.trade/axiom/finding-tokens/pulse)
- GMGN: Bundle % is "a screening metric", not a safety answer [OFFICIAL BLOG, via summary] · [GMGN Blog](https://gmgn.ai/blog/what-is-a-meme-coin-bundle/); GMGN also uses loaded tags like "Scammer" and "Suspected Insider" [DOC] · [GMGN docs](https://docs.gmgn.ai/index/featured-icon-definition)
- Bubblemaps: "10%+ ... major red flag"; feed language "Filter garbage. Find runners." [OFFICIAL BLOG / 3P] · [Bubblemaps blog](https://blog.bubblemaps.io/whats-the-difference-between-bundle-cluster-2/); [Solana Compass](https://solanacompass.com/projects/bubblemaps)
- Third-party thresholds vary: <5% "normal dev position", 5-15% reduce size; one bundle of many wallets holding 20-40% = "built for an exit" (vendor opinions, not standards) [3P] · [MemeGateway](https://memegateway.com/academy/detect-bundled-launches-insider-wallets/); [Raiden](https://terminal.raiden.wtf/blog/pump-fun-bundle-checker)
- "A single number cannot capture all dimensions of risk" (reviewer) [3P] · [MadeOnSol](https://madeonsol.com/blog/best-solana-token-scanners-rugcheck-solsniffer-defi)

### Inferences
- Positioning opportunity: no mainstream tool shows the raw evidence chain (which slot, which Jito tip/bundle, which funder, which transfer) alongside its number, nor states what it did *not* check. An evidence-first tool can present "observations + method + coverage limits" without a verdict, and directly address the documented confusion that one tool's "Bundle %" is another tool's different quantity.
- Thresholds in the ecosystem are vendor folklore (5%, 10%, 20-40%); a research tool can show distributions across many launches instead of asserting cutoffs.

### Gaps
- Exact on-screen colors for GMGN/Axiom/Photon bundle numbers not documented; would need screenshots.

## 4. Public APIs for bundle data, pricing and terms

### Takeaway
Bundle data is available programmatically from RugCheck (insider graph/networks, free GET without auth per spec, paid keys for refresh/bulk), GMGN OpenAPI (free registration, rate-limited; exact bundle fields unverified), and third-party data providers such as SolanaTracker (dedicated `/bundlers` endpoint with initial vs current holdings), Webacy and Mobula. Trench.bot documents no public API (Telegram bot and web only).

### Cited Findings
- RugCheck: `/v1/tokens/{id}/insiders/graph`, `/insiders/networks`, `/report`, `/report/summary` listed without auth; bulk endpoints, POST report and `/tokens/verified` require keys (verified requires paid plan); `refresh` param paid-only; no numeric rate limits in spec, 429 documented; auth is an API key/JWT in `Authorization` header [DOC] · [RugCheck Swagger](https://api.rugcheck.xyz/swagger/doc.json). Third-party guides disagree on base URL and header [3P] · [SolanaTracker guide](https://www.solanatracker.io/resources/check-solana-token-rug-risk-api); [Apidog](https://apidog.com/blog/rugcheck-api/)
- GMGN OpenAPI / Agent API: rate limit raised 2026-05-13 from rate=10/capacity=10 to rate=20/capacity=20 (leaky bucket) [OFFICIAL X] · [GMGN on X](https://x.com/gmgnai/status/2054772025584238956); reads reportedly free, trades via API pay 1% fee, no paid plan documented as of Sept 2026 [3P] · [gmgnaiapp.com](https://gmgnaiapp.com/api/gmgn-api/); older source says access was whitelist-only at 2 rps (likely outdated) [3P] · [Mobula](https://docs.mobula.io/guides/gmgn-closed-apis). Whether `bundler_trader_amount_rate` is exposed via the API: unverified. Apify scrapers exist for GMGN token stats [3P] · [Apify](https://apify.com/muhammetakkurtt/gmgn-token-stat-scraper/api/openapi)
- SolanaTracker: `GET https://data.solanatracker.io/tokens/{token}/bundlers`, `x-api-key`; returns `total`, `balance`, `percentage`, `initialBalance`, `initialPercentage`, up to 500 `wallets[]` each with `initialPercentage`, `percentage`, `bundleTime`; page does not define what qualifies as a bundle and lists no pricing [DOC] · [SolanaTracker docs](https://docs.solanatracker.io/data-api/tokens/get-token-bundlers)
- Webacy (bundling fields) and Mobula (sniper/bundler almanac) document related data [DOC, via search summary] · [Webacy](https://docs.webacy.com/reference/what-is-bundling); [Mobula almanac](https://docs.mobula.io/almanac/detecting-snipers-bundlers.md)
- Trench.bot docs pages reviewed mention no API, only the web app and Telegram bot (`/bundle`, `/clusters help`) [DOC] · [Trench docs](https://docs.trench.bot/bundle-tools/clusters-guide)
- Bubblemaps: free V2 app; premium tied to BMT; no bundle API found in sources reviewed [3P] · [CoinCodex](https://coincodex.com/article/68094/bubblemaps-v2-onchain-analytics-launch/)

### Inferences
- An evidence-based tool could use SolanaTracker/RugCheck outputs as comparison baselines, but none of these APIs document their bundle definition, so they are opaque labels, not ground truth.

### Gaps
- Pricing for SolanaTracker, Webacy, Mobula tiers not checked.
- GMGN API field list for bundle/insider data not verified against docs.gmgn.ai.
- Bubblemaps API (if any) for clusters not found.
