"""Modules 07-09: research summary (two bars, over the break), watchlists, saved investigations."""
from canvas import text_width
from config import DIM, FAINT, GRAY, WHITE
from data import ALERTS, CASES, SHARE, SNAPSHOT, SUMMARY, WATCHING
from glyphs import advance
from layers.common import TAGS, X0, X1, Y0, draw_box, label, pop, tag
from motion import ease_out, lerp, progress
from timeline import b

A20, A22 = advance(20), advance(22)


# ---- 07 summary --------------------------------------------------------------------------------
SUM_X = [120, 690, 1260]
SUM_LEVEL = [WHITE, GRAY, DIM * 1.5]


def _col_t(s, k):
    return s + b(0.5 + 2.5 * k)


def summary_draw(c, t, s, a):
    for k, (title, kind, lines) in enumerate(SUMMARY):
        t0 = _col_t(s, k)
        x = SUM_X[k]
        tag(c, kind, x, Y0, t, t0, a, 700 + k, 26)
        pop(c, title, x + (len(TAGS[kind]) + 1) * advance(26), Y0, t, t0, 705 + k, 26, SUM_LEVEL[k] * a, "m")
        if t >= t0:
            c.hdots(x, x + 480, Y0 + 50, FAINT * a)
        for j, line in enumerate(lines):
            pop(c, line, x, Y0 + 80 + j * 50, t, t0 + b(0.5) + j * b(0.5), 710 + 10 * k + j, 20, SUM_LEVEL[k] * a)
    note = "Each finding keeps its evidence. Each gap stays visible."
    pop(c, note, X0, Y0 + 400, t, s + b(7), 750, 22, GRAY * a)


def summary_keys(s):
    return [(_col_t(s, k) + b(1.6), (SUM_X[k] - 14, Y0 - 10, 500, 270)) for k in range(3)]


def summary_events(s):
    ev = []
    for k in range(3):
        ev.append((_col_t(s, k), "select", {}))
        ev += [(_col_t(s, k) + b(0.5) + j * b(0.5), "type", {"dur": 0.2, "n": 6, "level": 0.5}) for j in range(4)]
    return ev + [(s + b(7), "type", {"dur": 0.4, "n": 14, "level": 0.5})]


# ---- 08 watchlists -----------------------------------------------------------------------------
ALERT_STEP = 84


def _alert_t(s, i):
    return s + b(0.5 + 0.75 * i)


def watchlists_draw(c, t, s, a):
    label(c, "watching", X0, Y0, t, s + 0.04, a, 800)
    for j, (item, cond) in enumerate(WATCHING):
        t_in = s + 0.04 + j * b(0.25)
        y = Y0 + 50 + j * 64
        pop(c, item, X0, y, t, t_in, 801 + j, 22, WHITE * a, "m")
        pop(c, cond, X0 + 15 * A22, y, t, t_in + 0.03, 810 + j, 20, GRAY * a)
    label(c, "recent alerts", X1, Y0, t, s + 0.04, a, 820)
    shown = [i for i in range(len(ALERTS)) if t >= _alert_t(s, i)]
    if not shown:
        return
    slide = ease_out(progress(t, _alert_t(s, shown[-1]), 0.15))
    beat_glow = 0.55 + 0.45 * (1 - ((t - s) % b(1)) / b(1))
    for i in shown:
        rank = shown[-1] - i
        y = Y0 + 50 + lerp(max(rank - 1, 0), rank, slide) * ALERT_STEP
        when, text = ALERTS[i]
        newest = rank == 0
        tag(c, "detected" if newest else "context", X1, y, t, _alert_t(s, i), a * (beat_glow if newest else 1), 830 + i)
        pop(c, when, X1 + 5 * A20, y, t, _alert_t(s, i), 840 + i, 18, DIM * 1.3 * a)
        pop(c, text, X1 + 5 * A20, y + 30, t, _alert_t(s, i), 850 + i, 20, (WHITE if newest else GRAY) * a)


def watchlists_keys(s):
    return [(_alert_t(s, 3) + b(0.4), (X1 - 10, Y0 + 40, 46 * A20, 76))]


def watchlists_events(s):
    ev = [(s + 0.04, "data", {"dur": b(1), "level": 0.5})]
    return ev + [(_alert_t(s, i), "lock", {"level": 0.6 + 0.1 * i}) for i in range(len(ALERTS))]


# ---- 09 cases ----------------------------------------------------------------------------------
CARD_COLS, CARD_ROWS, CARD_SIZE, CARD_LH = 30, 6, 18, 28
CARD_W = CARD_COLS * advance(CARD_SIZE)
SNAP_X = 1250


def _card(c, t, s, i, a):
    t_in = s + b(0.5 * i)
    if t < t_in:
        return
    k = ease_out(progress(t, t_in, 0.12))
    case, subj, status, items = CASES[i]
    x, y = X0 + i * (CARD_W + 36), Y0
    rows = max(2, round(CARD_ROWS * k))
    c.clear(x, y, CARD_W, rows * CARD_LH)
    draw_box(c, x, y, CARD_COLS, rows, (GRAY if i == 0 else DIM) * a, size=CARD_SIZE, lh=CARD_LH)
    if k < 1:
        return
    ax = advance(CARD_SIZE)
    first = i == 0
    pop(c, f"case {case}", x + 2 * ax, y + CARD_LH, t, t_in, 900 + i, CARD_SIZE, (WHITE if first else GRAY) * a, "m")
    pop(c, subj, x + 14 * ax, y + CARD_LH, t, t_in, 905 + i, CARD_SIZE, (WHITE if first else GRAY) * a)
    tag(c, "context" if status == "open" else "clear", x + 2 * ax, y + 2 * CARD_LH + 6, t, t_in, a, 910 + i, CARD_SIZE)
    pop(c, status, x + 7 * ax, y + 2 * CARD_LH + 6, t, t_in, 915 + i, CARD_SIZE, GRAY * a)
    pop(c, items, x + 2 * ax, y + 3 * CARD_LH + 12, t, t_in, 920 + i, CARD_SIZE, DIM * 1.3 * a)


def cases_draw(c, t, s, a):
    for i in range(len(CASES)):
        _card(c, t, s, i, a)
    t_snap = s + b(1.5)
    label(c, "case 0142 · snapshot -> live", SNAP_X, Y0 + CARD_ROWS * CARD_LH + 40, t, t_snap, a, 930)
    for j, (key, then, now) in enumerate(SNAPSHOT):
        y = Y0 + CARD_ROWS * CARD_LH + 80 + j * 44
        t_in = t_snap + j * b(0.25)
        pop(c, key, SNAP_X, y, t, t_in, 931 + j, 20, GRAY * a)
        pop(c, then, SNAP_X + 11 * A20, y, t, t_in + 0.02, 940 + j, 20, DIM * 1.3 * a)
        pop(c, now, SNAP_X + 24 * A20, y, t, t_in + 0.04, 950 + j, 20, WHITE * a)
    _share(c, t, s, a)


def _share(c, t, s, a):
    t0 = s + b(2.25)
    if t < t0:
        return
    y = Y0 + CARD_ROWS * CARD_LH + 80
    n = min(len(SHARE), int((t - t0) * 48))
    label(c, "share findings", X0, y - 40, t, t0, a, 960)
    c.char(">", X0, y, 22, GRAY * a)
    c.text(SHARE[:n], X0 + 2 * A22, y, 22, WHITE * a)
    if n < len(SHARE) or int(t * 4) % 2 == 0:
        c.char("_", X0 + (2 + n) * A22, y, 22, GRAY * a)
    if t >= s + b(3.25):
        pop(c, "[ copied ]", X0 + (4 + len(SHARE)) * A22, y, t, s + b(3.25), 961, 22, GRAY * a, "m")
    c.hdots(X0, X0 + (len(SHARE) + 15) * A22, y + 44, FAINT * a * progress(t, t0, 0.3))


def cases_keys(s):
    w = text_width(SHARE, 22) + 3 * A22
    return [(s + b(0.9), (X0 - 6, Y0 - 6, CARD_W + 12, CARD_ROWS * CARD_LH + 12)),
            (s + b(3.3), (X0 - 10, Y0 + CARD_ROWS * CARD_LH + 72, w + 20, 44))]


def cases_events(s):
    ev = [(s + b(0.5 * i), "blip", {"i": i}) for i in range(len(CASES))]
    ev += [(s + b(1.5), "data", {"dur": b(1.25), "level": 0.5}),
           (s + b(2.25), "type", {"dur": len(SHARE) / 48, "n": len(SHARE), "level": 0.7}),
           (s + b(3.25), "select", {})]
    return ev
