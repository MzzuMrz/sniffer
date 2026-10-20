"""Bitmap font for the 'threadline' wordmark: 5 columns x 10 rows per letter, 2 columns of tracking."""
GLYPH_W, GLYPH_H, TRACK = 5, 10, 2

GLYPHS = {
    "t": [".....",
          ".#...",
          ".#...",
          "####.",
          ".#...",
          ".#...",
          ".#...",
          ".#...",
          ".#..#",
          "..##."],
    "h": ["#....",
          "#....",
          "#....",
          "#.##.",
          "##..#",
          "#...#",
          "#...#",
          "#...#",
          "#...#",
          "#...#"],
    "r": [".....",
          ".....",
          ".....",
          "#.##.",
          "##..#",
          "#....",
          "#....",
          "#....",
          "#....",
          "#...."],
    "e": [".....",
          ".....",
          ".....",
          ".###.",
          "#...#",
          "#...#",
          "#####",
          "#....",
          "#...#",
          ".###."],
    "a": [".....",
          ".....",
          ".....",
          ".###.",
          "....#",
          ".####",
          "#...#",
          "#...#",
          "#..##",
          ".##.#"],
    "d": ["....#",
          "....#",
          "....#",
          ".##.#",
          "#..##",
          "#...#",
          "#...#",
          "#...#",
          "#..##",
          ".##.#"],
    "l": [".##..",
          "..#..",
          "..#..",
          "..#..",
          "..#..",
          "..#..",
          "..#..",
          "..#..",
          "..#..",
          "...##"],
    "i": ["..#..",
          ".....",
          ".....",
          ".##..",
          "..#..",
          "..#..",
          "..#..",
          "..#..",
          "..#..",
          ".###."],
    "n": [".....",
          ".....",
          ".....",
          "#.##.",
          "##..#",
          "#...#",
          "#...#",
          "#...#",
          "#...#",
          "#...#"],
}


def cells(word):
    """List of (col, row) pixel cells for a word, in pixel units."""
    out = []
    for li, ch in enumerate(word):
        rows = GLYPHS[ch]
        for r, line in enumerate(rows):
            for c, v in enumerate(line):
                if v == "#":
                    out.append((li * (GLYPH_W + TRACK) + c, r))
    return out


def size(word):
    return len(word) * (GLYPH_W + TRACK) - TRACK, GLYPH_H


def draw(canvas, word, x, y, pitch, a=1.0, gap_ratio=0.1):
    s = pitch - max(0.0, round(pitch * gap_ratio)) if pitch >= 4 else pitch
    for c, r in cells(word):
        canvas.square(x + c * pitch, y + r * pitch, s, a)
