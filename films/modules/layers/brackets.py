"""The mark's two brackets as a travelling frame. They jump to each module's key finding and breathe on
every kick while the drops play, so the frame pumps with the music."""
import math

from config import BEAT, WHITE
from layers import intro, lockup, modules
from motion import clamp, ease_in_out, lerp, lerp_rect
from timeline import T_BREAK, T_DROP_A, T_DROP_B, T_GRID, T_HIT, T_LOCKUP, T_PASTE

ACTIVE = (0.0, T_HIT + 1.4)
PITCH = 6
DOT = 5
PAD = 14
MOVE = 0.22
PUMP_PX = 9


def _inflate(r, d):
    return r[0] - d, r[1] - d, r[2] + 2 * d, r[3] + 2 * d


def _keys():
    """(time the move completes, rect, alpha, move duration)."""
    out = [(0.0, _inflate(intro.box_rect(), 60), 0.0, 0.0),
           (T_PASTE + 0.3, intro.box_rect(), 1.0, 0.3),
           (T_DROP_A, intro.box_rect(), 0.0, 0.0)]       # the intro box vanishes on the drop, so does its frame
    for t1, rect in modules.keys():
        out.append((t1, rect, 1.0, MOVE))
    last = out[-1][1]
    out += [(T_GRID + 0.12, last, 0.0, 0.12),
            (T_LOCKUP + 0.5, _inflate(lockup.LOCKUP_RECT, 160), 0.0, 0.0),
            (T_HIT, _inflate(lockup.LOCKUP_RECT, 30), 1.0, 0.6),
            (T_HIT + 1.3, _inflate(lockup.LOCKUP_RECT, 30), 0.0, 0.5)]
    return out


KEYS = _keys()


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


def pump(t):
    """Extra inflation that kicks out on every beat of the drops and settles before the next one."""
    if not (T_DROP_A <= t < T_BREAK or T_DROP_B <= t < T_LOCKUP):
        return 0.0
    return PUMP_PX * math.exp(-(t % BEAT) / 0.07)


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
        draw_frame(c, _inflate(rect, pump(t)), WHITE * alpha)


def events():
    return [(t1 - dur, "move", {"dur": dur}) for t1, _, a, dur in KEYS[1:] if dur > 0 and a > 0]
