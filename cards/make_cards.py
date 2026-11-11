"""Threadline social cards (16:9, 3200x1800), dark and light.

Layout follows the Gloam references: big light headline top-left, small
lockup, and the engraving turned into ASCII along the bottom edge.
Run: C:\\Python314\\python.exe make_cards.py
"""
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

import engrave

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import pixelfont  # noqa: E402

OUT = Path(__file__).resolve().parent / "out"
SRC = Path(__file__).resolve().parent / "src_img" / "engraving_b.png"
W, H = 3200, 1800
M = 144                                   # outer margin, same ratio as the reference
CELL = 12                                 # ASCII cell width at 3200 px
ART_CROP = (0, 325, 1344, 690)            # engraving rows kept (mirrored image)
SKY_ROWS = 190                            # rows above the horizon where the wire lives
HANDLE, DOMAIN = "@threadline", "threadline.app"   # placeholders until the client confirms

THEMES = {
    "dark": {"bg": (0, 0, 0), "fg": (255, 255, 255), "dim": (150, 150, 150)},
    "light": {"bg": (255, 255, 255), "fg": (0, 0, 0), "dim": (105, 105, 105)},
}
FAVICON = ROOT / "out" / "logo" / "threadline_favicon.svg"


def font(weight, size):
    return ImageFont.truetype(str(ROOT / "assets" / "fonts" / f"JetBrainsMono-{weight}.ttf"), size)


def mark_cells():
    """Pixel cells of the 16x16 mark, parsed from the favicon's path."""
    d = re.search(r'fill="#fff" d="([^"]+)"', FAVICON.read_text()).group(1)
    cells = []
    for x, y, w in re.findall(r"M(\d+) (\d+)h(\d+)", d):
        cells += [(int(x) + i, int(y)) for i in range(int(w))]
    return cells


def lockup(d, x, y, pitch, color):
    """Mark + pixel wordmark, top-left at (x, y). Returns its width."""
    for cx, cy in mark_cells():
        d.rectangle((x + cx * pitch, y + cy * pitch, x + (cx + 1) * pitch - 1, y + (cy + 1) * pitch - 1), fill=color)
    wp = pitch * 16 // 10 * 0.62
    ww, wh = pixelfont.size("threadline")
    wx, wy = x + 16 * pitch + 5 * pitch, y + (16 * pitch - wh * wp) / 2
    gap = max(1, round(wp * 0.1))
    for cx, cy in pixelfont.cells("threadline"):
        px, py = wx + cx * wp, wy + cy * wp
        d.rectangle((px, py, px + wp - gap, py + wp - gap), fill=color)
    return wx + ww * wp - x


def runs(d, x, base, parts):
    """Draw [(text, font, fill)] on one baseline. Returns {text: bbox}."""
    boxes = {}
    for text, f, fill in parts:
        d.text((x, base), text, font=f, fill=fill, anchor="ls")
        boxes[text] = d.textbbox((x, base), text, font=f, anchor="ls")
        x += f.getlength(text)
    return boxes


def brackets(d, box, color, pad=(56, 50), t=10):
    """The logo's two brackets (B = A rotated 180°) around a phrase."""
    x0, y0, x1, y1 = box[0] - pad[0], box[1] - pad[1], box[2] + pad[0], box[3] + pad[1]
    la, lb = min(140, (x1 - x0) * 0.3), (y1 - y0) * 0.55
    a = [(0, 0), (la, 0), (la - t, t), (t, t), (t, lb - t), (0, lb)]
    d.polygon([(x0 + px, y0 + py) for px, py in a], fill=color)
    d.polygon([(x1 - px, y1 - py) for px, py in a], fill=color)


_ART = {}


def art(theme, fade_left):
    key = (theme, fade_left)
    if key not in _ART:
        img = engrave.load_ink(SRC, crop=ART_CROP, sky_rows=SKY_ROWS)
        lum = engrave.light_map(img, "negative", 0.12, 1.3).filter(ImageFilter.GaussianBlur(0.6))
        lines, f, top, cw, ch = engrave.match(lum, W, CELL)
        fade = (lambda u, v: min(1.0, max(0.0, (u - 0.12) / 0.30))) if fade_left else None
        _ART[key] = engrave.render(lines, f, top, cw, ch, THEMES[theme]["fg"], fade)
    return _ART[key]


def canvas(theme, fade_left=False):
    c = THEMES[theme]
    im = Image.new("RGB", (W, H), c["bg"])
    layer = art(theme, fade_left)
    im.paste(layer, ((W - layer.width) // 2, H - layer.height), layer)
    return im, ImageDraw.Draw(im), c


def card_definition(theme):
    im, d, c = canvas(theme)
    lockup(d, M, 128, 6, c["fg"])
    runs(d, M - 10, 640, [("threadline", font("ExtraLight", 300), c["fg"])])
    runs(d, M, 760, [("noun", font("Light", 58), c["dim"]), ("  ·  onchain research", font("Light", 58), c["dim"])])
    runs(d, M, 890, [("The line between a token and the wallets behind it.", font("Light", 84), c["fg"])])
    return im


def card_last_post(theme):
    im, d, c = canvas(theme, fade_left=True)
    big = font("Light", 196)
    b = runs(d, M, 430, [("This is the ", big, c["fg"]), ("last post", big, c["fg"])])
    brackets(d, b["last post"], c["fg"])
    runs(d, M, 660, [("in the thread.", big, c["fg"])])
    sub, strong = font("Light", 58), font("Medium", 58)
    runs(d, M, 850, [("Anything below this could be phishing or spam.", sub, c["dim"])])
    runs(d, M, 945, [("Only trust ", sub, c["dim"]), (HANDLE, strong, c["fg"]), (" and ", sub, c["dim"]),
                     (DOMAIN, strong, c["fg"]), (". We never DM you first.", sub, c["dim"])])
    lockup(d, M, 1070, 6, c["fg"])
    return im


def card_announce(theme):
    im, d, c = canvas(theme, fade_left=True)
    lockup(d, M, 128, 6, c["fg"])
    runs(d, M, 420, [("NEW  ·  HOLDERS MODULE", font("Medium", 46), c["dim"])])
    big = font("Light", 176)
    runs(d, M, 630, [("Every link comes", big, c["fg"])])
    b = runs(d, M, 850, [("with its evidence", big, c["fg"])])
    brackets(d, b["with its evidence"], c["fg"])
    sub = font("Light", 58)
    runs(d, M, 1010, [("Click any connection between two wallets to see why", sub, c["dim"])])
    runs(d, M, 1100, [("they're linked, and what we still can't confirm.", sub, c["dim"])])
    return im


CARDS = {"definition": card_definition, "last-post": card_last_post, "announce": card_announce}


def main():
    OUT.mkdir(exist_ok=True)
    for name, fn in CARDS.items():
        for theme in THEMES:
            im = fn(theme)
            im.save(OUT / f"threadline_card_{name}_{theme}_3200.png")
            im.resize((1600, 900), Image.LANCZOS).save(OUT / f"threadline_card_{name}_{theme}_1600.png")
            print("ok", name, theme)


if __name__ == "__main__":
    main()
