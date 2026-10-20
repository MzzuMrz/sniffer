"""Demo 1 · Map holder connections: token, holders, and a cluster tied to one funder."""
from canvas import text_width
from config import DIM, GRAY, WHITE
from data import CLUSTER_LABEL, FUNDER, FUNDER_POS, GRAPH_CENTER, HOLDERS, TOKEN
from layers.common import draw_edge, draw_node, node_extent, point_on_edge
from motion import ease_in_out, fade, progress, resolve
from timeline import DEMO_LEN, DEMOS

D = DEMOS[0]
ACTIVE = (D, D + DEMO_LEN)
T_FUNDER = D + 1.0
T_FOCUS = D + 1.45
T_LABEL = D + 1.75
CLUSTER_RECT = (1168, 418, 602, 432)
TOKEN_EXT = node_extent(TOKEN, 20)


def scene_alpha(t):
    return fade(t, D, 0.01, D + DEMO_LEN - 0.2, 0.2)


def draw(c, t):
    a = scene_alpha(t)
    if a <= 0:
        return
    focus = progress(t, T_FOCUS, 0.3)
    cx, cy = GRAPH_CENTER
    # edges first, nodes on top
    for i, (addr, _, pos, in_cluster) in enumerate(HOLDERS):
        t_e = D + 0.35 + 0.06 * i
        k_dim = 1 - 0.45 * focus * (not in_cluster)
        draw_edge(c, (cx, cy), pos, TOKEN_EXT, node_extent(addr), DIM * a * k_dim,
                  prog=ease_in_out(progress(t, t_e, 0.4)))
    for i, (addr, _, pos, in_cluster) in enumerate(HOLDERS):
        if not in_cluster:
            continue
        t_e = T_FUNDER + 0.12 + 0.08 * i
        prog = ease_in_out(progress(t, t_e, 0.4))
        draw_edge(c, FUNDER_POS, pos, node_extent(FUNDER), node_extent(addr), WHITE * a, prog, size=3)
        if t > t_e + 0.4:
            k = ((t - t_e - 0.4) * 0.9 + i * 0.3) % 1.0
            px, py = point_on_edge(FUNDER_POS, pos, node_extent(FUNDER), node_extent(addr), k)
            c.square(px - 3, py - 3, 6, WHITE * a)
    draw_node(c, cx, cy, TOKEN, "token", t, D + 0.08, WHITE * a, GRAY * a, seed=100, size=20)
    for i, (addr, share, pos, in_cluster) in enumerate(HOLDERS):
        k_dim = 1 - 0.5 * focus * (not in_cluster)
        draw_node(c, pos[0], pos[1], addr, share, t, D + 0.15 + 0.07 * i,
                  WHITE * 0.9 * a * k_dim, GRAY * a * k_dim, seed=110 + i)
    if t >= T_FUNDER:
        draw_node(c, FUNDER_POS[0], FUNDER_POS[1], FUNDER, "common funder", t, T_FUNDER, WHITE * a, GRAY * a, 130)
    if t >= T_LABEL:
        x = CLUSTER_RECT[0] + CLUSTER_RECT[2] - text_width(CLUSTER_LABEL, 15)
        c.seq(resolve(CLUSTER_LABEL, t, T_LABEL, 0.35, 140), x, CLUSTER_RECT[1] + CLUSTER_RECT[3] + 26, 15, WHITE * a)


def events():
    ev = [(D + 0.08, "type", {"dur": 0.7, "n": 16, "level": 0.6}),
          (D + 0.35, "data", {"dur": 0.8, "level": 0.5}),
          (T_FUNDER, "blip", {"i": 3}),
          (T_FUNDER + 0.12, "data", {"dur": 0.55, "level": 0.7}),
          (T_LABEL - 0.1, "lock", {"level": 0.8}),
          (T_LABEL, "type", {"dur": 0.35, "n": 10, "level": 0.6})]
    return ev
