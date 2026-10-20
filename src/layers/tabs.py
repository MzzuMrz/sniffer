"""Twelve scattered terminal windows: appear (0-3.3 s), organise into a grid, collapse into a source list."""
from config import GRAY
from data import WINDOWS
from layers.common import WIN_ADV, WIN_LH, WIN_SIZE, draw_window
from layers.workspace import WS, workspace_alpha
from motion import ease_in_out, lerp, progress, resolve
from timeline import T_MERGE, T_TILE, T_TO_HEADER, b

ACTIVE = (0.0, T_TO_HEADER + 0.5)
APPEAR = [b(0.5) + i * b(0.5) for i in range(len(WINDOWS))]

GUTTER = 12
TILE_W = (WS[2] - 3 * GUTTER) / 4
TILE_H = (WS[3] - 2 * GUTTER) / 3
TILE_COLS = int(TILE_W // WIN_ADV)
TILE_ROWS = int(TILE_H // WIN_LH)


def tile(i):
    col, row = i % 4, i // 4
    return WS[0] + col * (TILE_W + GUTTER), WS[1] + row * (TILE_H + GUTTER), TILE_COLS, TILE_ROWS


def source_row(i):
    return WS[0] + 28, WS[1] + 108 + i * 30


def _rect_at(i, t):
    x, y, cols, rows = WINDOWS[i][:4]
    k = ease_in_out(progress(t, T_TILE + 0.025 * i, 0.55))
    tx, ty, tc, tr = tile(i)
    x, y, cols, rows = lerp(x, tx, k), lerp(y, ty, k), lerp(cols, tc, k), lerp(rows, tr, k)
    k2 = ease_in_out(progress(t, T_MERGE + 0.03 * i, 0.45))
    sx, sy = source_row(i)
    return lerp(x, sx, k2), lerp(y, sy, k2), round(lerp(cols, 34, k2)), round(lerp(rows, 2, k2)), k2


def draw(c, t):
    wa = workspace_alpha(t) if t >= T_MERGE else 1.0
    for i, (_, _, _, _, title, lines) in enumerate(WINDOWS):
        if t < APPEAR[i]:
            continue
        x, y, cols, rows, k2 = _rect_at(i, t)
        if k2 < 1:
            draw_window(c, round(x), round(y), cols, rows, title, lines, t, APPEAR[i], 1 - k2, seed=i + 1)
        t_row = T_MERGE + 0.22 + 0.03 * i
        if t >= t_row:
            sx, sy = source_row(i)
            c.seq(resolve(f"[+] {title}", t, t_row, 0.3, 90 + i), sx, sy, WIN_SIZE, GRAY * wa)


def events():
    ev = [(t, "blip", {"i": i}) for i, t in enumerate(APPEAR)]
    ev += [(t + 0.18, "type", {"dur": 0.3, "n": 6}) for t in APPEAR[::2]]
    ev.append((T_TILE, "whoosh", {"dur": 0.55}))
    ev.append((T_MERGE + 0.22, "type", {"dur": 0.6, "n": 14}))
    return ev
