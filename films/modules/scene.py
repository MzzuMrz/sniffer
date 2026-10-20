"""Composes one frame from all layers, back to front, plus a three-frame band shear on each drop."""
import _paths  # noqa: F401  (film first, shared engine second)
import numpy as np

from canvas import Canvas
from config import FPS
from layers import brackets, captions, chrome, grid, intro, lockup, modules
from motion import rnd
from timeline import T_DROP_A, T_DROP_B, T_HIT

LAYERS = [chrome, captions, intro, modules, grid, lockup, brackets]
GLITCHES = [T_DROP_A, T_DROP_B, T_HIT]
GLITCH_LEN = 3 / FPS
BANDS = 14
SHEAR_PX = 70


def _shear(buf, t):
    """Shifts horizontal bands sideways right on the drop, decaying to nothing over three frames."""
    for g, t0 in enumerate(GLITCHES):
        if 0 <= t - t0 < GLITCH_LEN:
            k = 1 - (t - t0) / GLITCH_LEN
            frame = int(round((t - t0) * FPS))
            edges = np.linspace(0, buf.shape[0], BANDS + 1).astype(int)
            for i in range(BANDS):
                if rnd(g, i, frame, 3) < 0.45:
                    continue
                dx = int((rnd(g, i, frame) - 0.5) * 2 * SHEAR_PX * k)
                buf[edges[i]:edges[i + 1]] = np.roll(buf[edges[i]:edges[i + 1]], dx, axis=1)
    return buf


def render(t):
    c = Canvas()
    for layer in LAYERS:
        t0, t1 = layer.ACTIVE
        if t0 <= t < t1:
            layer.draw(c, t)
    buf = _shear(c.buf, t)
    return (np.clip(buf, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)


def all_events():
    ev = []
    for layer in LAYERS:
        ev.extend(layer.events())
    return sorted(ev, key=lambda e: e[0])
