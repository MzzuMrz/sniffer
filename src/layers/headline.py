"""Opening headlines: resolve, morph into the second line, rise to the top, dissolve for the name."""
from canvas import centered_x, centered_y, text_width
from config import WHITE
from glyphs import line_box
from motion import ease_in_out, lerp, morph, progress
from timeline import HEADLINE_1, HEADLINE_2, T_HEADLINE_IN, T_MORPH, T_NAME, T_TILE

ACTIVE = (T_HEADLINE_IN, T_NAME + 0.4)
SIZE = 50
CENTER_Y = 540
TOP_Y = 150

_n = max(len(HEADLINE_1), len(HEADLINE_2))
_pad = (_n - len(HEADLINE_2)) // 2
H1 = HEADLINE_1.ljust(_n)
H2 = (" " * _pad + HEADLINE_2).ljust(_n)
X = centered_x(H1, SIZE, 960)


def center_y(t):
    return lerp(CENTER_Y, TOP_Y, ease_in_out(progress(t, T_TILE, 0.55)))


def rect(which):
    """Bounding box of headline 1 (centre) or headline 2 (top), used by the bracket track."""
    if which == 1:
        return X - 30, CENTER_Y - 44, text_width(HEADLINE_1, SIZE) + 60, 88
    x = centered_x(HEADLINE_2, SIZE, 960)
    return x - 30, TOP_Y - 44, text_width(HEADLINE_2, SIZE) + 60, 88


def draw(c, t):
    if t < T_MORPH:
        seq = morph("", H1, t, T_HEADLINE_IN, 0.75, seed=11)
    elif t < T_NAME:
        seq = morph(H1, H2, t, T_MORPH, 0.5, seed=12)
    else:
        seq = morph(H2, "", t, T_NAME, 0.35, seed=13)
    cy = center_y(t)
    y = centered_y(SIZE, cy)
    # Black plate keeps the line legible over the scattered windows.
    used = [i for i, (ch, _) in enumerate(seq) if ch != " "]
    if used:
        x0 = X + used[0] * SIZE * 0.6
        x1 = X + (used[-1] + 1) * SIZE * 0.6
        c.clear(x0 - 30, y - 16, x1 - x0 + 60, line_box(SIZE) + 32)
    c.seq(seq, X, y, SIZE, WHITE, "m")


def events():
    return [(T_HEADLINE_IN, "type", {"dur": 0.75, "n": 22, "level": 1.0}),
            (T_MORPH, "type", {"dur": 0.5, "n": 18, "level": 1.0}),
            (T_NAME, "type", {"dur": 0.35, "n": 10, "level": 0.7})]
