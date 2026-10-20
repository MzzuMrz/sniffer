"""App chrome during the demos: breadcrumb, separator and the discreet 'Illustrative interface' label."""
from config import DIM, FAINT, GRAY
from data import CASE_ID, SUBJECT
from motion import fade, resolve
from timeline import T_LOCKUP, T_TO_HEADER

ACTIVE = (T_TO_HEADER + 0.3, T_LOCKUP + 0.2)
SIZE = 15
ADV = 9
CRUMB = f"/  {CASE_ID}  /  subject {SUBJECT}"
RIGHT = "public data · read-only"
LABEL = "Illustrative interface · fictional data"


def draw(c, t):
    t0 = ACTIVE[0]
    a = fade(t, t0, 0.3, T_LOCKUP, 0.15)
    c.seq(resolve(CRUMB, t, t0, 0.4, 21), 312, 46, SIZE, GRAY * a)
    c.seq(resolve(RIGHT, t, t0 + 0.1, 0.4, 22), 1840 - len(RIGHT) * ADV, 46, SIZE, DIM * a)
    c.hdots(80, 1840, 96, FAINT * a)
    c.seq(resolve(LABEL, t, t0 + 0.2, 0.4, 23), 1840 - len(LABEL) * ADV, 1024, SIZE, DIM * 1.15 * a)


def events():
    return [(ACTIVE[0], "type", {"dur": 0.4, "n": 10, "level": 0.5})]
