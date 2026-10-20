"""Composes one frame from all layers, in back-to-front order."""
import _paths  # noqa: F401  (film first, shared engine second)
import numpy as np

from canvas import Canvas
from layers import brackets, captions, chrome, court, evidence, holders, hook, lockup, paste, thread

LAYERS = [chrome, captions, hook, paste, holders, thread, evidence, court, lockup, brackets]


def render(t):
    c = Canvas()
    for layer in LAYERS:
        t0, t1 = layer.ACTIVE
        if t0 <= t < t1:
            layer.draw(c, t)
    return (np.clip(c.buf, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8)


def all_events():
    ev = []
    for layer in LAYERS:
        ev.extend(layer.events())
    return sorted(ev, key=lambda e: e[0])
