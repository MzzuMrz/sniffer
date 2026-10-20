"""Composes one frame from all layers, in back-to-front order."""
import numpy as np

from canvas import Canvas
from layers import (brackets, captions, demo_graph, demo_history, demo_permissions, demo_trace, evidence, header,
                    headline, lockup, tabs, wordmark, workspace)

LAYERS = [tabs, workspace, headline, wordmark, header, captions,
          demo_graph, demo_trace, demo_permissions, demo_history, evidence, lockup, brackets]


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
