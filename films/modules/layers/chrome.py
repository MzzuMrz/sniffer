"""App chrome: small wordmark and breadcrumb on top, the nine-module rail with a per-bar progress bar below."""
import pixelfont
from config import DIM, FAINT, GRAY, WHITE
from data import MINT_SHORT, NOTICE
from motion import fade, progress, resolve
from timeline import MODULES, T_DROP_A, T_LOCKUP, WORDMARK, b

ACTIVE = (T_DROP_A, T_LOCKUP + 0.2)
SIZE = 15
ADV = 9
CRUMB = f"/  case 0142  /  $GRAIN  /  mint {MINT_SHORT}"
RIGHT = "public data · read-only"
RAIL_Y = 1024
GAP = 3


def _rail(c, t, a):
    x = 80
    for k, (mid, _n, _c, _k, start, length) in enumerate(MODULES):
        s, e = b(start), b(start + length)
        label = f"{k + 1:02d} {mid}"
        level = WHITE if s <= t < e else GRAY if t >= e else FAINT * 1.6
        c.text(label, x, RAIL_Y, SIZE, level * a, "m" if s <= t < e else "r")
        if s <= t < e:
            n = int(len(label) * progress(t, s, e - s - 0.05) + 0.999)
            c.text("-" * n, x, RAIL_Y + 20, SIZE, WHITE * a)
        x += (len(label) + GAP) * ADV


def draw(c, t):
    t0 = ACTIVE[0]
    a = fade(t, t0, 0.1, T_LOCKUP, 0.15)
    pixelfont.draw(c, WORDMARK, 80, 42, 3, GRAY * a)
    c.seq(resolve(CRUMB, t, t0, 0.3, 1120), 312, 46, SIZE, GRAY * a)
    c.seq(resolve(RIGHT, t, t0 + 0.05, 0.3, 1121), 1840 - len(RIGHT) * ADV, 46, SIZE, DIM * a)
    c.hdots(80, 1840, 96, FAINT * a)
    c.hdots(80, 1840, 1000, FAINT * a)
    _rail(c, t, a)
    c.seq(resolve(NOTICE, t, t0 + 0.1, 0.3, 1122), 1840 - len(NOTICE) * ADV, RAIL_Y, SIZE, DIM * 1.15 * a)


def events():
    return []
