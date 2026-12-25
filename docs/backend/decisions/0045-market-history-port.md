# 0045 · Market history behind a port

Date 2026-12-25 · Proposed

## Context

ADR 0037 read what happened to each launch's market from CoinGecko, and the case code used its client,
its answer shapes and its name directly. The hackathon key ends on 2026-12-31 and the technical
authority decided to decouple Sniffer from CoinGecko.

## Decision

- `providers/market-history.ts` is the port: pools by address, a token's pools, daily and hourly candles.
  The case code (`live/`, `engine/`, `presenters/`) depends on it and on no vendor.
- `providers/coingecko-markets.ts` puts CoinGecko behind the port. It stays, off by default, as the one
  provider there is today.
- Prose names whoever gave the figure, from the source id stored with it. Stored cases keep their
  CoinGecko figures and attribution (its terms 4.3), whether or not it is on.
- With no provider on, the gap says no market history source is on, with source `market-history`. No
  figure is made up and no vendor is named.
- The launch survival study (ADR 0038) stays a CoinGecko module: its sample comes from Megafilter and
  its contract says `source: "coingecko"`. It is off by default and needs CoinGecko on.

## Consequences

- Without a provider a new case has no earlier peaks, last active days, 7 and 30-day track record,
  mini-charts or `finding.launch_outcomes`. Creator history, sales, funding and evidence do not depend
  on it, and the current market cap comes from DexScreener.
- A deployment that turns CoinGecko off must also have `STUDY_ENABLED=false`, or the API does not start.
- A new provider is an adapter, an entry in `domain/market-history-sources.ts` and a name in
  `format/index.ts`. A pool page outside GeckoTerminal also needs a contract change: `pool_url` only
  accepts GeckoTerminal's address.
- No contract change.
