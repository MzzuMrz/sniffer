# 0046 · Market history from the chain

Date 2026-12-25 · Proposed

## Context

ADR 0045 put market history behind a port. CoinGecko's terms ask that stored data be deleted when access
ends (6.1.4, 10.4.3; ADR 0020), so nothing read with the hackathon key can be a lasting test set. Trades on
Solana are public, and Sniffer already reads transactions with Helius.

## Decision

- `live/chain-markets.ts` fills the port from the trades of a pump.fun coin: on its curve by the program's
  `TradeEvent`, on its canonical PumpSwap pool by what the pool's balances changed. Source id `solana-trades`.
- Dollars come from the chain too: the median SOL/USDC trade on Raydium's pool around noon of each UTC day
  (now, for today). The pool's account is checked before its vaults are used.
- Reads are saved page by page and go on where they stopped. Past `CHAIN_MARKETS_MAX_PAGES` the read says
  the history is not complete; no peak is given from part of it.
- Off by default (`CHAIN_MARKETS_ENABLED`). CoinGecko, when on, is used instead.
- `pnpm markets:pull` makes a dataset with a credit cap: `--pick` chooses launches, `--pull` reads them and
  `--compare` puts CoinGecko's figures next to them on screen, writing none of them.
- With `CHAIN_MARKETS_DIR` on that folder, cases use its trades instead of reading them again.

## Limits

- Only pump.fun coins paired with SOL, on their curve and canonical pool. Trades on other pools are not seen.
- A figure in dollars carries that day's move of SOL. Prices exclude pump.fun's fees.
- A transaction that both buys and sells on PumpSwap nets out: its volume is a floor, and its price is left
  out when it is far from the pool's ratio.
- 10 credits per 100 transactions: hundreds of credits for an ordinary launch, thousands for a busy one.
  `CASE_BUDGET_CREDITS` (2,000) does not cover a creator's 20 earlier launches.
- `pool_url` stays null: the contract only accepts GeckoTerminal's page.
