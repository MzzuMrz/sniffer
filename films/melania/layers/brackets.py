"""The mark's two brackets as a travelling frame: they find and frame the evidence in every scene."""
from config import WHITE
from layers import court, evidence, holders, hook, lockup, paste, thread
from motion import clamp, ease_in_out, lerp, lerp_rect
from timeline import T_COURT, T_EVIDENCE, T_HOLDERS, T_LOCKUP, T_PASTE, T_THREAD

ACTIVE = (0.0, T_LOCKUP + 1.5)
PITCH = 6
DOT = 5
PAD = 14


def _inflate(r, d):
    return r[0] - d, r[1] - d, r[2] + 2 * d, r[3] + 2 * d


# (time the move completes, rect, alpha, move duration)
KEYS = [
    (0.0, _inflate(hook.key_rect(), 60), 0.0, 0.0),
    (hook.T_KEY + 0.4, hook.key_rect(), 1.0, 0.35),
    (T_PASTE - 0.05, hook.key_rect(), 0.0, 0.25),
    (T_PASTE + 0.3, _inflate(paste.box_rect(), 40), 0.0, 0.0),
    (T_PASTE + 0.6, paste.box_rect(), 1.0, 0.3),
    (paste.T_ROWS + 0.35, paste.token_rect(), 1.0, 0.45),
    (T_HOLDERS + 0.2, paste.token_rect(), 0.0, 0.2),
    (T_HOLDERS + 1.4, _inflate(holders.key_rect(), 40), 0.0, 0.0),
    (T_HOLDERS + 1.85, holders.key_rect(), 1.0, 0.4),
    (thread.NODES[0][3] + 0.4, thread.node_rect(0), 1.0, 0.5),
    (thread.NODES[1][3] + 0.4, thread.node_rect(1), 1.0, 0.45),
    (thread.NODES[2][3] + 0.4, thread.node_rect(2), 1.0, 0.45),
    (T_EVIDENCE + 0.15, thread.node_rect(2), 0.0, 0.15),
    (T_EVIDENCE + 0.8, _inflate(evidence.PANEL, 30), 0.0, 0.0),
    (T_EVIDENCE + 1.2, _inflate(evidence.PANEL, 6), 1.0, 0.4),
    (T_COURT + 0.1, _inflate(evidence.PANEL, 6), 0.0, 0.1),
    (T_COURT + 2.3, _inflate(court.rect(), 40), 0.0, 0.0),
    (T_COURT + 2.75, court.rect(), 1.0, 0.45),
    (T_LOCKUP + 0.6, _inflate(lockup.MARK_RECT, 24), 1.0, 0.5),
    (T_LOCKUP + 1.15, _inflate(lockup.MARK_RECT, 24), 0.0, 0.35),
]


def state(t):
    rect, alpha = KEYS[0][1], KEYS[0][2]
    for t1, r1, a1, dur in KEYS[1:]:
        if t >= t1:
            rect, alpha = r1, a1
            continue
        k = ease_in_out(clamp((t - (t1 - dur)) / dur)) if dur > 0 else 0.0
        rect = lerp_rect(rect, r1, k)
        alpha = lerp(alpha, a1, k)
        break
    return rect, alpha


def _l_cells(nh, nv):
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
