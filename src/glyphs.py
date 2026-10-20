"""Cached glyph bitmaps for JetBrains Mono. Each glyph is an alpha array plus its offset inside the line box."""
import math
from functools import lru_cache

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from config import FONT_DIR

FONT_FILES = {"r": "JetBrainsMono-Regular.ttf", "m": "JetBrainsMono-Medium.ttf"}
ADVANCE = 0.6        # JetBrains Mono advance width, in em
LINE_BOX = 1.32      # ascender + descender, in em


@lru_cache(maxsize=None)
def font(size, weight="r"):
    return ImageFont.truetype(str(FONT_DIR / FONT_FILES[weight]), size)


def advance(size):
    return size * ADVANCE


def line_box(size):
    return size * LINE_BOX


@lru_cache(maxsize=None)
def glyph(ch, size, weight="r"):
    """Returns (alpha, dx, dy) with offsets from the top-left of the character's line box, or None if blank."""
    f = font(size, weight)
    asc, desc = f.getmetrics()
    pad = 4
    w = int(math.ceil(advance(size))) + 2 * pad
    h = asc + desc + 2 * pad
    img = Image.new("L", (w, h), 0)
    ImageDraw.Draw(img).text((pad, pad + asc), ch, font=f, fill=255, anchor="ls")
    a = np.asarray(img, np.float32) / 255.0
    ys, xs = np.nonzero(a > 0.004)
    if len(ys) == 0:
        return None
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return a[y0:y1, x0:x1].copy(), int(x0 - pad), int(y0 - pad)
