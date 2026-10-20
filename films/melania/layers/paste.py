"""01 · Paste a contract: the mint is typed in and resolves into what the chain itself says."""
from canvas import text_width
from config import DIM, FAINT, GRAY, WHITE
from data import MINT, TOKEN_ROWS
from glyphs import advance
from layers.common import draw_box
from motion import fade, progress, resolve
from timeline import T_HOLDERS, T_PASTE

S = T_PASTE
ACTIVE = (S, T_HOLDERS + 0.01)
SIZE = 25
ADV = advance(SIZE)
COLS = len(MINT) + 8
BOX = (960 - COLS * ADV / 2, 300)
LH = 34
T_TYPE = S + 0.3
TYPE_RATE = 42
T_ROWS = T_TYPE + len(MINT) / TYPE_RATE + 0.2
RS = 20
RX, RY, RSTEP = BOX[0] + 2 * ADV, 450, 46
TAG = "[ verified onchain ]"


def box_rect():
    return BOX[0], BOX[1], COLS * ADV, 3 * LH


def token_rect():
    return RX - 10, RY - 8, text_width("token        $MELANIA", RS) + 20, 40


def draw(c, t):
    a = fade(t, S, 0.15, T_HOLDERS - 0.2, 0.2)
    if a <= 0:
        return
    draw_box(c, BOX[0], BOX[1], COLS, 3, DIM * a, size=SIZE, lh=LH)
    n = min(len(MINT), int(max(0.0, t - T_TYPE) * TYPE_RATE))
    c.char(">", BOX[0] + 2 * ADV, BOX[1] + LH, SIZE, GRAY * a)
    c.text(MINT[:n], BOX[0] + 4 * ADV, BOX[1] + LH, SIZE, WHITE * a)
    if n < len(MINT) or int(t * 3) % 2 == 0:
        c.char("_", BOX[0] + (4 + n) * ADV, BOX[1] + LH, SIZE, GRAY * a)
    if t < T_ROWS:
        return
    for j, (key, value, note) in enumerate(TOKEN_ROWS):
        t_in = T_ROWS + 0.07 * j
        y = RY + j * RSTEP
        c.seq(resolve(key, t, t_in, 0.25, 600 + j), RX, y, RS, GRAY * a)
        c.seq(resolve(value, t, t_in + 0.04, 0.3, 620 + j), RX + 13 * advance(RS), y, RS, WHITE * a,
              "m" if j == 0 else "r")
        if note:
            c.seq(resolve(note, t, t_in + 0.1, 0.3, 640 + j), RX + 28 * advance(RS), y, RS, GRAY * a)
    x_end = BOX[0] + COLS * ADV - 2 * ADV
    c.seq(resolve(TAG, t, T_ROWS + 0.3, 0.3, 660), x_end - text_width(TAG, 15), RY + 4, 15, GRAY * a)
    c.hdots(RX, x_end, RY + len(TOKEN_ROWS) * RSTEP + 6, FAINT * a * progress(t, T_ROWS + 0.4, 0.3))


def events():
    return [(T_TYPE, "type", {"dur": len(MINT) / TYPE_RATE, "n": len(MINT), "level": 0.7}),
            (T_ROWS, "data", {"dur": 0.5, "level": 0.6}),
            (T_ROWS + 0.3, "lock", {"level": 0.6})]
