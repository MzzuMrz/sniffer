"""The whitelist promo's score: atmospheric drum & bass in the spirit of mid-90s Good Looking records
(LTJ Bukem, Logical Progression). Written and synthesised here: no samples, no borrowed melody or break.

  python3 cards/whitelist/score.py out.wav SECONDS [BPM] [SPANS_JSON] [CUTS_JSON]

The shape follows the picture (render.mjs passes it from studio.js). A beatless intro of pads, electric
piano and a breathy lead, the filter opening; at the beat span, a reversed swell, a crash and a light
rolling break over a deep round sub; a fill before every cut inside the span and a crash on it; then the
drums leave and the harmony resolves while the lead comes back. NumPy only, from a fixed seed, so every
render is the same.
"""
from pathlib import Path
import json
import sys
import wave

import numpy as np

SR = 44100
REPORT = False
rng = np.random.default_rng(170)

# Bb major, falling IV - iii - ii - V(sus), two bars a chord: bass root, electric piano voicing (MIDI).
CHORDS = {
    "Ebmaj9": (39, (55, 58, 62, 65)),
    "Dm11": (38, (53, 57, 60, 67)),
    "Cm9": (36, (51, 55, 58, 62)),
    "F9sus": (41, (58, 60, 63, 67)),
}
CYCLE = ["Ebmaj9", "Dm11", "Cm9", "F9sus"]
# The lead over each chord, two bars: (beat, beats, MIDI).
LEAD = {
    "Ebmaj9": [(1.5, 0.5, 70), (2, 1, 74), (3, 2.5, 77), (5.5, 1.5, 79), (7, 1, 77)],
    "Dm11": [(0.5, 2.5, 72), (3, 1, 69), (4, 3, 67)],
    "Cm9": [(0, 1, 75), (1, 1, 74), (2, 2, 70), (4, 3, 67)],
    "F9sus": [(0, 2, 72), (2, 1, 75), (3, 1, 77), (4, 4, 74)],
}
# The sub under a chord, in sixteenths: (step, steps, semitones over the root).
BASS = [(0, 10, 0), (10, 3, 0), (13, 3, 7), (16, 8, 0), (24, 4, 12), (28, 4, 0)]
# The electric piano while the drums play: (step, steps, which notes, velocity).
KEYS = [(0, 9, "all", 0.75), (10, 5, "all", 0.45), (22, 9, "up", 0.55)]


# ---- signal helpers ----------------------------------------------------------------------------
def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def tv(d):
    return np.arange(max(1, int(d * SR))) / SR


def spectrum(x, gain):
    """Zero-phase filter: scales the signal's spectrum by gain(frequency)."""
    size = 1 << int(np.ceil(np.log2(len(x) + 1)))
    f = np.fft.rfftfreq(size, 1 / SR)
    return np.fft.irfft(np.fft.rfft(x, size) * gain(f), size)[: len(x)]


def low(x, fc, order=2):
    return spectrum(x, lambda f: 1 / np.sqrt(1 + (f / fc) ** (2 * order)))


def high(x, fc, order=2):
    return spectrum(x, lambda f: 1 / np.sqrt(1 + (fc / np.maximum(f, 1e-6)) ** (2 * order)))


def band(x, lo, hi, order=2):
    return low(high(x, lo, order), hi, order)


def both(x, fn, *args):
    return np.stack([fn(x[:, 0], *args), fn(x[:, 1], *args)], axis=1)


def noise(d):
    return rng.normal(0, 1, len(tv(d)))


def place(bus, sig, t, gain=1.0, pan=0.0):
    """Adds a mono (or stereo) signal into a stereo bus at t seconds, panned -1..1."""
    i = int(round(t * SR))
    if i < 0 or i >= len(bus):
        return
    sig = sig[: len(bus) - i]
    if sig.ndim == 2:
        bus[i:i + len(sig)] += sig * gain
        return
    angle = (pan + 1) * np.pi / 4
    bus[i:i + len(sig), 0] += sig * gain * np.cos(angle)
    bus[i:i + len(sig), 1] += sig * gain * np.sin(angle)


def reverb(x, seconds, damp, predelay=0.02):
    """A room: each side convolved with its own decaying noise."""
    n, m = len(x), int(seconds * SR)
    size = 1 << int(np.ceil(np.log2(n + m)))
    t = tv(seconds)[:m]
    out = np.zeros_like(x)
    for side in range(2):
        tail = rng.normal(0, 1, m) * np.exp(-6.9 * t / seconds)
        tail[: int(predelay * SR)] = 0
        tail = low(tail, damp)
        tail /= np.sqrt(np.sum(tail ** 2))
        out[:, side] = np.fft.irfft(np.fft.rfft(x[:, side], size) * np.fft.rfft(tail, size), size)[:n]
    return out


def echo(x, delay, feedback, repeats):
    """Ping-pong delay: each repeat swaps sides and loses its top."""
    out = x.copy()
    tap = x
    for k in range(1, repeats + 1):
        tap = both(tap[:, ::-1], low, 5200 - 700 * k, 1) * feedback
        i = int(k * delay * SR)
        out[i:] += tap[: len(out) - i]
    return out


def level(x, target):
    """Scales a stem so its sounding part sits at the target RMS."""
    loud = x[np.abs(x) > 1e-5]
    return x if not len(loud) else x * (target / np.sqrt(np.mean(loud ** 2)))


# ---- instruments -------------------------------------------------------------------------------
def pad(notes, dur):
    """Detuned saws, four voices a note, swelling in and fading out over the next chord."""
    tail = 2.4
    t = tv(dur + tail)
    x = np.zeros((len(t), 2))
    wow = 1 + 0.0025 * np.sin(2 * np.pi * 0.23 * t + rng.uniform(0, 6.28))
    for m in notes:
        for cents, pan in ((-11, -0.8), (-3, -0.25), (4, 0.3), (12, 0.8)):
            phase = np.cumsum(hz(m) * 2 ** (cents / 1200) * wow) / SR + rng.uniform()
            place(x, 2 * (phase % 1) - 1, 0, 1 / len(notes), pan)
    swell = np.clip(t / 1.1, 0, 1) ** 1.5 * np.clip((dur + tail - t) / tail, 0, 1) ** 1.3
    return x * swell[:, None]


def epiano(m, dur, vel):
    """A tine piano by FM: a bright bark on the attack that mellows into a round tone."""
    f = hz(m)
    t = tv(dur + 1.4)
    index = (1.0 + 1.5 * vel) * np.exp(-t / 0.42) + 0.12
    tone = np.sin(2 * np.pi * f * t + index * np.sin(2 * np.pi * f * t)) + 0.35 * np.sin(2 * np.pi * f * t)
    bark = np.sin(2 * np.pi * f * 15.3 * t) * np.exp(-t / 0.011) * 0.14 * vel
    amp = np.exp(-t / 2.4) * np.where(t < dur, 1.0, np.exp(-(t - dur) / 0.22))
    return (tone + bark) * amp * vel * np.clip(t / 0.002, 0, 1)


def flute(m, dur):
    """A breathy lead: a scooped, slowly vibrating tone with air around it and a chiff on the attack."""
    f = hz(m)
    t = tv(dur + 0.4)
    vib = 1 + 0.0055 * np.sin(2 * np.pi * 5.0 * t + rng.uniform(0, 6.28)) * np.clip((t - 0.2) / 0.4, 0, 1)
    scoop = 2 ** (-0.4 * np.exp(-t / 0.05) / 12)
    phase = np.cumsum(f * vib * scoop) / SR
    tone = np.sin(2 * np.pi * phase) + 0.16 * np.sin(4 * np.pi * phase) + 0.05 * np.sin(6 * np.pi * phase)
    air = band(rng.normal(0, 1, len(t)), f * 0.9, f * 4) * 0.12
    chiff = band(rng.normal(0, 1, len(t)), 1500, 6500) * np.exp(-t / 0.03) * 0.2
    env = np.clip(t / 0.08, 0, 1) * np.where(t < dur, 1.0, np.exp(-(t - dur) / 0.12))
    return (tone + air) * env + chiff


def kick():
    t = tv(0.32)
    sweep = 54 + 115 * np.exp(-t / 0.022)
    body = np.sin(2 * np.pi * np.cumsum(sweep) / SR) * np.exp(-t / 0.12)
    click = band(rng.normal(0, 1, len(t)), 1500, 6000) * np.exp(-t / 0.004)
    return low(np.tanh(1.6 * body) + 0.16 * click, 3500)


def snare(thin=False):
    t = tv(0.3)
    tone = (np.sin(2 * np.pi * 188 * t) + 0.6 * np.sin(2 * np.pi * 331 * t)) * np.exp(-t / 0.05)
    rattle = band(rng.normal(0, 1, len(t)), 1200, 9000) * np.exp(-t / 0.11)
    crack = band(rng.normal(0, 1, len(t)), 3500, 11000) * np.exp(-t / 0.018)
    x = 0.55 * tone + 0.8 * rattle + 0.5 * crack
    return high(x, 900) if thin else x


def metal(dur, decay, lo, hi, tune=3.1):
    """Six square oscillators at inharmonic ratios, as cymbals are built on drum machines."""
    t = tv(dur)
    x = sum(np.sign(np.sin(2 * np.pi * f * tune * t + rng.uniform(0, 6.28)))
            for f in (205.3, 304.4, 369.6, 522.7, 540.0, 800.0))
    return band(x, lo, hi) * np.exp(-t / decay)


def ride():
    t = tv(1.2)
    return metal(1.2, 0.45, 3500, 12000) + 0.5 * np.sin(2 * np.pi * 3120 * t) * np.exp(-t / 0.3)


def crash():
    t = tv(2.6)
    return 0.6 * metal(2.6, 0.9, 2500, 14000, 2.7) + high(rng.normal(0, 1, len(t)), 3000) * np.exp(-t / 0.8)


def hat(decay):
    d = max(0.08, decay * 5)
    t = tv(d)
    return high(rng.normal(0, 1, len(t)), 7500, 3) * np.exp(-t / decay) + 0.15 * metal(d, decay, 6000, 14000, 4.3)


def shaker():
    t = tv(0.12)
    return band(rng.normal(0, 1, len(t)), 5000, 12000) * np.clip(t / 0.008, 0, 1) * np.exp(-t / 0.035)


def swell(dur):
    """A cymbal played backwards: noise that rises and cuts off on the downbeat."""
    t = tv(dur)
    x = 0.7 * metal(dur, 9.0, 2500, 12000, 2.7) + band(rng.normal(0, 1, len(t)), 800, 9000)
    return x * (t / dur) ** 3


# ---- the arrangement ---------------------------------------------------------------------------
def timeline(total_bars, last):
    """Chords two bars each until the drums leave, then a cadence home to Ebmaj9: (bar, bars, name)."""
    events, b = [], 0
    while b < min(last, total_bars):
        n = min(2, last - b)
        events.append((b, n, CYCLE[(b // 2) % 4]))
        b += n
    rest = total_bars - b
    tail = ([("Cm9", 1), ("F9sus", 1)] if rest >= 4 else [("F9sus", 1)] if rest >= 2 else [])
    for name, n in tail + [("Ebmaj9", rest - sum(n for _, n in tail))]:
        if n > 0:
            events.append((b, n, name))
            b += n
    return events


def make_score(total, bpm, spans, cuts, path):
    """Writes the score: `spans` (seconds) carry drums and sub; `cuts` (seconds) get a fill and a crash."""
    beat = 60 / bpm
    bar = 4 * beat
    step = beat / 4
    n = int(total * SR)
    t = np.arange(n) / SR
    total_bars = int(round(total / bar))
    span_bars = [(int(round(a / bar)), int(round(b / bar))) for a, b in spans]
    first = span_bars[0][0] if span_bars else total_bars
    last = span_bars[-1][1] if span_bars else total_bars
    cut_bars = sorted({int(round(c / bar)) for c in cuts})

    def drumming(b):
        return any(a <= b < z for a, z in span_bars)

    pads, keys, lead, drums, room, hall = (np.zeros((n, 2)) for _ in range(6))
    bass_notes = []

    for at, bars, name in timeline(total_bars, last):
        root, voicing = CHORDS[name]
        start, dur = at * bar, bars * bar
        busy = drumming(at)
        place(pads, pad((root + 12,) + voicing[1:] + (voicing[2] + 12, voicing[3] + 12), dur), start)

        # The keys: syncopated stabs over the drums, a held chord and a climbing arpeggio without them.
        hits = [k for k in KEYS if k[0] < bars * 16] if busy else [(0, bars * 16 - 2, "all", 0.7)]
        if not busy and bars >= 2:
            hits.append((16, 14, "arp", 0.42))
        for s, length, which, vel in hits:
            notes = voicing if which == "all" else voicing[1:] if which == "up" else [v + 12 for v in voicing]
            for k, m in enumerate(notes):
                when = start + s * step + (k * 2 * step if which == "arp" else k * 0.011)
                place(keys, epiano(m, length * step - (k * 2 * step if which == "arp" else 0), vel), when, 1.0, (k - 1.5) * 0.25)

        # The sub rolls under the drums, holds one long note after them, and stays out of the intro.
        if busy:
            for s, length, semis in BASS:
                if s < bars * 16:
                    end = min(s + length, bars * 16)
                    bass_notes.append((start + s * step, start + end * step, root + semis, 1.0, 0.07 if s == 0 else 0.02))
        elif at >= last:
            bass_notes.append((start, start + dur, root, 0.6, 0.1))

        # The lead sings in the intro, once in the middle of the span, and over the cadence.
        middle = span_bars and span_bars[0][0] + 8 <= at < span_bars[0][0] + 12
        if at < first or at >= last or middle:
            for b0, beats, m in LEAD[name]:
                if b0 < bars * 4:
                    place(lead, flute(m, min(beats, bars * 4 - b0) * beat * 0.96), start + b0 * beat, 0.8 if middle else 1.0, 0.1)

    # ---- the drums ----
    kit = {"kick": kick(), "snare": [snare() for _ in range(4)], "ghost": [snare(True) for _ in range(4)],
           "hat": [hat(d) for d in (0.018, 0.026, 0.035)], "ride": ride(), "crash": crash(), "shaker": shaker()}

    def when(bar_start, s, late=0.0):
        return bar_start + s * step + (0.06 * step if s % 2 else 0.0) + late + rng.normal(0, 0.002)

    pump = np.zeros(n)
    pulse = np.exp(-tv(0.4) / 0.09)

    def kick_at(at, g):
        place(drums, kit["kick"], at, g)
        i = int(at * SR)
        if 0 <= i < n:
            seg = pulse[: n - i] * g
            pump[i:i + len(seg)] = np.maximum(pump[i:i + len(seg)], seg)

    fills = {c - 1 for c in cut_bars} | {z - 1 for _, z in span_bars}
    for b in range(total_bars):
        if not drumming(b):
            continue
        b0 = b * bar
        since = b - max(a for a, _ in span_bars if a <= b)
        full = since >= 4
        kicks = [(0, 1.0), (10, 0.85)] if b % 2 == 0 else [(0, 1.0), (2, 0.5), (10, 0.8)]
        snares = [(4, 1.0), (12, 1.0)]
        ghosts = ([(7, 0.16), (9, 0.13), (15, 0.2)] if b % 2 == 0 else [(6, 0.14), (9, 0.2), (11, 0.12), (14, 0.18)]) if full else []
        if b in fills:
            snares = [(4, 1.0), (12, 0.85), (13, 0.55), (14, 0.75), (15, 0.95)]
            ghosts = [g for g in ghosts if g[0] < 12] + [(10, 0.3), (11, 0.35)]
            kicks = [k for k in kicks if k[0] < 12] + [(14, 0.6)]
        for s, g in kicks:
            kick_at(when(b0, s), g)
        for s, g in snares:
            hit = kit["snare"][rng.integers(4)]
            place(drums, hit, when(b0, s, 0.003), 1.05 * g, 0.05)
            place(room, hit, when(b0, s, 0.003), 0.5 * g, -0.1)
        for s, g in ghosts:
            hit = kit["ghost"][rng.integers(4)]
            place(drums, hit, when(b0, s), 0.95 * g, rng.uniform(-0.2, 0.2))
            place(room, hit, when(b0, s), 0.3 * g)
        for s in (2, 6, 10, 14):
            place(drums, kit["hat"][rng.integers(3)], when(b0, s), rng.uniform(0.26, 0.34), -0.35)
        for s in (0, 4, 8, 12):
            place(drums, kit["ride"], when(b0, s), 0.16 if s % 8 == 0 else 0.11, 0.45)
            place(room, kit["ride"], when(b0, s), 0.1, 0.45)
        if full:
            for s in range(16):
                place(drums, kit["shaker"], when(b0, s), (0.2, 0.08, 0.14, 0.09)[s % 4] * rng.uniform(0.8, 1.2), 0.3)

    for a, z in span_bars:
        for c in [a] + [c for c in cut_bars if a < c < z] + [z]:
            place(drums, kit["crash"], c * bar + 0.004, 0.32, -0.4)
            place(room, kit["crash"], c * bar + 0.004, 0.45, -0.4)
        if a >= 1:
            place(drums, swell(bar), (a - 1) * bar, 0.5, 0.2)
            place(room, swell(bar), (a - 1) * bar, 0.3, -0.2)
            for k in range(8):
                place(drums, kit["ghost"][k % 4], (a - 1) * bar + (8 + k) * step, 0.12 + 0.06 * k, 0.05)

    # ---- the sub ----
    sub = np.zeros(n)
    if bass_notes:
        fx, fy, ax, ay = [0.0], [hz(bass_notes[0][2])], [0.0], [0.0]
        for start, end, m, g, glide in bass_notes:
            fx += [start, start + glide]
            fy += [fy[-1], hz(m)]
            ax += [start, start + 0.005, max(start + 0.006, end - 0.025), end]
            ay += [0.0, g, g, 0.0]
        freq, amp = np.interp(t, fx, fy), np.interp(t, ax, ay)
        phase = 2 * np.pi * np.cumsum(freq) / SR
        sub = low(np.tanh(1.2 * (np.sin(phase) + 0.25 * np.sin(2 * phase + 0.3) + 0.08 * np.sin(3 * phase))) * amp, 380)
    sub = np.stack([sub, sub], axis=1)

    # ---- the room around it: the pads' filter opens into the drop, breathes, and closes at the end ----
    open_ = np.interp(t, [0, first * bar, first * bar + 0.02, last * bar, total], [0.05, 0.9, 0.55, 0.6, 0.15])
    inside = (t >= first * bar) & (t < last * bar)
    open_ = np.clip(open_ + inside * 0.12 * np.sin(2 * np.pi * (t - first * bar) / (8 * bar)), 0, 1)
    pads = both(pads, high, 140, 2)
    pads = both(pads, low, 650, 2) * (1 - open_)[:, None] + both(pads, low, 3400, 2) * open_[:, None]

    trem = 0.3 * np.sin(2 * np.pi * 3.4 * t)
    keys = both(keys, high, 160, 2) * np.stack([1 + trem, 1 - trem], axis=1)
    lead = echo(lead, 3 * step, 0.42, 4)

    gust = 0.7 + 0.3 * np.clip(low(rng.normal(0, 1, n), 0.15) * 900, -1, 1)
    rain = both(rng.normal(0, 1, (n, 2)), band, 900, 7000) * gust[:, None]
    waves = both(rng.normal(0, 1, (n, 2)), band, 200, 1400) * ((np.sin(2 * np.pi * t / 7.3) + 1) / 2)[:, None] ** 2

    drums = np.tanh(level(drums, 0.25) * 1.2) / 1.2
    duck = 1 - np.clip(pump, 0, 1)
    stems = {
        "drums": (drums, 0.11),
        "sub": (sub * (1 - 0.55 * (1 - duck))[:, None], 0.055),
        "pads": (pads * (1 - 0.22 * (1 - duck))[:, None], 0.045),
        "keys": (keys, 0.04),
        "lead": (lead, 0.028),
        "room": (reverb(room, 1.0, 7000), 0.022),
        "hall": (reverb(keys + lead + 0.4 * pads, 4.5, 3600, 0.04), 0.035),
        "rain": (rain, 0.007),
        "waves": (waves, 0.009),
    }
    stems = {k: level(x, g) for k, (x, g) in stems.items()}
    mix = sum(stems.values())
    mix = both(mix, high, 30, 2)
    mix *= (np.clip(t / 0.25, 0, 1) * np.clip((total - t) / 2.2, 0, 1))[:, None]
    if REPORT:
        a, z = int(first * bar * SR), int(last * bar * SR)
        for k, x in stems.items():
            print(f"{k:6s} intro {20 * np.log10(np.sqrt(np.mean(x[:a] ** 2)) + 1e-9):6.1f}  drums {20 * np.log10(np.sqrt(np.mean(x[a:z] ** 2)) + 1e-9):6.1f}")
    mix = np.tanh(mix * 1.2) / 1.2
    mix *= 0.79 / np.max(np.abs(mix))  # -2 dBFS: room for the AAC encoder's overshoot
    with wave.open(str(path), "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(SR)
        out.writeframes((mix * 32767).astype("<i2").tobytes())
    return path


if __name__ == "__main__":
    args = sys.argv[1:]
    seconds = float(args[1]) if len(args) > 1 else 45.0
    bpm = float(args[2]) if len(args) > 2 else 170.0
    bar_s = 240 / bpm
    spans = json.loads(args[3]) if len(args) > 3 else [[4 * bar_s, seconds - 4 * bar_s]]
    cuts = json.loads(args[4]) if len(args) > 4 else []
    make_score(seconds, bpm, spans, cuts, Path(args[0]))
