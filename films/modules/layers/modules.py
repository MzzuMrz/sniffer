"""Runs whichever module owns the current bar. Modules hard-cut on their downbeat, which is the point.

Modules are authored on a one-bar clock; here their local time runs STRETCH times slower, and their bracket
keys and sound events are stretched the same way, so picture, frame and SFX stay locked together.
"""
from layers import mods_a, mods_b, mods_c
from timeline import MODULES, STRETCH, T_DROP_A, T_GRID, b

ACTIVE = (T_DROP_A, T_GRID)


def _api(mid):
    mod = next(m for m in (mods_a, mods_b, mods_c) if hasattr(m, f"{mid}_draw"))
    return getattr(mod, f"{mid}_draw"), getattr(mod, f"{mid}_keys"), getattr(mod, f"{mid}_events")


SPANS = [(b(start), b(start + length), _api(mid)) for mid, _n, _c, _k, start, length in MODULES]


def _warp(s, t):
    """Module-local clock: real time t inside a module that started at s."""
    return s + (t - s) / STRETCH


def _unwarp(s, t):
    return s + (t - s) * STRETCH


def draw(c, t):
    for s, e, (draw_fn, _keys, _ev) in SPANS:
        if s <= t < e:
            draw_fn(c, _warp(s, t), s, 1.0)
            return


def keys():
    """Every (time, rect) the bracket frame should visit, in order."""
    return [(_unwarp(s, t1), rect) for s, _e, (_d, keys_fn, _ev) in SPANS for t1, rect in keys_fn(s)]


def _stretch_params(p):
    return {k: v * STRETCH if k == "dur" else v for k, v in p.items()}


def events():
    return [(_unwarp(s, t0), kind, _stretch_params(p))
            for s, _e, (_d, _k, events_fn) in SPANS for t0, kind, p in events_fn(s)]
