"""Scene timing on the 110 BPM grid. Video layers and the score both read from here."""
from config import BEAT, DURATION


def b(n):
    return n * BEAT


T_HOOK = b(1)          # 0.55  "64 seconds early."
T_PASTE = b(10)        # 5.45  the mint is pasted
T_HOLDERS = b(16)      # 8.73  official allocation vs reported
T_THREAD = b(23)       # 12.55 sniper -> bridge -> LIBRA creator
T_EVIDENCE = b(33)     # 18.00 evidence panel
T_COURT = b(40)        # 21.82 the court record
T_LOCKUP = b(48)       # 26.18 mark assembles
T_LOCKUP_SETTLED = T_LOCKUP + 1.31
T_END = DURATION
SCENE_BEATS = [10, 16, 23, 33, 40]

CAPTIONS = [
    (T_PASTE, "Paste a contract.", "01 / 04"),
    (T_HOLDERS, "Compare the allocation.", "02 / 04"),
    (T_THREAD, "Follow the funding.", "03 / 04"),
    (T_EVIDENCE, "Same funder. Second token.", "04 / 04"),
    (T_COURT, "Read the record.", "context"),
]
TAGLINE = "Onchain research, in one place."
WORDMARK = "threadline"
