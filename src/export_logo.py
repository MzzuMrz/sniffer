"""Standalone logo exports, white on black, built from the same procedural grid as the video.

  python export_logo.py  -> out/logo/*.png, *.svg, *.txt
"""
import numpy as np
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.ttLib import TTFont
from PIL import Image

import logo
import pixelfont
from canvas import Canvas
from config import FONT_DIR, OUT_DIR
from glyphs import advance, line_box
from timeline import TAGLINE, WORDMARK

LOGO_DIR = OUT_DIR / "logo"
GRAY_TAG = 0.67

# Lockup geometry in "units" of one mark cell width; matches the video's final frame.
CELL_RATIO = 16 / 11          # cell height / width
WM_PITCH = 7 / 11
WM_GAP = 58 / 11
TAG_GAP = 40 / 11
TAG_SIZE = 25 / 11


def layout(cw):
    """Positions for a lockup whose mark cell is cw px wide, relative to the lockup's top-left."""
    ch = cw * CELL_RATIO
    mark_w, mark_h = logo.COLS * cw, logo.ROWS * ch
    pw, ph = pixelfont.size(WORDMARK)
    pitch = WM_PITCH * cw
    wm_w = pw * pitch
    tag_size = TAG_SIZE * cw
    tag_w = len(TAGLINE) * advance(tag_size)
    width = max(mark_w, wm_w, tag_w)
    wm_y = mark_h + WM_GAP * cw
    tag_y = wm_y + ph * pitch + TAG_GAP * cw
    height = tag_y + line_box(tag_size)
    return {"cw": cw, "ch": ch, "width": width, "height": height, "mark": ((width - mark_w) / 2, 0),
            "wm": ((width - wm_w) / 2, wm_y), "pitch": pitch, "tag": ((width - tag_w) / 2, tag_y),
            "tag_size": tag_size, "mark_w": mark_w, "mark_h": mark_h}


def raster(w, h, cw, with_type=True):
    L = layout(cw)
    total_h = L["height"] if with_type else L["mark_h"]
    total_w = L["width"] if with_type else L["mark_w"]
    ox, oy = (w - total_w) / 2, (h - total_h) / 2
    c = Canvas(w, h)
    mx = ox + (L["mark"][0] if with_type else 0)
    logo.draw(c, mx, oy, cw, L["ch"], cw / 0.6, 1.0, "m")
    if with_type:
        pixelfont.draw(c, WORDMARK, ox + L["wm"][0], oy + L["wm"][1], L["pitch"])
        c.text(TAGLINE, ox + L["tag"][0], oy + L["tag"][1], L["tag_size"], GRAY_TAG)
    return np.clip(c.buf, 0, 1)


def save_png(a, name, transparent=False):
    v = (a * 255 + 0.5).astype(np.uint8)
    if transparent:
        img = Image.merge("RGBA", [Image.new("L", v.shape[::-1], 255)] * 3 + [Image.fromarray(v)])
    else:
        img = Image.fromarray(v)
    img.save(LOGO_DIR / name)
    print(LOGO_DIR / name)


def svg(name, cw=22.0, margin=120, with_type=True):
    """Vector lockup: mark and tagline glyphs as outlines, wordmark pixels as rects."""
    L = layout(cw)
    w = (L["width"] if with_type else L["mark_w"]) + 2 * margin
    h = (L["height"] if with_type else L["mark_h"]) + 2 * margin
    defs, body = {}, []

    def glyph_use(ch, x, y_top, size, weight, fill):
        font = TTFont(FONT_DIR / ("JetBrainsMono-Medium.ttf" if weight == "m" else "JetBrainsMono-Regular.ttf"))
        upm, asc = font["head"].unitsPerEm, font["hhea"].ascent
        key = f"{weight}-{ord(ch):x}"
        if key not in defs:
            gname = font.getBestCmap()[ord(ch)]
            pen = SVGPathPen(font.getGlyphSet())
            font.getGlyphSet()[gname].draw(pen)
            defs[key] = pen.getCommands()
        s = size / upm
        baseline = y_top + asc * s
        body.append(f'<use href="#{key}" transform="translate({x:.2f} {baseline:.2f}) scale({s:.5f} {-s:.5f})" '
                    f'fill="{fill}"/>')

    mx = margin + (L["mark"][0] if with_type else 0)
    size = cw / 0.6
    off_y = (L["ch"] - line_box(size)) / 2
    for c, r, ch in logo.cells():
        glyph_use(ch, mx + c * cw, margin + r * L["ch"] + off_y, size, "m", "#fff")
    if with_type:
        p = L["pitch"]
        sq = p - round(p * 0.1)
        for c, r in pixelfont.cells(WORDMARK):
            body.append(f'<rect x="{margin + L["wm"][0] + c * p:.2f}" y="{margin + L["wm"][1] + r * p:.2f}" '
                        f'width="{sq:.2f}" height="{sq:.2f}" fill="#fff"/>')
        adv = advance(L["tag_size"])
        gray = "#{0:02x}{0:02x}{0:02x}".format(int(GRAY_TAG * 255))
        for i, ch in enumerate(TAGLINE):
            if ch != " ":
                glyph_use(ch, margin + L["tag"][0] + i * adv, margin + L["tag"][1], L["tag_size"], "r", gray)
    paths = "".join(f'<path id="{k}" d="{d}"/>' for k, d in defs.items())
    doc = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}">'
           f'<rect width="100%" height="100%" fill="#000"/><defs>{paths}</defs>{"".join(body)}</svg>')
    (LOGO_DIR / name).write_text(doc, encoding="utf-8")
    print(LOGO_DIR / name)


def main():
    LOGO_DIR.mkdir(parents=True, exist_ok=True)
    save_png(raster(3840, 2160, 22), "threadline_lockup_white-on-black_3840x2160.png")
    save_png(raster(2048, 2048, 26), "threadline_lockup_white-on-black_2048.png")
    save_png(raster(2048, 2048, 26), "threadline_lockup_white_transparent_2048.png", transparent=True)
    save_png(raster(2048, 2048, 36, with_type=False), "threadline_mark_white-on-black_2048.png")
    save_png(raster(2048, 2048, 36, with_type=False), "threadline_mark_white_transparent_2048.png", transparent=True)
    svg("threadline_lockup_white-on-black.svg")
    svg("threadline_mark_white-on-black.svg", with_type=False)
    (LOGO_DIR / "threadline_mark.txt").write_text(logo.as_text() + "\n", encoding="utf-8")
    print(LOGO_DIR / "threadline_mark.txt")


if __name__ == "__main__":
    main()
