"""Demo captions and their index, morphing from one to the next on the beat."""
from config import GRAY, WHITE
from motion import morph
from timeline import CAPTION_EVIDENCE, CAPTIONS, DEMOS, T_EVIDENCE, T_LOCKUP

ACTIVE = (DEMOS[0], T_LOCKUP + 0.3)
SIZE = 40
POS = (120, 150)
INDEX_POS = (122, 124)

_STEPS = list(zip(DEMOS + [T_EVIDENCE], CAPTIONS + [CAPTION_EVIDENCE],
                  [f"0{i + 1} / 04" for i in range(4)] + ["evidence"]))


def _state(t):
    prev_text, prev_idx, seq, idx = "", "", None, None
    for i, (t0, text, index) in enumerate(_STEPS):
        if t >= t0:
            seq = morph(prev_text, text, t, t0, 0.45, seed=50 + i)
            idx = morph(prev_idx, index, t, t0, 0.3, seed=60 + i)
        prev_text, prev_idx = text, index
    if t >= T_LOCKUP:
        last_text, last_idx = _STEPS[-1][1], _STEPS[-1][2]
        seq = morph(last_text, "", t, T_LOCKUP, 0.2, seed=70)
        idx = morph(last_idx, "", t, T_LOCKUP, 0.2, seed=71)
    return seq, idx


def draw(c, t):
    seq, idx = _state(t)
    if seq is None:
        return
    c.seq(idx, INDEX_POS[0], INDEX_POS[1], 15, GRAY)
    c.seq(seq, POS[0], POS[1], SIZE, WHITE, "m")


def events():
    return [(t0, "type", {"dur": 0.45, "n": 14, "level": 0.9}) for t0, _, _ in _STEPS]
