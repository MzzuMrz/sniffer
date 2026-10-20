"""Final lockup: scattered characters assemble into the mark, then wordmark and tagline settle and hold."""
import logo
import pixelfont
from canvas import centered_x
from config import DIM, GRAY, WHITE
from data import CREDITS
from glyphs import advance, line_box
from motion import ease_in_out, fade, lerp, noise_char, progress, resolve, rnd
from timeline import T_END, T_LOCKUP, T_LOCKUP_SETTLED, TAGLINE, WORDMARK

ACTIVE = (T_LOCKUP, T_END + 1)
S = T_LOCKUP

CW, CH = 11, 16                        # mark cell, px
MARK_SIZE = CW / 0.6                   # font size whose advance is exactly one cell
MARK_W, MARK_H = logo.COLS * CW, logo.ROWS * CH
MARK_POS = (960 - MARK_W / 2, 196)
WM_PITCH = 7
WM_W, WM_H = pixelfont.size(WORDMARK)
WM_POS = (960 - WM_W * WM_PITCH / 2, MARK_POS[1] + MARK_H + 58)
TAG_SIZE = 25
TAG_Y = WM_POS[1] + WM_H * WM_PITCH + 40
MARK_RECT = (MARK_POS[0] - 6, MARK_POS[1] - 6, MARK_W + 12, MARK_H + 12)
T_TAGLINE = S + 0.98
T_CREDITS = S + 1.6


def _targets():
    """Every particle: (kind, char, target x, target y). Mark cells first, then wordmark pixels."""
    off_x = (CW - advance(MARK_SIZE)) / 2
    off_y = (CH - line_box(MARK_SIZE)) / 2
    out = [("mark", ch, MARK_POS[0] + c * CW + off_x, MARK_POS[1] + r * CH + off_y) for c, r, ch in logo.cells()]
    out += [("px", "", WM_POS[0] + c * WM_PITCH, WM_POS[1] + r * WM_PITCH) for c, r in pixelfont.cells(WORDMARK)]
    return out


TARGETS = _targets()


def _timing(k, kind):
    start = S + 0.08 + (0.42 if kind == "mark" else 0.55) * rnd(k, 9)
    return start, 0.62


def draw(c, t):
    appear = progress(t, S, 0.14)
    px_size = WM_PITCH - round(WM_PITCH * 0.1)
    for k, (kind, ch, tx, ty) in enumerate(TARGETS):
        t0, dur = _timing(k, kind)
        m = ease_in_out(progress(t, t0, dur))
        if m >= 1:
            if kind == "mark":
                c.char(ch, tx, ty, MARK_SIZE, WHITE, "m")
            else:
                c.square(tx, ty, px_size, WHITE)
            continue
        sx = 60 + rnd(k, 11) * 1800
        sy = 60 + rnd(k, 12) * 960
        x, y = lerp(sx, tx, m), lerp(sy, ty, m)
        level = lerp(0.42, 0.85, m) * appear
        c.char(noise_char(k, int(t * 14)), x, y, 15 if kind == "px" else MARK_SIZE, level, "m")
    if t >= T_TAGLINE:
        x = centered_x(TAGLINE, TAG_SIZE, 960)
        c.seq(resolve(TAGLINE, t, T_TAGLINE, 0.3, 700), x, TAG_Y, TAG_SIZE, GRAY * 1.15)
    if t >= T_CREDITS:
        c.seq(resolve(CREDITS, t, T_CREDITS, 0.4, 710), centered_x(CREDITS, 15, 960), 1024, 15, DIM * 1.15)


def settled_time():
    """Latest moment anything in the lockup still moves; must be <= T_LOCKUP_SETTLED."""
    last = max(sum(_timing(k, kind)) for k, (kind, *_rest) in enumerate(TARGETS))
    return max(last, T_TAGLINE + 0.3)


def events():
    return [(S, "gather", {"dur": settled_time() - S}),
            (S + 0.75, "type", {"dur": 0.4, "n": 20, "level": 0.5}),
            (T_TAGLINE, "type", {"dur": 0.3, "n": 10, "level": 0.6}),
            (T_CREDITS, "type", {"dur": 0.4, "n": 10, "level": 0.35}),
            (settled_time() - 0.12, "final", {})]
