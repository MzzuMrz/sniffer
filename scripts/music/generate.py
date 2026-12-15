#!/usr/bin/env python3
"""Original music for the site's player (web/music/), synthesised from code.

  uv run --with numpy --with scipy scripts/music/generate.py [OUT_DIR]     (default: web/music)

Every sound is computed here: oscillators, noise, filters, delays and reverbs. No samples, loops,
presets or third-party recordings, and no melody or arrangement taken from an existing track, so the
three pieces can be published with the site. Needs ffmpeg (libmp3lame) for the final encode.

  01 - sniffer - cold trail      132 BPM, F# minor: shuffled two-step drums, sub, hazy pads, formant voices, rain
  02 - sniffer - deep ledger     120 BPM, D minor: four-on-the-floor, electric piano chords, round bass
  03 - sniffer - empty blocks    104 BPM, A minor: dub chords through delay, soft kick, drone, bells
"""
import pathlib
import subprocess
import sys
import tempfile

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
TAU = 2 * np.pi


# ---- signal helpers ----------------------------------------------------------------------------
def tv(d):
    return np.arange(max(1, int(d * SR))) / SR


def _sos(kind, f, order):
    return butter(order, f, btype=kind, fs=SR, output="sos")


def lp(x, f, order=2):
    return sosfilt(_sos("lowpass", min(f, SR * 0.45), order), x)


def hp(x, f, order=2):
    return sosfilt(_sos("highpass", f, order), x)


def bp(x, lo, hi, order=1):
    return sosfilt(_sos("bandpass", [lo, min(hi, SR * 0.45)], order), x)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def adsr(d, a, dc, s, r):
    n = max(1, int(d * SR))
    e = np.full(n, float(s))
    na, nd, nr = (min(n, int(v * SR)) for v in (a, dc, r))
    if na > 0:
        e[:na] = np.linspace(0, 1, na)
    seg = e[na:na + nd]
    if len(seg) > 0:
        seg[:] = np.linspace(1, s, len(seg))
    if nr > 0:
        e[-nr:] *= np.linspace(1, 0, nr)
    return e


def env_exp(d, dec, att=0.002):
    t = tv(d)
    e = np.exp(-t / dec)
    na = min(len(e), int(att * SR))
    if na > 1:
        e[:na] *= np.linspace(0, 1, na)
    nr = min(len(e), int(0.006 * SR))
    e[-nr:] *= np.linspace(1, 0, nr)
    return e


def slow(rng, n, every, lo, hi):
    """A slow random curve: one random point every `every` seconds, joined smoothly."""
    k = max(2, int(n / SR / every) + 2)
    pts = rng.uniform(lo, hi, k)
    x = np.linspace(0, k - 1, n)
    frac = x - np.floor(x)
    frac = frac * frac * (3 - 2 * frac)
    i = np.minimum(np.floor(x).astype(int), k - 2)
    return pts[i] * (1 - frac) + pts[i + 1] * frac


# ---- drums -------------------------------------------------------------------------------------
def kick(rng, f0=46.0, sweep=110.0, tsweep=0.035, dec=0.2, click=0.12, d=0.45):
    t = tv(d)
    f = f0 + sweep * np.exp(-t / tsweep)
    body = np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / dec)
    c = hp(rng.standard_normal(len(t)), 3000) * np.exp(-t / 0.003) * click
    out = body + c
    out[-200:] *= np.linspace(1, 0, 200)
    return out


def hat(rng, dec=0.012, cut=7500.0, d=0.07):
    t = tv(d)
    return hp(rng.standard_normal(len(t)), cut, 4) * np.exp(-t / dec)


def open_hat(rng, dec=0.09, d=0.32):
    t = tv(d)
    x = hp(rng.standard_normal(len(t)), 6500, 4) * np.exp(-t / dec)
    x[-300:] *= np.linspace(1, 0, 300)
    return x


def clap(rng, d=0.32):
    t = tv(d)
    e = sum(np.where(t >= k * 0.011, np.exp(-(t - k * 0.011) / 0.006), 0.0) for k in range(3))
    e = e + 0.55 * np.where(t >= 0.03, np.exp(-(t - 0.03) / 0.085), 0.0)
    return bp(rng.standard_normal(len(t)), 800, 3400, 2) * e


def snare(rng, d=0.22):
    t = tv(d)
    n = bp(rng.standard_normal(len(t)), 1500, 6500, 2) * np.exp(-t / 0.06) * 0.8
    f = 180 + 60 * np.exp(-t / 0.02)
    return n + np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t / 0.05) * 0.5


def rim(d=0.06):
    t = tv(d)
    return np.sin(TAU * 1750 * t) * np.exp(-t / 0.012) + 0.5 * np.sin(TAU * 480 * t) * np.exp(-t / 0.02)


def shaker(rng, d=0.09):
    t = tv(d)
    e = np.minimum(1, t / 0.012) * np.exp(-np.maximum(0, t - 0.012) / 0.03)
    return hp(rng.standard_normal(len(t)), 5200, 2) * e


# ---- pitched instruments -----------------------------------------------------------------------
def pad(rng, f, d, cutoff, a=0.9, r=1.6, det=0.007):
    t = tv(d)
    x = sum(2 * ((f * (1 + k * det) * t + rng.random()) % 1) - 1 for k in (-1, 0, 1)) / 3
    return lp(x, cutoff, 2) * adsr(d, a, 0.3, 0.85, r)


def sub(f, d, a=0.012, r=0.09, grit=0.15):
    t = tv(d)
    return (np.sin(TAU * f * t) + grit * np.sin(2 * TAU * f * t)) * adsr(d, a, 0.1, 0.8, r)


def bass(rng, f, d, cutoff=420.0):
    t = tv(d)
    saw = 2 * ((f * t + rng.random()) % 1) - 1
    x = lp(saw, cutoff, 2) * 0.7 + np.sin(TAU * f * t)
    return x * adsr(d, 0.006, 0.09, 0.55, min(0.06, d * 0.3))


def ep(f, d, vel=1.0):
    """An electric-piano tone from two-operator FM, with a short tine on the attack."""
    t = tv(d)
    idx = 1.7 * vel * np.exp(-t / 0.35) + 0.25
    x = np.sin(TAU * f * t + idx * np.sin(TAU * f * t)) * np.exp(-t / 0.95)
    if f * 7 < 9000:
        x = x + np.sin(TAU * f * 7 * t) * np.exp(-t / 0.04) * 0.1 * vel
    na = int(0.003 * SR)
    x[:na] *= np.linspace(0, 1, na)
    nr = min(len(x), int(0.04 * SR))
    x[-nr:] *= np.linspace(1, 0, nr)
    return x * vel


VOWELS = {"ah": (730, 1090, 2440), "oh": (570, 840, 2410), "eh": (530, 1840, 2480), "oo": (300, 870, 2240)}


def vox(rng, f, d, vowel="ah", glide=0.0):
    """A voice-like tone: a sawtooth through three formant bands, with a little glide and vibrato."""
    t = tv(d)
    fr = f * (1 + glide * t / d) * (1 + 0.006 * np.sin(TAU * 5.5 * t) * np.minimum(1, t / 0.15))
    src = 2 * ((np.cumsum(fr) / SR) % 1) - 1 + 0.03 * rng.standard_normal(len(t))
    out = sum(g * bp(src, F * 0.88, F * 1.12) for F, g in zip(VOWELS[vowel], (1.0, 0.6, 0.25)))
    return lp(out, 5000) * adsr(d, 0.04, 0.1, 0.7, min(0.25, d * 0.4))


def stab(rng, freqs, d, center, q=1.5):
    t = tv(d)
    x = sum(2 * ((f * (1 + k * 0.004) * t + rng.random()) % 1) - 1 for f in freqs for k in (-1, 1))
    x = bp(x / (2 * len(freqs)), center / q, center * q, 2)
    return x * env_exp(d, 0.12, att=0.004)


def bell(f, d, bright=1.0):
    t = tv(d)
    mod = np.sin(TAU * f * 3.51 * t) * np.exp(-t / 0.25) * 2.0 * bright
    x = np.sin(TAU * f * t + mod) * np.exp(-t / 0.9)
    na = int(0.002 * SR)
    x[:na] *= np.linspace(0, 1, na)
    nr = min(len(x), int(0.05 * SR))
    x[-nr:] *= np.linspace(1, 0, nr)
    return x


def crackle(rng, n, density=14.0):
    x = np.zeros(n)
    k = rng.poisson(density * n / SR)
    x[rng.integers(0, n, k)] = rng.standard_normal(k) * rng.random(k) ** 3
    hiss = lp(hp(rng.standard_normal(n), 300), 6000) * 0.02
    return bp(x, 900, 7000) * 6 + hiss


def rain(rng, n):
    """Steady rain: two bands of noise that swell slowly, each side on its own."""
    side = lambda: bp(rng.standard_normal(n), 2500, 9000) * slow(rng, n, 4.0, 0.45, 1.0) + 0.5 * bp(rng.standard_normal(n), 600, 2200) * slow(rng, n, 7.0, 0.3, 1.0)
    return np.stack([side(), side()])


# ---- effects -----------------------------------------------------------------------------------
def impulse(rng, seconds, damp=4200.0, predelay=0.02):
    t = tv(seconds)
    ir = rng.standard_normal((2, len(t))) * np.exp(-t / (seconds / 6.9))
    ir = hp(lp(ir, damp), 220)
    ir = np.concatenate([np.zeros((2, int(predelay * SR))), ir], axis=1)
    return ir / np.sqrt(np.sum(ir ** 2, axis=1, keepdims=True))


def reverb(x, ir):
    return np.stack([fftconvolve(x[c], ir[c])[: x.shape[1]] for c in range(2)])


def delay(x, time, fb=0.5, taps=8, damp=3000.0, ping=True):
    out = np.zeros_like(x)
    cur = x.copy()
    d = int(time * SR)
    for k in range(1, taps + 1):
        if d * k >= x.shape[1]:
            break
        cur = lp(cur, damp) * fb
        shifted = np.zeros_like(x)
        shifted[:, d * k:] = cur[:, : x.shape[1] - d * k]
        out += shifted[::-1] if ping and k % 2 else shifted
    return out


def duck(n, times, depth=0.5, rel=0.25):
    g = np.ones(n)
    length = int(rel * SR)
    curve = 1 - depth * (1 - np.linspace(0, 1, length)) ** 2
    for t in times:
        i = int(t * SR)
        if 0 <= i < n:
            seg = g[i:i + length]
            seg[:] = np.minimum(seg, curve[: len(seg)])
    return g


def master(x, fade_out):
    x = hp(x, 28)
    x = np.tanh(x / np.max(np.abs(x)) * 1.5)
    n = x.shape[1]
    x[:, : int(0.03 * SR)] *= np.linspace(0, 1, int(0.03 * SR))
    nf = int(fade_out * SR)
    x[:, n - nf:] *= np.linspace(1, 0, nf) ** 2
    return x / np.max(np.abs(x)) * 0.9


class Song:
    def __init__(self, bpm, bars, seed, swing=0.0, tail=8.0):
        self.beat = 60.0 / bpm
        self.bar = 4 * self.beat
        self.s16 = self.beat / 4
        self.bars = bars
        self.tail = tail
        self.n = int((bars * self.bar + tail) * SR)
        self.rng = np.random.default_rng(seed)
        self.swing = swing
        self.buses = {}
        self.kicks = []

    def bus(self, name):
        return self.buses.setdefault(name, np.zeros((2, self.n)))

    def at(self, bar, step=0.0):
        """Seconds of a sixteenth-note step inside a bar; odd steps are delayed by the swing."""
        late = self.swing * self.s16 if int(step) % 2 == 1 else 0.0
        return bar * self.bar + step * self.s16 + late

    def add(self, name, sig, t, gain=1.0, pan=0.0):
        b = self.bus(name)
        i = int(round(t * SR))
        if i < 0 or i >= self.n:
            return
        s = sig[: self.n - i]
        a = (pan + 1) * np.pi / 4
        b[0, i:i + len(s)] += s * gain * np.cos(a)
        b[1, i:i + len(s)] += s * gain * np.sin(a)

    def curve(self, points):
        """A gain curve over the song from (bar, value) points, linear in between."""
        bars = np.arange(self.n) / SR / self.bar
        return np.interp(bars, [p[0] for p in points], [p[1] for p in points])


# ---- 01 · cold trail ---------------------------------------------------------------------------
def cold_trail():
    s = Song(132, 96, seed=4101, swing=0.2, tail=9.0)
    rng = s.rng
    # (sub root, pad voicing) for two bars each: F#m9, Dmaj9, Bm9, C#m7
    chords = [(30, (57, 61, 64, 68)), (38, (54, 57, 61, 64)), (35, (57, 61, 62, 66)), (37, (56, 59, 64, 68))]
    motifs = {
        "a": [(0, 6, 73, 0.45, "ah", 0.0), (0, 11, 76, 0.3, "eh", -0.03), (1, 3, 69, 0.5, "oh", 0.0), (1, 9, 71, 0.3, "ah", 0.0), (1, 14, 66, 0.7, "oo", 0.0)],
        "b": [(0, 3, 78, 0.35, "eh", 0.0), (0, 8, 73, 0.5, "ah", 0.0), (0, 14, 71, 0.3, "oh", 0.0), (1, 6, 69, 0.8, "ah", -0.02), (1, 13, 73, 0.3, "eh", 0.0)],
        "c": [(0, 10, 76, 0.9, "oo", -0.04), (1, 7, 73, 0.6, "ah", 0.0)],
    }
    order = ["a", "c", "a", "b"]
    full = lambda c: 2 <= c <= 4 or 6 <= c <= 9
    cutoffs = {0: 700, 1: 1000, 5: 2600, 10: 1300, 11: 750}

    for cycle in range(12):
        for ci, (root, voicing) in enumerate(chords):
            bar0 = cycle * 8 + ci * 2
            cut = cutoffs.get(cycle, 2100) * rng.uniform(0.92, 1.08)
            for k, note in enumerate(voicing):
                s.add("pad", pad(rng, midi(note), 2 * s.bar + 1.4, cut), s.at(bar0), 0.5, pan=(-0.6, -0.2, 0.2, 0.6)[k])
            s.add("pad", pad(rng, midi(root + 24), 2 * s.bar + 1.4, cut * 0.6), s.at(bar0), 0.45)

            if cycle in (0, 5, 11) and ci % 2 == 1:
                continue_voices = motifs["c"]
            elif cycle >= 1:
                continue_voices = motifs[order[(ci + cycle) % 4]]
            else:
                continue_voices = []
            for b, step, note, dur, vowel, glide in continue_voices:
                octave = -12 if rng.random() < 0.3 else 0
                sig = vox(rng, midi(note + octave), dur * rng.uniform(0.9, 1.25), vowel, glide)
                s.add("vox", sig, s.at(bar0 + b, step), rng.uniform(0.6, 1.0), pan=rng.uniform(-0.55, 0.55))

            for b in range(2):
                bar = bar0 + b
                beat_on = full(cycle) or (cycle == 10 and ci < 2)
                hats_on = beat_on or cycle == 1 or cycle == 10
                if beat_on:
                    for step, vel in ((0, 1.0), (10, 0.92)) + (((7, 0.5),) if b == 1 else ((14, 0.45),) if ci == 3 else ()):
                        t = s.at(bar, step)
                        s.kicks.append(t)
                        s.add("kick", kick(rng), t, vel)
                    for step in (4, 12):
                        s.add("snare", snare(rng), s.at(bar, step), 0.8)
                        s.add("snare", clap(rng), s.at(bar, step) + 0.004, 0.45, pan=0.1)
                    if rng.random() < 0.5:
                        s.add("perc", rim(), s.at(bar, rng.choice([7, 15, 9])), 0.5, pan=-0.3)
                if hats_on:
                    for step in range(16):
                        p, vel = (0.95, 0.8) if step % 4 == 2 else (0.35, 0.35) if step % 2 else (0.2, 0.3)
                        if rng.random() < p:
                            s.add("hats", hat(rng, dec=rng.uniform(0.008, 0.016)), s.at(bar, step) + rng.normal(0, 0.003), vel * rng.uniform(0.7, 1.0), pan=rng.uniform(-0.35, 0.35))
                    if 6 <= cycle <= 9:
                        for step in (3, 11):
                            s.add("hats", shaker(rng), s.at(bar, step), 0.3, pan=0.45)
                if beat_on or (cycle == 1 and ci >= 2) or cycle == 5:
                    f = midi(root + (12 if root < 34 else 0))
                    s.add("sub", sub(f, 5.5 * s.s16), s.at(bar, 0), 1.0)
                    if cycle != 5:
                        s.add("sub", sub(f, 3.6 * s.s16), s.at(bar, 10), 0.9)
                        if b == 1:
                            s.add("sub", sub(f * 2, 1.4 * s.s16, grit=0.3), s.at(bar, 14), 0.45)

    n = s.n
    long_ir, short_ir = impulse(rng, 5.0, damp=3600), impulse(rng, 1.1, damp=6000, predelay=0.005)
    pump = duck(n, s.kicks, depth=0.4, rel=0.3)
    pad_bus = s.bus("pad") * pump
    vox_bus = s.bus("vox")
    vox_wet = vox_bus + delay(vox_bus, 3 * s.s16, fb=0.55, taps=7, damp=2600)
    drums = s.bus("snare") + s.bus("hats") * 0.55 + s.bus("perc")
    weather = s.curve([(0, 1.0), (16, 0.7), (40, 0.9), (48, 0.7), (88, 0.7), (96, 1.0)])
    noise_floor = (np.stack([crackle(rng, n), crackle(rng, n)]) * 0.8 + rain(rng, n) * 0.03) * weather
    mix = (
        s.bus("kick") * 0.8
        + drums * 0.64 + reverb(drums, short_ir) * 0.14
        + s.bus("sub") * 0.4 * duck(n, s.kicks, depth=0.5, rel=0.12)
        + pad_bus * 0.36 + reverb(pad_bus, long_ir) * 0.32
        + vox_wet * 0.22 + reverb(vox_wet, long_ir) * 0.5
        + noise_floor
    )
    return master(mix, fade_out=s.tail + s.bar * 2)


# ---- 02 · deep ledger --------------------------------------------------------------------------
def deep_ledger():
    s = Song(120, 88, seed=4102, swing=0.12, tail=7.0)
    rng = s.rng
    # (bass root, electric-piano voicing) per bar: Dm9, Dm9, Bbmaj7, Bbmaj7, Gm9, Gm9, A7sus4, A7
    bars_chords = [
        (38, (53, 57, 60, 64)), (38, (53, 57, 60, 64)),
        (34, (53, 57, 58, 62)), (34, (53, 57, 58, 62)),
        (43, (58, 62, 65, 69)), (43, (58, 62, 65, 69)),
        (45, (62, 64, 67, 69)), (45, (61, 64, 67, 69)),
    ]
    stabs = [((0, 2.6, 1.0), (3, 1.0, 0.7), (6, 1.6, 0.85), (11, 0.9, 0.7), (14, 1.4, 0.8)), ((0, 2.2, 1.0), (6, 1.4, 0.8), (9, 1.0, 0.7), (14, 1.6, 0.85))]
    bass_line = ((0, 0, 1.8), (3, 0, 0.9), (6, 12, 0.9), (8, 0, 1.8), (11, 7, 0.9), (14, 0, 1.6))
    lead = {0: ((2, 74, 1.2), (8, 77, 0.8), (11, 76, 0.5), (14, 74, 1.4)), 2: ((2, 72, 1.0), (6, 74, 0.6), (10, 69, 1.6)), 4: ((0, 70, 1.4), (6, 74, 0.6), (9, 77, 1.2)), 6: ((2, 76, 1.0), (8, 74, 0.6), (11, 73, 0.6), (14, 69, 1.4))}

    for bar in range(88):
        cycle, pos = divmod(bar, 8)
        root, voicing = bars_chords[pos]
        kick_on = cycle != 4 and not (cycle == 10 and pos >= 4)
        full = cycle in (2, 3, 5, 6, 7, 8)
        bass_on = cycle >= 1 and cycle != 4 and cycle != 10
        ep_bright = {0: 0.45, 1: 0.7, 4: 0.9, 10: 0.5}.get(cycle, 1.0)

        for step, dur, vel in stabs[pos % 2]:
            for k, note in enumerate(voicing):
                sig = ep(midi(note), dur * s.s16 + 0.5, vel * ep_bright * rng.uniform(0.9, 1.0))
                s.add("ep", sig, s.at(bar, step) + k * 0.004, 0.5, pan=(-0.5, -0.15, 0.15, 0.5)[k])
        if pos % 2 == 0 and cycle >= 2:
            for note in voicing[1:]:
                s.add("pad", pad(rng, midi(note + 12), 2 * s.bar + 1.0, 2200 if full else 1300, a=1.2), s.at(bar), 0.4, pan=rng.uniform(-0.6, 0.6))

        if kick_on:
            for step in (0, 4, 8, 12):
                t = s.at(bar, step)
                s.kicks.append(t)
                s.add("kick", kick(rng, f0=50, sweep=95, dec=0.17, click=0.18), t, 1.0)
        if cycle >= 1 and kick_on:
            for step in (4, 12):
                s.add("clap", clap(rng), s.at(bar, step), 0.8)
        if cycle != 4 or pos >= 4:
            for step in range(16):
                vel = 0.75 if step % 4 == 2 else 0.4 if step % 2 == 0 else 0.3
                s.add("hats", hat(rng, dec=0.01), s.at(bar, step) + rng.normal(0, 0.002), vel * rng.uniform(0.75, 1.0), pan=0.2)
        if full or cycle == 9:
            for step in (2, 6, 10, 14):
                s.add("hats", open_hat(rng), s.at(bar, step), 0.5, pan=-0.25)
            for step in (3, 7, 11, 15):
                s.add("hats", shaker(rng), s.at(bar, step), 0.35, pan=0.5)
        if bass_on:
            for step, up, dur in bass_line:
                if pos == 7 and step == 14:
                    up = -7
                s.add("bass", bass(rng, midi(root + up), dur * s.s16, cutoff=380 if not full else 520), s.at(bar, step), 1.0)
        if cycle in (5, 6, 7, 8) and pos in lead:
            for step, note, dur in lead[pos]:
                if cycle in (5, 7) or rng.random() < 0.75:
                    s.add("lead", bell(midi(note), dur * s.beat + 0.8, bright=0.55), s.at(bar, step), 0.6, pan=rng.uniform(-0.3, 0.3))

    # A rising noise through the breakdown (bars 32 to 40) into the drop.
    rise = np.zeros(s.n)
    a, b = int(s.at(34) * SR), int(s.at(40) * SR)
    rise[a:b] = hp(rng.standard_normal(b - a), 1800) * np.linspace(0, 1, b - a) ** 2.5
    s.buses["fx"] = np.stack([rise, rise[::1] * 0.9])

    n = s.n
    room, hall = impulse(rng, 1.0, damp=6500, predelay=0.004), impulse(rng, 3.2, damp=4200)
    pump = duck(n, s.kicks, depth=0.45, rel=0.24)
    ep_bus = s.bus("ep") * (0.75 + 0.25 * pump)
    ep_wet = ep_bus + delay(ep_bus, 3 * s.s16, fb=0.35, taps=4, damp=2400) * 0.5
    lead_bus = s.bus("lead")
    lead_wet = lead_bus + delay(lead_bus, 3 * s.s16, fb=0.5, taps=6, damp=3000)
    tops = s.bus("clap") + s.bus("hats") * 0.5
    kick_bus = s.bus("kick") * s.curve([(0, 0.8), (8, 1.0), (80, 1.0), (84, 0.85)])
    mix = (
        kick_bus * 0.85
        + tops * 0.56 + reverb(tops, room) * 0.12
        + s.bus("bass") * 0.36 * duck(n, s.kicks, depth=0.55, rel=0.14)
        + ep_wet * 0.46 + reverb(ep_wet, hall) * 0.2
        + s.bus("pad") * pump * 0.2 + reverb(s.bus("pad") * pump, hall) * 0.16
        + lead_wet * 0.24 + reverb(lead_wet, hall) * 0.22
        + s.bus("fx") * 0.1
    )
    return master(mix, fade_out=s.tail + s.bar * 2)


# ---- 03 · empty blocks -------------------------------------------------------------------------
def empty_blocks():
    s = Song(104, 80, seed=4103, swing=0.1, tail=11.0)
    rng = s.rng
    # (drone root, stab voicing) for four bars each: Am9, Fmaj7#11, Cmaj7, Em9
    chords = [(33, (60, 64, 67, 71)), (41, (57, 60, 64, 71)), (36, (55, 59, 64, 67)), (40, (55, 59, 62, 66))]
    scale = (69, 72, 74, 76, 79, 81, 84)
    sweep = slow(rng, 80 * 16, 6.0, 380, 1700)

    for bar in range(80):
        cycle, pos = divmod(bar, 16)
        root, voicing = chords[pos // 4]
        freqs = [midi(v) for v in voicing]
        kick_on = (cycle in (1, 2) or (cycle == 3 and pos >= 8) or (cycle == 4 and pos < 8))
        steps = [3, 10] + ([14] if pos % 4 == 3 else []) + ([6] if cycle >= 2 and pos % 2 == 1 else [])
        for step in steps:
            center = sweep[min(len(sweep) - 1, bar * 16 + step)]
            s.add("stab", stab(rng, freqs, 0.5, center), s.at(bar, step), rng.uniform(0.75, 1.0), pan=rng.uniform(-0.3, 0.3))
        if pos % 4 == 0:
            length = 4 * s.bar + 2.5
            for k, note in enumerate(voicing):
                s.add("pad", pad(rng, midi(note - 12), length, 850 + 250 * (cycle in (2, 3)), a=2.5, r=2.5), s.at(bar), 0.5, pan=(-0.7, -0.25, 0.25, 0.7)[k])
            t = tv(length)
            drone = (np.sin(TAU * midi(root) * t) + 0.3 * np.sin(TAU * midi(root + 12) * t)) * adsr(length, 1.5, 0.5, 0.9, 2.4)
            s.add("drone", drone * (0.8 + 0.2 * np.sin(TAU * 0.11 * t)), s.at(bar), 1.0)
        if kick_on:
            for step in (0, 4, 8, 12):
                t = s.at(bar, step)
                s.kicks.append(t)
                s.add("kick", lp(kick(rng, f0=44, sweep=70, dec=0.26, click=0.03, d=0.55), 260), t, 1.0)
            for step in (2, 6, 10, 14):
                s.add("hats", hat(rng, dec=0.02, cut=8500), s.at(bar, step), rng.uniform(0.5, 0.9), pan=0.3)
            if pos % 2 == 1:
                s.add("rim", rim(), s.at(bar, 13), 0.6, pan=-0.4)
        if cycle >= 2 and cycle != 4 or (cycle == 4 and pos < 8):
            for step in (0, 6, 12):
                if rng.random() < 0.42:
                    note = int(rng.choice(scale))
                    s.add("bell", bell(midi(note), 2.6, bright=rng.uniform(0.3, 0.8)), s.at(bar, step), rng.uniform(0.4, 0.9), pan=rng.uniform(-0.6, 0.6))

    n = s.n
    hall, room = impulse(rng, 6.0, damp=3200, predelay=0.03), impulse(rng, 1.4, damp=5000)
    air = np.stack([hp(rng.standard_normal(n), 4000), hp(rng.standard_normal(n), 4000)]) * slow(rng, n, 5.0, 0.2, 1.0)
    stab_bus = s.bus("stab")
    stab_wet = stab_bus + delay(stab_bus, 3 * s.s16, fb=0.64, taps=10, damp=2100)
    rim_wet = s.bus("rim") + delay(s.bus("rim"), 3 * s.s16, fb=0.5, taps=6, damp=2800)
    bell_wet = s.bus("bell") + delay(s.bus("bell"), 6 * s.s16, fb=0.45, taps=5, damp=3200)
    pump = duck(n, s.kicks, depth=0.3, rel=0.3)
    mix = (
        s.bus("kick") * 0.72
        + s.bus("hats") * 0.2 + reverb(s.bus("hats"), room) * 0.07
        + rim_wet * 0.14 + reverb(rim_wet, room) * 0.1
        + s.bus("drone") * 0.16 * duck(n, s.kicks, depth=0.45, rel=0.16)
        + s.bus("pad") * pump * 0.32 + reverb(s.bus("pad"), hall) * 0.34
        + stab_wet * 0.62 + reverb(stab_wet, hall) * 0.4
        + bell_wet * 0.14 + reverb(bell_wet, hall) * 0.24
        + air * 0.02
    )
    return master(mix, fade_out=s.tail + s.bar * 3)


TRACKS = [
    ("01 - sniffer - cold trail", "cold trail", cold_trail),
    ("02 - sniffer - deep ledger", "deep ledger", deep_ledger),
    ("03 - sniffer - empty blocks", "empty blocks", empty_blocks),
]


def main():
    out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2] / "web" / "music"
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for i, (name, title, render) in enumerate(TRACKS, start=1):
            audio = render()
            wav = pathlib.Path(tmp) / f"{i}.wav"
            wavfile.write(wav, SR, (audio.T * 32767).astype(np.int16))
            target = out / f"{name}.mp3"
            subprocess.run(
                ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav),
                 "-af", "loudnorm=I=-14:TP=-1.0:LRA=11", "-ar", str(SR), "-codec:a", "libmp3lame", "-q:a", "2",
                 "-metadata", f"title={title}", "-metadata", "artist=sniffer", "-metadata", "album=sniffer player",
                 "-metadata", "comment=Original. Synthesised from code (scripts/music/generate.py); no samples.",
                 str(target)],
                check=True,
            )
            print(f"{target}  {audio.shape[1] / SR:.1f} s")


if __name__ == "__main__":
    main()
