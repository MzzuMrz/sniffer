# Sniffer · Long Tail submission copy

**Track** · Analytics, Data & Media  
**Submission deadline** · 15 December 2026 at 23:59 UTC (20:59 in Argentina)  
**Live demo** · <https://sniffer.mmrzz.com>  
**Real case for judges** · <https://sniffer.mmrzz.com/?case=ifcred9501am#deployer>

The listing's public form definition contains six required fields and one optional feedback field. It specifies a video of up to three minutes and does not publish text character limits. The short pitch below is a single line. Check the signed-in form for any additional validation. Review the release gate before using this copy. [Official track and form](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/) · [Release gate](../backend/hackathon-release.md)

## Copy into the official fields

### 1 · Public GitHub repository

```text
https://github.com/MzzuMrz/sniffer/tree/feat/hackathon-ready
```

If the form requires the repository root, use `https://github.com/MzzuMrz/sniffer` and keep the judge branch link in the video description.

### 2 · Demo video

Upload the English live-case MP4 to YouTube, Loom or X and paste the resulting link after confirming guest playback. The local video has not been uploaded. [Video script and capture notes](demo-script.md)

### 3 · Project name and one-line pitch

```text
Sniffer turns Solana token launches into verifiable research cases by pairing creator transactions with CoinGecko market history.
```

### 4 · CoinGecko API role

```text
CoinGecko's onchain API gives Sniffer the market history behind each creator's earlier launches. Pool discovery and USD OHLCV let us compare estimated peaks and qualifying activity days across launches. We combine the observed daily high with onchain mint supply for the peak estimate. For the companion study, we align hourly candles to launch time and use Megafilter for young-pool cohorts outside pump.fun. Case charts, source links and dated proof make the results auditable.
```

### 5 · Solana integration

```text
Sniffer reads Solana mainnet through Helius. It resolves the mint, supply and creator from account data and launch instructions, then parses buys, sales and funding transfers. Each case can link a finding to an inspectable transaction signature. The pump.fun study counts create instructions onchain so launches with zero trades stay in the denominator. Public cases are readable without a wallet.
```

### 6 · Team members’ X handles

Supply the actual participating team members' handles. Confirm spelling and consent before submission.

### 7 · Optional developer feedback

```text
Pool-address lookups made it possible to join Solana-derived bonding curves and PumpSwap pools directly to CoinGecko data. The difference between pools visible in Megafilter and mints with zero trades mattered for our study. Clearer coverage metadata for historical discovery and candle truncation would make that boundary easier to test.
```

## Longer copy for the video description or an additional project field

### Description and innovation

```text
Sniffer is a read-only research workspace for Solana launches. It brings the creator's transaction history, earlier token markets, funding and source evidence into one case. The Long Tail feature adds a CoinGecko market track record to the existing case engine, with a companion cohort study that counts pump.fun launches on Solana and follows sampled markets with CoinGecko data. Readers can trace an aggregate back to a token or open a claim's original transaction. Differences in coverage stay visible.
```

### Methodology and impact

```text
Creator attribution comes from Solana instructions, while pool price and volume come from CoinGecko. Cases disclose their read dates and which histories were available. The study uses a deterministic mint sample, launch-aligned hourly candles and uncertainty intervals. The included four-hour trial demonstrates the method and the public records that support it. For research writers and reviewers, this makes it possible to verify a claim or reuse a citation without reconstructing the case across several tools.
```

### Video title and description

```text
Sniffer | Long Tail | Evidence-backed Solana launch research
```

```text
A real, signed-out Sniffer case captured on December 14, 2026. See the creator's earlier launches, CoinGecko market charts, a Solana transaction citation, and the downloadable case report. The last scene shows a separate dated study trial.

Live case: https://sniffer.mmrzz.com/?case=ifcred9501am#deployer
Judge README: https://github.com/MzzuMrz/sniffer/tree/feat/hackathon-ready
Recorded study: https://sniffer.mmrzz.com/#proof
Data by Coingecko API. On-chain market data provided by GeckoTerminal. Solana reads through Helius.
```
