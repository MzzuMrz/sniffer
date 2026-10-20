"""Final lockup: particles assemble into the mark across one bar and lock on the downbeat, then the tagline."""
import logo
import pixelfont
from canvas import centered_x
from config import DIM, GRAY, WHITE
from data import NOTICE
from glyphs import advance, line_box
from motion import ease_in_out, lerp, noise_char, progress, resolve, rnd
from timeline import T_END, T_HIT, T_LOCKUP, TAGLINE, WORDMARK

ACTIVE = (T_LOCKUP, T_END + 1)
S = T_LOCKUP

CW, CH = 11, 16
MARK_SIZE = CW / 0.6
MARK_W, MARK_H = logo.COLS * CW, logo.ROWS * CH
MARK_POS = (960 - MARK_W / 2, 196)
WM_PITCH = 7
WM_W, WM_H = pixelfont.size(WORDMARK)
WM_POS = (960 - WM_W * WM_PITCH / 2, MARK_POS[1] + MARK_H + 58)
TAG_SIZE = 25
TAG_Y = WM_POS[1] + WM_H * WM_PITCH + 40
TAG_W = len(TAGLINE) * advance(TAG_SIZE)
LOCKUP_RECT = (960 - TAG_W / 2 - 10, MARK_POS[1] - 10, TAG_W + 20, TAG_Y + 40 - MARK_POS[1])
T_TAGLINE = T_HIT + 0.35
T_NOTICE = T_HIT + 1.0
TRAVEL = 1.6


def _targets():
    off_x = (CW - advance(MARK_SIZE)) / 2
    off_y = (CH - line_box(MARK_SIZE)) / 2
    out = [("mark", ch, MARK_POS[0] + c * CW + off_x, MARK_POS[1] + r * CH + off_y) for c, r, ch in logo.cells()]
    out += [("px", "", WM_POS[0] + c * WM_PITCH, WM_POS[1] + r * WM_PITCH) for c, r in pixelfont.cells(WORDMARK)]
    return out


TARGETS = _targets()


def _start(k):
    """Every particle is home by the downbeat: start + TRAVEL <= T_HIT - 0.02."""
    return S + 0.08 + (T_HIT - S - TRAVEL - 0.1) * rnd(k, 9)


def draw(c, t):
    appear = progress(t, S, 0.12)
    px_size = WM_PITCH - round(WM_PITCH * 0.1)
    for k, (kind, ch, tx, ty) in enumerate(TARGETS):
        m = ease_in_out(progress(t, _start(k), TRAVEL))
        if m >= 1:
            if kind == "mark":
                c.char(ch, tx, ty, MARK_SIZE, WHITE, "m")
            else:
                c.square(tx, ty, px_size, WHITE)
            continue
        sx = 60 + rnd(k, 11) * 1800
        sy = 60 + rnd(k, 12) * 960
        x, y = lerp(sx, tx, m), lerp(sy, ty, m)
        c.char(noise_char(k, int(t * 16)), x, y, 15 if kind == "px" else MARK_SIZE, lerp(0.42, 0.85, m) * appear, "m")
    if t >= T_TAGLINE:
        c.seq(resolve(TAGLINE, t, T_TAGLINE, 0.3, 700), centered_x(TAGLINE, TAG_SIZE, 960), TAG_Y, TAG_SIZE,
              GRAY * 1.15)
    if t >= T_NOTICE:
        c.seq(resolve(NOTICE, t, T_NOTICE, 0.4, 710), centered_x(NOTICE, 15, 960), 1024, 15, DIM * 1.15)


def events():
    return [(S, "gather", {"dur": T_HIT - S}),
            (T_TAGLINE, "type", {"dur": 0.3, "n": 10, "level": 0.6}),
            (T_NOTICE, "type", {"dur": 0.4, "n": 8, "level": 0.3}),
            (T_HIT, "final", {})]
