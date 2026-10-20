"""Single-channel frame buffer (0 black .. 1 white) with character, pixel and dotted-path primitives."""
import math

import numpy as np

from config import W, H
from glyphs import advance, glyph, line_box


class Canvas:
    def __init__(self, w=W, h=H):
        self.w, self.h = w, h
        self.buf = np.zeros((h, w), np.float32)

    # ---- low level -------------------------------------------------------
    def _blit(self, arr, x, y, k):
        h, w = arr.shape
        x0, y0 = max(x, 0), max(y, 0)
        x1, y1 = min(x + w, self.w), min(y + h, self.h)
        if x0 >= x1 or y0 >= y1:
            return
        reg = self.buf[y0:y1, x0:x1]
        np.maximum(reg, arr[y0 - y:y1 - y, x0 - x:x1 - x] * k, out=reg)

    def clear(self, x, y, w, h):
        """Paint black: used as a plate so text stays readable over busy layers."""
        x0, y0 = max(int(x), 0), max(int(y), 0)
        x1, y1 = min(int(x + w), self.w), min(int(y + h), self.h)
        if x0 < x1 and y0 < y1:
            self.buf[y0:y1, x0:x1] = 0.0

    def dim(self, factor):
        self.buf *= factor

    def square(self, x, y, s, a=1.0):
        x0, y0 = int(round(x)), int(round(y))
        s = max(1, int(round(s)))
        x1, y1 = min(x0 + s, self.w), min(y0 + s, self.h)
        x0, y0 = max(x0, 0), max(y0, 0)
        if x0 < x1 and y0 < y1 and a > 0:
            reg = self.buf[y0:y1, x0:x1]
            np.maximum(reg, a, out=reg)

    # ---- text ------------------------------------------------------------
    def char(self, ch, x, y, size=20, a=1.0, weight="r"):
        if ch == " " or a <= 0.004:
            return
        g = glyph(ch, size, weight)
        if g is None:
            return
        arr, dx, dy = g
        self._blit(arr, int(round(x)) + dx, int(round(y)) + dy, a)

    def text(self, s, x, y, size=20, a=1.0, weight="r"):
        adv = advance(size)
        for i, ch in enumerate(s):
            self.char(ch, x + i * adv, y, size, a, weight)

    def seq(self, seq, x, y, size=20, a=1.0, weight="r"):
        """Draws the output of motion.morph: a list of (char, alpha)."""
        adv = advance(size)
        for i, (ch, al) in enumerate(seq):
            self.char(ch, x + i * adv, y, size, a * al, weight)

    # ---- paths -----------------------------------------------------------
    def dotted(self, x0, y0, x1, y1, a=1.0, step=10, size=3, prog=1.0, start=0.0):
        """Square-dot path from (x0,y0) to (x1,y1). prog reveals it from the start point."""
        length = math.hypot(x1 - x0, y1 - y0)
        if length < 1 or prog <= 0:
            return
        n = int(length // step)
        last = start + (1.0 - start) * prog
        for i in range(n + 1):
            k = i / max(n, 1)
            if k < start or k > last:
                continue
            self.square(x0 + (x1 - x0) * k - size / 2, y0 + (y1 - y0) * k - size / 2, size, a)

    def hdots(self, x0, x1, y, a=1.0, step=8, size=2):
        self.dotted(x0, y, x1, y, a, step, size)


def text_width(s, size):
    return len(s) * advance(size)


def centered_x(s, size, cx):
    return cx - text_width(s, size) / 2


def centered_y(size, cy):
    return cy - line_box(size) / 2
