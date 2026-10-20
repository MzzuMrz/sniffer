"""The single structured workspace the tabs collapse into, with four panels that preview the demos."""
from config import DIM, FAINT, GRAY
from data import CASE_ID, WINDOWS
from layers.common import WIN_ADV, WIN_LH, WIN_SIZE, draw_box, draw_title
from motion import ease_out, fade, progress, resolve
from timeline import T_MERGE, T_NAME, T_TO_HEADER

WS = (160, 250, 1600, 720)       # x, y, w, h
ACTIVE = (T_MERGE, T_TO_HEADER + 0.5)
SIDEBAR_W = 420
PANELS = ["holders.graph", "deployer.trace", "token.permissions", "account.history"]


def workspace_alpha(t):
    """Full while building, dimmed under the name reveal, gone as the name moves to the header."""
    a = 1.0 - 0.72 * progress(t, T_NAME, 0.3)
    return a * (1 - progress(t, T_TO_HEADER, 0.4))


def _panel_rect(i):
    x0 = WS[0] + SIDEBAR_W + 24
    w = (WS[0] + WS[2] - 24 - x0 - 20) / 2
    h = (WS[3] - 100 - 20) / 2
    return x0 + (i % 2) * (w + 20), WS[1] + 80 + (i // 2) * (h + 20), w, h


def _preview(c, i, x, y, w, h, a):
    """Tiny, quiet hints of each demo inside its panel."""
    cx, cy = x + w / 2, y + h / 2 + 10
    if i == 0:
        pts = [(cx, cy), (cx - 120, cy - 50), (cx + 110, cy - 60), (cx + 140, cy + 40), (cx - 90, cy + 60)]
        for p in pts[1:]:
            c.dotted(cx, cy, p[0], p[1], a * 0.8, 9, 2)
        for p in pts:
            c.square(p[0] - 4, p[1] - 4, 8, a)
    elif i == 1:
        for k in range(4):
            px = x + 70 + k * (w - 140) / 3
            c.square(px - 4, cy - 4, 8, a)
            if k:
                c.dotted(px - (w - 140) / 3 + 10, cy, px - 10, cy, a * 0.8, 9, 2)
    elif i == 2:
        for k, row in enumerate(["mint      MINTER  active", "pause     PAUSER  active",
                                 "setFee    OWNER   active", "upgrade   ADMIN   renounced"]):
            c.text(row, x + 40, y + 52 + k * 26, WIN_SIZE, a)
    else:
        for k in range(28):
            hgt = int(1 + 5 * abs(((k * 7919) % 13) / 13 - 0.35))
            for j in range(hgt):
                c.char(":" if j == hgt - 1 else "#", x + 40 + k * 17, y + h - 40 - j * 13, WIN_SIZE, a)


def draw(c, t):
    a = workspace_alpha(t)
    if a <= 0.01:
        return
    x, y, w, h = WS
    cols, rows = int(w // WIN_ADV), int(h // WIN_LH)
    k = ease_out(progress(t, T_MERGE, 0.45))
    draw_box(c, x, y, max(4, round(cols * k)), max(2, round(rows * k)), DIM * a)
    if k < 1:
        return
    t1 = T_MERGE + 0.3
    c.seq(resolve(f"workspace / {CASE_ID}", t, t1, 0.35, 3), x + 28, y + 26, WIN_SIZE, GRAY * a)
    right = f"{len(WINDOWS)} sources linked"
    c.seq(resolve(right, t, t1 + 0.1, 0.35, 4), x + w - 28 - len(right) * WIN_ADV, y + 26, WIN_SIZE, GRAY * a)
    sep_a = FAINT * a * fade(t, t1, 0.3)
    c.hdots(x + 20, x + w - 20, y + 62, sep_a)
    c.dotted(x + SIDEBAR_W, y + 76, x + SIDEBAR_W, y + h - 20, sep_a, 8, 2)
    c.seq(resolve("SOURCES", t, t1, 0.3, 6), x + 28, y + 80, WIN_SIZE, DIM * a)
    for i, name in enumerate(PANELS):
        t_in = T_MERGE + 0.35 + 0.08 * i
        if t < t_in:
            continue
        px, py, pw, ph = _panel_rect(i)
        pk = ease_out(progress(t, t_in, 0.3))
        pc = max(4, round(pw / WIN_ADV * pk))
        pr = max(2, round(ph / WIN_LH * pk))
        draw_box(c, px, py, pc, pr, FAINT * 1.4 * a)
        if pk >= 1:
            draw_title(c, px, py, name, resolve(name, t, t_in + 0.2, 0.3, 40 + i), GRAY * a)
            _preview(c, i, px, py, pw, ph, DIM * a * fade(t, t_in + 0.3, 0.3))


def events():
    return [(T_MERGE, "whoosh", {"dur": 0.45}), (T_MERGE + 0.5, "lock", {"level": 0.6}),
            (T_MERGE + 0.35, "type", {"dur": 0.5, "n": 8})]
