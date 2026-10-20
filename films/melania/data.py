"""Public facts of the $MELANIA case, each with the source that reports it.

Onchain facts were read from Solana mainnet on 2026-10-19. Wallet attributions are Bubblemaps' and the
pre-announcement buys are the Financial Times'; the film always shows them as third-party analysis.
"""

MINT = "FUAfBo2jgks6gB4Z4LfZkqSZgzNucisEHqnNebaRxM1P"
MINT_SHORT = "FUAf…xM1P"
SNIPER = "P5tb…AhKg"                 # Solana, Bubblemaps via The Block 2025-02-17
BRIDGE = "0xcEAe…06e2"               # Avalanche
LIBRA_CREATOR = "Defc…Cm2z"          # Solana, Solscan tag "team"

# ---- hook: Financial Times, 2025-05-06 (no addresses published) ---------------------------------
HOOK_TITLE = "64 seconds early."
HOOK_KEY_T = -64
HOOK_LINE = "$681k in. ~$39M out within 24 hours."
HOOK_NOTE = "About two dozen wallets bought $2.6M in the 2.5 min before the launch post."
HOOK_SOURCE = "source: Financial Times, May 6 2025 · wallet addresses not published"

# ---- paste: Solana mainnet RPC ---------------------------------------------------------------
TOKEN_ROWS = [
    ("token", "$MELANIA", ""),
    ("chain", "Solana", "SPL token"),
    ("supply", "999,995,532", "decimals 6"),
    ("mint auth", "none", "revoked"),
    ("freeze auth", "none", "revoked"),
    ("launched", "Jan 19 2025", ""),
]

# ---- allocation ------------------------------------------------------------------------------
OFFICIAL = [("team", 35), ("treasury", 20), ("community", 20), ("public", 15), ("liquidity", 10)]
REPORTED = [("team-linked", 92), ("everyone else", 8)]

# ---- evidence panel --------------------------------------------------------------------------
EVIDENCE_ID = "E-01"
EVIDENCE_ROWS = [
    ("link", f"{BRIDGE} → {LIBRA_CREATOR}"),
    ("chains", "Avalanche → Solana"),
    ("$MELANIA", "sniped, +$2.4M"),
    ("$LIBRA", "same cluster, ~$6M"),
    ("source", "Bubblemaps, Feb 17 2025"),
    ("status", "analyst attribution"),
]

SOURCES = {
    "paste": "source: Solana mainnet, read Oct 19 2026",
    "holders": "sources: token site via CoinDesk · Bubblemaps via Decrypt, Apr 8 2025",
    "thread": "source: Bubblemaps via The Block, Feb 17 2025 · transfers verifiable onchain",
    "court": "source: Opinion and Order, Doc 274, SDNY 1:25-cv-03891, Sep 29 2026",
}
DISCLAIMER = "Wallet attributions are third-party analyses, not findings of fact."
CREDITS = "Sources: Financial Times · Bubblemaps · Solana mainnet · SDNY 1:25-cv-03891"
