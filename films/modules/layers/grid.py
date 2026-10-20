"""Bar 13: the nine modules as a 3x3 grid of windows, opening in 16ths, then breaking into the mark's particles."""
from config import FAINT
from layers.common import WIN_ADV, WIN_LH, draw_window
from motion import progress
from timeline import MODULES, T_GRID, T_LOCKUP, b

ACTIVE = (T_GRID, T_LOCKUP + 0.05)
COLS, ROWS = 56, 6
BOX_W, BOX_H = COLS * WIN_ADV, ROWS * WIN_LH
GAP_X, GAP_Y = 84, 70
Y_TOP = 330
ANSWERS = {
    "overview": "What is this token, what do we know?",
    "holders": "Who holds it, which wallets are related?",
    "security": "What can its authorities still change?",
    "deployer": "Who created it, what else did they launch?",
    "funding": "Where did the money come from and go?",
    "social": "Which accounts are linked, what did they say?",
    "summary": "What is established, suspected, missing?",
    "watchlists": "What changed since you last looked?",
    "cases": "Where are my notes, sources and snapshots?",
}


def _pos(k):
    return 120 + (k % 3) * (BOX_W + GAP_X), Y_TOP + (k // 3) * (BOX_H + GAP_Y)


def draw(c, t):
    fade_out = 1 - progress(t, T_LOCKUP - b(1), b(1))
    for k, (mid, name, _cap, count, _s, _l) in enumerate(MODULES):
        x, y = _pos(k)
        lines = [ANSWERS[mid], "", count]
        draw_window(c, x, y, COLS, ROWS, f"{k + 1:02d} {name}", lines, t, T_GRID + 0.03 + k * b(0.5), fade_out, 40 + k)
    if t > T_GRID + b(5):
        c.hdots(120, 1800, Y_TOP - 30, FAINT * fade_out)


def events():
    ev = [(T_GRID + 0.03 + k * b(0.5), "blip", {"i": k}) for k in range(len(MODULES))]
    return ev + [(T_LOCKUP - b(1), "whoosh", {"dur": b(1)})]
