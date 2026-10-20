"""The web mockup's case (fictional pump.fun token GRAIN on Solana), trimmed to what fits on screen in one bar.

Source of truth: web/index.html (A, EVIDENCE, NODES and the module views). Keep both in step.
"""
MINT = "7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump"
MINT_SHORT = "7Gr4…pump"
DEPLOYER, FUNDER, HOP = "D3a9…7e2c", "5Lf1…a9F3", "8eZ1…44dQ"
SUBJECT, W2, W3, W4 = "9cTe…4b7W", "3a7F…91c2", "E41x…Zb3d", "Pz8w…1kLs"
UNKNOWN, SIBLING = "Ua4r…Tx61", "Kp2v…9sTx"
NOTICE = "Fictional case for demonstration."

OVERVIEW_ROWS = [
    ("token", "Grain  $GRAIN"),
    ("chain", "Solana · pump.fun -> PumpSwap"),
    ("created", "2026-03-12 17:05 UTC"),
    ("market cap", "$1.84M"),
    ("holders", "2,317"),
    ("deployer", DEPLOYER),
]
OVERVIEW_FINDINGS = [
    ("fact", f"{FUNDER} funded the deployer"),
    ("", "and 3 wallets that bought 18.4%."),
    ("fact", "Mint and freeze authority revoked."),
    ("hint", "The X account promoted 2 earlier"),
    ("", "launches by the same deployer."),
]

# holders: graph coordinates from the web's NODES (viewBox 760 x 460)
NODES = {
    "pool": (105, 110, 21.7, "PumpSwap pool", "known"),
    "cex": (100, 285, 1.4, "CEX deposit", "known"),
    "b7": (255, 385, 5.5, "B7f3…5c8R", ""),
    "c22": (95, 405, 3.1, "22c8…7f15", ""),
    "d6": (255, 60, 2.7, "6dQ2…a9e7", ""),
    "a48": (375, 52, 2.2, "48aa…e1Hf", ""),
    "w3": (330, 225, 7.4, W3, "clu"),
    "subj": (485, 150, 6.2, SUBJECT, "clu"),
    "w2": (600, 245, 3.6, W2, "clu"),
    "w4": (680, 355, 1.2, W4, "clu"),
    "funder": (470, 335, 1.1, FUNDER + " funder", "fund"),
    "dep": (330, 400, 0, DEPLOYER + " deployer", "zero"),
    "inter": (670, 105, 0, "Hq7m…c2Pv", "zero"),
}
EDGES = [("funder", "subj", 1), ("funder", "w2", 1), ("funder", "w3", 1), ("w2", "w4", 1),
         ("w2", "inter", 1), ("dep", "funder", 1), ("b7", "c22", 0)]
SUPPLY = [("pool", 21.7, "="), ("cluster A", 18.4, "#"), ("top holders", 13.5, ":"),
          ("funder + cex", 2.5, "+"), ("2,304 others", 43.9, ".")]

# security: (state, check, result)
CHECKS = [
    ("clear", "Mint authority", "Revoked"),
    ("clear", "Freeze authority", "Revoked"),
    ("clear", "Metadata", "Immutable"),
    ("clear", "Transfer fees", "Not applicable"),
    ("detected", "Holder concentration", "34.6% in the top 10"),
    ("context", "Liquidity", "$96.3K, LP burned"),
    ("context", "Provider score", "82 / 100, no wallet links"),
    ("unverified", "Off-chain allocations", "Not verifiable"),
]

DEPLOYER_HEAD = f"{DEPLOYER} · first seen 2026-01-04 · funded by {FUNDER}"
LAUNCHES = [
    ("MOSS", "2026-01-08", "$310K", "$4.1K", "sold 100% in 6 h"),
    ("TALLOW", "2026-02-02", "$88K", "$1.2K", "sold 100% in 19 h"),
    ("BRINE", "2026-02-19", "$1.1M", "$240K", "sold 60% over 3 weeks"),
    ("GRAIN", "2026-03-12", "$3.2M", "$1.84M", "sold 2.0%, 1.1% to funder"),
]
DEPLOYER_PATTERN = "In 2 of 3 earlier launches the deployer sold everything within 24 h."

# funding: chain from the exchange to the launch-day wallets
FUND_CHAIN = [("Exchange hot wallet 7", "known service"), (HOP, "hop"), (FUNDER, "funder")]
FUND_HOPS = ["120.00 SOL", "119.90 SOL"]
FUND_OUT = [(DEPLOYER, "deployer", "24.00 SOL"), (SUBJECT, "subject", "18.00 SOL"),
            (W2, "cluster A", "16.00 SOL"), (W3, "cluster A", "22.00 SOL")]
FUND_OPEN = [f"{UNKNOWN} -> {HOP} · 40 SOL · not traced", f"{SUBJECT} -> bridge · 91 SOL · not resolved"]

SOCIAL_ID = "account 1749203381 · same ID across every rename"
HANDLES = [("01-05", "@mossmarkets", "promoted MOSS"), ("02-01", "@tallow_sol", "promoted TALLOW"),
           ("03-11", "@graincoinsol", "promoted GRAIN")]
BIO = ("fair launch, no team wallets", "community token", "10-17")

SUMMARY = [
    ("established", "fact", ["One funder paid deployer + 3 buyers.", "Cluster A holds 18.4%.",
                             "Value moved deployer -> funder.", "Authorities are revoked."]),
    ("suspected", "hint", ["Cluster A bought in coordination.", "Funder and deployer: one operator.",
                           f"{SIBLING} is the same operator."]),
    ("missing", "open", [f"40 SOL into {HOP}.", "91 SOL bridged out 04-02.",
                         "Captures 03-13 to 04-01.", "Off-chain allocations."]),
]

WATCHING = [("$GRAIN", "cluster A moves > 0.5%"), (DEPLOYER, "creates a token"),
            (FUNDER, "funds a fresh wallet"), ("@graincoinsol", "bio or link changes")]
ALERTS = [("10-16 11:02", "New archive capture in case 0142."),
          ("10-17 15:40", "@graincoinsol bio: \"community token\"."),
          ("10-18 22:03", f"Cluster A: {W2} -> {W4}, 1.2%."),
          ("10-19 08:14", f"{DEPLOYER} funded a new wallet, 4.50 SOL.")]

CASES = [("0142", "$GRAIN", "open", "18 items · 6 notes"), ("0139", "$BRINE", "closed", "9 items · 2 notes"),
         ("0128", "$MOSS", "archived", "12 items · 4 notes")]
SNAPSHOT = [("holders", "1,108", "2,317"), ("market cap", "$640K", "$1.84M"),
            ("cluster A", "3 wallets", "4 wallets"), ("deployer", "1.1%", "0%"),
            ("bio", "fair launch", "community token")]
SHARE = "threadline.example/case/0142"
