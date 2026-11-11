"""Engraving -> ASCII by shape matching.

Each cell picks the JetBrains Mono glyph whose rendered shape is closest
to the ink in that patch, so hatching keeps its direction instead of
collapsing into a brightness ramp.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = ROOT / "assets" / "fonts"
GLYPHS = " .:-_/\\|+#'"   # the logo ramp plus line strokes
ADVANCE = 0.6          # JetBrains Mono advance width, in em
CELL_RATIO = 1.5       # cell height / width


def glyph_masks(cw, ch, weight="Regular"):
    font = ImageFont.truetype(str(FONT_DIR / f"JetBrainsMono-{weight}.ttf"), round(cw / ADVANCE))
    asc, desc = font.getmetrics()
    top = (ch - (asc + desc)) / 2
    masks = []
    for g in GLYPHS:
        im = Image.new("L", (cw, ch), 0)
        ImageDraw.Draw(im).text((0, top), g, font=font, fill=255)
        masks.append(np.asarray(im, np.float32) / 255)
    return font, top, np.stack(masks)


def load_ink(path, mirror=True, crop=None, sky_rows=0, thicken=3):
    """Grayscale engraving on white paper. Thin strokes in the top sky_rows
    (the wire) are thickened so they survive the cell grid."""
    im = ImageOps.grayscale(Image.open(path))
    if mirror:
        im = ImageOps.mirror(im)
    if crop:
        im = im.crop(crop)
    if sky_rows:
        sky = im.crop((0, 0, im.width, sky_rows)).filter(ImageFilter.MinFilter(thicken))
        im.paste(sky, (0, 0))
    return im


def sky_mask(img, thr=0.10, open_px=9):
    """1 above the horizon, 0 on land. Thin ink (poles, wire) is opened away first."""
    opened = np.asarray(img.filter(ImageFilter.MaxFilter(open_px)), np.float32) / 255
    ink = 1 - opened
    h, w = ink.shape
    land = ink > thr
    top = np.where(land.any(0), land.argmax(0), h)
    k = 31
    pad = np.pad(top, k // 2, mode="edge")
    top = np.array([np.median(pad[i:i + k]) for i in range(w)]).astype(int)
    return (np.arange(h)[:, None] < top[None, :]).astype(np.float32)


def light_map(img, mode="negative", lift=0.0, gain=1.0):
    """What becomes characters. negative: ink is light. paper: land paper is light,
    while ink in the sky (poles, wire) stays light so it doesn't vanish."""
    ink = 1 - np.asarray(img, np.float32) / 255
    if mode == "negative":
        lum = ink
    else:
        sky = sky_mask(img)
        sky = np.asarray(Image.fromarray((sky * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6)), np.float32) / 255
        lum = sky * ink + (1 - sky) * (1 - ink)
    return Image.fromarray((np.clip((lum - lift) * gain, 0, 1) * 255).astype(np.uint8))


def match(lum_img, width, cw, weight="Regular"):
    """Return (rows of text, font, top offset, cell w, cell h)."""
    ch = round(cw * CELL_RATIO)
    cols = width // cw
    rows = round(lum_img.height * (cols * cw) / lum_img.width / ch)
    big = lum_img.resize((cols * cw, rows * ch), Image.LANCZOS)
    ink = np.asarray(big, np.float32) / 255
    patches = ink.reshape(rows, ch, cols, cw).transpose(0, 2, 1, 3).reshape(rows * cols, -1)
    font, top, masks = glyph_masks(cw, ch, weight)
    g = masks.reshape(len(GLYPHS), -1)
    dist = (g ** 2).sum(1)[None, :] - 2 * patches @ g.T
    idx = dist.argmin(1).reshape(rows, cols)
    lines = ["".join(GLYPHS[i] for i in row) for row in idx]
    return lines, font, top, cw, ch


def render(lines, font, top, cw, ch, fg, alpha_fn=None):
    """RGBA layer with the ASCII drawn; alpha_fn(x, y) -> 0..1 fades cells."""
    w, h = len(lines[0]) * cw, len(lines) * ch
    layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for r, line in enumerate(lines):
        for c, g in enumerate(line):
            if g == " ":
                continue
            a = alpha_fn(c * cw / w, r * ch / h) if alpha_fn else 1.0
            if a <= 0.02:
                continue
            d.text((c * cw, r * ch + top), g, font=font, fill=(*fg, round(255 * a)))
    return layer
