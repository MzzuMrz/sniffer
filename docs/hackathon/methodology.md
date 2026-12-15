# Long Tail methodology and recorded results

The submission extends an existing Solana research workspace with a creator market track record and a companion survival study. The case and study use different clocks. [Case methodology](../backend/decisions/0037-launch-track-record.md) · [Study methodology](../backend/decisions/0038-launch-survival-study.md)

## Creator track record

For the case and up to 20 recorded earlier pump.fun launches, the backend derives the bonding curve and canonical PumpSwap pool, then asks CoinGecko which pools it covers. For other tokens it can discover pools by mint and inspect the top three by liquidity. Daily USD OHLCV reads support an estimated peak, the day of that peak, qualifying activity days and a normalized 30-day chart. Pool observations are joined by UTC day using the highest high and summed observed volume. A partial or truncated candle response leaves the affected peak and activity metrics unknown. A separate usable quote may survive. Case-level activity counts a day when its volume reaches 1% of that token's busiest observed daily volume. Price multiplied by observed mint supply is an estimate, and burns or issuances between the price observation and the supply read change its meaning.

The 30-day sparkline plots daily highs as thousandths of the observed peak. The peak and last-active labels may refer to days outside the plotted range. Creator sales and their timing come from Solana instructions. Counts of earlier markets and counts of earlier sale histories can therefore have different denominators.

## Launch survival study

- **Cohorts.** The pump.fun census scans its launch authority through Helius and includes observed create instructions for mints that never traded. Other launchpad cohorts come from early CoinGecko Megafilter observations for letsbonk.fun, Raydium LaunchLab, Meteora DBC and Bags. Those cohorts cover listed pools and can miss launches with no trades. The traded view uses denominators appropriate to the cohort.
- **Selection.** A mint's hash and the configured per-launchpad sample rate determine whether it is followed. Selection occurs independently of the market outcome. A bounded Helius lookback records creator launch counts where complete. The 0, 1–9 and 10+ bands measure wallet history.
- **Activity.** CoinGecko hourly candles are grouped into 24-hour periods beginning at creation. A period qualifies when its volume meets the 1% threshold. For the day-1, day-7 and day-30 milestones the result asks whether qualifying volume occurred at or after that age within the observed window. Time not yet observed, missing histories and outcomes with too few observations are disclosed. The study uses 95% Wilson intervals and hides small-sample percentages below 30 observations.
- **Publication.** Build data keep the read date. Dated study pictures are stored separately. The public study endpoint for the current deployment has no snapshot as of 14 Dec 2026. The published proof package serves the earlier frozen record.

## Recorded experiments

| Observation | Result |
| --- | --- |
| One pump.fun hour counted from Solana, compared on 3 Dec | 1,122 launches in the census, 1,063 in the matching Megafilter lookup (94.7%). The 30 omitted launches checked individually had zero reserves and zero trades in the checked data. |
| Two examples of Megafilter lookback bias on Meteora DBC | A one-hour cohort fetched two days later had 107 listed pools. A comparable query looking 14 days back returned zero. These are separate hour windows. |
| 20 Nov pump.fun trial, four counted hours, snapshot stored 3 Dec at 16:27 UTC | 6,285 launches, 158 followed, 150 with observed trading. One of those 150 had qualifying activity on or after day 7, or 0.7% (95% Wilson interval 0.1–3.7%). |
| 2 Dec four-market replay | Eight recorded responses reprocessed without network calls. The four markets are independent. The replay makes no shared-deployer claim. |

These measured windows establish what the pipeline produces. They provide no launchpad-wide estimate and no defensible first-time-versus-serial comparison because the creator lookback is incomplete. The other four launchpads have captured pool cohorts and no followed market outcomes in the archived snapshot. [Trial JSON](../../web/public/proof/study.json) · [Derived market replay](../../web/public/proof/markets.json) · [Proof reproduction instructions](../../scripts/proof/README.md)

Data by [CoinGecko API](https://www.coingecko.com/en/api). Onchain market data provided by [GeckoTerminal](https://www.geckoterminal.com/). Solana launch and supply reads came through Helius.
