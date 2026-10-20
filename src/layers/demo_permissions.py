"""Demo 3 · Check token permissions: scattered characters fly into a terminal table, risky rows light up."""
from canvas import text_width
from config import DIM, GRAY, WHITE
from data import PERM_HEADER, PERM_ROWS, PERM_SUMMARY, PERM_WIDTHS
from glyphs import advance
from motion import ease_in_out, fade, lerp, noise_char, progress, resolve, rnd
from timeline import DEMO_LEN, DEMOS

D = DEMOS[2]
ACTIVE = (D, D + DEMO_LEN)
SIZE = 20
ADV = advance(SIZE)
TABLE_W = sum(PERM_WIDTHS) * ADV
X0 = 960 - TABLE_W / 2
Y_HEAD = 360
Y_ROW0 = 430
ROW_H = 46
T_HIGHLIGHT = D + 1.15
T_SUMMARY = D + 1.25
SEP_Y = Y_HEAD + 38
MINT_RECT = (X0 - 52, Y_ROW0 - 4, TABLE_W + 70, 40)


def _line(cells):
    return "".join(str(v).ljust(w) for v, w in zip(cells, PERM_WIDTHS))


def _particles():
    """(char, target x, target y, row index or -1 for header) for every non-space table character."""
    out = []
    rows = [(-1, _line(PERM_HEADER), Y_HEAD)]
    rows += [(i, _line(r[:5]), Y_ROW0 + i * ROW_H) for i, r in enumerate(PERM_ROWS)]
    for ri, line, y in rows:
        for ci, ch in enumerate(line):
            if ch != " ":
                out.append((ch, X0 + ci * ADV, y, ri))
    return out


PARTICLES = _particles()


def draw(c, t):
    a = fade(t, D, 0.01, D + DEMO_LEN - 0.2, 0.2)
    if a <= 0:
        return
    hl = progress(t, T_HIGHLIGHT, 0.25)
    for k, (ch, tx, ty, ri) in enumerate(PARTICLES):
        sx = 140 + rnd(k, 1) * 1640
        sy = 270 + rnd(k, 2) * 680
        t0 = D + 0.05 + 0.5 * rnd(k, 3)
        m = ease_in_out(progress(t, t0, 0.55))
        x, y = lerp(sx, tx, m), lerp(sy, ty, m)
        if m < 1:
            c.char(noise_char(k, int(t * 16)), x, y, SIZE, (0.3 + 0.35 * m) * a)
            continue
        if ri < 0:
            level = GRAY
        else:
            risky = PERM_ROWS[ri][5]
            level = lerp(0.72, WHITE if risky else 0.45, hl)
        c.char(ch, x, y, SIZE, level * a)
    c.hdots(X0, X0 + TABLE_W - ADV, SEP_Y,DIM * a * fade(t, D + 0.6, 0.3), step=8, size=2)
    for i, row in enumerate(PERM_ROWS):
        if row[5] and hl > 0:
            c.char("!", X0 - 36, Y_ROW0 + i * ROW_H, SIZE, WHITE * a * hl, "m")
    if t >= T_SUMMARY:
        c.seq(resolve(PERM_SUMMARY, t, T_SUMMARY, 0.4, 300), X0, Y_ROW0 + 6 * ROW_H + 50, SIZE, WHITE * a)


def events():
    return [(D + 0.05, "data", {"dur": 1.0, "level": 0.9}),
            (T_HIGHLIGHT, "lock", {"level": 0.8}),
            (T_SUMMARY, "type", {"dur": 0.4, "n": 12, "level": 0.7})]
