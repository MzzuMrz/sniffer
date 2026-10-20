"""03 · Follow the funding: a $MELANIA sniper bridges to Avalanche, and that wallet funds the LIBRA creator."""
from canvas import text_width
from config import DIM, FAINT, GRAY, WHITE
from data import BRIDGE, LIBRA_CREATOR, SNIPER
from layers.common import draw_edge, draw_node, node_extent, point_on_edge
from motion import ease_in_out, fade, progress, resolve
from timeline import T_EVIDENCE, T_THREAD

S = T_THREAD
ACTIVE = (S, T_EVIDENCE + 0.01)
SIZE = 20
LANES = [("SOLANA", 470), ("AVALANCHE", 760)]
A, B, C = (470, 470), (960, 760), (1450, 470)
NODES = [
    (SNIPER, A, "sniped $MELANIA · +$2.4M", S + 0.2),
    (BRIDGE, B, "Bubblemaps: tied to the $MELANIA creator", S + 1.1),
    (LIBRA_CREATOR, C, "main $LIBRA creator · Solscan tag: team", S + 2.2),
]
EDGES = [(A, B, SNIPER, BRIDGE, "bridge", S + 0.7), (B, C, BRIDGE, LIBRA_CREATOR, "funds", S + 1.8)]
T_SUMMARY = S + 3.2
POINT = (1, 1)             # edges run between explicit anchors, not node extents


def _anchor(pos, below):
    """Below a Solana node's caption, or just above an Avalanche node's label."""
    return (pos[0], pos[1] + 44) if below else (pos[0], pos[1] - 30)
SUMMARY = "3 wallets · 2 chains · 2 tokens"


def node_rect(i):
    label, (x, y), sub, _ = NODES[i]
    w = max(text_width(f"[ {label} ]", SIZE), text_width(sub, 15))
    return x - w / 2 - 8, y - 28, w + 16, 72


def draw(c, t):
    a = fade(t, S, 0.1, T_EVIDENCE - 0.2, 0.2)
    if a <= 0:
        return
    for k, (name, y) in enumerate(LANES):
        c.seq(resolve(name, t, S + 0.05 * k, 0.3, 800 + k), 120, y - 64, 15, DIM * 1.2 * a)
        c.hdots(120, 1800, y - 36, FAINT * a)
    for p, q, lp, lq, label, t0 in EDGES:
        p, q = _anchor(p, p[1] < 600), _anchor(q, q[1] < 600)
        ep = eq = POINT
        prog = ease_in_out(progress(t, t0, 0.45))
        draw_edge(c, p, q, ep, eq, WHITE * a, prog, size=3)
        if prog >= 1:
            k = ((t - t0 - 0.45) * 0.7) % 1.0
            px, py = point_on_edge(p, q, ep, eq, k)
            c.square(px - 4, py - 4, 8, WHITE * a)
            mx, my = point_on_edge(p, q, ep, eq, 0.5)
            c.seq(resolve(label, t, t0 + 0.4, 0.3, 810 + len(label)), mx + 22, my - 10, 15, GRAY * a)
    for i, (label, (x, y), sub, t0) in enumerate(NODES):
        if t >= t0:
            draw_node(c, x, y, label, "", t, t0, WHITE * a, GRAY * a, seed=820 + i, size=SIZE)
            c.seq(resolve(sub, t, t0 + 0.12, 0.35, 830 + i), x - text_width(sub, 15) / 2, y + 22, 15, GRAY * a)
    if t > T_SUMMARY:
        c.seq(resolve(SUMMARY, t, T_SUMMARY, 0.35, 840), 1800 - text_width(SUMMARY, 20), 300, 20, WHITE * a)


def events():
    ev = [(t0, "blip", {"i": i}) for i, (*_, t0) in enumerate(NODES)]
    ev += [(t0, "data", {"dur": 0.45, "level": 0.6}) for *_, t0 in EDGES]
    ev += [(T_SUMMARY, "type", {"dur": 0.35, "n": 12, "level": 0.6})]
    return ev
