"""Context: the court record, stated plainly, then the line the film closes on."""
from canvas import centered_x
from config import GRAY, WHITE
from motion import fade, resolve
from timeline import T_COURT, T_LOCKUP

S = T_COURT
ACTIVE = (S, T_LOCKUP + 0.01)
LINES = [
    ("Hurlock v. Kelsier Ventures · SDNY 1:25-cv-03891", 20, 330, GRAY, "r", 0.1),
    ("Dismissed with prejudice. Sep 29 2026.", 40, 380, WHITE, "m", 0.4),
    ("Claims adding $MELANIA were never admitted.", 20, 460, GRAY, "r", 1.0),
    ("No court has found fraud.", 20, 500, GRAY, "r", 1.4),
    ("The transactions are still onchain.", 50, 640, WHITE, "m", 2.3),
]


def rect():
    text, size = LINES[-1][0], LINES[-1][1]
    return centered_x(text, size, 960) - 30, 640 - 18, len(text) * size * 0.6 + 60, size * 1.32 + 36


def draw(c, t):
    a = fade(t, S, 0.1, T_LOCKUP - 0.2, 0.2)
    if a <= 0:
        return
    for i, (text, size, y, tone, weight, dt) in enumerate(LINES):
        if t > S + dt:
            c.seq(resolve(text, t, S + dt, 0.45, 1000 + i), centered_x(text, size, 960), y, size, tone * a, weight)


def events():
    return [(S + dt, "type", {"dur": 0.45, "n": max(8, len(text) // 3), "level": 0.9 if size > 20 else 0.5})
            for text, size, _, _, _, dt in LINES]
