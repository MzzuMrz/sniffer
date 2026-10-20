"""The ASCII mark: decodes from noise, streams the case addresses through its brackets, then locks solid."""
import logo
import pixelfont
from canvas import centered_x
from config import DIM, GRAY, WHITE
from glyphs import advance, line_box
from motion import fade, noise_char, progress, resolve, rnd
from timeline import (LOCK_WAVE, T_DECODE, T_END, T_FADE, T_HIT, T_LEDGER, T_LOCK, T_NAME, T_TAGLINE, TAGLINE,
                      WORDMARK)

ACTIVE = (0.0, T_END + 1)
CW, CH = 13, 19                        # mark cell, px (0.6875 aspect, like the reference)
SIZE = CW / 0.6                        # font size whose advance is exactly one cell
WM_PITCH = 8
WM_W, WM_H = pixelfont.size(WORDMARK)
TAG_SIZE = 25
GAP_WM, GAP_TAG = 52, 36
BLOCK_H = logo.ROWS * CH + GAP_WM + WM_H * WM_PITCH + GAP_TAG + line_box(TAG_SIZE)
MARK_POS = (960 - logo.COLS * CW / 2, round((1080 - BLOCK_H) / 2))
WM_POS = (960 - WM_W * WM_PITCH / 2, MARK_POS[1] + logo.ROWS * CH + GAP_WM)
TAG_Y = WM_POS[1] + WM_H * WM_PITCH + GAP_TAG
SQ = (11, 19, 15, 26)                  # evidence square rows/cols, inclusive: it never streams
TAPE = ("5Lf1qK8vR3mXwT7pZcN2hJ6bYdE4sGa9F3D3a9WkP7tQ2xVn5RbM8cL4yH6jZu7e2c9cTe3NqB5vK8wX2mR7pL4hY6dZs4b7W"
        "7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump")
OFF_X = (CW - advance(SIZE)) / 2
OFF_Y = (CH - line_box(SIZE)) / 2
CELLS = logo.cells()
WM_CELLS = pixelfont.cells(WORDMARK)


def _streams(c, r, ch):
    in_sq = SQ[0] <= r <= SQ[1] and SQ[2] <= c <= SQ[3]
    return ch == "#" and not in_sq


def _glyph(k, c, r, ch, t):
    """(char, level) for one mark cell at time t."""
    t_in = T_DECODE + 0.85 * rnd(k, 31)
    if t < t_in:
        return noise_char(k, int(t * 18)), (GRAY if t > t_in - 0.3 else DIM)
    t_lock = T_LOCK + LOCK_WAVE * r / (logo.ROWS - 1)
    if t >= t_lock or not _streams(c, r, ch) or t < T_LEDGER + 0.4 * rnd(r, 7):
        return ch, WHITE
    step = int(t * (3 + r % 3))
    i = (c + r * 11 + step * (1 if r % 2 else -1)) % len(TAPE)
    return TAPE[i], GRAY if rnd(r, step, c) < 0.12 else WHITE


def draw(c, t):
    a = 1 - progress(t, T_FADE, T_END - T_FADE)
    if a <= 0:
        return
    for k, (col, row, ch) in enumerate(CELLS):
        if t < T_DECODE:
            continue
        g, lvl = _glyph(k, col, row, ch, t)
        c.char(g, MARK_POS[0] + col * CW + OFF_X, MARK_POS[1] + row * CH + OFF_Y, SIZE, lvl * a, "m")
    if t >= T_NAME:
        s = WM_PITCH - round(WM_PITCH * 0.1)
        for k, (col, row) in enumerate(WM_CELLS):
            if t >= T_NAME + 0.35 * rnd(k, 51):
                c.square(WM_POS[0] + col * WM_PITCH, WM_POS[1] + row * WM_PITCH, s, WHITE * a)
    if t >= T_TAGLINE:
        c.seq(resolve(TAGLINE, t, T_TAGLINE, 0.35, 61), centered_x(TAGLINE, TAG_SIZE, 960), TAG_Y, TAG_SIZE,
              GRAY * 1.15 * a)


def events():
    return [(T_DECODE, "data", {"dur": 0.9, "level": 0.55}),
            (T_LEDGER, "type", {"dur": T_LOCK - T_LEDGER, "n": 40, "level": 0.35}),
            (T_LOCK, "gather", {"dur": LOCK_WAVE}),
            (T_HIT - 0.04, "final", {}),
            (T_NAME, "data", {"dur": 0.35, "level": 0.5}),
            (T_TAGLINE, "type", {"dur": 0.35, "n": 12, "level": 0.6})]
