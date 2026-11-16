# Proxima (proxima.tools) and comparable pump.fun bundlers

Research date: 16 Nov 2026. Labels used: **[VERIFIED-SITE]** = read on proxima.tools or docs.proxima.tools during this session; **[THIRD-PARTY]** = claim from press, X or vendor blogs, not checked onchain; **[INFERENCE]** = my reasoning, not sourced. No onchain lookups (Solscan, RPC) were done in this session, so nothing below is verified onchain.

## 1. What Proxima offers and how it works

### Takeaway
Proxima calls itself a multi-chain "token operations" platform. Its core is a launch-plus-coordinated-buy engine ("Block-0") with layered MEV/holder wallets. Around that sit CEX-routed wallet funding (through a privacy swap provider, Husher), a marketplace of pre-funded/aged wallets, volume and wash-style "activity" bots, a "Cleanup" that moves positions between wallets via market rounds, auto buy/sell, and a "Nuke" (sell-all) response tied to a sniper guard. Its docs never use the word "Jito". They say "bundle", "MEV wallets" and "bundle relay".

### Cited Findings
- [VERIFIED-SITE] Hero copy: "One platform. Every token operation." and "Launch across 51 launchpads". Self-reported stats: "18 months" live, "4,500+" users, "$240M+" tracked user PnL, "90,000+" token launches. Tagline: "You don't need a market maker to make your market." · [proxima.tools](https://proxima.tools/)
- [VERIFIED-SITE] Named launchpads include Pump.fun, Bonk.fun, Bags, Meteora DBC/DLMM, Four.meme, Clanker, Bankr, Uniswap V2/V3/V4, flap.sh, pons.family and others. Chains: Solana, Base, BSC, Ethereum, "Robinhood", Arc. The homepage names only ~29 launchpads despite the "51" claim. · [proxima.tools](https://proxima.tools/)
- [VERIFIED-SITE] Homepage feature blocks: Wallet Preparation (CEX Funding with Binance, KuCoin, MEXC, Gate, Bybit and HTX icons plus a "Husher" icon; Wallet Marketplace; Bulk Funding), Launch Setup (Sniper Guard, Block 0, Supply Acquisition; an example shows "30% of supply acquired across 55 wallets"), Post-Launch (Buy & Sell, Supply Control, Claim Rewards, AutoSell, AutoBuy, Volume Bot, KOL Tracker), and an activity log with the actions AutoSell, Volume ("Organic"), Withdraw, Collect Fees, Nuke, Sniper Guard, Buy, Launch and Distribute. Signing uses Turnkey with 2FA. · [proxima.tools](https://proxima.tools/)
- [VERIFIED-SITE] Launch modes. **Block-0**: "Coordinate the launch with the supported MEV wallet layers". Its layers are **Front MEV** ("Initial bundle targeting the deployment block"), **Back MEV** (optional buybacks after a delay), **Temp Holder** (optional token transfers after the MEV layers) and **Holders** (the final allocation, with delays). **Quick**: holder buys right after deploy with Buy Delay = 0. **Organic**: sequential holder buys spaced by Buy Delay. **Manual**: no automatic holder buys. · [Launch Modes](https://docs.proxima.tools/create-launch/launch-settings/launch-modes/)
- [VERIFIED-SITE] Block-0 presets. On Solana, "Quick" and "Clean Build" use Front + Back layers, and "Full Build" adds temporary holders and "more funded wallets". Custom mode sets the counts of Front MEV, Back MEV, Temp Holder and Holders, plus a Front→Back delay, a Back→Temp delay and a Buy Delay. StonkFun allows "up to 12 Front MEV wallets". · [Block-0 Settings](https://docs.proxima.tools/create-launch/launch-settings/block-0-configuration/)
- [VERIFIED-SITE] v0.9.5 (30 Jul 2026) introduced "Multi-Deploy Block-0" and "Marketplace V2". v0.9.3 (7 Jun 2026) added the Wallet Marketplace and 2FA. v0.9.7 (1 Nov 2026) added "New fees, cashback and referral rewards ... per-wallet routing". · [Changelog](https://proxima.tools/changelog)
- [VERIFIED-SITE] Funding. "Classic Funding" is "Cheaper", "Via multiple proxy wallets". "CEX Funding" is routed through Husher: "CEX Funding uses Husher as the fixed provider, with no provider selector". It carries a 0.25%–0.5% service fee and cannot be interrupted once started. Amounts per wallet are Fixed or Range. · [Fund Wallets](https://docs.proxima.tools/wallets/fund-wallets/)
- [VERIFIED-SITE] Wallet Marketplace: "Browse existing wallets" (SVM/EVM). Filters cover funding age, tx count, funding source (Binance, Bitget, Bybit, Gate, Kucoin), quality Tier 0–2 (funding-only vs. wallets with onchain activity and token holdings), "Activity timezone" (US East/West, Europe, Asia), "Funding gap" (incl. "Minimum 1 Day Old") and "Spaced against folders". Payment comes from a Funder wallet. · [Marketplace](https://docs.proxima.tools/wallets/marketplace/)
- [VERIFIED-SITE] Generate Activity (Solana only) runs buy/sell loops per wallet with fixed or ranged amounts, a loop count and a delay. It offers optional "Alternative Routing through Axiom" at extra cost per loop. · [Generate Activity](https://docs.proxima.tools/wallets/generate-activity/)
- [VERIFIED-SITE] Cleanup: "Move a token position from seller wallets to buyer wallets through controlled market rounds". Input wallets sell and output wallets buy ("not a one-to-one wallet transfer"). Delays run 0.5–300 s, fixed or randomized. "Double Buy %" sets the chance that a round uses two buyers. "Alternative Routing": a share of wallets that "simulate tipping activity" at 0.001 SOL each. There is also a Streamflow Airdrop alternative. · [Cleanup](https://docs.proxima.tools/live-settings/cleanup/)
- [VERIFIED-SITE] Volume Bot runs in Duration or Delay mode with fixed or random trade amounts. "Organic" spreads trades across the session, with a "Wave Intensity" setting. "Bundle (Organic)" means the same wallet buys and sells in the same block via a "configured bundle relay"; the docs warn this "can look less organic". It has an optional "Fee Target" tip budget. · [Volume Bot](https://docs.proxima.tools/live-settings/volume-bot/)
- [VERIFIED-SITE] Sniper Guard watches external buys. Above a threshold it either "Nuke[s]" (sells from All / Holders Only / Dev Only wallets) or uses "Complete Early". Whitelisted addresses are ignored. · [Sniper Guard](https://docs.proxima.tools/create-launch/funding/sniper-guard/)
- [VERIFIED-SITE] Other docs sections: Clone a Token, Import a Token, Burn/Lock Supply (Streamflow), Liquidity, Creator Rewards claim, Swap Quote Assets, Collaborate, P&L Cards, Recover Funds. Docs navigation at [docs.proxima.tools](https://docs.proxima.tools/)
- [THIRD-PARTY] A YouTube tutorial titled "How To Launch Memecoins With Proxima 2026 (Full Beginners Guide)" calls it bundling software. An automated review site says it covers "deploying, bundling, and selling" and was in invite/request-only beta. · [YouTube](https://www.youtube.com/watch?v=DQNFeiPzCLc); [scam-detector](https://www.scam-detector.com/validator/proxima-tools-review/)

### Inferences
- [INFERENCE] "Front MEV targeting the deployment block" is the classic same-block bundle (create + buys). On Solana that almost certainly goes through Jito or a similar block-engine relay, even though the docs never name it. The Volume Bot's "bundle relay" wording supports this.
- [INFERENCE] The layered design (Front MEV → Back MEV → Temp Holder → Holders) means the block-0 buyers are not meant to be the final holders. Supply is rotated into other wallets later, via transfers (Temp Holder), market rounds (Cleanup) or Streamflow airdrops. A detector that only looks at block-0 buyers will miss where the supply ends up.
- [INFERENCE] There is no vanity CA feature in the docs I read. Pump.fun mints already end in "pump", so that suffix is not a Proxima signal.

### Gaps
- I could not confirm the exact maximum wallet count for pump.fun Block-0 (the docs give only presets and one 12-wallet cap for StonkFun). The homepage's "55 wallets" is an example.
- The docs pages for Create Wallets, Launch Settings, Buy & Sell (Stagger vs Parallel) and Best Practices were not read.

## 2. Anti-detection / "bubblemap evasion" marketing

### Takeaway
Proxima does not use the "undetectable" style of marketing that open-source bundlers use. Its docs hedge explicitly. The product still exposes several settings framed around analytics tools: Bubble Maps time-clustering estimates, a 30-minute funding gap to avoid a terminal "time-linked icon", CEX-sourced and aged marketplace wallets, ranged amounts and randomized delays.

### Cited Findings
- [VERIFIED-SITE] Block-0 docs, verbatim: "A preset does not guarantee elapsed time, transaction inclusion, or that wallet links remain undetected." The UI's Bubble Maps indicator is "A configuration-based estimate using Buy Delay, not a scan of actual wallet links." A slider is labelled "Fewer sniper-sell markers ↔ less top-trader visibility. Illustration, not a guarantee." And: "these indicators help compare configurations; they do not guarantee detection avoidance". · [Block-0 Settings](https://docs.proxima.tools/create-launch/launch-settings/block-0-configuration/)
- [VERIFIED-SITE] Funding docs advise keeping "at least 30 minutes between wallet fundings" to avoid a time-linked icon on some trading terminals (example: 50 wallets ≈ 25 h). · [Fund Wallets](https://docs.proxima.tools/wallets/fund-wallets/)
- [VERIFIED-SITE] Marketplace docs recommend a funding gap over 30 minutes to reduce "time-node clustering on Bubble Maps" and a one-day minimum age to avoid freshly funded wallets. · [Marketplace](https://docs.proxima.tools/wallets/marketplace/)
- [VERIFIED-SITE] Cleanup supports randomized delays and a wallet share that "simulate[s] tipping activity". Generate Activity can route via Axiom. · [Cleanup](https://docs.proxima.tools/live-settings/cleanup/); [Generate Activity](https://docs.proxima.tools/wallets/generate-activity/)
- [THIRD-PARTY] Husher is described by Sumo's docs as a privacy provider used for "Privacy Swap, Wallet Farm Privacy Funding, and Pump.fun launch wallet funding when CEX funding is enabled", with time-staggered delivery and configurable payout delays. A Cointelegraph press release describes Husher as a no-KYC instant swap with Bybit/KuCoin integrations. · [Sumo docs](https://sumo-docs.pages.dev/integrations/other-integrations); [Cointelegraph PR](https://cointelegraph.com/press-releases/husher-launches-instant-crypto-swap-platform-with-2-second-settlement-and-no-kyc-access)
- [THIRD-PARTY] An X post amplified by @inversebrah alleges that @JoinProxima builds tools to help bundlers stay undetected by Bubblemaps. X attached a Community Note saying the related document is forged (see section 4). · [X post](https://x.com/inversebrah/status/2117742279364686294)

### Inferences
- [INFERENCE] The CEX Funding feature is what matters most for detection. Wallets funded by CEX hot-wallet withdrawals (via Husher) share no direct funder with the deployer. That defeats the one-hop "common funder" heuristic. Timing correlation (withdrawals clustered in time, amounts in a configured range) is likely the residual signal, and that is exactly what the 30-minute-gap advice targets.

### Gaps
- I found no first-party claim of "undetectable by GMGN/Bubblemaps/Trench". I did not read Proxima's X account or Telegram (not fetchable here).

## 3. Technical traces / fingerprints

### Takeaway
I found no published Proxima fee wallet, program ID, memo or Dune dashboard. The only public fingerprint claim is that Proxima collects SOL fees through throwaway stake accounts instead of plain transfers. One analyst made that claim on X (@TheCryptoDog, 27 Oct 2026) and Phemex repeated it, with no addresses given.

### Cited Findings
- [VERIFIED-SITE] Fees: 2.5% on buys (on the amount spent) and sells (on the proceeds); 2.5% on claims (e.g. pump.fun creator rewards); 0.5% on Streamflow locks; 0.25% on Volume Bot activity; no fee on funding or buybacks. "Proxima has no subscriptions, paywalls, upfront payments or hidden plans." The docs do not say how or where fees are collected. · [Platform Fees](https://docs.proxima.tools/other/platform-fees/)
- [THIRD-PARTY] "Proxima is using throwaway stake accounts on Solana to obfuscate fee collection, according to blockchain analysis". The method moves SOL through stake withdrawals because "stake account activity does not register as conventional wallet-to-wallet transactions". No addresses, amounts or launch counts are given. Published 27 Oct 2026; source link points to @TheCryptoDog. · [Phemex](https://phemex.com/news/article/proxima-uses-throwaway-stake-accounts-to-hide-sol-fee-collection-from-analytics-tools-101261); [@TheCryptoDog](https://x.com/TheCryptoDog)
- [VERIFIED-SITE] Docs mention a "Fee Target" (tip budget) on the Volume Bot and "Alternative Routing" that simulates tipping activity at 0.001 SOL per wallet in Cleanup. · [Volume Bot](https://docs.proxima.tools/live-settings/volume-bot/); [Cleanup](https://docs.proxima.tools/live-settings/cleanup/)
- [VERIFIED-SITE] Signing is done through Turnkey (custodial-style key management, where wallets are created and held in the platform). · [proxima.tools](https://proxima.tools/)

### Inferences (candidate heuristics, untested)
- [INFERENCE] If the stake-account claim holds, a fee leg would look like this: a trade tx (or an adjacent tx) creates a new stake account (Stake program `Stake11111111111111111111111111111111111111` CreateAccount/Initialize), funds it with ~2.5% of the trade size, and later withdraws it (`Withdraw`) to a collector. A useful test: "stake account created and withdrawn without ever delegating, value ≈ 2.5% of an adjacent pump.fun buy/sell". Normal users almost never create undelegated, short-lived stake accounts.
- [INFERENCE] Block-0 structure to look for: a pump.fun `create` tx followed in the same slot by N buys from distinct signers (Front MEV), then a second wave after a fixed delay (Back MEV), then SPL token transfers to new wallets (Temp Holder) or Cleanup's sell-then-buy rounds with 0.5–300 s spacing, and finally Holder buys.
- [INFERENCE] Funding pattern: holder wallets whose first inbound SOL comes from CEX hot wallets (Binance, KuCoin, Bybit, Gate, Bitget, MEXC, HTX) or from Husher payout addresses, spaced ≥30 min apart and with amounts in a narrow range. Marketplace wallets have pre-history (Tier 1–2), so "fresh wallet" flags will be weaker.
- [INFERENCE] Turnkey-managed wallets may share tx construction traits (compute unit limit/price values, instruction ordering, tip account choice). This would need sampling of known Proxima launches to confirm.

### Gaps
- No public Proxima fee wallet, collector address, Jito tip pattern, ALT usage, memo or compute-budget fingerprint was found. No Dune dashboard or GitHub analysis was found. The original @TheCryptoDog post content could not be read.
- Husher's Solana payout addresses were not identified.

## 4. Pricing, users, popularity, controversies

### Takeaway
Proxima runs on per-action fees (2.5% on trades), with no subscription since the 1 Nov 2026 business-model change. It claims 4,500+ users and 90,000+ launches (unverified). In early November 2026 it was at the center of an alleged secret Bubblemaps consulting deal, which Bubblemaps called a forgery.

### Cited Findings
- [VERIFIED-SITE] Pricing as in section 3. v0.9.7 (1 Nov 2026) introduced "New fees, cashback and referral rewards". · [Platform Fees](https://docs.proxima.tools/other/platform-fees/); [Changelog](https://proxima.tools/changelog)
- [VERIFIED-SITE] Self-reported scale: 4,500+ users, 90,000+ launches, $240M+ tracked PnL, 18 months live. · [proxima.tools](https://proxima.tools/)
- [THIRD-PARTY] On 2 Nov 2026, X account @jujudog69 ("I used to work at @bubblemaps") posted an alleged 11 Apr 2025 contract: Proxima pays Bubblemaps $45,000/month plus $1,800/hour for private evaluations of clustering parameters and "block-level bundle processing". Rival Trapmap/Trap Map sent a pre-suit notice to Bubblemaps and CEO Nicolas Vaiman with a 16 Nov 2026 deadline, alleging Proxima's tools are designed to avoid Bubblemaps detection. · [cryptonews.net / Coinedition, 4 Nov 2026](https://cryptonews.net/news/analytics/33699783/)
- [THIRD-PARTY] Bubblemaps (3 Nov 2026) called it "a pitiful attempt at forgery". It said the CEO email was not his, that the HQ address on the contract was only adopted on 20 Jun 2025 (supported by French registry records), and that the accuser never worked there. No Proxima response was reported. · [crypto.news, 4 Nov 2026](https://crypto.news/bubblemaps-denies-proxima-contract-lawsuit-threat/); [KuCoin flash](https://www.kucoin.com/news/flash/bubblemaps-denies-45k-month-proxima-deal-as-forgery-rival-issues-pre-suit-notice)
- [THIRD-PARTY] A KuCoin community post asks @JoinProxima to add functions for trading across bundle wallets, which indicates its user base uses it for bundles. · [KuCoin community](https://www.kucoin.com/news/community/SOL/6ae0c6c1bbcb52000744c157)

### Inferences
- [INFERENCE] The forgery dispute is unresolved as of 16 Nov 2026 (the deadline day). Treat the "Proxima pays Bubblemaps" claim as unverified and disputed. Independently of it, Proxima's own docs show it designs settings against Bubble Maps time clustering.

### Gaps
- I found no specific rug-pull investigation naming Proxima as the launch tool, and no independent usage figures (e.g. a Dune count of Proxima launches).

## 5. Comparable pump.fun bundlers and shared techniques

### Takeaway
The common core across bundlers is: generate N wallets, distribute SOL, send create + buys as one Jito bundle in the same block, then provide sell tooling (dump all, delayed or staggered sell, auto-sell at a market-cap target). Wallet caps run ~15–25 per Jito bundle (Jito bundles hold max 5 txs, so tools pack several buys per tx with ALTs). Open-source repos often advertise "anti-bubblemap". Commercial web tools (Smithii) are more candid that bundles stay visible. Proxima differs by offering CEX/privacy-routed funding, a wallet marketplace, layered supply rotation, multi-chain support and a platform fee on every trade.

### Cited Findings
- [THIRD-PARTY] Smithii Solana Bundler: up to 16 buyer wallets on pump.fun. Create + first buys go in one Jito bundle: "either every transaction in it lands in the same block or none of them do". Optional pre-generated (vanity-preview) mint +0.1 SOL. 0.3 SOL fee per launch. It states the bundle "is not invisible, since the wallets were funded from somewhere and the bundle is on-chain." · [Smithii](https://tools.smithii.io/solana-bundler)
- [THIRD-PARTY] cicere/pumpfun-bundler (GitHub): up to 20 keypairs, Jito block engine with `JITO_TIP`/`SELL_TIP`, creates an Address Lookup Table, WALLET GEN / FUND / REFUND, "WALLET WARMUP" (trading history), "anti-bubble map features", and sell modes (DUMP ALL, DELAY SELL, AUTO SELL by market cap, SMART SELL, TRANSFER SELL). Needs a license key from solana-scripts.com. · [GitHub](https://github.com/cicere/pumpfun-bundler)
- [THIRD-PARTY] Many forks on GitHub (enlomy, keidev-sol, rixlor, m8s-lab, etc.) exist. One is literally named "Pumpfun-Bubblemap-Bypass-Bundler", and others claim to be shielded from Bubblemaps and Photon bundle marks. · [ecosyste.ms list](https://awesome.ecosyste.ms/projects/github.com%2Fcicere%2Fpumpfun-bundler); [keidev-sol mirror](https://github-users.yhajoa.workers.dev/keidev-sol/Pumpfun-Bubblemap-Bypass-Bundler); [bubblemapx-bypass-tool-rust](https://github.com/solzarr/bubblemapx-bypass-tool-rust)
- [THIRD-PARTY, vendor blog, 28 Apr 2026] OpenLiquid: up to 25 wallets per Jito bundle, 1% of volume. An unnamed sniping bundler: up to 20 wallets, 0.5–1.5% fee. An unnamed web bundler: up to 15 wallets, $99/month + 0.5%. DIY scripts are limited by Jito's 5-tx bundle size. · [OpenLiquid](https://openliquid.io/blog/best-pump-fun-bundler-bot/)
- [THIRD-PARTY, vendor claims] SolBundler: up to 20 wallets, 1% of the bundle buy amount. Boost Legends (Telegram): 50+ wallets. DevBundler: up to 10 extra wallets in the same Jito bundle as the create. Dexlift: Smart Sell at 0.005 SOL per triggered sale. · [The Coin Republic, 25 Sep 2026](https://www.thecoinrepublic.com/2026/09/25/best-solana-bundler-in-2026-4-pump-fun-and-raydium-bundlers-compared/); [solbundler.app](https://solbundler.app/best-solana-bundlers-2026); [DevBundler](https://devbundler.com/blog/devbundler-vs-launching-on-pump-fun-directly)
- [THIRD-PARTY, research] Pine Analytics (21 Apr 2025): over 50% of pump.fun tokens are sniped in their creation block. A one-hop deployer↔sniper funding filter found 15,000+ tokens in a month (4,600+ sniper wallets, 10,400+ deployers, about 1.75% of launches, 15,000+ SOL profit). Over 55% of positions exit within 1 minute. Multi-hop funding through 5–7 single-use wallets evaded their filter. Some deployers used multi-signer txs (several wallets signing one same-block buy). · [Pine Analytics](https://pineanalytics.substack.com/p/exit-liquidity-machines)

### Inferences
- [INFERENCE] Separating Proxima from generic bundlers onchain probably depends on the combination of: (a) CEX/Husher-funded holder wallets instead of a single funder hub; (b) a multi-wave Block-0 structure with Back MEV buybacks and later supply rotation (transfers, Cleanup rounds, Streamflow airdrops); (c) the alleged stake-account fee leg (~2.5% of trade size); (d) Volume Bot same-wallet buy+sell in one bundle. Classic open-source bundlers instead show a single funder fanning out to ~16–25 wallets, one ALT, and one Jito bundle, followed by a coordinated "dump all".

### Gaps
- No public, reproducible fingerprint (fee wallet, program, memo) was found for any commercial bundler, Proxima included. Telegram bundler bots were not profiled in depth.
