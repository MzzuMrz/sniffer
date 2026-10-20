"""Demo 4 · Explore the public history: a cursor sweeps the subject's activity and annotates events."""
from canvas import text_width
from config import DIM, FAINT, GRAY, WHITE
from data import HISTORY_COUNTS, HISTORY_DAYS, HISTORY_EVENTS, HISTORY_SUMMARY
from motion import ease_in_out, fade, lerp, progress, resolve
from timeline import DEMO_LEN, DEMOS

D = DEMOS[3]
ACTIVE = (D, D + DEMO_LEN)
X0, X1 = 180, 1740
AXIS_Y = 850
DAY_W = (X1 - X0) / HISTORY_DAYS
STACK = 13
EVENT_Y = [330, 390, 450, 510]
T_SWEEP = D + 0.1
SWEEP = 1.3


def day_x(day):
    return X0 + day * DAY_W + DAY_W / 2


def day_label(day):
    return f"03-{day + 1:02d}" if day < 31 else f"04-{day - 30:02d}"


def event_rect(i, pad=14):
    day, text, _ = HISTORY_EVENTS[i]
    x = day_x(day) + 12
    return x - pad, EVENT_Y[i] - pad + 2, text_width(text, 15) + 2 * pad, 20 + 2 * pad - 4


def draw(c, t):
    a = fade(t, D, 0.01, D + DEMO_LEN - 0.2, 0.2)
    if a <= 0:
        return
    sweep = ease_in_out(progress(t, T_SWEEP, SWEEP))
    cursor = lerp(X0, X1, sweep)
    # axis
    c.hdots(X0, X1, AXIS_Y + 6, DIM * a, step=6, size=2)
    for day in range(0, HISTORY_DAYS, 7):
        x = day_x(day)
        c.char("+", x - 4.5, AXIS_Y - 4, 15, GRAY * a)
        c.seq(resolve(day_label(day), t, D + 0.05 + day * 0.006, 0.3, 400 + day), x - 22, AXIS_Y + 20, 15, GRAY * a)
    c.seq(resolve(HISTORY_SUMMARY, t, D + 0.15, 0.4, 410), X1 - text_width(HISTORY_SUMMARY, 15), 268, 15, GRAY * a)
    # bars appear as the cursor passes them
    for day, n in HISTORY_COUNTS.items():
        x = day_x(day)
        if x > cursor:
            continue
        for j in range(n):
            ch = ":" if j == n - 1 else "#"
            c.char(ch, x - 4.5, AXIS_Y - 26 - j * STACK, 15, (0.62 if day != 13 else WHITE) * a)
    # annotated events
    for i, (day, text, key) in enumerate(HISTORY_EVENTS):
        x = day_x(day)
        if x > cursor:
            continue
        t_in = T_SWEEP + SWEEP * _sweep_inverse((x - X0) / (X1 - X0))
        top = AXIS_Y - 26 - (HISTORY_COUNTS.get(day, 1)) * STACK
        c.dotted(x, EVENT_Y[i] + 22, x, top + 4, (WHITE if key else DIM) * a, 8, 2,
                 prog=ease_in_out(progress(t, t_in, 0.25)))
        c.seq(resolve(text, t, t_in, 0.3, 420 + i), x + 12, EVENT_Y[i], 15, (WHITE if key else 0.7) * a)
    # cursor
    ca = a * (1 - progress(t, T_SWEEP + SWEEP, 0.2)) * progress(t, T_SWEEP, 0.1)
    if ca > 0:
        c.dotted(cursor, 300, cursor, AXIS_Y + 8, WHITE * ca, 6, 2)
        day = min(int((cursor - X0) / DAY_W), HISTORY_DAYS - 1)
        c.text(day_label(day), cursor - 22, 274, 15, WHITE * ca)


def _sweep_inverse(f, steps=40):
    """Fraction of the sweep duration at which ease_in_out reaches f."""
    lo, hi = 0.0, 1.0
    for _ in range(steps):
        mid = (lo + hi) / 2
        if ease_in_out(mid) < f:
            lo = mid
        else:
            hi = mid
    return lo


def events():
    ev = [(T_SWEEP, "sweep", {"dur": SWEEP})]
    for day, _, key in HISTORY_EVENTS:
        f = (day_x(day) - X0) / (X1 - X0)
        ev.append((T_SWEEP + SWEEP * _sweep_inverse(f), "blip", {"i": 10 + day}))
    ev.append((D + 1.6, "lock", {"level": 0.6}))
    return ev
