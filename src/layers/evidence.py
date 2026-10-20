"""Follow the evidence: a connection is selected and expands into a readable evidence panel."""
from canvas import text_width
from config import DIM, FAINT, GRAY, WHITE
from data import EVIDENCE_ID, EVIDENCE_ROWS, FUNDER, SUBJECT
from glyphs import advance
from layers.common import WIN_ADV, WIN_LH, draw_box, draw_edge, draw_node, node_extent, point_on_edge
from motion import ease_in_out, ease_out, fade, lerp, lerp_rect, progress, resolve
from timeline import T_EVIDENCE, T_LOCKUP

S = T_EVIDENCE
ACTIVE = (S, T_LOCKUP + 0.25)
F_POS, S_POS = (430, 400), (430, 800)
OTHERS = [("0x3a7f…91c2", (185, 700)), ("0xe410…0b3d", (675, 700))]
T_SELECT = S + 0.5
T_PANEL = S + 0.95
T_ROWS = S + 1.35
PANEL = (840, 268, 920, 664)
EDGE_RECT = (372, 452, 116, 296)
SIZE = 20
ADV = advance(SIZE)
FOOTER = "linked: cluster A · deployer trace · permissions"


def draw(c, t):
    a = fade(t, S, 0.01, T_LOCKUP, 0.18)
    if a <= 0:
        return
    sel = progress(t, T_SELECT, 0.2)
    ef, es = node_extent(FUNDER), node_extent(SUBJECT)
    for i, (addr, pos) in enumerate(OTHERS):
        draw_edge(c, F_POS, pos, ef, node_extent(addr), DIM * a * (1 - 0.4 * sel),
                  ease_in_out(progress(t, S + 0.15, 0.35)))
    draw_edge(c, F_POS, S_POS, ef, es, lerp(DIM, WHITE, sel) * a, ease_in_out(progress(t, S + 0.15, 0.35)),
              size=3 if sel < 1 else 4)
    if sel > 0:
        for j in range(2):
            k = ((t - T_SELECT) * 0.8 + j * 0.5) % 1.0
            px, py = point_on_edge(F_POS, S_POS, ef, es, k)
            c.square(px - 4, py - 4, 8, WHITE * a * sel)
        c.text("12.50 ETH", 462, 588, 15, WHITE * a * sel)
        c.char(">", 392, 588, 15, WHITE * a * sel, "m")
    draw_node(c, F_POS[0], F_POS[1], FUNDER, "funder · cluster A", t, S + 0.02, WHITE * a, GRAY * a, 500)
    draw_node(c, S_POS[0], S_POS[1], SUBJECT, "subject", t, S + 0.08, WHITE * a, GRAY * a, 501)
    for i, (addr, pos) in enumerate(OTHERS):
        draw_node(c, pos[0], pos[1], addr, "", t, S + 0.12, 0.6 * a * (1 - 0.4 * sel), GRAY * a, 502 + i)
    _panel(c, t, a)


def _panel(c, t, a):
    if t < T_PANEL:
        return
    k = ease_out(progress(t, T_PANEL, 0.4))
    mid = (EDGE_RECT[0] + EDGE_RECT[2] / 2, EDGE_RECT[1] + EDGE_RECT[3] / 2)
    x, y, w, h = lerp_rect((mid[0], mid[1], 40, 40), PANEL, k)
    c.dotted(566, 600, x, 600, GRAY * a, 8, 2, prog=k)
    cols, rows = max(4, round(w / WIN_ADV)), max(2, round(h / WIN_LH))
    c.clear(x, y, cols * WIN_ADV, rows * WIN_LH)
    draw_box(c, x, y, cols, rows, GRAY * a)
    if k < 1:
        return
    px, py = PANEL[0] + 44, PANEL[1] + 44
    title = f"EVIDENCE  {EVIDENCE_ID}"
    c.seq(resolve(title, t, T_ROWS - 0.15, 0.3, 510), px, py, SIZE, WHITE * a, "m")
    tag = "[ verified onchain ]"
    c.seq(resolve(tag, t, T_ROWS - 0.05, 0.3, 511), PANEL[0] + PANEL[2] - 44 - text_width(tag, 15), py + 4, 15,
          GRAY * a)
    c.hdots(px, PANEL[0] + PANEL[2] - 44, py + 54, DIM * a * fade(t, T_ROWS - 0.1, 0.2))
    for j, (key, value, note) in enumerate(EVIDENCE_ROWS):
        t_in = T_ROWS + 0.08 * j
        yy = py + 82 + j * 50
        c.seq(resolve(key, t, t_in, 0.25, 520 + j), px, yy, SIZE, GRAY * a)
        c.seq(resolve(value, t, t_in + 0.04, 0.3, 540 + j), px + 13 * ADV, yy, SIZE, WHITE * a)
        if note:
            c.seq(resolve(note, t, t_in + 0.1, 0.3, 560 + j), px + 13 * ADV + 13 * ADV + 24, yy, SIZE, GRAY * a)
    c.hdots(px, PANEL[0] + PANEL[2] - 44, PANEL[1] + PANEL[3] - 76, FAINT * a)
    c.seq(resolve(FOOTER, t, T_ROWS + 0.75, 0.35, 580), px, PANEL[1] + PANEL[3] - 60, 15, GRAY * a)


def events():
    return [(S + 0.02, "type", {"dur": 0.35, "n": 8, "level": 0.6}),
            (T_SELECT, "select", {}),
            (T_PANEL, "whoosh", {"dur": 0.4}),
            (T_ROWS - 0.15, "type", {"dur": 0.95, "n": 30, "level": 0.8}),
            (T_ROWS + 0.75, "lock", {"level": 0.5})]
