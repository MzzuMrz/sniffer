"""App chrome during the case: small wordmark, breadcrumb, the scene's source line and a standing disclaimer."""
import pixelfont
from config import DIM, FAINT, GRAY
from data import DISCLAIMER, MINT_SHORT, SOURCES
from motion import fade, morph, resolve
from timeline import T_COURT, T_EVIDENCE, T_HOLDERS, T_LOCKUP, T_PASTE, T_THREAD, WORDMARK

ACTIVE = (T_PASTE, T_LOCKUP + 0.2)
SIZE = 15
ADV = 9
CRUMB = f"/  case $MELANIA  /  mint {MINT_SHORT}"
RIGHT = "public data · read-only"
SOURCE_STEPS = [(T_PASTE, SOURCES["paste"]), (T_HOLDERS, SOURCES["holders"]), (T_THREAD, SOURCES["thread"]),
                (T_EVIDENCE, SOURCES["thread"]), (T_COURT, SOURCES["court"])]


def _source(t):
    prev, seq = "", None
    for i, (t0, text) in enumerate(SOURCE_STEPS):
        if t >= t0:
            seq = morph(prev, text, t, t0, 0.4, seed=1100 + i)
        prev = text
    return seq


def draw(c, t):
    t0 = ACTIVE[0]
    a = fade(t, t0, 0.3, T_LOCKUP, 0.15)
    pixelfont.draw(c, WORDMARK, 80, 42, 3, GRAY * a)
    c.seq(resolve(CRUMB, t, t0, 0.4, 1120), 312, 46, SIZE, GRAY * a)
    c.seq(resolve(RIGHT, t, t0 + 0.1, 0.4, 1121), 1840 - len(RIGHT) * ADV, 46, SIZE, DIM * a)
    c.hdots(80, 1840, 96, FAINT * a)
    c.hdots(80, 1840, 1000, FAINT * a)
    seq = _source(t)
    if seq:
        c.seq(seq, 80, 1024, SIZE, DIM * 1.15 * a)
    c.seq(resolve(DISCLAIMER, t, t0 + 0.2, 0.4, 1122), 1840 - len(DISCLAIMER) * ADV, 1024, SIZE, DIM * 1.15 * a)


def events():
    return [(t0, "type", {"dur": 0.4, "n": 8, "level": 0.4}) for t0, _ in SOURCE_STEPS]
