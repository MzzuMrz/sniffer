"""Hook: a time axis before the launch post. Two dozen anonymous buys, one marked at T-64 s (FT)."""
from canvas import centered_x, text_width
from config import DIM, FAINT, GRAY, WHITE
from data import HOOK_KEY_T, HOOK_LINE, HOOK_NOTE, HOOK_SOURCE, HOOK_TITLE
from motion import ease_in_out, fade, progress, resolve, rnd
from timeline import T_HOOK, T_PASTE

S = T_HOOK
ACTIVE = (S, T_PASTE + 0.01)
AXIS_Y = 600
X0, X1 = 360, 1560                 # -150 s .. 0 s
SPAN = 150
T_AXIS = S + 0.55
T_POST = S + 1.25
T_KEY = S + 1.7
T_LINE = S + 2.25
T_NOTE = S + 2.75
OTHERS = sorted(-5 - rnd(i, 401) * 140 for i in range(23))
KEY_LABEL = f"T{HOOK_KEY_T}s · buy $681k"


def x_at(sec):
    return X1 + (sec / SPAN) * (X1 - X0)


def key_rect():
    x = x_at(HOOK_KEY_T)
    return x - 20, AXIS_Y - 110, text_width(KEY_LABEL, 20) + 40, 130


def draw(c, t):
    a = fade(t, S, 0.01, T_PASTE - 0.25, 0.25)
    if a <= 0:
        return
    c.seq(resolve(HOOK_TITLE, t, S, 0.6, 400), centered_x(HOOK_TITLE, 64, 960), 300, 64, WHITE * a, "m")
    prog = ease_in_out(progress(t, T_AXIS, 0.5))
    c.dotted(X0, AXIS_Y, X0 + (X1 - X0) * prog, AXIS_Y, DIM * a, 8, 2)
    for k, sec in enumerate(range(-150, 1, 30)):
        if t > T_AXIS + 0.08 * k:
            lab = f"{sec}s" if sec else "0"
            c.seq(resolve(lab, t, T_AXIS + 0.08 * k, 0.25, 410 + k),
                  x_at(sec) - text_width(lab, 15) / 2, AXIS_Y + 22, 15, DIM * a)
    for i, sec in enumerate(OTHERS):
        if t > T_AXIS + 0.3 + 0.025 * i:
            c.square(x_at(sec) - 3, AXIS_Y - 18 - 10 * (i % 3), 6, GRAY * a)
    if t > T_POST:
        k = ease_in_out(progress(t, T_POST, 0.3))
        c.dotted(X1, AXIS_Y, X1, AXIS_Y - 150 * k, WHITE * a, 8, 3)
        c.seq(resolve("launch post", t, T_POST + 0.1, 0.3, 430), X1 - 16 - text_width("launch post", 20), AXIS_Y - 150, 20, WHITE * a)
        c.seq(resolve("Jan 19 2025", t, T_POST + 0.15, 0.3, 431), X1 - 16 - text_width("Jan 19 2025", 15), AXIS_Y - 120, 15, GRAY * a)
    if t > T_KEY:
        x = x_at(HOOK_KEY_T)
        c.square(x - 6, AXIS_Y - 6, 12, WHITE * a)
        c.dotted(x, AXIS_Y - 12, x, AXIS_Y - 60 * ease_in_out(progress(t, T_KEY, 0.2)), WHITE * a, 6, 2)
        c.seq(resolve(KEY_LABEL, t, T_KEY + 0.1, 0.3, 440), x, AXIS_Y - 95, 20, WHITE * a)
    if t > T_LINE:
        c.seq(resolve(HOOK_LINE, t, T_LINE, 0.45, 450), centered_x(HOOK_LINE, 30, 960), 740, 30, WHITE * a, "m")
    if t > T_NOTE:
        c.seq(resolve(HOOK_NOTE, t, T_NOTE, 0.4, 460), centered_x(HOOK_NOTE, 20, 960), 800, 20, GRAY * a)
        c.seq(resolve(HOOK_SOURCE, t, T_NOTE + 0.2, 0.4, 470), 80, 1024, 15, DIM * 1.15 * a)
    c.hdots(80, 1840, 1000, FAINT * a * progress(t, T_NOTE, 0.3))


def events():
    return [(S, "type", {"dur": 0.6, "n": 16, "level": 1.0}),
            (T_AXIS, "data", {"dur": 0.9, "level": 0.45}),
            (T_POST, "blip", {"i": 1}),
            (T_KEY, "lock", {"level": 0.9}),
            (T_LINE, "type", {"dur": 0.45, "n": 18, "level": 0.9}),
            (T_NOTE, "type", {"dur": 0.4, "n": 12, "level": 0.5})]
