"""Bars 1-2: the mint is typed into an empty prompt, then nine modules resolve in 16ths into the drop."""
from canvas import centered_x, text_width
from config import DIM, FAINT, GRAY, WHITE
from data import MINT, NOTICE
from glyphs import advance
from layers.common import draw_box
from motion import noise_char, progress, resolve
from timeline import MODULES, T_DROP_A, T_PASTE, T_RESOLVE, b

ACTIVE = (0.0, T_DROP_A)
SIZE = 25
ADV = advance(SIZE)
COLS = len(MINT) + 8
BOX = (960 - COLS * ADV / 2, 420)
LH = 34
T_TYPE = T_PASTE + 0.15
TYPE_RATE = len(MINT) / (T_RESOLVE - T_TYPE - 0.25)
STEP = (T_DROP_A - T_RESOLVE - b(0.25)) / len(MODULES)
PROG_Y = BOX[1] + 3 * LH + 60


def box_rect():
    return BOX[0], BOX[1], COLS * ADV, 3 * LH


def _resolving(c, t):
    done = min(len(MODULES), int((t - T_RESOLVE) / STEP) + 1)
    bar = "[" + "#" * done + "." * (len(MODULES) - done) + "]"
    head = "resolving modules "
    x = 960 - text_width(head + bar + "  09 / 09", 20) / 2
    c.text(head, x, PROG_Y, 20, GRAY)
    c.text(bar, x + text_width(head, 20), PROG_Y, 20, WHITE, "m")
    c.text(f"  {done:02d} / 09", x + text_width(head + bar, 20), PROG_Y, 20, GRAY)
    name = MODULES[done - 1][1]
    flick = "".join(noise_char(i, int(t * 30)) if progress(t, T_RESOLVE + (done - 1) * STEP, STEP * 0.6) < 1
                    else ch for i, ch in enumerate(name))
    c.text(flick, 960 - text_width(name, 20) / 2, PROG_Y + 48, 20, DIM * 1.4)


def draw(c, t):
    draw_box(c, BOX[0], BOX[1], COLS, 3, DIM, size=SIZE, lh=LH)
    n = min(len(MINT), int(max(0.0, t - T_TYPE) * TYPE_RATE))
    c.char(">", BOX[0] + 2 * ADV, BOX[1] + LH, SIZE, GRAY)
    c.text(MINT[:n], BOX[0] + 4 * ADV, BOX[1] + LH, SIZE, WHITE)
    if n < len(MINT) or int(t * 4) % 2 == 0:
        c.char("_", BOX[0] + (4 + n) * ADV, BOX[1] + LH, SIZE, GRAY)
    hint = "paste a token mint, a wallet or an account"
    c.seq(resolve(hint, t, 0.05, 0.4, 1300), centered_x(hint, 15, 960), BOX[1] - 40, 15, DIM)
    c.seq(resolve(NOTICE, t, 0.2, 0.4, 1301), centered_x(NOTICE, 15, 960), 1024, 15, FAINT * 1.6)
    if t >= T_RESOLVE:
        _resolving(c, t)


def events():
    ev = [(T_TYPE, "type", {"dur": len(MINT) / TYPE_RATE, "n": len(MINT), "level": 0.7})]
    ev += [(T_RESOLVE + k * STEP, "blip", {"i": k}) for k in range(len(MODULES))]
    return ev
