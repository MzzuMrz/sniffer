"""04 · Same funder, second token: the Avalanche wallet links both launches; the panel shows the evidence."""
from canvas import text_width
from config import DIM, FAINT, GRAY, WHITE
from data import BRIDGE, EVIDENCE_ID, EVIDENCE_ROWS
from glyphs import advance
from layers.common import WIN_ADV, WIN_LH, draw_box, draw_edge, draw_node, node_extent, point_on_edge
from motion import ease_in_out, ease_out, fade, lerp_rect, progress, resolve
from timeline import T_COURT, T_EVIDENCE

S = T_EVIDENCE
ACTIVE = (S, T_COURT + 0.01)
F_POS = (430, 420)
TOKENS = [("$MELANIA", (230, 760), "sniper +$2.4M"), ("$LIBRA", (630, 760), "same cluster ~$6M")]
T_PANEL = S + 0.7
T_ROWS = S + 1.1
PANEL = (840, 268, 920, 520)
SIZE = 20
ADV = advance(SIZE)
TAG = "[ third-party analysis ]"
FOOTER = "verifiable: the transfers · inferred: who controls them"


def draw(c, t):
    a = fade(t, S, 0.1, T_COURT - 0.2, 0.2)
    if a <= 0:
        return
    ef = (node_extent(BRIDGE, SIZE)[0] * 0.6, 44)
    for i, (label, pos, sub) in enumerate(TOKENS):
        et = node_extent(label, SIZE)
        prog = ease_in_out(progress(t, S + 0.2 + 0.15 * i, 0.4))
        draw_edge(c, F_POS, pos, ef, et, WHITE * a, prog)
        if prog >= 1:
            k = ((t - S) * 0.8 + 0.5 * i) % 1.0
            px, py = point_on_edge(F_POS, pos, ef, et, k)
            c.square(px - 4, py - 4, 8, WHITE * a)
        draw_node(c, pos[0], pos[1], label, sub, t, S + 0.3 + 0.15 * i, WHITE * a, GRAY * a, 900 + i, SIZE)
    draw_node(c, F_POS[0], F_POS[1], BRIDGE, "common funder · Avalanche", t, S + 0.02, WHITE * a, GRAY * a, 910,
              SIZE)
    _panel(c, t, a)


def _panel(c, t, a):
    if t < T_PANEL:
        return
    k = ease_out(progress(t, T_PANEL, 0.4))
    x, y, w, h = lerp_rect((F_POS[0] + 200, F_POS[1], 40, 40), PANEL, k)
    cols, rows = max(4, round(w / WIN_ADV)), max(2, round(h / WIN_LH))
    c.clear(x, y, cols * WIN_ADV, rows * WIN_LH)
    draw_box(c, x, y, cols, rows, GRAY * a)
    if k < 1:
        return
    px, py = PANEL[0] + 44, PANEL[1] + 44
    right = PANEL[0] + PANEL[2] - 44
    c.seq(resolve(f"EVIDENCE  {EVIDENCE_ID}", t, T_ROWS - 0.15, 0.3, 920), px, py, SIZE, WHITE * a, "m")
    c.seq(resolve(TAG, t, T_ROWS - 0.05, 0.3, 921), right - text_width(TAG, 15), py + 4, 15, GRAY * a)
    c.hdots(px, right, py + 54, DIM * a)
    for j, (key, value) in enumerate(EVIDENCE_ROWS):
        t_in = T_ROWS + 0.08 * j
        yy = py + 82 + j * 50
        c.seq(resolve(key, t, t_in, 0.25, 930 + j), px, yy, SIZE, GRAY * a)
        c.seq(resolve(value, t, t_in + 0.04, 0.3, 940 + j), px + 12 * ADV, yy, SIZE, WHITE * a)
    c.hdots(px, right, PANEL[1] + PANEL[3] - 76, FAINT * a)
    c.seq(resolve(FOOTER, t, T_ROWS + 0.75, 0.35, 950), px, PANEL[1] + PANEL[3] - 60, 15, GRAY * a)


def events():
    return [(S + 0.02, "type", {"dur": 0.35, "n": 8, "level": 0.6}),
            (S + 0.2, "data", {"dur": 0.55, "level": 0.6}),
            (T_PANEL, "whoosh", {"dur": 0.4}),
            (T_ROWS - 0.15, "type", {"dur": 0.9, "n": 30, "level": 0.8}),
            (T_ROWS + 0.75, "lock", {"level": 0.5})]
