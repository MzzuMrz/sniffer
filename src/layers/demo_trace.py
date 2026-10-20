"""Demo 2 · Trace the deployer: the funding path is walked backwards from the contract to its source."""
from canvas import text_width
from config import DIM, GRAY, WHITE
from data import TRACE_EDGES, TRACE_NODES, TRACE_SUMMARY
from layers.common import draw_edge, draw_node, node_extent, point_on_edge
from motion import ease_in_out, fade, progress, resolve
from timeline import DEMO_LEN, DEMOS

D = DEMOS[1]
ACTIVE = (D, D + DEMO_LEN)
Y = 600
XS = [255, 620, 975, 1330, 1680]
HOP = 0.3                       # seconds per hop when tracing back
T_NODE = [D + 0.1 + HOP * (4 - i) for i in range(5)]      # contract first, source last
T_DONE = T_NODE[0] + 0.25
T_SUMMARY = D + 1.55


def node_rect(i, pad=6):
    """Node label plus its caption, so the brackets never touch the edge labels beside it."""
    w = max(text_width(f"[ {TRACE_NODES[i][0]} ]", 15), text_width(TRACE_NODES[i][1], 15))
    return XS[i] - w / 2 - pad, Y - 18, w + 2 * pad, 104


def draw(c, t):
    a = fade(t, D, 0.01, D + DEMO_LEN - 0.2, 0.2)
    if a <= 0:
        return
    exts = [node_extent(n[0]) for n in TRACE_NODES]
    for i, (amount, when) in enumerate(TRACE_EDGES):
        t_e = T_NODE[i + 1] + 0.08
        p, q = (XS[i + 1], Y), (XS[i], Y)          # drawn right to left: tracing backwards
        prog = ease_in_out(progress(t, t_e, HOP * 0.8))
        draw_edge(c, p, q, exts[i + 1], exts[i], WHITE * 0.85 * a, prog, size=3)
        if prog > 0:
            mx = (XS[i] + XS[i + 1]) / 2
            c.seq(resolve(amount, t, t_e, 0.3, 200 + i), mx - text_width(amount, 15) / 2, Y - 46, 15, WHITE * a)
            c.seq(resolve(when, t, t_e + 0.05, 0.3, 210 + i), mx - text_width(when, 15) / 2, Y + 22, 15, GRAY * a)
            arrow_x = point_on_edge((XS[i], Y), (XS[i + 1], Y), exts[i], exts[i + 1], 1.0)[0]
            c.char(">", arrow_x - 4, Y - 13, 15, WHITE * a * progress(t, t_e + HOP * 0.8, 0.1))
    for i, (label, sub) in enumerate(TRACE_NODES):
        if t >= T_NODE[i]:
            draw_node(c, XS[i], Y + 10, label, "", t, T_NODE[i], WHITE * a, GRAY * a, seed=220 + i)
            c.seq(resolve(sub, t, T_NODE[i] + 0.08, 0.3, 230 + i), XS[i] - text_width(sub, 15) / 2, Y + 64, 15,
                  GRAY * a)
    # Funds flow forward once the path is known.
    if t > T_DONE:
        k = ease_in_out(progress(t, T_DONE, 0.9))
        seg = min(int(k * 4), 3)
        kk = k * 4 - seg
        px, py = point_on_edge((XS[seg], Y), (XS[seg + 1], Y), exts[seg], exts[seg + 1], kk)
        if k < 1:
            c.square(px - 4, py - 4, 8, WHITE * a)
    if t >= T_SUMMARY:
        c.seq(resolve(TRACE_SUMMARY, t, T_SUMMARY, 0.35, 240), 960 - text_width(TRACE_SUMMARY, 20) / 2, 780, 20,
              WHITE * a)


def events():
    ev = [(T_NODE[i], "blip", {"i": 5 + i}) for i in range(5)]
    ev += [(T_NODE[i + 1] + 0.08, "data", {"dur": HOP * 0.8, "level": 0.6}) for i in range(4)]
    ev += [(T_DONE, "sweep", {"dur": 0.9}), (T_SUMMARY, "type", {"dur": 0.4, "n": 12, "level": 0.7})]
    return ev
