"""Threadline mark rebuilt as vector geometry, then rasterised into a character grid.

The geometry is measured from the supplied reference: two L-shaped brackets (one is the other rotated
180 degrees around the centre) and a central square. Coverage per cell decides the character, so the
ASCII treatment is identical every time it is drawn.
"""
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw

# Unit box of the mark: 0.98 wide, 1.0 tall (measured).
BOX_W, BOX_H = 0.98, 1.0
PIVOT = (0.49, 0.5)

BRACKET_A = [(0.0, 0.0), (0.66, 0.0), (0.57, 0.165), (0.175, 0.165), (0.175, 0.625), (0.0, 0.81)]
BRACKET_B = [(2 * PIVOT[0] - x, 2 * PIVOT[1] - y) for x, y in BRACKET_A]
COLS, ROWS = 42, 30          # character grid, same density as the reference
# The square snaps to whole cells (10 x 7 '#', as in the reference) so it stays perfectly crisp.
SQUARE = [(16 * BOX_W / COLS, 12 / ROWS), (26 * BOX_W / COLS, 12 / ROWS),
          (26 * BOX_W / COLS, 19 / ROWS), (16 * BOX_W / COLS, 19 / ROWS)]
SHAPES = (BRACKET_A, BRACKET_B, SQUARE)
SUPER = 16                   # supersampling per cell when measuring coverage


CELL_ASPECT = (BOX_W / COLS) / (BOX_H / ROWS)   # cell width / cell height

# Outside the silhouette, characters fade with distance from the edge (in cell widths).
# Diagonal cuts get a longer ramp than straight edges, as in the reference.
RAMPS = {
    "diagonal": ((0.75, "+"), (1.45, ":"), (2.15, "/"), (2.9, ".")),
    "vertical": ((1.1, ":"),),
    "horizontal": (),
    "corner": (),
    # The central square carries a thin ring of ':' with '+' corners.
    "ring": ((1.1, ":"),),
    "ring_corner": ((1.3, "+"),),
}


def _coverage():
    w, h = COLS * SUPER, ROWS * SUPER
    img = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(img)
    for poly in SHAPES:
        d.polygon([(x / BOX_W * w, y / BOX_H * h) for x, y in poly], fill=255)
    a = np.asarray(img, np.float32) / 255.0 > 0.5
    return a.reshape(ROWS, SUPER, COLS, SUPER).mean(axis=(1, 3))


def _segments():
    """Polygon edges in cell-width units, tagged by orientation."""
    cw = BOX_W / COLS
    out = []
    for poly in SHAPES:
        pts = [(x / cw, y / cw) for x, y in poly]
        for p, q in zip(pts, pts[1:] + pts[:1]):
            dx, dy = q[0] - p[0], q[1] - p[1]
            if poly is SQUARE:
                kind = "ring"
            else:
                kind = "horizontal" if abs(dy) < 1e-9 else "vertical" if abs(dx) < 1e-9 else "diagonal"
            out.append((p, q, kind))
    return out


def _nearest_edge(px, py, segs):
    """Distance to the nearest edge and its orientation, telling edge interiors from corners."""
    best, kind = 1e9, "corner"
    for (ax, ay), (bx, by), k in segs:
        vx, vy = bx - ax, by - ay
        u = ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)
        at_corner = u < 0 or u > 1
        u = min(max(u, 0.0), 1.0)
        d = np.hypot(px - (ax + u * vx), py - (ay + u * vy))
        if d < best - 1e-9:
            best = d
            kind = ("ring_corner" if k == "ring" else "corner") if at_corner else k
    return best, kind


def _drop_strays(found):
    """Removes lone '.' left at the tail of a ramp, which read as noise."""
    solid = {(c, r) for c, r, ch in found if ch != "."}
    keep = []
    for c, r, ch in found:
        if ch == "." and (c - 1, r) not in solid and (c + 1, r) not in solid:
            continue
        keep.append((c, r, ch))
    return keep


@lru_cache(maxsize=None)
def cells():
    """Tuple of (col, row, char) for every visible cell of the mark."""
    cov = _coverage()
    segs = _segments()
    row_h = 1.0 / CELL_ASPECT   # row height in cell widths
    out = []
    for r in range(ROWS):
        for c in range(COLS):
            v = cov[r, c]
            if v >= 0.80:
                ch = "#"
            elif v >= 0.45:
                ch = "+"
            else:
                d, kind = _nearest_edge(c + 0.5, (r + 0.5) * row_h, segs)
                ch = next((s for limit, s in RAMPS[kind] if d < limit), " ")
            if ch != " ":
                out.append((c, r, ch))
    return tuple(_drop_strays(out))


def as_text():
    grid = [[" "] * COLS for _ in range(ROWS)]
    for c, r, ch in cells():
        grid[r][c] = ch
    return "\n".join("".join(row).rstrip() for row in grid)


def draw(canvas, x, y, cw, ch, size, a=1.0, weight="m"):
    """Draws the mark with its top-left at (x, y), cells cw x ch px, glyphs at font `size`."""
    from glyphs import advance, line_box
    off_x = (cw - advance(size)) / 2
    off_y = (ch - line_box(size)) / 2
    for c, r, s in cells():
        canvas.char(s, x + c * cw + off_x, y + r * ch + off_y, size, a, weight)


if __name__ == "__main__":
    print(as_text())
    print(len(cells()), "cells")
