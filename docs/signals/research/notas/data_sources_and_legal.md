# Data sources, costs and legal framing for detecting bundled pump.fun launches (as of Nov 2026)

Note: these are research notes. Prices were checked against vendor pages or third-party comparisons dated 2026, but Solana infra pricing moves a lot (Helius repriced on 7 Apr 2026 and again around Sep 2026; QuickNode changed gRPC on 1 Jun and 1 Oct 2026). Every price below should be re-verified before committing.

## 1. Getting the create slot and all transactions in that slot and the next N slots (RPC methods, limits, history, pricing)

### Takeaway
With Helius (already in the stack), the cheapest and simplest historical path is `getTransactionsForAddress` on the bonding curve account with `sortOrder: "asc"` (oldest first, up to 1000 full transactions per call, 10 credits per 100 txs, unlimited mainnet history). Its slot filters let you bound the window to [createSlot, createSlot+N]. `getBlock` (1 credit on Helius) is a cross-check for "who else landed in the same slot". For real-time, Helius LaserStream gRPC needs Business ($499/mo) on mainnet; cheaper flat-rate Yellowstone gRPC exists at Shyft ($199/mo).

### Cited Findings
**Helius plans and credits**
- Helius plans: Free $0 / 1M credits / 10 RPS; Developer $49 / 10M / 50 RPS; Business $499 / 100M / 200 RPS; Professional $999 / 200M / 500 RPS; extra credits $5 per million on paid plans; archival data on all plans · [Helius pricing](https://www.helius.dev/pricing.md)
- Plan changes on the Helius billing page took effect 7 Apr 2026 · [Helius billing plans](https://helius.dev/docs/billing/plans). A third-party tracker reports the top plan dropped from $2.9K to $999/mo on 27 Sep 2026 and that pricing "moved again" after; third-party also lists the Developer plan at $24.50/mo, which conflicts with Helius's own $49 · [CostBench changelog](https://costbench.com/changelog/helius-rpc-price-decrease-2026-09/); [CostBench](https://www.costbench.com/software/blockchain-nodes/helius-rpc/)
- Credit costs (Helius docs): standard RPC calls 1 credit; `getBlock`, `getSignaturesForAddress`, `getTransaction` 1 credit each (archival); `getTransactionsForAddress` 10 credits per 100 full txs (10 minimum; signatures-only 10 flat; failed responses free); legacy Enhanced Transactions API 100 credits (maintenance mode, successor "Parsed Events" at 10 credits); webhooks 1 credit per event delivered, 100 credits to create/edit/delete a webhook; LaserStream gRPC 2 credits per 0.1 MB uncompressed (mainnet only on Business/Professional); Wallet API / Wallet Identity 100 credits per request (batch identity up to 100 addresses per request) · [Helius credits](https://www.helius.dev/docs//billing/credits)
- Parsed Events (POST /v1/parsed-events/transactions and /transaction-history) cost 10 credits per request, metered since 24 Sep 2026 · [Helius credits, via search snippet](https://www.helius.dev/docs//billing/credits)

**`getTransactionsForAddress` (Helius-exclusive)**
- Returns signatures or full transactions for an address, including its token accounts (`tokenAccounts: balanceChanged` recommended); filters on `slot` (gte/gt/lte/lt), `blockTime`, `status`, `tokenTransfer`; `sortOrder: "asc"` gives oldest first; `limit` up to 1000 in both modes; pagination token · [Helius docs](https://www.helius.dev/docs/rpc/gettransactionsforaddress)
- History: unlimited retention on mainnet; devnet 2 weeks; token-account filter does not cover activity before slot 111,491,819 (about Dec 2022, irrelevant for pump.fun) · [Helius docs](https://www.helius.dev/docs/rpc/gettransactionsforaddress)
- The docs page does not say which plans include the method · [Helius docs](https://www.helius.dev/docs/rpc/gettransactionsforaddress)

**Streaming / real-time providers**
- Helius LaserStream WSS (standard) is on every plan including Free; LaserStream gRPC mainnet requires Business or Professional; `transactionSubscribe` (enhanced websockets) from Developer up · [Helius pricing](https://www.helius.dev/pricing.md)
- Helius blog: on 7 Apr 2026 streaming was repriced to 20 credits per 1 MB · [Helius blog](https://docs.helius.dev/blog/laserstream-websockets) (consistent with 2 credits / 0.1 MB)
- Shyft: flat, unmetered Yellowstone gRPC. Build $199/mo (10 concurrent gRPC connections, 100 RPC req/s), Grow $349, Accelerate $649; extra connections $100 per 10; dedicated gRPC nodes from $1,800/mo; slot replay backfills up to 150 slots on reconnect · [Shyft](https://shyft.to/solana-yellowstone-grpc); [rpcfast comparison](https://rpcfast.com/blog/best-solana-grpc-providers)
- QuickNode: since 1 Jun 2026 Solana gRPC is included in Scale ($499/mo, 10 streams) and Business ($999/mo, 25 streams); Build/Accelerate need a $499/mo add-on; metered at 15 credits per 0.1 MB from 1 Oct 2026 per one QuickNode doc (an older page says 10) · [QuickNode blog](https://www.quicknode.com/blog/solana-grpc-is-now-included-with-scale-and-business-plans); [QuickNode docs](https://www.quicknode.com/docs/solana/yellowstone-grpc/overview)
- Chainstack gRPC add-on: $49 for 2 streams, $149 for 7, $449 for 25, from the Growth plan · [Chainstack comparison](https://chainstack.com/learn/compare/top-6-helius-alternatives/)
- Triton One: conflicting third-party figures ($10 per 1M calls + $0.08/GB with $125 min deposit; "from $2,900/mo" for unmetered gRPC; or "$75 per TB") · [rpcfast](https://rpcfast.com/blog/helius-alternatives-solana); [triport](https://triport.io/compare/best-solana-grpc-providers). Not verified on Triton's site.

**Bitquery (pump.fun-specific GraphQL / streams)**
- Points-metered: product page lists $348/yr for 100k points/mo (about 20k calls) and $828/yr for 1M points; extra points $35 per million; another Bitquery page lists $40 per million and a $468/yr plan (conflict) · [Bitquery PumpSwap API](https://bitquery.io/products/pumpswap-api); [Bitquery Solana DEX API](https://www.bitquery.io/products/solana-dex-api)
- Free trial is real-time only; archive/combined datasets need an archive add-on; for Solana data older than ~30 days use DEXTrades / DEXTradeByTokens; product page claims 2+ years of pump.fun history and a Parquet "Data Store" with every bonding-curve trade, creation and migration · [Bitquery Pump.fun API](https://bitquery.io/products/pumpfun-api); [Bitquery docs](https://docs.bitquery.io/docs/blockchain/Solana/Pumpfun/Pump-Fun-API/)

**Volume context**
- About 37,500 pump.fun launches per day in Aug 2026 (1,027,632 between 1 and 28 Aug; peak 54,965 on 27 Aug) · [MadeOnSol](https://madeonsol.com/blog/pump-fun-deployer-stats-august-2026). Other 2026 reports range 20k to 42k/day · [Solana Compass](https://solanacompass.com/news/pumpfun-launched-42000-tokens-in-one-day-fewer-than-2-will-ever-reach-a-dex)
- 68.67% of pump.fun tokens recorded their last trade on launch day · [Solana Compass / CoinGecko study summary](https://cryptobriefing.com/pump-fun-token-survival-rate-study/)

### Inferences
- Recommended historical recipe per token on Helius: (1) `getTransactionsForAddress(bondingCurve, {transactionDetails:"full", sortOrder:"asc", limit: 100-1000, filters:{slot:{lte: createSlot+N}}})`; the first returned tx is the create tx, which gives the create slot. (2) Optionally `getBlock(createSlot … createSlot+N)` at 1 credit each to see co-located txs that did not touch the curve (e.g. funding transfers, Jito tips). Cost: about 10 to 100 credits for the curve history plus N+1 for blocks. Note `getBlock` responses for full Solana blocks are large (thousands of txs), so latency and bandwidth, not credits, are the real constraint; using `transactionDetails: "signatures"` or filtering locally helps.
- `getSignaturesForAddress` (standard RPC) returns newest first, so for an old token with heavy trading you must paginate backwards through the entire history to reach the create; `getTransactionsForAddress` with `asc` avoids that and is why it is the better tool here.
- The legacy Enhanced Transactions API (100 credits) is now 10x more expensive than raw `getTransaction` and is in maintenance mode; parsing pump.fun instructions yourself (program IDL is public) is cheaper.
- Helius webhooks on the pump.fun program would fire on every trade (1 credit each), not just creates, so they are a poor fit for "all launches"; they are a good fit for watching a short list of known deployer/funder addresses.

### Gaps
- No official Helius statement found on which plans can call `getTransactionsForAddress`, nor on its rate limit.
- Exact pump.fun daily trade count (needed to price a firehose webhook) not found.
- Triton pricing could not be verified from a primary source.
- Pump.fun program address, current bonding curve PDA derivation and any 2026 program upgrades were out of scope here (check the pump.fun IDL).

## 2. Jito: public API to know whether a transaction landed in a bundle and which other txs were in it

### Takeaway
There is no documented public Jito API that maps a transaction signature to its bundle. `getBundleStatuses` only works if you already have the bundle ID, max 5 IDs per call, and only looks back over recent history (~300 rooted slots, about 2 minutes). explorer.jito.wtf is a web UI with no documented API. For historical analysis, bundling has to be inferred from on-chain heuristics (same slot, consecutive positions in the block, shared Jito tip payment, shared funder).

### Cited Findings
- `getBundleStatuses`: up to 5 bundle IDs; uses `getSignatureStatuses` with `searchTransactionHistory=false`, so it only searches recent slots plus up to MAX_RECENT_BLOCKHASHES (300) rooted slots; returns null if not found; if found, returns the bundle's tx signatures, slot and confirmation status · [Jito docs](https://docs.jito.wtf/lowlatencytxnsend/)
- `getInflightBundleStatuses`: only bundles submitted in the last 5 minutes; returns Pending/Failed/Landed/Invalid and landed slot, no signatures · [Jito docs](https://docs.jito.wtf/lowlatencytxnsend/)
- Default rate limit 1 request per second per IP per region; higher limits via a Discord ticket · [Jito docs](https://docs.jito.wtf/lowlatencytxnsend/)
- Jito docs point to explorer.jito.wtf as a web lookup "if you have the bundleID"; no explorer API is documented · [Jito docs](https://docs.jito.wtf/lowlatencytxnsend/)
- The Block Engine `/api/v1/bundles` endpoint exposes sendBundle, getBundleStatuses, getInflightBundleStatuses and getTipAccounts only · [apis.io Jito Bundles API](https://apis.io/apis/jito/jito-bundles-api/)
- Helius and Alchemy proxy `getBundleStatuses` with the same null-if-not-found semantics; Helius caps at 5 IDs; QuickNode requires the "Lil' JIT" add-on · [Helius](https://www.helius.dev/docs/api-reference/sender/getbundlestatuses.md); [Alchemy](https://www.alchemy.com/docs/chains/solana/solana-jito-bundles-and-transactions/solana-jito-bundles-and-transactions/get-bundle-statuses); [QuickNode](https://www.quicknode.com/docs/solana/getBundleStatuses)

### Inferences
- Since bundle ID is a hash of the bundle's signatures and is only known to the submitter, a third party cannot query Jito for "which bundle contains signature X" after the fact. The publishable claim should therefore be "transactions landed in the same slot, in consecutive positions, with a tip to a Jito tip account", not "Jito confirms these were one bundle".
- `getTipAccounts` (public) gives the list of Jito tip accounts, which is useful for the heuristic: a tx in the create slot that transfers SOL to a tip account is a strong bundle signal.
- Bundles are max 5 transactions, so large "bundles" (20+ wallets) span multiple bundles or slots; heuristics should cluster across the first few slots, not only the create slot. (Max-5 rule is general Jito knowledge; not re-verified in this session.)

### Gaps
- No primary source found on explorer.jito.wtf having an undocumented JSON API, its retention, or terms for scraping it.
- No 2026 Jito announcement found of a historical bundle-lookup API.

## 3. Historical (one token) vs real-time (all launches) cost

### Takeaway
One historical case costs on the order of 1k to 15k Helius credits (well under $0.10 at $5/M), so per-case cost is negligible; RPS limits and engineering matter more. Monitoring all ~37.5k daily launches in real time means a gRPC/streaming tier (Helius Business $499/mo, or Shyft from $199/mo flat) plus a few credits per launch; a "watchlist only" mode (known deployers/funders via Helius webhooks) is far cheaper and fits a Developer plan.

### Cited Findings
- Credit prices used: `getTransactionsForAddress` 10 credits / 100 txs; `getBlock`/`getTransaction` 1 credit; Wallet API (funded-by, identity) 100 credits per request; webhooks 1 credit per event; LaserStream gRPC 2 credits / 0.1 MB; overage $5 per million credits · [Helius credits](https://www.helius.dev/docs//billing/credits); [Helius pricing](https://www.helius.dev/pricing.md)
- ~37,500 launches/day in Aug 2026 · [MadeOnSol](https://madeonsol.com/blog/pump-fun-deployer-stats-august-2026)
- Shyft gRPC flat-rate unmetered from $199/mo · [rpcfast](https://rpcfast.com/blog/best-solana-grpc-providers)

### Inferences (my arithmetic, not vendor quotes)
- **One token, historical**: curve history first 1000 txs = 100 credits; blocks createSlot..+5 = 6 credits; funding trace for 50 wallets via Helius funded-by = 50 x 100 = 5,000 credits (or 2-3 hops via raw RPC, see section 4: ~1,500-3,000 credits); identity labels for up to 100 funders = 100 credits per batch call. Total about 2k to 15k credits, i.e. $0.01 to $0.08 of overage. 1,000 cases/month fit inside the Developer plan's 10M credits.
- **All launches, real-time**: subscribing to pump.fun create instructions via gRPC and doing a ~20-credit follow-up per launch = 37.5k x 20 x 30 ≈ 22.5M credits/month (≈ $62 overage on Developer, or inside Business's 100M). Streaming bandwidth for the whole pump.fun program would also be metered on Helius LaserStream (2 credits/0.1 MB), which could dominate; Shyft's flat price avoids that metering. Running a funding trace on every launch's early buyers would be ~50 wallets x 37.5k x 30 = 56M lookups/month, which is not viable via the 100-credit Wallet API; real-time mode should only trace when a launch matches a watchlist or crosses a suspicion threshold.
- **Watchlist mode ("catch the next one")**: Helius webhook on N known deployer/funder addresses costs 100 credits to set up plus 1 credit per event; for a few hundred addresses this is negligible. Funding wallets usually move SOL to fresh wallets minutes before a launch, so watching the funder catches the setup before the create.
- BullMQ fits naturally: one queue for "new launch / watchlist hit", one for "slot window fetch", one for "funding trace" with rate-limiting set to the plan's RPS (50 on Developer, 200 on Business).

### Gaps
- No measured figure for the MB/day of pump.fun program traffic, so LaserStream credit burn for the firehose is unquantified.
- Whether Helius standard WSS `logsSubscribe` on the pump.fun program is metered per message was not confirmed.

## 4. Funding-source tracing for 10-100 fresh wallets: calls, exchange labels, costs

### Takeaway
Helius has a purpose-built `GET /v1/wallet/{wallet}/funded-by` (first incoming SOL transfer, returns funderName/funderType from its identity database) and a batch identity endpoint (100 addresses per call). Both are beta, paid plans only, 100 credits per request. For 100 wallets: ~100 funded-by calls (10k credits) plus 1-2 identity batches; multi-hop tracing multiplies that. Solscan Pro offers `account/metadata` and `funded_by` too, but not on its $49 Lite plan.

### Cited Findings
- Helius Funded-by: identifies who originally funded a wallet from its first incoming SOL transfer; `GET /v1/wallet/{wallet}/funded-by`; returns funderName and funderType from the same identity system; positioned for detecting CEX-funded wallets · [Helius docs](https://www.helius.dev/docs/wallet-api/funded-by)
- Helius Identity: labels CEXs, DeFi protocols, institutions; batch `POST /v1/wallet/batch-identity` up to 100 addresses; marketing page claims 32,500+ labels and 21.5M+ tags; both endpoints beta, return 403 on the free plan; 404 if no identity entry · [Helius Identity docs](https://www.helius.dev/docs/wallet-api/identity); [Helius Wallet API page](https://www.helius.dev/wallet-api); [Helius Wallet API overview](https://www.helius.dev/docs/wallet-api/overview.md)
- Funded-by returns 404 if the wallet never received SOL (third-party skill page) · [skills.sh helius-api](https://skills.sh/itsahedge/helius-api/helius-api)
- Wallet API / Identity cost 100 credits per request, including batch identity · [Helius credits](https://www.helius.dev/docs//billing/credits)
- Solscan Pro API: Lite $49/mo (20M CU, 1,000 req/60s) excludes Account/metadata and Account/funded_by; Level 2 $199/mo (150M CU) has full access; Account Metadata costs 100 CU per call; metadata includes label, tags, domain and funder; non-refundable · [Solscan Pro API levels](https://docs.solscan.io/api-access/solscan-pro-api-levels-and-details); [Solscan CU calculation](https://docs.solscan.io/api-access/solscan-pro-api-c.u-calculation); [Solscan Lite plan](https://docs.solscan.io/api-access/solscan-api-lite-plan); [Solscan FAQ](https://docs.solscan.io/solscan-api/solscan-pro-api-faq)
- Arkham: its Intel Exchange was built to trade information on wallet owners; it said it covers "on-chain analysis and labelling" only; it has drawn doxxing criticism and an unverified whistleblower allegation · [Decrypt](https://decrypt.co/148208/arkham-ceo-miguel-morel-dox-to-earn-twitter-spaces); [CryptoSlate](https://cryptoslate.com/whistleblower-accuses-arkham-intelligence-of-exploiting-crypto-exchange-backdoors-to-dox-users/)

### Inferences
- Call budget, 100 fresh wallets, Helius-only: 1 hop = 100 funded-by calls (10,000 credits) + 1 batch identity on the distinct funders (100 credits). If funders are themselves fresh (typical layering), repeat for 2-3 hops: ~20k-30k credits total, still < $0.20. Raw-RPC alternative per wallet per hop: `getTransactionsForAddress(asc, signatures)` 10 credits + 1-3 `getTransaction` = ~11-13 credits, ~10x cheaper than funded-by but you parse transfers yourself and still need identity labels from somewhere.
- Cache funder results in Postgres (a funder table keyed by address with label, label source, fetched_at) because the same CEX hot wallets and the same bundler funders recur across launches.
- "Funded from Binance hot wallet" is common for unrelated retail users, so a shared CEX funder is weak evidence; a shared non-CEX funder wallet funding many fresh wallets minutes before a launch is strong evidence. Labels should record source (Helius / Solscan / manual) since providers disagree.
- Arkham has an API, but no pricing was gathered in this session.

### Gaps
- Arkham API pricing and terms not researched.
- Full funded-by response schema and funderType enum not retrieved.
- Accuracy/coverage of Helius vs Solscan labels for Solana CEX wallets not benchmarked anywhere I found.

## 5. Legal and ethical framing of publishing "bundler / insider" findings

### Takeaway
Publishing on-chain facts is low risk; publishing conclusions about people ("X is a scammer", "this dev rugged") is where defamation risk lives, in every jurisdiction. Safe practice: describe observable on-chain behavior about addresses, show evidence, state confidence and alternative explanations, avoid naming natural persons unless the link is public and solid, offer a correction channel, and never phrase output as buy/sell advice. Pump.fun's own documents ban market manipulation, which lets you frame bundling as against platform rules without asserting a crime.

### Cited Findings
**Pump.fun terms**
- Pump.fun's Go.fun Terms (updated May 2026) list market manipulation, fraud, scams and hacking among prohibited uses and incorporate the general pump.fun Terms; Trading Competition Terms (Oct 2026) treat wash trades, front-running and "Artificial Activity" as disqualifying manipulative trading, determined at pump.fun's sole discretion · [pump.fun Go.fun terms](https://pump.fun/docs/go-fun-terms); [pump.fun app competition terms](https://pump.fun/docs/app-competition-terms)
- The main pump.fun Terms page returned 403 to my fetch, so I could not confirm whether it mentions bundling specifically · (fetch of https://pump.fun/docs/terms-and-conditions failed)
- Bundling is widely described as a standard, cheap launch strategy with many open-source "pump.fun bundler" tools; one analysis describes paid bundlers that bundle 24 wallets, spam comments and dump with one click · [MadeOnSol](https://madeonsol.com/blog/solana-bundling-explained); [Killy7 Substack](https://killy7.substack.com/p/serial-token-deployers-on-solana)
- Pump.fun faces lawsuits alleging it enables pump-and-dump ("rigged casino") activity; these are allegations · [KuCoin news](https://www.kucoin.com/news/flash/pump-fun-lawsuit-alleges-rigged-casino-scheme-co-founder-acknowledges-most-users-lose); [Cointelegraph](https://cointelegraph.com/news/pump-fun-sued-claims-all-memecoins-securities)

**US**
- SEC Corp Fin staff statement (27 Feb 2025): typical meme coins are not securities, so federal securities-law fraud/manipulation remedies and private claims are generally unavailable; fraud may still be pursued by other federal or state authorities; staff view, not binding; Commissioner Crenshaw dissented · [Harvard Law corpgov](https://corpgov.law.harvard.edu/2025/03/19/implications-of-the-secs-stance-that-meme-coins-are-not-securities/); [Cointelegraph](https://cointelegraph.com/news/sec-memecoins-arent-securities-fraud-still-policed?rand=6792)
- Commentators say the CFTC could use its anti-fraud and anti-manipulation authority over spot commodities if meme coins are commodities; not formally declared as of those sources · [Mondaq / A&O Shearman](https://www.mondaq.com/unitedstates/securities/1594188/implications-of-the-secs-stance-that-meme-coins-are-not-securities)
- Defamation precedent: Jeffrey Huang ("Machi Big Brother") sued ZachXBT in W.D. Texas over embezzlement accusations; withdrawn Aug 2023 after ZachXBT made "important amendments" to his article; ZachXBT raised >$1M for defense · [Blockworks](https://blockworks.co/news/jeffrey-huang-zachxbt-defamation); [Decrypt](https://decrypt.co/152463/crypto-sleuth-zachxbt-avoids-lawsuit-after-backing-off-claims-against-nft-trader)
- YieldNodes sued Chainalysis (reported as a $650M defamation suit) over an "investment scam" label from Reactor; Chainalysis argued SLAPP, First Amendment, and New York's anti-SLAPP "substantial basis" standard · [Blockhead](https://www.blockhead.co/2024/10/17/chainalysis-in-court-for-650-million-defamation-suit-over-investment-scam-label); [The Rage](https://www.therage.co/chainalysis-defamation-lawsuit-yieldnodes/). Outcome not found.
- Vendor analysis: wallet labels that are wrong, overly broad, or lack qualifiers and sourcing create defamation-style risk · [Elliptic](https://www.elliptic.co/corpus/gen-3814/software-industry/governance-and-legal-risk-in-blockchain-analytics-data-licensing-and-wallet-label-attribution.html)

**EU**
- MiCA Art. 91 prohibits market manipulation including disseminating false or misleading information through any medium where the person knew or ought to have known it was false; mirrors MAR Art. 12; includes the example of voicing opinions on a crypto-asset while holding an undisclosed position · [ESMA single rulebook](https://www.esma.europa.eu/publications-and-data/interactive-single-rulebook/mica/article-91-prohibition-market-manipulation); [Forvis Mazars](https://www.forvismazars.com/lu/en/insights/newsletters/governance-risk-and-internal-control-insights/navigating-the-future-of-crypto-assets/7-market-abuse-involving-crypto-assets)
- MiCA Title VI applies to crypto-assets admitted (or requested) to trading on a trading platform; conduct is caught wherever it occurs · [Forvis Mazars](https://www.forvismazars.com/lu/en/insights/newsletters/governance-risk-and-internal-control-insights/navigating-the-future-of-crypto-assets/7-market-abuse-involving-crypto-assets)

**Argentina**
- Campillay doctrine (CSJN, 15 May 1986): reproducing potentially harmful news is exempt from liability if the source is attributed, the verb is conditional (potencial), or the person is not identified · [Palabras del Derecho](https://www.palabrasdelderecho.com.ar/articulo/6757/Aniversario-del-fallo-Campillay-los-requisitos-para-reproducir-una-noticia-y-eximirse-de-responsabilidad); [Pensamiento Penal](https://pensamientopenal.com.ar/doctrina/91271-csjn-notas-jurisprudencia-libertad-expresion-ii-doctrina-campillay)
- Real malicia: for public figures/officials on public-interest matters, the plaintiff must show the speaker knew the information was false or acted with reckless disregard; reported as not applying to ordinary private citizens on non-public matters · [Palabras del Derecho](https://www.palabrasdelderecho.com.ar/articulo/6030/La-justicia-ratifico-la-doctrina-de-la-real-malicia-y-privilegio-la-informacion-por-sobre-la-honra); [Diario Judicial](https://www.diariojudicial.com/news-67816-campillay-no-va-con-tipos-comunes)

### Inferences
- Wording that keeps claims factual and verifiable: "12 wallets bought in the create slot, 9 of them funded by the same address within 10 minutes before launch" (fact) instead of "the dev bundled and rugged" (conclusion about intent). Use "consistent with coordinated buying", "likely linked", confidence levels, and list innocent explanations (e.g. a single user legitimately running multiple wallets, a launchpad tool's default behavior).
- Talk about addresses, not people. Linking an address to a named person (handle, real name) is the step that turns analytics into a statement about an individual; it needs separate, strong evidence, and for private individuals the Argentine real-malicia shield likely does not apply. Campillay suggests attribution and conditional phrasing ("según datos on-chain, estas wallets estarían vinculadas") reduce exposure in Argentina.
- Avoid "buy/sell/avoid this token" calls and holding undisclosed positions in tokens you flag: under MiCA Art. 91 logic, publishing negative claims while short or holding a competing position could itself look like manipulation; and personalized trade recommendations edge toward financial advice regimes. A visible "not financial advice, informational on-chain analysis" disclaimer helps but does not cure false statements.
- Operational safeguards: store evidence (tx signatures, slots, funder graph) behind every published label; version labels; provide a dispute/correction form and act on it quickly (the ZachXBT case ended with amendments); keep an internal false-positive review before anything is published about a named project or person.
- Pump.fun's own ban on market manipulation supports framing like "patterns that pump.fun's terms prohibit" rather than "illegal".

### Gaps
- Did not find the full current pump.fun main Terms of Use text (403), nor any explicit pump.fun clause on "bundling".
- No Argentine CNV pronouncement on memecoin manipulation found; whether Ley 26.831 market-manipulation provisions reach unregistered memecoins on a DEX is unclear.
- Outcome of YieldNodes v. Chainalysis not found.
- No CFTC enforcement specifically on pump.fun bundling found in this session.
- This is not legal advice; jurisdiction-specific counsel should review the publication policy before launch.
