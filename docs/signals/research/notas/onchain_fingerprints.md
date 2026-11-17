# Onchain fingerprints of bundled pump.fun launches and how to detect them

Research date: 2026-11-16. Notation: "PROVABLE" = readable directly from ledger data; "INFERENCE" = probabilistic, needs heuristics. Sources are a mix of primary docs (Jito, pump.fun IDL mirrors), academic preprints, one data-vendor investigation (Bitquery) and vendor blogs (marked as such).

## 1. What a bundled pump.fun launch looks like onchain

### Takeaway
A bundled launch is a `create`/`create_v2` transaction (usually with the dev buy inside it) followed, in the same slot and in the next consecutive block positions, by up to 4 more buy transactions from other wallets that the dev controls; a Jito bundle holds at most 5 txs, so bigger operations chain several bundles in the same slot. The single strongest, validated positional rule is "buys in the 4 positions right after the create tx".

### Cited Findings
- Jito bundle semantics: max 5 transactions; "Transactions in a bundle are guaranteed to execute in the order they are listed"; "Bundles execute within the same slot (e.g. a bundle cannot cross slot boundaries)"; all-or-nothing (only successful txs are committed); minimum tip 1000 lamports · [Jito docs, Low Latency Txn Send](https://docs.jito.wtf/lowlatencytxnsend/)
- Bitquery's working definition: a bundle is "a set of purchases a coin's dev makes from several wallets at the moment of launch". A block-0 buyer is linked to the dev if (a) it bought inside the dev's launch transaction, (b) the dev paid its fee, or (c) "its purchase came in the four transactions straight after the launch". The four-position test does most of the work because a Jito bundle holds at most five txs · [Bitquery investigation](https://bitquery.io/investigations/pump-fun-snipers-bundles)
- Validation of the positional rule: Bitquery checked 325 random early purchases against the public Jito record; 185 of the 186 in the four positions after the create were in the launch's bundle, and none of the 139 further down were · [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)
- Prevalence (30 Oct 2025 to 7 Oct 2026, 8.2M coins): someone other than the dev bought in block 0 on 38% of coins, within the first 3 blocks on 50%. Dev's wallets in block 0 on 21% of coins, sniper bots on 28%, both on 12%, unlinked early buyers on 2%. In bundled launches the dev's wallets took a median 10% of supply; dev's first sale came within one minute of launch on 65% of coins · [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)
- Economics: devs + bundled wallets made at least $579M after fees (launches to end of June 2026), versus $31.5M for 25,882 sniper wallets that spent $440M · [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)
- Practitioner detectors group first swaps by slot and adjacent block index (consecutive positions from different wallets in the creation block = one bundle); larger operations chain multiple bundles in the same slot, so a fixed count of 5 undercounts · [vendor blog, terminal.raiden.wtf](https://terminal.raiden.wtf/blog/pump-fun-bundle-checker); [vendor blog, Scorp Labs](https://trader.scorplabs.online/blog/pump-fun-bundle-detection)
- "Meme Coin Factories" (15.2M coins, Jan 2024 to Jan 2026) found manipulators also run custom Solana programs that bundle many trades within a single transaction, which the web UI cannot do · [arXiv 2609.10246](https://arxiv.org/html/2609.10246)
- Bundler services openly sell "create + bundle buy" (create tx + multi-wallet buys in one Jito bundle) · [j.tools](https://j.tools/en/tools/pumpfun-create-and-bundle-buy); [pumpdev on Medium](https://medium.com/@pumpdevio/pump-fun-api-atomic-token-launches-with-jito-bundles-f60c2fc6be3e)

### Inferences
- Canonical shape to detect: slot S, tx at index i = create(+dev buy, often a `buy`/`buy_exact_sol_in` instruction in the same tx); txs i+1..i+4 = buys from distinct signers on the same mint, all successful; one of the txs (often the last) includes a SOL transfer to one of the 8 Jito tip accounts. Multi-bundle variants repeat the pattern later in slot S.
- Multi-buyer single tx (several signers or one program moving SOL for N wallets) is stronger than multi-tx, because co-signing is a hard ownership link (PROVABLE: all signers authorized the same tx).

### Gaps
- Bitquery does not publish its query text; the 185/186 validation is from their article, not independently reproduced.
- No source quantified how often bundled launches spill into slot S+1..S+3 (it cannot be one Jito bundle by definition, but can be a second bundle or plain txs).

## 2. Jito bundles: what can be proven from chain data

### Takeaway
Bundle membership is NOT recorded on the Solana ledger. From chain data you can prove only: same slot, block order (tx index), and SOL transfers to Jito tip accounts. Membership must be confirmed via Jito's explorer data (undocumented API) or inferred from position + tip. The 8 tip accounts are public and documented.

### Cited Findings
- The 8 Jito tip accounts (public, from `getTipAccounts` example): `96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5`, `HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe`, `Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY`, `ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49`, `DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh`, `ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt`, `DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL`, `3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT` · [Jito docs](https://docs.jito.wtf/lowlatencytxnsend/). Live list: `getTipAccounts` on the block engine; it is advised to query rather than hardcode · [Alchemy docs](https://www.alchemy.com/docs/chains/solana/solana-jito-bundles-and-transactions/solana-jito-bundles-and-transactions/get-tip-accounts); [QuickNode](https://www.quicknode.com/docs/solana/getTipAccounts)
- Jito warns not to put tip accounts in Address Lookup Tables, and recommends the tip be in the same tx as the main logic (standalone tip txs are exposed to "uncle bandit"); txs from uncled blocks can be rebroadcast and "will hit the normal banking stage which does not respect the bundle atomicity" · [Jito docs](https://docs.jito.wtf/lowlatencytxnsend/)
- `getBundleStatuses` takes bundle IDs (not tx signatures) and returns `bundle_id`, `transactions`, `slot`, `confirmationStatus`, `err`; `getInflightBundleStatuses` only covers the last 5 minutes, max 5 IDs per request. No documented lookup by signature · [Jito docs](https://docs.jito.wtf/lowlatencytxnsend/)
- Bundle ID = SHA-256 of the bundle's transaction signatures (so a candidate grouping can be checked if you guess the exact ordered set) · [Alchemy docs](https://www.alchemy.com/docs/chains/solana/solana-jito-bundles-and-transactions.md)
- IMC '26 measurement paper: "information on which transactions were initially bundled and submitted through Jito is not available on the final Solana ledger. Jito does not provide a publicly documented API to pull any historical data." They reverse-engineered the undocumented API behind explorer.jito.wtf (endpoint returning the most recent 200 bundles, modified to 50,000), polled every ~2 min, Feb 9 to Jun 9 2025; ~95% of successive pulls overlapped (coverage check). The endpoint returns bundleIds, the tx IDs in each bundle and the tip, not tx content. Average 14.8M bundles and 26M txs per day · [IMC '26 paper (PDF)](https://cnitarot.github.io/papers/imc26_solana.pdf)
- Same paper: over 86% of single-tx Jito bundles have tips too low for priority placement · [IMC '26](https://cnitarot.github.io/papers/imc26_solana.pdf)
- Bitquery identifies Jito activity via transfers whose receiver is a tip account (Solana.Transfers filter) and offers a Jito-bundle trades cube for ~last 30 days · [Bitquery Jito docs](https://docs.bitquery.io/docs/blockchain/Solana/Solana-Jito-Bundle-api/)
- Open-source checker opsec-bot/pump-bundle-check has a "Same Jito bundle as the creation" signal (weight 0.8), toggleable with `--no-jito`; the README does not describe how membership is determined (defers to docs/SPEC.md) · [GitHub](https://github.com/opsec-bot/pump-bundle-check)
- Bitquery used "the public Jito bundle explorer" as ground truth for validation · [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)

### Inferences
- PROVABLE from ledger: slot, intra-block tx index (from `getBlock` ordering), signers, fee payer, tip transfers, success/failure. NOT provable from ledger alone: that txs were submitted as one bundle (a block leader running Jito could also place consecutive txs independently; and a tip only proves the tx went through Jito, not with whom).
- Practical proof path: (1) find candidates by position + tip; (2) confirm against the Jito explorer's data (undocumented, may change, rate-limit politely) or an indexer that stores it; (3) if not available, report "consecutive + tipped" as strong inference, not proof.
- A tx tipping Jito but not adjacent to the create is weak evidence; adjacency (positions i+1..i+4) plus one tip in the group is strong.
- Non-Jito leaders: on slots led by non-Jito validators, bundles do not exist; consecutive placement there must be explained otherwise.

### Gaps
- The exact URL/shape of the Jito explorer's undocumented API (including any by-signature lookup) was not found in documentation; the `bundles.jito.wtf` host documents only tip-floor style endpoints in what was found.
- Share of slots led by Jito-client validators as of Nov 2026 not verified here.

## 3. Other fingerprints (funding, amounts, tx metadata, exits)

### Takeaway
After position, the strongest links are ownership links: co-signed txs, dev paying another buyer's fee, and common funding (first SOL from the creator or from the same address shortly before launch). Identical amounts, fresh wallets and identical tx metadata are supporting signals only. Coordinated exits (many wallets sending tokens to one dumper, or selling in the same tx) are a strong after-the-fact confirmation.

### Cited Findings
- opsec-bot/pump-bundle-check weights (score = 1 - product(1 - weight); insider if ≥ 0.5): created the token 1; bought inside the creation tx 0.9; first SOL came from the creator 0.9; same Jito bundle as creation 0.8; shared a tx with other buying wallets 0.7; first SOL from the same address as other launch buyers up to 0.9; bought in creation slot 0.3 ("never enough alone"); wallet first appeared < 1 hour before buying 0.2. Verdict by insider share of supply at launch: Low < 5%, Medium < 20%, High ≥ 20%. Default window 10 slots; cap 3,000 signatures; wallets with 1,000+ txs flagged as likely bots · [GitHub opsec-bot/pump-bundle-check](https://github.com/opsec-bot/pump-bundle-check)
- Bitquery's "dev paid its fee" rule (fee payer = dev on another wallet's buy) is one of its three linkage tests · [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)
- Funding test: Bitquery left out a test for "SOL passing between a buyer and the dev in the day before the launch"; it would have added only 0.4% to bundled launches in the first three months · [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)
- Creator clustering in "Meme Coin Factories": edges from each address to its funder, clusters at 1, 2, 3 hops (stops at 3 due to saturation), removing addresses Arkham labels as third-party services (exchanges etc.). Top 1% of clusters create 58.57% of coins at 3 hops vs 38.89% unclustered · [arXiv 2609.10246](https://arxiv.org/html/2609.10246)
- Coordinated sells: DP1 = multiple senders transfer tokens to one dumper which sells, all in one tx (4,402 dumps, median 7 senders); DP2 = dumper receives from ≥ 2 distinct senders within 24h then sells ≥ received amount (9,270 at 5s, 66,706 at 1h, 88,730 at 1 day; one case with 312 senders) · [arXiv 2609.10246](https://arxiv.org/html/2609.10246)
- Wash trading definitions useful to exclude/flag: WT1 same address buys and sells same amount on the same curve in one tx (8.26% of coins); WT2 same within a time window (44.05% of coins at 5s) · [arXiv 2609.10246](https://arxiv.org/html/2609.10246)
- Solana Tracker: signals are shared funding, multiple newly funded wallets buying in "the first block or two", similar small funding amounts shortly before launch, recurring timing/size patterns, mutual funding, related wallets selling or transferring together; "Funding ancestry is usually more informative than wallet age alone"; screening heuristic: top 10 holders > 70% of supply and funding each other ("a screening threshold, not a verdict") · [Solana Tracker blog](https://www.solanatracker.io/blog/bundlers)
- Identical buy amounts and fresh wallets are listed as red flags in practitioner checklists without thresholds · [MadeOnSol](https://madeonsol.com/blog/solana-bundling-explained); [Coinpaprika](https://coinpaprika.com/education/launchpad-red-flags/)

### Inferences
- Signals not found in any source with thresholds (mark as engineering judgment, test before relying): identical ComputeBudget `SetComputeUnitLimit`/`SetComputeUnitPrice` values across buyer txs; identical recent blockhash (bundles are usually signed together, so a shared blockhash across different signers is a decent tell, but many bots fetch the same latest blockhash too); same Address Lookup Table addresses; identical instruction layout / same router program; identical tip amount. All are PROVABLE facts about the tx but only INFERENCE about common control.
- Ownership-grade links (near-proof of common control): co-signing the same tx; fee payer of one wallet's buy = another wallet (dev); direct SOL from creator to buyer before buy; later token transfers from buyers to one wallet.
- Exchange funding breaks hop-tracing: label known exchange hot wallets and stop traversal there (as the paper did with Arkham labels); instead compare withdrawal timing/amount patterns (several fresh wallets each receiving similar amounts from the same exchange hot wallet within minutes of launch) as a weaker signal.

### Gaps
- No public source gives a validated threshold for "identical amounts" (e.g., tolerance in lamports) or for CU price matching.
- opsec-bot's funding-trace depth and "up to 0.9" scaling are only in its docs/SPEC.md, not read.

## 4. Evasion and false positives: bundle vs independent snipers

### Takeaway
Same-slot alone does not prove a bundle: snipers buy in block 0 on 28% of coins. Separate them by (a) adjacency to the create tx plus a Jito tip, (b) ownership links to the dev, and (c) cross-launch behaviour: snipers recur across many unrelated devs, bundle wallets are fresh and tied to one dev. Evasions (exchange funding, waiting a few slots, routers) push detection back to weaker statistical signals.

### Cited Findings
- Bitquery classifies a wallet as a sniper bot "if it bought in the first three blocks of launches by at least 10 different devs"; other early buyers are "unlinked" · [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)
- Positional separation: none of 139 early buys beyond the four post-create positions were in the launch bundle · [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)
- Creation-slot buying weighted only 0.3 because snipers also do it · [opsec-bot](https://github.com/opsec-bot/pump-bundle-check)
- Stated blind spots: buys made by a router on someone's behalf where the buyer signs nothing are not seen; insiders who fund each wallet from separate exchange withdrawals and wait a few slots mostly appear only as fresh wallets; tokens with > 3,000 signatures cannot be traced to creation · [opsec-bot](https://github.com/opsec-bot/pump-bundle-check)
- Persistent sniper cohorts: a two-stage pipeline takes the first 10 buyer events per launch, builds a co-occurrence graph across launches, keeps edges with weight ≥ 3, then union-find; finds 1,012 cohorts of 2 to 12 wallets (2,965 addresses) over 166,098 launches (11 to 25 June 2026); 22 cohorts hit ≥ 20 launches. The author stresses this is behavioural, not identity-based, and may be over-inclusive. Note: v4 (Oct 2026) states numerical results are withdrawn pending corrected analysis because buyer records included sells and missed buys · [arXiv 2607.02795](https://arxiv.org/abs/2607.02795)
- False-positive sources: treasury wallets, vesting, legitimate team allocations, disclosed launch allocations, aggressive but independent trading groups · [Solana Tracker](https://www.solanatracker.io/blog/bundlers)
- Copy-trading bots exist and are targeted by manipulative bots; most projects have sniper bots, with negligible performance difference vs those without · [arXiv 2601.08641](https://arxiv.org/html/2601.08641v1)
- Mayhem Mode (opt-in since 12 Nov 2025) adds an AI trading agent holding an extra 1B supply for the first 24h; Bitquery explicitly excluded pump.fun's Mayhem agent from its buyer analysis · [The Block](https://www.theblock.co/post/379285); [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)

### Inferences
- Decision rule sketch: in-create-tx buy or co-signed or dev-fee-paid → insider (proof-grade). Adjacent position (i+1..i+4) + tip in group + fresh wallet → bundle (strong). Same slot but non-adjacent, wallet active across ≥ 10 unrelated devs → sniper. Same slot, no links, fresh → unknown (report separately, do not label).
- Must whitelist: Mayhem agent wallet(s), pump.fun program-owned accounts, known MEV/sniper bots (from the cross-launch rule), known router programs (attribute buy to the end user, not the router).
- Copy traders typically land 1+ slots after the copied wallet; same-slot, adjacent-position copying is implausible, so copy trading mostly affects slot S+1..S+3 windows.
- Evasion via multi-slot spread breaks the Jito proof; fall back to funding clusters, amount similarity and later consolidation/coordinated sells (DP1/DP2), accepting lower confidence.

### Gaps
- No public precision/recall numbers for any bundle detector besides Bitquery's small 325-sample check.
- The Pine Analytics / Chaincatcher sniping study (deployer-funded sniper filter) could not be fetched (HTTP 410).

## 5. Published algorithms and thresholds (summary)

### Takeaway
There is no peer-reviewed bundle detector; the best-documented methods are Bitquery's three-test linkage + 10-dev sniper rule (validated against Jito data), opsec-bot's noisy-OR score, the "Meme Coin Factories" funder clustering and dump patterns, and the cohort co-occurrence pipeline (numbers withdrawn).

### Cited Findings
- Bitquery: dev link = in launch tx OR dev paid fee OR within 4 tx positions after launch; sniper = first 3 blocks of launches by ≥ 10 distinct devs; trades read for launch day + 2 days; excluded 13 days with ≥ 5% missing blocks · [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)
- opsec-bot: noisy-OR, insider ≥ 0.5, supply verdict 5% / 20%, 10-slot window · [GitHub](https://github.com/opsec-bot/pump-bundle-check)
- Meme Coin Factories: funder graph 1-3 hops minus labeled services; DP1/DP2 dumps; WT1/WT2 wash trades · [arXiv 2609.10246](https://arxiv.org/html/2609.10246)
- Cohort pipeline: first 10 buyer events, co-occurrence edge weight ≥ 3, union-find, cohorts 2-12 · [arXiv 2607.02795](https://arxiv.org/abs/2607.02795)
- Jito-era sandwich measurement uses explorer bundle data, then classifies 3-tx bundles with Ethereum-style heuristics · [IMC '26](https://cnitarot.github.io/papers/imc26_solana.pdf); earlier Chorus One heuristic: ≥ 3 consecutive txs on the same pool in a short period · [Chorus One](https://chorus.one/reports-research/analyzing-mev-instances-on-solana-part-2)
- An illustrative (not validated) sybil scoring sample uses funding cluster size bands < 5 / 5-20 / > 20 · [skillselion sybil-detection](https://skillselion.com/skills/agiprolabs/claude-trading-skills/sybil-detection)

### Inferences
- A reasonable engineering combo: Bitquery positional + fee-payer + in-tx tests as hard rules, opsec-bot style noisy-OR for soft signals, cross-launch sniper whitelist, and 1-3 hop funder clustering with exchange stop-list.

### Gaps
- No Dune dashboard with published bundle thresholds was found in this pass.

## 6. pump.fun program specifics for parsing

### Takeaway
Bonding curve program `6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P`; Anchor discriminators = first 8 bytes of sha256("global:<name>"). Since 12 Nov 2025 new launches can use `create_v2` (Token-2022 mints), so a parser must handle both `create` and `create_v2`, and both token programs. Graduated coins trade on PumpSwap (`pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA`), which reuses the same buy/sell sighashes: always check program ID.

### Cited Findings
- Program IDs: pump bonding curve `6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P`; PumpSwap AMM `pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA`; Pump Fees `pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ`; `global` PDA `4wTV1YmiEkRvAtNtsSGPtUrqRYQMe5SKy2uB4Jjaxnjf`; bonding curve PDA seeds `["bonding-curve", mint]`; event authority seeds `["__event_authority"]` · [Solana Tracker docs](https://docs.solanatracker.io/guides/pumpfun-program)
- Discriminators: `create` [24,30,200,40,5,28,7,119] (0x181ec828051c0777); `create_v2` [214,144,76,236,95,139,49,180] (0xd6904cec5f8b31b4); `buy` [102,6,61,18,1,218,235,234] (0x66063d1201daebea); `buy_exact_sol_in` [56,252,116,8,158,223,205,95] (0x38fc74089edfcd5f); `sell` [51,230,133,164,1,127,131,173] (0x33e685a4017f83ad); `migrate` [155,234,231,146,236,158,162,30] · [Solana Tracker docs](https://docs.solanatracker.io/guides/pumpfun-program); `create_v2` and `buy_exact_sol_in` bytes match [DeepWiki pump-public-docs](https://deepwiki.com/pump-fun/pump-public-docs/9.1-pump-program-idl)
- `buy` accounts (0..15): global, fee_recipient, mint, bonding_curve, associated_bonding_curve, associated_user, user (signer), system_program, token_program, creator_vault, event_authority, program, global_volume_accumulator, user_volume_accumulator, fee_config, fee_program; args `amount` u64, `max_sol_cost` u64, `track_volume`. Live txs often append ~2 extra remaining accounts; Token-2022 mints use `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`. IDL at docs.solanatracker.io/idl/pump.json · [Solana Tracker docs](https://docs.solanatracker.io/guides/pumpfun-program)
- IDL snapshots also in Rust crate `pumpfun-sdk-idl` and allenhark's IDL library · [lib.rs](https://lib.rs/crates/pumpfun-sdk-idl); [allenhark](https://allenhark.com/solana-idl-library/pumpfun/6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P)
- Mint authority used to enumerate pump.fun coins: `TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM`; 1B tokens on the curve, graduation at ~85 SOL; "pump" vanity suffix since ~30 May 2024 · [arXiv 2609.10246](https://arxiv.org/html/2609.10246)
- Timeline: PumpSwap launched 20 Mar 2025 (instant migration, 6 SOL migration fee removed) · [The Block](https://www.theblock.co/post/347360/pump-fun-launches-dex-called-pumpswap-to-instantly-migrate-graduated-tokens); creator revenue sharing 13 May 2025 · [The Block](https://www.theblock.co/news/defi/2025-05-13-pumpswap-revenue-tokens-354038); Project Ascend / Dynamic Fees V1 (market-cap tiered fees) Sept 2025 · [The Block](https://www.theblock.co/post/384975/pump-fun-overhauls-creator-fees-token-launches-highest-daily-count-since-september); `create_v2` (Token-2022) + Mayhem Mode enabled 12 Nov 2025 12:00 UTC; Mayhem program `MAyhSmzXzV1pTf7LsNkrNwkWKTo4ougAJ1PPg47MD4e`; bots watching only legacy `create` miss `create_v2` launches · [Pump dev updates (Telegram)](https://t.me/s/pump_tech_updates/29); [Chainstack](https://chainstack.com/trading-bot-update-full-mayhem-mode-support-for-pump-fun/); creator fee sharing across up to 10 wallets, ownership transfer, 9 Jan 2026 · [The Block](https://www.theblock.co/post/384975/pump-fun-overhauls-creator-fees-token-launches-highest-daily-count-since-september)
- Bitquery used a 1.25% pump.fun fee in profit calc · [Bitquery](https://bitquery.io/investigations/pump-fun-snipers-bundles)

### Inferences
- Robust parsing: decode TradeEvent/CreateEvent from the program's self-CPI event logs (via event_authority) rather than only instruction args, since `buy` vs `buy_exact_sol_in` differ in args and routers may wrap calls (inner instructions). Event discriminators/fields were not captured here; take them from the IDL.
- The creator fee changes (creator_vault, fee sharing to up to 10 wallets) create new dev-linked addresses: creator vault and fee-share recipients can serve as extra dev identities for funding links.

### Gaps
- Event discriminators (CreateEvent, TradeEvent, CompleteEvent) and the bonding curve account layout were not extracted (DeepWiki returned HTTP 429); get them from the IDL JSON.
- Exact current fee schedule (Dynamic Fees tiers) not confirmed from pump.fun primary docs.
