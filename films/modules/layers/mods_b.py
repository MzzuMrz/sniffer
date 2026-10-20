"""Modules 04-06: deployer research, funding trace, social history. Same interface as mods_a."""
from canvas import centered_x, text_width
from config import DIM, FAINT, GRAY, WHITE
from data import (BIO, DEPLOYER_HEAD, DEPLOYER_PATTERN, FUND_CHAIN, FUND_HOPS, FUND_OPEN, FUND_OUT,
                  HANDLES, LAUNCHES, SOCIAL_ID)
from glyphs import advance
from layers.common import X0, Y0, appear, draw_edge, draw_node, node_extent, point_on_edge, pop, tag
from motion import ease_out, morph, progress, resolve
from timeline import b

A22 = advance(22)


# ---- 04 deployer -------------------------------------------------------------------------------
COLS = [0, 12, 28, 40, 52]
HEADS = ["token", "created", "peak", "now", "dev allocation"]
ROW_Y, ROW_STEP = Y0 + 120, 62


def deployer_draw(c, t, s, a):
    pop(c, DEPLOYER_HEAD, X0, Y0, t, s + 0.04, 400, 22, GRAY * a)
    for k, h in enumerate(HEADS):
        pop(c, h, X0 + COLS[k] * A22, Y0 + 66, t, s + b(0.25), 405 + k, 18, DIM * a)
    if t >= s + b(0.25):
        c.hdots(X0, X0 + 82 * A22, Y0 + 98, FAINT * a)
    for j, row in enumerate(LAUNCHES):
        t_in = s + b(0.5) + j * b(0.5)
        last = j == len(LAUNCHES) - 1
        for k, cell in enumerate(row):
            level = WHITE if last else GRAY
            pop(c, cell, X0 + COLS[k] * A22, ROW_Y + j * ROW_STEP, t, t_in + 0.02 * k, 410 + 10 * j + k, 22,
                level * a, "m" if last and k == 0 else "r")
    pop(c, DEPLOYER_PATTERN, X0, ROW_Y + 4 * ROW_STEP + 40, t, s + b(2.75), 460, 22, GRAY * a)
    tag(c, "hint", X0, ROW_Y + 4 * ROW_STEP + 84, t, s + b(3), a, 461, 18)
    pop(c, "past behaviour, not intent", X0 + 5 * advance(18), ROW_Y + 4 * ROW_STEP + 84, t, s + b(3), 462, 18,
        DIM * a)


def deployer_keys(s):
    return [(s + b(2.2), (X0 - 10, ROW_Y + 3 * ROW_STEP - 8, 80 * A22, 44)),
            (s + b(3.1), (X0 - 10, ROW_Y + 4 * ROW_STEP + 32, len(DEPLOYER_PATTERN) * A22 + 20, 44))]


def deployer_events(s):
    ev = [(s + 0.04, "type", {"dur": 0.3, "n": 12, "level": 0.5})]
    ev += [(s + b(0.5) + j * b(0.5), "data", {"dur": 0.18, "level": 0.6}) for j in range(len(LAUNCHES))]
    return ev + [(s + b(2.2), "lock", {"level": 0.9})]


# ---- 05 funding --------------------------------------------------------------------------------
NODE_SIZE = 18
CHAIN_XY = [(300, 520), (760, 520), (1170, 520)]
OUT_XY = [(1600, 330 + 140 * j) for j in range(4)]
T_CHAIN = [0.0, 0.75, 1.5]                  # beats: when each chain node resolves
T_FAN = 1.75


def _ext(lbl):
    return node_extent(f"{lbl}", NODE_SIZE)


def _edge(c, t, p, q, lp, lq, t0, amount, seed, a, lead=False):
    k = ease_out(progress(t, t0, b(0.5)))
    if k <= 0:
        return
    draw_edge(c, p, q, _ext(lp), _ext(lq), GRAY * a, k, 3, 10)
    if lead and k < 1:
        x, y = point_on_edge(p, q, _ext(lp), _ext(lq), k)
        c.square(x - 5, y - 5, 10, WHITE * a)
    if k >= 1:
        mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
        pop(c, amount, mx - text_width(amount, 15) / 2, my - 30, t, t0 + b(0.5), seed, 15, WHITE * a)


def funding_draw(c, t, s, a):
    for i in range(len(FUND_HOPS)):
        _edge(c, t, CHAIN_XY[i], CHAIN_XY[i + 1], FUND_CHAIN[i][0], FUND_CHAIN[i + 1][0],
              s + b(T_CHAIN[i] + 0.25), FUND_HOPS[i], 500 + i, a, lead=True)
    for j, (lbl, _sub, amount) in enumerate(FUND_OUT):
        _edge(c, t, CHAIN_XY[2], OUT_XY[j], FUND_CHAIN[2][0], lbl, s + b(T_FAN + 0.125 * j), amount, 510 + j, a,
              lead=True)
    for i, (lbl, sub) in enumerate(FUND_CHAIN):
        if t >= s + b(T_CHAIN[i]):
            level = WHITE if sub == "funder" else GRAY
            draw_node(c, *CHAIN_XY[i], lbl, sub, t, s + b(T_CHAIN[i]), level * a, GRAY * a, 520 + i, NODE_SIZE)
    for j, (lbl, sub) in enumerate((o[0], o[1]) for o in FUND_OUT):
        t_in = s + b(T_FAN + 0.125 * j + 0.5)
        if t >= t_in:
            draw_node(c, *OUT_XY[j], lbl, sub, t, t_in, GRAY * a, DIM * a, 530 + j, NODE_SIZE)
    for j, line in enumerate(FUND_OPEN):
        t_in = s + b(3 + 0.25 * j)
        tag(c, "open", X0, 860 + 40 * j, t, t_in, a, 540 + j, 18)
        pop(c, line, X0 + 5 * advance(18), 860 + 40 * j, t, t_in, 545 + j, 18, DIM * 1.3 * a)


def funding_keys(s):
    x, y = CHAIN_XY[2]
    w = text_width(f"[ {FUND_CHAIN[2][0]} ]", NODE_SIZE)
    return [(s + b(1.75), (x - w / 2 - 6, y - 26, w + 12, 60))]


def funding_events(s):
    ev = [(s + b(T_CHAIN[i]), "blip", {"i": i}) for i in range(3)]
    ev += [(s + b(T_FAN), "data", {"dur": b(1), "level": 0.6}), (s + b(1.75), "lock", {"level": 0.9})]
    return ev + [(s + b(3), "type", {"dur": 0.3, "n": 10, "level": 0.4})]


# ---- 06 social ---------------------------------------------------------------------------------
HANDLE_SIZE = 64
HANDLE_Y = 420
LINE_Y = 780
POINTS = [(d, h) for d, h, _ in HANDLES] + [(BIO[2], "bio changed")]


def _handle_seq(t, s):
    prev, seq = "", None
    for k, (_d, handle, _note) in enumerate(HANDLES):
        if t >= s + b(k):
            seq = morph(prev, handle, t, s + b(k), b(0.6), 600 + k, rate=24)
        prev = handle
    return seq


def social_draw(c, t, s, a):
    pop(c, SOCIAL_ID, centered_x(SOCIAL_ID, 20, 960), Y0, t, s + 0.04, 590, 20, GRAY * a)
    seq = _handle_seq(t, s)
    if seq:
        width = len(seq) * advance(HANDLE_SIZE)
        c.seq(seq, 960 - width / 2, HANDLE_Y, HANDLE_SIZE, WHITE * a, "m")
    bio = f'bio "{BIO[0]}"'
    if t >= s + b(2):
        new = f'bio "{BIO[1]}"'
        seq = morph(bio, new, t, s + b(3), b(0.6), 610) if t >= s + b(3) else resolve(bio, t, s + b(2), 0.2, 611)
        c.seq(seq, 960 - len(max(bio, new, key=len)) * advance(26) / 2, HANDLE_Y + 120, 26, GRAY * a)
    c.hdots(300, 1620, LINE_Y, FAINT * a)
    for i, (date, what) in enumerate(POINTS):
        t_in = s + b(i)
        k = appear(t, t_in)
        if k <= 0:
            continue
        x = 300 + i * 440
        current = i == min(3, int((t - s) / b(1)))
        c.square(x - 6, LINE_Y - 6, 12, (WHITE if current else GRAY) * a)
        pop(c, date, x - text_width(date, 18) / 2, LINE_Y - 50, t, t_in, 620 + i, 18, GRAY * a)
        pop(c, what, x - text_width(what, 15) / 2, LINE_Y + 26, t, t_in, 630 + i, 15, DIM * 1.3 * a)


def social_keys(s):
    w = len(HANDLES[-1][1]) * advance(HANDLE_SIZE)
    return [(s + b(2.3), (960 - w / 2 - 10, HANDLE_Y - 6, w + 20, 96))]


def social_events(s):
    ev = [(s + b(k), "type", {"dur": b(0.6), "n": 10, "level": 0.6}) for k in range(3)]
    return ev + [(s + b(2.3), "lock", {"level": 0.9}), (s + b(3), "type", {"dur": 0.3, "n": 12, "level": 0.6})]
