"""Sting timing on the 110 BPM grid: decode, ledger, lock on the downbeat, name, hold."""
from config import BEAT, DURATION


def b(n):
    return n * BEAT


T_DECODE = 0.3                 # cells start resolving out of noise
T_LEDGER = b(2)                # 1.09  brackets fill with addresses
T_LOCK = b(6)                  # 3.27  a top-down wave settles every cell into the mark
LOCK_WAVE = 0.45               # seconds for the wave to cross all 30 rows
T_HIT = T_LOCK + LOCK_WAVE     # last row locks: the downbeat
T_NAME = T_HIT + 0.1           # pixel wordmark pops in
T_TAGLINE = T_HIT + 0.65
T_FADE = DURATION - 0.5
T_END = DURATION

TAGLINE = "Onchain research, in one place."
WORDMARK = "threadline"
