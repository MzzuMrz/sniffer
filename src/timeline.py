"""Scene timing, locked to the 110 BPM grid. Video layers and the score both read from here."""
from config import BEAT, DURATION


def b(n):
    """Time in seconds of beat n (beat 0 = first downbeat)."""
    return n * BEAT


T_HEADLINE_IN = b(1)       # 0.55  "Research shouldn't take twelve tabs."
T_MORPH = b(9)             # 4.91  "Bring the pieces together."
T_TILE = b(10)             # 5.45  scattered windows organise into a grid
T_MERGE = b(12)            # 6.55  the grid collapses into one workspace
T_NAME = b(14)             # 7.64  threadline name reveal
T_TO_HEADER = b(17)        # 9.27  name moves into the app header
DEMOS = [b(18), b(23), b(28), b(33)]   # 9.82 / 12.55 / 15.27 / 18.00
DEMO_LEN = b(5)            # 2.73 s per demonstration
T_EVIDENCE = b(38)         # 20.73 "Follow the evidence."
T_LOCKUP = b(47)           # 25.64 characters assemble into the logo
T_LOCKUP_SETTLED = 26.95   # every character final from here: 3.05 s static hold
T_END = DURATION

HEADLINE_1 = "Research shouldn't take twelve tabs."
HEADLINE_2 = "Bring the pieces together."
CAPTIONS = [
    "Map holder connections.",
    "Trace the deployer.",
    "Check token permissions.",
    "Explore the public history.",
]
CAPTION_EVIDENCE = "Follow the evidence."
TAGLINE = "Onchain research, in one place."
WORDMARK = "threadline"
