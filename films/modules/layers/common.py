"""Shared drawing pieces: ASCII windows, wallet nodes, dotted edges and the state tags used by every module."""
import math

from canvas import text_width
from config import DIM, GRAY, WHITE
from glyphs import advance, line_box
from motion import ease_out, progress, resolve

WIN_SIZE = 15                    # type size inside windows and nodes
WIN_ADV = advance(WIN_SIZE)      # 9 px
WIN_LH = 20


def box_rows(cols, rows, title=""):
    """ASCII box as a list of strings: '+- title ---+', '|   |', '+---+'."""
    cols, rows = max(cols, 2), max(rows, 2)
    if title and cols > len(title) + 6:
        top = "+- " + title + " " + "-" * (cols - len(title) - 5) + "+"
    else:
        top = "+" + "-" * (cols - 2) + "+"
    mid = "|" + " " * (cols - 2) + "|"
    return [top] + [mid] * (rows - 2) + ["+" + "-" * (cols - 2) + "+"]


def draw_box(c, x, y, cols, rows, a=DIM, title="", title_a=GRAY, size=WIN_SIZE, lh=WIN_LH):
    lines = box_rows(cols, rows, title)
    for j, line in enumerate(lines):
        if j == 0 and title and len(line) > len(title) + 3:
            c.text(line[:3], x, y, size, a)
            c.text(title, x + 3 * advance(size), y, size, title_a)
            c.text(line[3 + len(title):], x + (3 + len(title)) * advance(size), y, size, a)
        elif 0 < j < len(lines) - 1:
            c.char("|", x, y + j * lh, size, a)
            c.char("|", x + (cols - 1) * advance(size), y + j * lh, size, a)
        else:
            c.text(line, x, y + j * lh, size, a)


def draw_title(c, x, y, title, seq, a):
    """Cuts a gap in a box's top border and writes the title into it."""
    c.clear(x + 2 * WIN_ADV, y, (len(title) + 2) * WIN_ADV, WIN_LH)
    c.seq(seq, x + 3 * WIN_ADV, y, WIN_SIZE, a)


def draw_window(c, x, y, cols, rows, title, lines, t, t_in, k_alpha=1.0, seed=0):
    """A terminal window that grows from its corner, then types its title and content."""
    p = ease_out(progress(t, t_in, 0.22))
    if p <= 0 or k_alpha <= 0:
        return
    cv = max(4, round(cols * p))
    rv = max(2, round(rows * p))
    c.clear(x, y, cv * WIN_ADV, rv * WIN_LH)
    draw_box(c, x, y, cv, rv, DIM * k_alpha, "", GRAY)
    if p >= 1:
        draw_title(c, x, y, title, resolve(title, t, t_in + 0.12, 0.3, seed), GRAY * k_alpha)
        maxc = cols - 4
        for j, line in enumerate(lines[: rows - 2]):
            seq = resolve(line[:maxc], t, t_in + 0.18 + 0.05 * j, 0.3, seed * 31 + j)
            c.seq(seq, x + 2 * WIN_ADV, y + (j + 1) * WIN_LH, WIN_SIZE, DIM * 0.95 * k_alpha)


def node_extent(label, size=WIN_SIZE):
    """Half-width and half-height used to stop edges short of a node's label."""
    return text_width(f"[ {label} ]", size) / 2 + 12, 26


def draw_node(c, x, y, label, sub, t, t_in, a=WHITE, sub_a=GRAY, seed=0, size=WIN_SIZE):
    """Wallet node: '[ 0x9c1e…4b07 ]' with a gray caption underneath, centred on (x, y)."""
    s = f"[ {label} ]"
    lx = x - text_width(s, size) / 2
    ly = y - line_box(size) / 2 - 7
    c.clear(lx - 6, ly, text_width(s, size) + 12, line_box(size) + 2)
    c.seq(resolve(s, t, t_in, 0.32, seed), lx, ly, size, a)
    if sub:
        c.seq(resolve(sub, t, t_in + 0.1, 0.3, seed + 5), x - text_width(sub, 15) / 2, y + 9, 15, sub_a)


def edge_points(p, q, ext_p, ext_q):
    """Endpoints of a segment from p to q, trimmed by each node's elliptical extent."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    length = math.hypot(dx, dy)
    if length < 1:
        return p, q
    ux, uy = dx / length, dy / length

    def trim(ext):
        rx, ry = ext
        return 1.0 / math.sqrt((ux / rx) ** 2 + (uy / ry) ** 2)

    tp, tq = trim(ext_p), trim(ext_q)
    return (p[0] + ux * tp, p[1] + uy * tp), (q[0] - ux * tq, q[1] - uy * tq)


def draw_edge(c, p, q, ext_p, ext_q, a, prog=1.0, size=3, step=10):
    (x0, y0), (x1, y1) = edge_points(p, q, ext_p, ext_q)
    c.dotted(x0, y0, x1, y1, a, step, size, prog)


def point_on_edge(p, q, ext_p, ext_q, k):
    (x0, y0), (x1, y1) = edge_points(p, q, ext_p, ext_q)
    return x0 + (x1 - x0) * k, y0 + (y1 - y0) * k


# ---- module helpers ---------------------------------------------------------------------------
X0, X1, Y0 = 120, 1000, 290            # content area: left column, right column, first row

# state tags are told apart by shape, like the web: solid fact, ~ for context, ? for unverified
TAGS = {"fact": "[#]", "detected": "[!]", "hint": "[~]", "context": "[~]", "clear": "[ok]",
        "unverified": "[?]", "open": "[?]", "": ""}
TAG_LEVEL = {"fact": WHITE, "detected": WHITE, "hint": GRAY, "context": GRAY, "clear": DIM,
             "unverified": DIM, "open": DIM, "": GRAY}


def pop(c, s, x, y, t, t_in, seed, size=20, a=1.0, weight="r", dur=0.16):
    """Text that scrambles in fast enough to land inside a 16th note."""
    if t >= t_in:
        c.seq(resolve(s, t, t_in, dur, seed), x, y, size, a, weight)


def label(c, s, x, y, t, t_in, a, seed):
    pop(c, s, x, y, t, t_in, seed, 15, GRAY * a)


def tag(c, kind, x, y, t, t_in, a, seed, size=20):
    pop(c, TAGS[kind], x, y, t, t_in, seed, size, TAG_LEVEL[kind] * a, "m")


def appear(t, t_in, dur=0.12):
    return ease_out(progress(t, t_in, dur))
