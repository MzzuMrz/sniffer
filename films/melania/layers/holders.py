"""02 · Compare the allocation: what the token site published vs what Bubblemaps reported."""
from config import DIM, FAINT, GRAY, WHITE
from data import OFFICIAL, REPORTED
from glyphs import advance
from motion import ease_out, fade, progress, resolve
from timeline import T_HOLDERS, T_THREAD

S = T_HOLDERS
ACTIVE = (S, T_THREAD + 0.01)
SIZE = 20
ADV = advance(SIZE)                    # 12 px
BAR_CHARS = 40                         # 100 %
COLS_X = (120, 1000)
HEAD_Y = 300
ROW_Y, ROW_STEP = 380, 50
T_LEFT = S + 0.25
T_RIGHT = S + 1.2
T_NOTE = S + 2.0
HEADS = [("official allocation", "token site, Jan 2025"), ("reported holdings", "Bubblemaps, Apr 2025")]
NOTE = "Bubblemaps: wallets linked to the team held 92% of supply."


def bar_x(col):
    return COLS_X[col] + 14 * ADV


def key_rect():
    return bar_x(1) - 12, ROW_Y - 10, (BAR_CHARS * 0.92 + 6) * ADV + 24, 44


def _bar(c, x, y, pct, k, a):
    n = pct / 100 * BAR_CHARS * k
    full = int(n)
    c.text("#" * full, x, y, SIZE, a, "m")
    if n - full > 0.5:
        c.char("+", x + full * ADV, y, SIZE, a, "m")


def _column(c, t, col, rows, t0, tone, a):
    x = COLS_X[col]
    head, sub = HEADS[col]
    c.seq(resolve(head, t, t0, 0.3, 700 + col), x, HEAD_Y, SIZE, WHITE * a, "m")
    c.seq(resolve(sub, t, t0 + 0.05, 0.3, 710 + col), x, HEAD_Y + 32, 15, GRAY * a)
    c.hdots(x, x + 64 * ADV, HEAD_Y + 62, FAINT * a)
    for j, (label, pct) in enumerate(rows):
        t_in = t0 + 0.15 + 0.08 * j
        y = ROW_Y + j * ROW_STEP
        lvl = tone if j == 0 or col == 0 else DIM
        c.seq(resolve(label, t, t_in, 0.25, 720 + 10 * col + j), x, y, SIZE, GRAY * a)
        k = ease_out(progress(t, t_in + 0.1, 0.5))
        _bar(c, bar_x(col), y, pct, k, lvl * a)
        if k > 0.6:
            c.seq(resolve(f"{pct}%", t, t_in + 0.4, 0.2, 740 + 10 * col + j),
                  bar_x(col) + (pct / 100 * BAR_CHARS + 2) * ADV, y, SIZE, lvl * a)


def draw(c, t):
    a = fade(t, S, 0.1, T_THREAD - 0.2, 0.2)
    if a <= 0:
        return
    _column(c, t, 0, OFFICIAL, T_LEFT, GRAY, a)
    if t > T_RIGHT:
        _column(c, t, 1, REPORTED, T_RIGHT, WHITE, a)
    if t > T_NOTE:
        c.seq(resolve(NOTE, t, T_NOTE, 0.4, 760), COLS_X[1], ROW_Y + 2 * ROW_STEP + 30, SIZE, GRAY * a)


def events():
    return [(T_LEFT, "data", {"dur": 0.7, "level": 0.5}),
            (T_RIGHT, "data", {"dur": 0.6, "level": 0.7}),
            (T_RIGHT + 0.6, "lock", {"level": 0.9}),
            (T_NOTE, "type", {"dur": 0.4, "n": 14, "level": 0.6})]
