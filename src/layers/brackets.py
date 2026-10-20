"""The mark's two brackets as a travelling frame: they find and frame the evidence in every scene."""
from config import WHITE
from layers import demo_graph, demo_history, demo_permissions, demo_trace, evidence, headline, lockup, wordmark
from layers.workspace import WS
from motion import clamp, ease_in_out, lerp, lerp_rect
from timeline import DEMOS, T_EVIDENCE, T_LOCKUP, T_MERGE, T_NAME, T_TILE, T_TO_HEADER, b

ACTIVE = (0.0, T_LOCKUP + 1.5)
PITCH = 6          # pixel grid of the bracket strokes
DOT = 5
PAD = 14


def _inflate(r, d):
    return r[0] - d, r[1] - d, r[2] + 2 * d, r[3] + 2 * d


# (time the move completes, rect, alpha, move duration)
KEYS = [
    (0.0, _inflate(headline.rect(1), 70), 0.0, 0.0),
    (b(4), headline.rect(1), 1.0, 0.45),
    (T_TILE + 0.55, headline.rect(2), 1.0, 0.55),
    (T_MERGE + 0.6, _inflate(WS, 10), 1.0, 0.55),
    (T_NAME + 0.5, wordmark.RECT, 1.0, 0.5),
    (T_TO_HEADER + 0.3, wordmark.RECT, 0.0, 0.3),
    (demo_graph.T_FOCUS, _inflate(demo_graph.CLUSTER_RECT, 50), 0.0, 0.0),
    (demo_graph.T_FOCUS + 0.35, demo_graph.CLUSTER_RECT, 1.0, 0.35),
    (DEMOS[1] + 0.55, demo_trace.node_rect(3), 1.0, 0.45),
    (DEMOS[1] + 1.75, demo_trace.node_rect(0), 1.0, 0.5),
    (DEMOS[2] + 0.75, demo_permissions.MINT_RECT, 1.0, 0.6),
    (DEMOS[3] + 0.75, demo_history.event_rect(0), 1.0, 0.6),
    (evidence.T_SELECT + 0.3, evidence.EDGE_RECT, 1.0, 0.5),
    (evidence.T_PANEL + 0.5, _inflate(evidence.PANEL, 6), 1.0, 0.45),
    (T_LOCKUP + 0.6, _inflate(lockup.MARK_RECT, 24), 1.0, 0.5),
    (T_LOCKUP + 1.15, _inflate(lockup.MARK_RECT, 24), 0.0, 0.35),
]


def state(t):
    rect, alpha = KEYS[0][1], KEYS[0][2]
    for t1, r1, a1, dur in KEYS[1:]:
        if t >= t1:
            rect, alpha = r1, a1
            continue
        # Zero-duration keys are invisible repositions: they snap at t1.
        k = ease_in_out(clamp((t - (t1 - dur)) / dur)) if dur > 0 else 0.0
        rect = lerp_rect(rect, r1, k)
        alpha = lerp(alpha, a1, k)
        break
    return rect, alpha


def _l_cells(nh, nv):
    """Top-left L in grid cells, two cells thick, with the mark's stepped diagonal cut at both ends."""
    cells = [(i, 0) for i in range(nh)] + [(i, 1) for i in range(nh - 1)]
    cells += [(0, j) for j in range(2, nv)] + [(1, j) for j in range(2, nv - 1)]
    return cells


def draw_frame(c, rect, a):
    x, y, w, h = _inflate(rect, PAD)
    nh = int(clamp(w * 0.3, 42, 250) // PITCH)
    nv = int(clamp(h * 0.45, 30, 210) // PITCH)
    x1, y1 = x + w - PITCH, y + h - PITCH
    for i, j in _l_cells(nh, nv):
        c.square(x + i * PITCH, y + j * PITCH, DOT, a)
        c.square(x1 - i * PITCH, y1 - j * PITCH, DOT, a)


def draw(c, t):
    rect, alpha = state(t)
    if alpha > 0.01:
        draw_frame(c, rect, WHITE * alpha)


def events():
    return [(t1 - dur, "move", {"dur": dur}) for t1, _, a, dur in KEYS[1:] if dur > 0 and a > 0]
