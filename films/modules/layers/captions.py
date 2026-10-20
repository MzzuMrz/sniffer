"""Step caption and its index line ("03 / 09 · Token security · 2 to review"), morphing on each downbeat."""
from config import GRAY, WHITE
from motion import morph
from timeline import CAPTION_GRID, CAPTION_INTRO, MODULES, T_GRID, T_LOCKUP, T_PASTE, b

ACTIVE = (T_PASTE, T_LOCKUP + 0.3)
SIZE = 40
POS = (120, 150)
INDEX_POS = (122, 124)

STEPS = [(T_PASTE, CAPTION_INTRO, "threadline · new case")]
STEPS += [(b(start), cap, f"{k + 1:02d} / 09 · {name} · {count}")
          for k, (_id, name, cap, count, start, _len) in enumerate(MODULES)]
STEPS += [(T_GRID, CAPTION_GRID, "09 / 09 · every module, one case")]


def _state(t):
    prev_text, prev_idx, seq, idx = "", "", None, None
    for i, (t0, text, index) in enumerate(STEPS):
        if t >= t0:
            seq = morph(prev_text, text, t, t0, 0.3, seed=50 + i, rate=24)
            idx = morph(prev_idx, index, t, t0, 0.25, seed=80 + i, rate=24)
        prev_text, prev_idx = text, index
    if t >= T_LOCKUP:
        seq = morph(STEPS[-1][1], "", t, T_LOCKUP, 0.2, seed=70)
        idx = morph(STEPS[-1][2], "", t, T_LOCKUP, 0.2, seed=71)
    return seq, idx


def draw(c, t):
    seq, idx = _state(t)
    if seq is None:
        return
    c.seq(idx, INDEX_POS[0], INDEX_POS[1], 15, GRAY)
    c.seq(seq, POS[0], POS[1], SIZE, WHITE, "m")


def events():
    return [(t0, "type", {"dur": 0.3, "n": 12, "level": 0.8}) for t0, _, _ in STEPS]
