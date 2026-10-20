"""Fictional, internally consistent case data. No real addresses, tokens or entities.

The story: token GRAIN was deployed by 0xd3a9...7e2c. The deployer was funded by 0x51f0...a0f3, which also
funded a cluster of three large holders (including the case subject 0x9c1e...4b07) and holds the owner role.
"""

TOKEN = "GRAIN"
TOKEN_ADDR = "0x0b6c…f1a8"
DEPLOYER = "0xd3a9…7e2c"
FUNDER = "0x51f0…a0f3"
SUBJECT = "0x9c1e…4b07"
CASE_ID = "case 0142"

# ---- opening: twelve scattered tabs (x, y, cols, rows at 15px type) ----------------------------
WINDOWS = [
    (90, 74, 44, 9, "explorer :: 0x9c1e…4b07", [
        "hash          method     value", "0x7be2…19d4  transfer   12.50 ETH",
        "0x1f0a…c3e2  swap       0.80 ETH", "0x88d1…0a7f  approve    -", "0x4c3e…b912  transfer   1.20 ETH",
        "0x0e57…7d21  swap       2.05 ETH"]),
    (562, 150, 36, 7, "holders.csv", [
        "rank,address,share", "1,0xe410…0b3d,7.4", "2,0x9c1e…4b07,6.2", "3,0xb7f3…5c80,5.5",
        "4,0x3a7f…91c2,4.8"]),
    (1012, 66, 40, 10, "rpc --trace 0x7be2…19d4", [
        "{ \"type\": \"CALL\",", "  \"from\": \"0x51f0…a0f3\",", "  \"to\": \"0x9c1e…4b07\",",
        "  \"value\": \"0xad78ebc5ac620000\",", "  \"gasUsed\": \"0x5208\" }", "// depth 0, 1 call",
        "// status 0x1"]),
    (1446, 178, 42, 8, "labels.json", [
        "\"0x8e21…44d0\": \"unlabeled\",", "\"0x51f0…a0f3\": null,", "\"exchange-hw-7\": \"hot wallet\",",
        "\"0xd3a9…7e2c\": \"deployer?\",", "// last sync 41d ago"]),
    (150, 392, 30, 8, "notes.md", [
        "- same funder?", "- check 03-14 transfers", "- who holds MINTER", "- LP added 03-22",
        "- ask: bridge out 04-02"]),
    (1468, 446, 38, 9, "dex :: GRAIN/WETH", [
        "time   side  amount     price", "09:52  buy   1.2M       0.0041", "10:04  buy   380K       0.0043",
        "10:11  sell  90K        0.0042", "10:30  buy   2.1M       0.0047", "10:41  sell  410K       0.0045"]),
    (64, 706, 40, 10, "bridge-logs.txt", [
        "[04-02 18:20] deposit 9.10 ETH", "[04-02 18:20] from 0x9c1e…4b07", "[04-02 18:31] relayed",
        "[04-02 18:44] finalized", "[04-03 07:02] deposit 2.00 ETH", "[04-03 07:15] relayed",
        "[04-03 07:29] finalized"]),
    (522, 768, 34, 9, "approvals", [
        "token   spender      allowance", "GRAIN   0x6a40…1e9b  unlimited", "WETH    0x6a40…1e9b  unlimited",
        "GRAIN   0x2b77…c05d  0", "USDX    0x6a40…1e9b  250.00"]),
    (936, 652, 38, 8, "funding.xlsx", [
        "date    from          amount", "03-12   0x51f0…a0f3   2.40", "03-13   0x51f0…a0f3   9.80",
        "03-14   0x51f0…a0f3   12.50", "03-14   0x51f0…a0f3   6.00"]),
    (1366, 764, 44, 10, "timeline export", [
        "2026-03-14  first seen", "2026-03-14  received 12.50 ETH", "2026-03-15  bought 1.2M GRAIN",
        "2026-03-22  added liquidity", "2026-04-02  bridged 9.10 ETH out", "2026-04-09  idle"]),
    (764, 334, 28, 6, "graph.png (stale)", [
        "  o----o", "  |  \\  o", "  o----o--o", "  [image 3 weeks old]"]),
    (1184, 906, 36, 7, "chat export", [
        "> is 0x51f0 the dev?", "> same wallet funded 3 top holders", "> source??",
        "> screenshot only"]),
]

# ---- demo 1: holder graph -----------------------------------------------------------------------
GRAPH_CENTER = (960, 600)
HOLDERS = [
    # address, share, position, in cluster A
    (SUBJECT, "6.2%", (1300, 460), True),
    ("0x3a7f…91c2", "4.8%", (1380, 640), True),
    ("0xe410…0b3d", "7.4%", (1250, 810), True),
    ("0x22c8…7f15", "3.1%", (690, 800), False),
    ("0x6d02…a9e7", "2.7%", (530, 620), False),
    ("0xb7f3…5c80", "5.5%", (650, 420), False),
    ("0x0f91…d2a6", "1.9%", (960, 345), False),
    ("0x48aa…e01f", "2.2%", (910, 880), False),
]
FUNDER_POS = (1650, 640)
CLUSTER_LABEL = "cluster A · 3 wallets · 18.4% of supply · common funder"

# ---- demo 2: funding path, traced backwards from the contract -----------------------------------
TRACE_NODES = [
    ("exchange hw-7", "labeled exchange"),
    ("0x8e21…44d0", "hop 3"),
    (FUNDER, "hop 2 · funder"),
    (DEPLOYER, "hop 1 · deployer"),
    (f"{TOKEN} {TOKEN_ADDR}", "contract"),
]
TRACE_EDGES = [
    ("12.00 ETH", "03-10 22:15"),
    ("11.98 ETH", "03-11 08:02"),
    ("2.40 ETH", "03-12 16:47"),
    ("create", "03-12 17:05"),
]
TRACE_SUMMARY = "origin: labeled exchange withdrawal · 4 hops · 42h 50m"

# ---- demo 3: permissions table ------------------------------------------------------------------
PERM_HEADER = ("FUNCTION", "ROLE", "HOLDER", "STATE", "NOTE")
PERM_WIDTHS = (24, 8, 15, 12, 16)
PERM_ROWS = [
    ("mint(address,uint256)", "MINTER", DEPLOYER, "active", "no supply cap", True),
    ("pause()", "PAUSER", DEPLOYER, "active", "-", False),
    ("setFee(uint16)", "OWNER", FUNDER, "active", "up to 25%", True),
    ("blacklist(address)", "OWNER", FUNDER, "active", "can freeze", True),
    ("upgradeTo(address)", "ADMIN", "none", "renounced", "-", False),
    ("renounceOwnership()", "OWNER", FUNDER, "not called", "-", False),
]
PERM_SUMMARY = "3 privileged functions live · owner = funder of cluster A"

# ---- demo 4: account history of the subject -----------------------------------------------------
HISTORY_DAYS = 45                     # 2026-03-01 .. 2026-04-14
HISTORY_FIRST_DAY = 13                # first activity on 03-14
HISTORY_COUNTS = {13: 9, 14: 14, 15: 6, 16: 4, 17: 3, 19: 5, 20: 2, 21: 7, 22: 16, 23: 8, 24: 3,
                  26: 4, 27: 2, 29: 5, 30: 3, 31: 9, 32: 11, 33: 4, 35: 2, 36: 3, 38: 1, 40: 2, 43: 1}
HISTORY_EVENTS = [
    (13, f"03-14  received 12.50 ETH from {FUNDER}", True),
    (14, f"03-15  bought 1.2M {TOKEN}", False),
    (21, f"03-22  added {TOKEN}/WETH liquidity", False),
    (32, "04-02  bridged 9.10 ETH out", False),
]
HISTORY_SUMMARY = "first seen 2026-03-14 · 214 txs · 37 counterparties"

# ---- evidence panel -----------------------------------------------------------------------------
EVIDENCE_ID = "E-0142-07"
EVIDENCE_ROWS = [
    ("type", "native transfer", ""),
    ("from", FUNDER, "funder · cluster A"),
    ("to", SUBJECT, "subject"),
    ("value", "12.50 ETH", ""),
    ("tx", "0x7be2c4f1…9a19d4c0", ""),
    ("block", "21,804,113", ""),
    ("timestamp", "2026-03-14 09:41:27 UTC", ""),
    ("source", "public chain data · tx receipt", ""),
]
