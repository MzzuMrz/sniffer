"""An original bed for the live demo: vinyl crackle, rain, a low pad, a sub and a loose 2-step shuffle.

Everything is synthesised here from a fixed seed, so the render is repeatable and carries no samples.
"""
from pathlib import Path
import sys
import wave

import numpy as np

SR = 44100
BPM = 136
BEAT = 60 / BPM
BAR = 4 * BEAT
STEP = BEAT / 4
rng = np.random.default_rng(1722)

# Four bars each. Sub root in Hz, then the pad voices above it.
D, F, G, A, BB, C, E = 146.83, 174.61, 196.0, 220.0, 233.08, 261.63, 329.63
CHORDS = [
    (73.42, (F, A, C, E)),             # Dm9
    (58.27, (F, A, D * 2)),            # Bbmaj7
    (49.0, (BB, D * 2, F * 2)),        # Gm7
    (55.0, (G, C, E)),                 # Am7
]
# What the far-off voice may sing over each chord.
LINES = [(A * 2, E * 2, D * 2), (D * 2, F * 2, A * 2), (BB * 2, D * 4, A * 2), (E * 2, C * 2, G * 2)]


def spectrum(x, gain):
    """Zero-phase filter: scales the signal's spectrum by gain(frequency)."""
    size = 1 << int(np.ceil(np.log2(len(x))))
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


def clock(n):
    return np.arange(n) / SR


def place(bus, sig, t, gain=1.0, pan=0.0):
    i = int(t * SR)
    if i < 0 or i >= len(bus):
        return
    sig = sig[: len(bus) - i]
    angle = (pan + 1) * np.pi / 4
    bus[i:i + len(sig), 0] += sig * gain * np.cos(angle)
    bus[i:i + len(sig), 1] += sig * gain * np.sin(angle)


def reverb(x, seconds, damp):
    """A dark room: each side convolved with its own decaying noise."""
    n, m = len(x), int(seconds * SR)
    size = 1 << int(np.ceil(np.log2(n + m)))
    t = clock(m)
    out = np.zeros_like(x)
    for side in range(2):
        tail = rng.normal(0, 1, m) * np.exp(-6.9 * t / seconds)
        tail[: int(0.018 * SR)] = 0
        tail = low(tail, damp)
        tail /= np.sqrt(np.sum(tail ** 2))
        out[:, side] = np.fft.irfft(np.fft.rfft(x[:, side], size) * np.fft.rfft(tail, size), size)[:n]
    return out


def level(x, target):
    """Scales a stem so its sounding part sits at the target RMS."""
    loud = x[np.abs(x) > 1e-5]
    return x if not len(loud) else x * (target / np.sqrt(np.mean(loud ** 2)))


def kick():
    t = clock(int(0.34 * SR))
    sweep = 45 + 70 * np.exp(-t / 0.035)
    body = np.sin(2 * np.pi * np.cumsum(sweep) / SR) * np.exp(-t / 0.12)
    click = low(rng.normal(0, 1, len(t)), 1500) * np.exp(-t / 0.005)
    return low(body + 0.12 * click, 700)


def clack():
    """The snare: a short woody knock with a flam, more rim than drum."""
    t = clock(int(0.26 * SR))
    body = band(rng.normal(0, 1, len(t)), 1000, 3800) * np.exp(-t / 0.042)
    knock = np.sin(2 * np.pi * 205 * t) * np.exp(-t / 0.028)
    x = 0.9 * body + 0.55 * knock
    late = int(rng.uniform(0.009, 0.019) * SR)
    x[late:] += 0.4 * x[:-late]
    return x


def hat(decay):
    t = clock(int(max(0.06, decay * 5) * SR))
    return high(rng.normal(0, 1, len(t)), 6500, 3) * np.exp(-t / decay)


def ping(freq):
    t = clock(int(0.14 * SR))
    return np.sin(2 * np.pi * freq * t) * np.exp(-t / 0.022)


def pad(notes, dur):
    tail = 3.2
    t = clock(int((dur + tail) * SR))
    wow = 1 + 0.003 * np.sin(2 * np.pi * 0.31 * t + rng.uniform(0, 6.28)) + 0.0012 * np.sin(2 * np.pi * 1.9 * t)
    x = np.zeros((len(t), 2))
    for freq in notes:
        for cents, pan in ((-9, -0.7), (0, 0.0), (8, 0.7)):
            phase = np.cumsum(freq * 2 ** (cents / 1200) * wow) / SR + rng.uniform()
            place(x, 2 * (phase % 1) - 1, 0, 1.0, pan)
    swell = np.clip(t / 1.8, 0, 1) ** 2 * np.clip((dur + tail - t) / tail, 0, 1) ** 1.5
    breath = 1 + 0.12 * np.sin(2 * np.pi * 0.19 * t + rng.uniform(0, 6.28))
    return both(x, low, 720, 2) * (swell * breath)[:, None]


def sub(freq, dur):
    t = clock(int((dur + 0.45) * SR))
    phase = 2 * np.pi * np.cumsum(freq * (1 + 0.04 * np.exp(-t / 0.07))) / SR
    tone = np.sin(phase) + 0.3 * np.sin(2 * phase) + 0.1 * np.sin(3 * phase)
    shape = np.clip(t / 0.035, 0, 1) * np.clip((dur + 0.45 - t) / 0.45, 0, 1)
    return np.tanh(1.3 * tone * shape)


def ghost(freq, dur, vowel):
    """A far-off sung note: a scooped, wavering tone through two or three formants."""
    t = clock(int((dur + 0.4) * SR))
    scoop = 2 ** (-1.6 * np.exp(-t / 0.075) / 12)
    waver = 1 + 0.008 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t / 0.35, 0, 1)
    phase = np.cumsum(freq * scoop * waver) / SR
    source = 2 * (phase % 1) - 1 + 0.04 * rng.normal(0, 1, len(t))
    formants = {"oo": ((430, 70), (1050, 90), (2800, 170)), "ah": ((850, 100), (1400, 120), (3000, 180))}[vowel]
    sung = spectrum(source, lambda f: sum(a / (1 + ((f - c) / w) ** 2) for a, (c, w) in zip((1.0, 0.55, 0.12), formants)))
    return sung * np.clip(t / 0.06, 0, 1) * np.exp(-np.clip(t - dur, 0, None) / 0.13)


def inside(t, spans):
    return any(a <= t < b for a, b in spans)


def envelope(n, spans, within, outside, ramp=0.5):
    """A gain curve that sits at `within` during the spans and eases to `outside` around them."""
    points, values = [0.0], [outside]
    for a, b in spans:
        points += [max(a - ramp, points[-1] + 1e-3), a, b, b + ramp]
        values += [outside, within, within, outside]
    return np.interp(clock(n), points, values)


def make_bed(total, beat, voice, path):
    """Writes the bed. `beat` spans carry drums and sub; the bed dips under the `voice` spans."""
    n = int(total * SR)
    pads, subs, drums, send, far = (np.zeros((n, 2)) for _ in range(5))
    hits = {"kick": kick(), "clack": [clack() for _ in range(4)],
            "hat": [hat(d) for d in (0.022, 0.03, 0.04, 0.05)], "open": hat(0.14)}

    for block in range(int(total / (4 * BAR)) + 1):
        start = block * 4 * BAR
        root, notes = CHORDS[block % 4]
        place_stereo = pad(notes, 4 * BAR)
        i = int(start * SR)
        if i < n:
            chunk = place_stereo[: n - i]
            pads[i:i + len(chunk)] += chunk
        nxt = CHORDS[(block + 1) % 4][0]
        for at, length, freq, gain in ((0, 5.5 * BEAT, root, 1.0), (8 * BEAT, 4 * BEAT, root, 0.9), (14.5 * BEAT, 1.2 * BEAT, nxt, 0.7)):
            if inside(start + at, beat):
                place(subs, sub(freq, length), start + at, gain)
            elif at == 0:
                place(subs, sub(freq, 3 * BEAT), start, 0.45)
        # The voice comes rarely, and more often where the drums are away.
        if rng.random() < (0.55 if inside(start, beat) else 0.95):
            line = LINES[block % 4]
            at = start + rng.choice([2.5, 6.0, 9.5]) * BEAT
            for k in range(int(rng.integers(1, 4))):
                note = ghost(line[k % len(line)], rng.uniform(0.35, 0.9), rng.choice(["oo", "ah"]))
                pan = rng.uniform(-0.5, 0.5)
                for echo in range(4):
                    place(far, note, at + echo * 3 * STEP, 0.55 ** echo, pan * (-1) ** echo)
                at += rng.choice([1.5, 2.0, 3.0]) * BEAT

    for bar in range(int(total / BAR) + 1):
        start = bar * BAR
        if not (inside(start, beat) and inside(start + BAR - 0.01, beat)):
            continue

        def at(step, late=0.0):
            swing = 0.22 * STEP if step % 2 else 0.0
            return start + step * STEP + swing + late + rng.normal(0, 0.006)

        for step, gain in (((0, 1.0), (10, 0.85)) if bar % 2 == 0 else ((0, 1.0), (7, 0.6), (10, 0.85))):
            place(drums, hits["kick"], at(step), gain)
        for step, gain, late in ((4, 1.0, 0.004), (12, 0.9, 0.013)):
            hit = hits["clack"][rng.integers(4)]
            place(drums, hit, at(step, late), 0.55 * gain, 0.08)
            place(send, hit, at(step, late), 0.5 * gain, -0.2)
        if rng.random() < 0.3:
            place(drums, hits["clack"][rng.integers(4)], at(15), 0.2, 0.3)
        for step in (2, 6, 10, 14):
            if step == 14 and rng.random() < 0.2:
                place(drums, hits["open"], at(step), 0.16, -0.3)
            else:
                place(drums, hits["hat"][rng.integers(4)], at(step), rng.uniform(0.18, 0.3), -0.3)
        for step in (1, 3, 5, 7, 9, 11, 13, 15):
            if rng.random() < 0.38:
                place(drums, hits["hat"][rng.integers(4)], at(step), rng.uniform(0.06, 0.14), rng.uniform(-0.5, 0.5))
        if rng.random() < 0.3:
            when = at(int(rng.choice([3, 5, 9, 11, 13])))
            tone = ping(float(rng.choice([1318.5, 1760.0, 2093.0, 2637.0])))
            place(drums, tone, when, 0.05, rng.uniform(-0.7, 0.7))
            place(send, tone, when, 0.22, rng.uniform(-0.7, 0.7))

    pops = np.zeros((n, 2))
    for side in range(2):
        quiet = rng.integers(0, n, rng.poisson(13 * total))
        pops[quiet, side] += rng.normal(0, 1, len(quiet)) * rng.exponential(0.6, len(quiet))
        sharp = rng.integers(0, n, rng.poisson(0.6 * total))
        pops[sharp, side] += rng.normal(0, 2.5, len(sharp))
    crackle = both(pops, band, 600, 6500) + 0.02 * both(rng.normal(0, 1, (n, 2)), high, 3500)
    gust = 0.75 + 0.25 * np.clip(low(rng.normal(0, 1, n), 0.15) * 900, -1, 1)
    rain = both(rng.normal(0, 1, (n, 2)), band, 500, 5200) * gust[:, None]

    mix = (level(pads, 0.085) + level(subs, 0.085) + level(drums, 0.05)
           + level(reverb(send, 2.6, 3200), 0.022)
           + level(reverb(both(far, low, 3200, 2), 4.0, 2600), 0.034) + level(far, 0.006)
           + level(reverb(pads, 3.0, 1800), 0.03)
           + level(crackle, 0.02) + level(rain, 0.016))
    mix = both(mix, high, 32, 2)
    mix *= envelope(n, voice, 0.42, 1.0)[:, None]
    mix *= (np.clip(clock(n) / 1.2, 0, 1) * np.clip((total - clock(n)) / 2.8, 0, 1))[:, None]
    mix = np.tanh(mix * 2.2)
    mix *= 0.7 / np.max(np.abs(mix))
    with wave.open(str(path), "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(SR)
        out.writeframes((mix * 32767).astype("<i2").tobytes())
    return path


if __name__ == "__main__":
    # A standalone listen: python3 scripts/proof/bed.py out.wav [seconds]
    seconds = float(sys.argv[2]) if len(sys.argv) > 2 else 60
    make_bed(seconds, [(8, seconds * 0.55), (seconds * 0.7, seconds - 8)], [], Path(sys.argv[1]))
