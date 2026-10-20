"""Modules 01-03: token overview, holder connections, token security. Each one fills a single bar.

Every module exposes draw(c, t, s, a), keys(s) -> [(time, rect)] for the bracket frame, and events(s).
"""
import math

from canvas import text_width
from config import DIM, FAINT, GRAY, WHITE
from data import CHECKS, EDGES, NODES, OVERVIEW_FINDINGS, OVERVIEW_ROWS, SUPPLY
from glyphs import advance
from layers.common import X0, X1, Y0, appear, label, pop, tag
from motion import ease_out, progress
from timeline import b

A22 = advance(22)


# ---- 01 overview -------------------------------------------------------------------------------
def overview_draw(c, t, s, a):
    for j, (key, value) in enumerate(OVERVIEW_ROWS):
        t_in = s + 0.04 + j * b(0.25)
        y = Y0 + j * 58
        pop(c, key, X0, y, t, t_in, 100 + j, 22, GRAY * a)
        pop(c, value, X0 + 12 * A22, y, t, t_in + 0.03, 120 + j, 22, WHITE * a, "m" if j == 0 else "r")
    label(c, "findings so far", X1, Y0, t, s + b(1), a, 140)
    for j, (kind, line) in enumerate(OVERVIEW_FINDINGS):
        t_in = s + b(1.5) + j * b(0.25)
        y = Y0 + 46 + j * 44
        tag(c, kind, X1, y, t, t_in, a, 150 + j, 22)
        level = WHITE if j < 2 else GRAY
        pop(c, line, X1 + 5 * A22, y, t, t_in + 0.03, 160 + j, 22, level * a)


def overview_keys(s):
    return [(s + b(0.6), (X0 - 10, Y0 + 5 * 58 - 8, 26 * A22, 44)),
            (s + b(2.4), (X1 - 10, Y0 + 38, 43 * A22, 96))]


def overview_events(s):
    return [(s + 0.04, "data", {"dur": b(1.5), "level": 0.6}),
            (s + b(1.5), "type", {"dur": b(1.2), "n": 16, "level": 0.6}),
            (s + b(2.4), "lock", {"level": 0.8})]


# ---- 02 holders --------------------------------------------------------------------------------
BAR_N = 100
GX, GY, GS = 820, 400, 1.15


def _node_xy(key):
    x, y, *_ = NODES[key]
    return GX + x * GS, GY + y * GS


def _node_size(pct):
    return (7 + math.sqrt(pct) * 8) * GS * 0.85 if pct else 9


def _supply(c, t, s, a):
    adv = advance(20)
    k = ease_out(progress(t, s + 0.04, b(1)))
    shown = int(BAR_N * k)
    pos = 0
    for name, pct, ch in SUPPLY:
        n = round(pct)
        vis = max(0, min(n, shown - pos))
        level = WHITE if name == "cluster A" else DIM if ch == "." else GRAY
        c.text(ch * vis, X0 + pos * adv, Y0, 20, level * a, "m")
        pos += n
    x = X0
    for j, (name, pct, _ch) in enumerate(SUPPLY):
        s_txt = f"{pct}% {name}"
        level = WHITE if name == "cluster A" else GRAY
        pop(c, s_txt, x, Y0 + 40, t, s + b(0.5) + j * b(0.125), 200 + j, 15, level * a)
        x += text_width(s_txt, 15) + 36


def _group(c, t, s, a):
    t_in = s + b(1)
    pop(c, "cluster A · 18.4%", X0, Y0 + 130, t, t_in, 210, 34, WHITE * a, "m")
    for j, key in enumerate(("subj", "w3", "w2", "w4")):
        pop(c, NODES[key][3], X0, Y0 + 200 + j * 36, t, t_in + j * b(0.125), 211 + j, 20, GRAY * a)
    pop(c, "4 wallets, one funder,", X0, Y0 + 370, t, s + b(2), 216, 20, GRAY * a)
    pop(c, "one direct token transfer.", X0, Y0 + 400, t, s + b(2.1), 217, 20, GRAY * a)


def _graph(c, t, s, a):
    keys = list(NODES)
    for i, (p, q, strong) in enumerate(EDGES):
        prog = ease_out(progress(t, s + b(2) + i * b(0.125), b(0.5)))
        (x0, y0), (x1, y1) = _node_xy(p), _node_xy(q)
        d = math.hypot(x1 - x0, y1 - y0)
        cut0 = (_node_size(NODES[p][2]) / 2 + 8) / d
        cut1 = (_node_size(NODES[q][2]) / 2 + 8) / d
        xa, ya = x0 + (x1 - x0) * cut0, y0 + (y1 - y0) * cut0
        xb, yb = x1 - (x1 - x0) * cut1, y1 - (y1 - y0) * cut1
        c.dotted(xa, ya, xb, yb, (GRAY if strong else FAINT) * a, 9 if strong else 14, 3, prog)
    for i, key in enumerate(keys):
        x, y, pct, name, kind = NODES[key]
        k = appear(t, s + b(0.75) + i * b(0.125))
        if k <= 0:
            continue
        sx, sy = _node_xy(key)
        size = _node_size(pct) * (0.6 + 0.4 * k)
        level = WHITE if kind in ("clu", "fund") else GRAY if kind == "known" else DIM
        c.square(sx - size / 2, sy - size / 2, size, level * a)
        if kind in ("clu", "fund", "zero", "known") and k >= 1:
            txt = name + (f"  {pct}%" if kind == "clu" else "")
            c.clear(sx - text_width(txt, 15) / 2 - 4, sy + size / 2 + 4, text_width(txt, 15) + 8, 22)
            c.text(txt, sx - text_width(txt, 15) / 2, sy + size / 2 + 6, 15, (GRAY if kind != "zero" else DIM) * a)


def holders_draw(c, t, s, a):
    _supply(c, t, s, a)
    _group(c, t, s, a)
    _graph(c, t, s, a)


def holders_keys(s):
    pts = [_node_xy(k) for k in ("w3", "subj", "w2", "w4")]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    cluster_x = X0 + round(SUPPLY[0][1]) * advance(20)
    return [(s + b(0.5), (cluster_x - 8, Y0 - 8, round(SUPPLY[1][1]) * advance(20) + 16, 34)),
            (s + b(2.6), (min(xs) - 70, min(ys) - 40, max(xs) - min(xs) + 140, max(ys) - min(ys) + 90))]


def holders_events(s):
    ev = [(s + 0.04, "data", {"dur": b(1), "level": 0.5})]
    ev += [(s + b(0.75) + i * b(0.125), "blip", {"i": i}) for i in range(len(NODES)) if i % 2 == 0]
    ev += [(s + b(2.6), "lock", {"level": 0.9})]
    return ev


# ---- 03 security -------------------------------------------------------------------------------
SEC_STEP = 70


def security_draw(c, t, s, a):
    for j, (state, name, result) in enumerate(CHECKS):
        t_in = s + 0.04 + j * b(0.25)
        y = Y0 + j * SEC_STEP
        tag(c, state, X0, y, t, t_in, a, 300 + j, 22)
        pop(c, name, X0 + 6 * A22, y, t, t_in + 0.02, 310 + j, 22, (WHITE if state == "detected" else GRAY) * a)
        level = WHITE if state == "detected" else GRAY if state == "context" else DIM * 1.3
        pop(c, result, X0 + 31 * A22, y, t, t_in + 0.05, 320 + j, 22, level * a, "m" if state == "detected" else "r")
    legend = "[!] issue found   [~] needs context   [ok] checked   [?] could not check"
    pop(c, legend, X0, Y0 + len(CHECKS) * SEC_STEP + 24, t, s + b(2.5), 330, 15, DIM * a)


def security_keys(s):
    return [(s + b(1.4), (X0 - 10, Y0 + 4 * SEC_STEP - 8, 60 * A22, 44))]


def security_events(s):
    ev = [(s + 0.04 + j * b(0.25), "blip", {"i": j}) for j in range(len(CHECKS))]
    return ev + [(s + b(1.4), "lock", {"level": 1.0})]
