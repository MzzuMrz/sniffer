"""The 'threadline' pixel wordmark: resolves at centre from characters, then becomes the app header."""
import pixelfont
from config import DIM, WHITE
from motion import ease_in_out, lerp, noise_char, progress, rnd
from timeline import T_LOCKUP, T_NAME, T_TO_HEADER, WORDMARK

ACTIVE = (T_NAME, T_LOCKUP + 0.2)
CELLS = pixelfont.cells(WORDMARK)
PW, PH = pixelfont.size(WORDMARK)

BIG_PITCH = 10
BIG_POS = (960 - PW * BIG_PITCH / 2, 540 - PH * BIG_PITCH / 2)
HEADER_PITCH = 3
HEADER_POS = (80, 42)
RECT = (BIG_POS[0] - 34, BIG_POS[1] - 34, PW * BIG_PITCH + 68, PH * BIG_PITCH + 68)


def _resolve_time(k):
    return T_NAME + 0.1 + 0.5 * rnd(k, 77)


def draw(c, t):
    m = ease_in_out(progress(t, T_TO_HEADER, 0.5))
    pitch = lerp(BIG_PITCH, HEADER_PITCH, m)
    x0, y0 = lerp(BIG_POS[0], HEADER_POS[0], m), lerp(BIG_POS[1], HEADER_POS[1], m)
    a = 1 - progress(t, T_LOCKUP, 0.15)
    gap = 0.1 if pitch >= 4 else 0.0
    size = pitch - round(pitch * gap)
    for k, (cx, cy) in enumerate(CELLS):
        r = _resolve_time(k)
        if t < r - 0.2:
            continue
        x, y = x0 + cx * pitch, y0 + cy * pitch
        if t < r:
            c.char(noise_char(k, int(t * 18)), x - 1, y - 6, 15, DIM * 1.4 * a)
        else:
            c.square(x, y, size, WHITE * a)


def events():
    return [(T_NAME + 0.1, "type", {"dur": 0.5, "n": 26, "level": 0.8}),
            (T_NAME + 0.62, "lock", {"level": 1.0}),
            (T_TO_HEADER, "whoosh", {"dur": 0.5})]
