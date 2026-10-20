"""Alternative score built only from the Odyssey SFX Pro pack (see sampler.py), same grid and harmony as audio.py.

A film describes itself as sections of beats with a mode, a chord per 8 beats, bass roots per bar, accent
beats and the time of the final hit; `score()` turns that into a stereo music bus.

Kit: heartbeat 'lub' as kick, clock tick/tock as hats, a lo-fi snap as backbeat, the 808 retuned to the
roots, the chromatic piano for chords, arpeggios and reversed swells, a sonar ping pulled to A, plus
morse, rumble and air beds that follow the story.
"""
import numpy as np
from scipy.signal import fftconvolve

import sampler as sp

SR = sp.SR
RNG = np.random.default_rng(2026)

# piano voicings (MIDI): low chord for the sustained layer, chord tones an octave up for the arpeggio
CHORDS = {
    "Am9": ([45, 57, 64, 67, 71, 72], [69, 72, 76, 79, 83]),
    "Fmaj7": ([41, 53, 60, 64, 69], [65, 69, 72, 76]),
    "Em7": ([40, 52, 59, 62, 67], [64, 67, 71, 74]),
}
# arpeggio order over the chord tones: rises, folds back, never repeats a note twice in a row
ARP = [0, 2, 1, 3, 2, 4, 3, 1]

MODES = {
    #          kick     snap   hats  bass       arp  morse rumble
    "intro":   (None,    False, 2,   None,      1,   0.0,  0.0),
    "hook":    ("heart", False, 2,   "pedal4",  1,   0.0,  0.6),
    "build":   ("odd",   False, 4,   "quarter", 1,   0.0,  0.0),
    "groove":  ("all",   True,  4,   "eighths", 2,   1.0,  0.0),
    "tension": ("half",  False, 4,   "pedal",   0,   0.5,  1.0),
    "rise":    ("odd3",  False, 4,   "eighths", 2,   0.0,  0.5),
}


class Bus:
    def __init__(self, duration):
        self.n = int(duration * SR)
        self.x = np.zeros((2, self.n))

    def add(self, sig, t, gain=1.0, pan=0.0):
        """Mixes a stereo (2, n) signal in at t seconds, with a constant-power balance."""
        i = int(round(t * SR))
        if i >= self.n or i + sig.shape[1] <= 0:
            return
        s = sig[:, max(0, -i): self.n - i]
        i = max(i, 0)
        ang = (pan + 1) * np.pi / 4
        self.x[0, i:i + s.shape[1]] += s[0] * gain * np.cos(ang) * np.sqrt(2)
        self.x[1, i:i + s.shape[1]] += s[1] * gain * np.sin(ang) * np.sqrt(2)

    def hit(self, sig, t, gain=1.0, pan=0.0):
        """Like add, but lines the sample's attack up with t instead of its first sample."""
        self.add(sig, t - sp.onset(sig), gain, pan)


def reverb(x, seconds, wet):
    t = np.arange(int(seconds * SR)) / SR
    out = np.zeros_like(x)
    for ch in range(2):
        ir = RNG.standard_normal(len(t)) * np.exp(-t / (seconds / 5))
        ir = sp.filt(ir, "lowpass", 5000)
        ir /= np.sqrt(np.sum(ir ** 2))
        out[ch] = fftconvolve(x[ch], ir)[: x.shape[1]]
    return x + out * wet


# ---- per-beat parts ---------------------------------------------------------------------------
def drums(bus, n, t, beat, mode, ramp):
    kick, snap, hats = mode[0], mode[1], mode[2]
    for s in range(hats):
        vel = [0.5, 0.16, 0.32, 0.2][s * (4 // hats)] * (0.45 + 0.55 * ramp)
        pan = 0.3 * np.sin(1.7 * n + s)
        bus.hit(sp.tick(s % 2), t + s * beat / hats, vel * 0.55, pan)
        bus.add(sp.air((n + s) % 4), t + s * beat / hats, vel * 0.3, -pan)
    play = {"all": True, "odd": n % 2 == 1, "half": n % 2 == 0, "odd3": n >= 3 and n % 2 == 1,
            "heart": n % 2 == 0}.get(kick, False)
    if play:
        bus.hit(sp.kick(), t, 0.9 if kick == "all" else 0.7)
        if kick == "heart":
            bus.hit(sp.dub(), t + beat * 0.42, 0.45)
    if snap and n % 2 == 1:
        bus.hit(sp.snap(), t, 0.75, -0.12)


def bassline(bus, t, beat, style, root, pedal):
    if style == "eighths":
        bus.hit(sp.bass808(root, beat * 0.45), t, 0.62)
        bus.hit(sp.bass808(root, beat * 0.3), t + beat / 2, 0.36)
    elif style == "quarter":
        bus.hit(sp.bass808(root, beat * 0.9), t, 0.6)
    elif style == "pedal":
        bus.hit(sp.bass808(pedal, beat * 1.9), t, 0.6)
    elif style == "pedal4":
        bus.hit(sp.bass808(pedal, beat * 3.6), t, 0.5)


def arpeggio(bus, n, t, beat, density, tones, ramp):
    steps = [0.0] if density == 1 else [0.0, 0.5]
    for k, s in enumerate(steps):
        idx = ARP[(n * len(steps) + k) % len(ARP)] % len(tones)
        vel = (0.32 if s == 0 else 0.22) * (0.6 + 0.4 * ramp) * RNG.uniform(0.85, 1.0)
        bus.add(sp.piano(tones[idx], 2.4), t + s * beat, vel, 0.35 * np.sin(idx * 1.3))


def chord(bus, t, notes, gain):
    for k, m in enumerate(notes):
        bus.add(sp.piano(m, 6.0), t + 0.012 * k, gain * (1.0 if k == 0 else 0.7), (k - len(notes) / 2) * 0.12)


def swell(bus, t_end, notes, gain):
    """Reversed piano notes that crest exactly on the next chord."""
    for k, m in enumerate(notes[1:4]):
        x = sp.reversed_piano(m + 12, 1.4)
        bus.add(x, t_end - x.shape[1] / SR, gain, (k - 1) * 0.4)


# ---- whole score ------------------------------------------------------------------------------
def mode_at(sections, n):
    for b0, b1, name in sections:
        if b0 <= n < b1:
            return name, (n - b0) / max(1, b1 - b0)
    return None, 0.0


def beds(bus, sections, beat, duration):
    """Morse in the investigation, rumble under suspense and evidence. Infinite.wav is a Shepard tone that
    never stops climbing, so it only plays under the evidence, as the lift into the lockup."""
    for b0, b1, name in sections:
        m = MODES[name]
        t0, dur = b0 * beat, (b1 - b0) * beat + 0.6
        if m[5]:
            bus.add(sp.bed("TEXTURES/MorseCode.wav", dur, 0.0, hp=1200, lp=5000), t0, 0.22 * m[5], 0.25)
        if m[6]:
            bus.add(sp.bed("TEXTURES/LowRumble.wav", dur, 2.0, lp=160), t0, 0.28 * m[6])
        if name == "tension":
            bus.add(sp.bed("TEXTURES/Infinite.wav", dur, 4.0, hp=700), t0, 0.9)


def lockup(bus, t_lock, t_final, chord_tones):
    """Piano notes converge on A as the mark assembles, then the hit: 808 A, LowBoom, Am9 and the sonar."""
    span = max(t_final - t_lock, 0.3)
    k, t = 0, t_lock
    while t < t_final - 0.05:
        m = chord_tones[k % len(chord_tones)] + (12 if k % 3 == 2 else 0)
        bus.add(sp.piano(m, 1.6), t, 0.16 + 0.12 * (t - t_lock) / span, RNG.uniform(-0.6, 0.6))
        t += 0.16 * (1 - 0.7 * (t - t_lock) / span)
        k += 1
    riser = sp.load("TRANSITIONS/RiserBoom.wav")
    bus.add(sp.filt(riser, "highpass", 300)[:, : int(4.45 * SR)], t_final - 4.4, 0.35)
    bus.hit(sp.load("TRANSITIONS/LowBoom.wav"), t_final, 0.8)
    bus.hit(sp.kick(), t_final, 1.0)
    bus.hit(sp.bass808(55.0, 2.8), t_final, 0.75)
    chord(bus, t_final, [45, 57, 64, 69, 71, 76], 0.55)
    bus.hit(sp.sonar_a(), t_final + 0.02, 0.22, 0.2)


def score(film):
    """film: dict(duration, beat, sections, chord_plan, roots, pedal, accents, t_lock, t_final)."""
    beat, dur = film["beat"], film["duration"]
    drums_bus, bass_bus, keys, fx = Bus(dur), Bus(dur), Bus(dur), Bus(dur)
    last_beat = int(film["t_lock"] / beat)
    plan = film["chord_plan"]

    for k, name in enumerate(plan):
        t0 = k * 8 * beat
        if t0 >= film["t_lock"]:
            break
        low = CHORDS[name][0]
        chord(keys, t0, low, 0.42)
        chord(keys, t0 + 4 * beat, low[:3], 0.22)     # re-strike the bottom halfway so the bed never thins out
        nxt = plan[k + 1] if k + 1 < len(plan) else None
        if nxt and (k + 1) * 8 * beat < film["t_lock"]:
            swell(keys, (k + 1) * 8 * beat, CHORDS[nxt][0], 0.12)

    for n in range(1, last_beat):
        name, ramp = mode_at(film["sections"], n)
        if name is None:
            continue
        m, t = MODES[name], n * beat
        tones = CHORDS[plan[min(n // 8, len(plan) - 1)]][1]
        drums(drums_bus, n, t, beat, m, ramp if name == "rise" else 1.0)
        bassline(bass_bus, t, beat, m[3], film["roots"][(n // 4) % len(film["roots"])], film["pedal"])
        if m[4]:
            arpeggio(keys, n, t, beat, m[4], tones, ramp if name in ("rise", "intro") else 1.0)

    for nb in film["accents"]:
        fx.hit(sp.dub(), nb * beat, 0.6)
        fx.hit(sp.sonar_a(), nb * beat, 0.09, 0.4 if nb % 2 else -0.4)
    beds(fx, film["sections"], beat, dur)
    lockup(keys, film["t_lock"], film["t_final"], CHORDS["Am9"][1])

    mix = (reverb(drums_bus.x, 0.8, 0.12) + bass_bus.x * 0.68
           + reverb(keys.x, 2.4, 0.45) + reverb(fx.x, 1.6, 0.3))
    return mix, {"drums": drums_bus.x, "bass": bass_bus.x, "keys": keys.x, "fx": fx.x}
