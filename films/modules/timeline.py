"""Timing on the 128 BPM grid: 30 bars of 1.875 s. Every module owns two bars (summary four) and lands on a downbeat.

Modules are authored at one bar each and played STRETCH times slower (layers/modules.py warps their clock),
so reveals land on 8ths instead of 16ths and everything stays on screen twice as long.
"""
from config import BEAT, DURATION


def b(n):
    return n * BEAT


STRETCH = 2

T_PASTE = b(1)          # 0.47  the mint is typed
T_RESOLVE = b(10)       # 4.69  "resolving 9 modules" fills toward the drop
T_DROP_A = b(16)        # 7.50  first drop, module 01
T_BREAK = b(64)         # 30.00 research summary over four bars, no kick
T_DROP_B = b(80)        # 37.50 second drop
T_GRID = b(96)          # 45.00 all nine modules as a 3x3 grid
T_LOCKUP = b(104)       # 48.75 grid collapses, the mark assembles across two bars
T_HIT = b(112)          # 52.50 the mark locks on the downbeat
T_END = DURATION        # 56.25 two bars of hold

# (id, name, caption, count, authored length in beats)
_MODULES = [
    ("overview", "Token overview", "Read the token.", "3 findings", 4),
    ("holders", "Holder connections", "Map the holders.", "1 cluster", 4),
    ("security", "Token security", "Check the authorities.", "2 to review", 4),
    ("deployer", "Deployer research", "Trace the deployer.", "4 launches", 4),
    ("funding", "Funding trace", "Follow the money.", "2 open ends", 4),
    ("social", "Social history", "Read the history.", "3 renames", 4),
    ("summary", "Research summary", "Separate fact from suspicion.", "5 to check", 8),
    ("watchlists", "Watchlists & alerts", "Watch what changes.", "4 alerts", 4),
    ("cases", "Saved investigations", "Save the case.", "3 cases", 4),
]


def _place(first_beat):
    """(id, name, caption, count, start beat, played length in beats), back to back from the first drop."""
    out, beat = [], first_beat
    for mid, name, cap, count, length in _MODULES:
        out.append((mid, name, cap, count, beat, length * STRETCH))
        beat += length * STRETCH
    return out


MODULES = _place(16)


def module_span(mid):
    for k, (i, *_rest, start, length) in enumerate(MODULES):
        if i == mid:
            return b(start), b(start + length), k
    raise KeyError(mid)


CAPTION_INTRO = "Paste a contract."
CAPTION_GRID = "9 modules. One thread."
TAGLINE = "Onchain research, in one place."
WORDMARK = "threadline"
