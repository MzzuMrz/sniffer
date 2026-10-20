"""Easing, deterministic noise and the character scramble used everywhere text resolves."""
import math

NOISE_CHARS = "+/:.#[]=*"


def clamp(x, lo=0.0, hi=1.0):
    return lo if x < lo else hi if x > hi else x


def lerp(a, b, k):
    return a + (b - a) * k


def progress(t, t0, dur):
    return clamp((t - t0) / dur) if dur > 0 else float(t >= t0)


def ease_in_out(k):
    k = clamp(k)
    return 4 * k * k * k if k < 0.5 else 1 - (-2 * k + 2) ** 3 / 2


def ease_out(k):
    k = clamp(k)
    return 1 - (1 - k) ** 3


def ease_out_expo(k):
    k = clamp(k)
    return 1.0 if k >= 1 else 1 - 2 ** (-10 * k)


def lerp_rect(r0, r1, k):
    return tuple(lerp(a, b, k) for a, b in zip(r0, r1))


def rnd(*keys):
    """Stable hash of integers to [0, 1). Same keys give the same value in every process."""
    x = 0x9E3779B1
    for v in keys:
        x ^= int(v) & 0xFFFFFFFF
        x = (x * 0x85EBCA6B) & 0xFFFFFFFF
        x ^= x >> 13
        x = (x * 0xC2B2AE35) & 0xFFFFFFFF
        x ^= x >> 16
    return x / 4294967296.0


def noise_char(*keys):
    return NOISE_CHARS[int(rnd(*keys) * len(NOISE_CHARS))]


def morph(a, b, t, t0, dur, seed=0, rate=18):
    """Scramble text a into text b. Returns [(char, alpha)]; noise characters come back at reduced alpha.

    Every character is final by t0 + dur, so important text always settles.
    """
    n = max(len(a), len(b))
    a, b = a.ljust(n), b.ljust(n)
    out = []
    for i in range(n):
        ca, cb = a[i], b[i]
        if ca == cb:
            out.append((cb, 1.0))
            continue
        s = t0 + dur * 0.55 * (0.6 * i / max(n - 1, 1) + 0.4 * rnd(seed, i))
        e = s + dur * 0.45 * (0.35 + 0.65 * rnd(seed, i, 7))
        if t < s:
            out.append((ca, 1.0))
        elif t >= e:
            out.append((cb, 1.0))
        else:
            out.append((noise_char(seed, i, int(t * rate)), 0.5))
    return out


def resolve(s, t, t0, dur, seed=0):
    return morph("", s, t, t0, dur, seed)


def dissolve(s, t, t0, dur, seed=0):
    return morph(s, "", t, t0, dur, seed)


def fade(t, t_in, d_in, t_out=None, d_out=0.25):
    a = progress(t, t_in, d_in)
    if t_out is not None:
        a *= 1 - progress(t, t_out, d_out)
    return a


def wave(t, hz):
    return 0.5 + 0.5 * math.sin(t * hz * 2 * math.pi)
