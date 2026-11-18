/* The words a case uses that a reader may not know, in one line each. Shown where the word labels a
   value (hover or focus) and listed whole in the keys sheet (?). Plain words, no verdicts. */
export const GLOSSARY = {
  Mint: "The token's address on Solana: what you paste to open its case.",
  Deployer: "The wallet that signed the token's creation.",
  Launchpad: "Where the token was launched. pump.fun sells it on a bonding curve, then moves it to a pool (PumpSwap).",
  "Bonding curve": "pump.fun's launch price: it rises as people buy, until the token migrates to a pool.",
  Liquidity: "What sits in the token's trading pool. A shallow pool moves a lot on a small sell.",
  LP: "The pool's liquidity tokens. Burned means no one can take the pool's liquidity back.",
  "Market cap": "Price times supply, at the time it was read.",
  "Volume 24h": "What was traded in the last 24 hours, at the time it was read.",
  Holders: "Wallets that hold any of the token.",
  "Funded by": "The wallet that sent this one its first SOL.",
  "Known accounts": "Addresses with a public label: pools, exchanges, bridges.",
  "Former holders": "Wallets that held the token and passed it on.",
  "Cluster A": "Wallets tied by transactions (shared funding, direct transfers), not by timing alone.",
  Authority: "A key that can still change the token: mint more (mint authority) or freeze balances (freeze authority).",
  CEX: "A centralized exchange: it pays out to thousands of people, so its funding ties wallets weakly.",
  Snapshot: "The case's values frozen at a date, to compare with the latest read."
};
