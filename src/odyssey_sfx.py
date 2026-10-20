"""Event-driven sound design rebuilt from the Odyssey SFX Pro pack. Drop-in for audio.sound_design.

Same events, same timing, new sources:
  type / data ticks   8 ms grains cut from Crunchy007, like keys
  blip / lock / select   one MorseCode beep (C7) retuned to notes of A minor, so the UI sits in the key
  whoosh / sweep      SweepHigh;  gather  RiserHigh fitted to the move;  move  the Spaceship003 pass
"""
from functools import lru_cache

import numpy as np

import sampler as sp
from odyssey import Bus

SR = sp.SR
RNG = np.random.default_rng(714)
MORSE_HZ = 2093.0
BLIP_NOTES = [84, 86, 88, 91, 93]          # C6 D6 E6 G6 A6


def norm(x, peak=1.0):
    return x * (peak / (np.abs(x).max() + 1e-9))


@lru_cache(maxsize=None)
def beep(midi, dur=0.07):
    """A morse beep moved to `midi`, with a click-free attack and a short ring."""
    x = sp.load("TEXTURES/MorseCode.wav")[:, int(0.05 * SR): int(0.115 * SR)]
    x = sp.resample(x, sp.midi_hz(midi) / MORSE_HZ)[:, : int(dur * SR)]
    t = np.arange(x.shape[1]) / SR
    return norm(x * np.exp(-t / 0.025) * np.minimum(1, t / 0.002))


@lru_cache(maxsize=None)
def _grain_source():
    x = sp.load("GLITCHES/Crunchy007.wav")[:, int(0.05 * SR): int(0.95 * SR)]
    return sp.filt(x, "highpass", 2600)


def grain(bright):
    """A tick: a random 8 ms sliver of crunch, brighter ones high-passed harder."""
    src = _grain_source()
    i = RNG.integers(0, src.shape[1] - int(0.008 * SR))
    x = src[:, i: i + int(0.008 * SR)]
    if bright > 0.5:
        x = sp.filt(x, "highpass", 4500)
    t = np.arange(x.shape[1]) / SR
    return norm(x * np.exp(-t / 0.0018))


def fit(rel, dur, t0=0.0, hp=None):
    """A slice of `dur` seconds shaped into a swell that dies with the move."""
    x = sp.load(rel)[:, int(t0 * SR): int((t0 + dur) * SR)]
    if hp:
        x = sp.filt(x, "highpass", hp)
    t = np.arange(x.shape[1]) / SR
    return norm(x * np.sin(np.pi * t / dur) ** 1.5)


def riser(dur):
    """RiserHigh's flat 1 s body stretched or squeezed to the move, ending on its edge."""
    x = sp.load("TRANSITIONS/RiserHigh.wav")[:, : int(1.0 * SR)]
    x = sp.resample(x, np.clip(1.0 / dur, 0.7, 1.4))
    t = np.arange(x.shape[1]) / SR
    return norm(x * (t / t[-1]) ** 1.2)


def ticks(bus, t, n, dur, lvl, blip_chance=0.0):
    for _ in range(n):
        tt = t + RNG.uniform(0, dur)
        bus.add(grain(RNG.uniform(0, 1)), tt, 0.32 * lvl, RNG.uniform(-0.6, 0.6))
        if RNG.random() < blip_chance:
            bus.add(beep(RNG.choice([96, 100, 103])), tt, 0.07 * lvl, RNG.uniform(-0.6, 0.6))


def sound_design(events, duration):
    bus = Bus(duration)
    for t, kind, p in events:
        if kind == "blip":
            i = p.get("i", 0)
            bus.add(beep(BLIP_NOTES[i % 5]), t, 0.13, ((i * 0.37) % 1.6) - 0.8)
        elif kind == "type":
            ticks(bus, t, p.get("n", 8), p.get("dur", 0.4), p.get("level", 0.7))
        elif kind == "data":
            dur = p.get("dur", 0.5)
            ticks(bus, t, int(dur * 42), dur, p.get("level", 0.6) * 0.7, 0.25)
        elif kind in ("whoosh", "sweep"):
            dur = max(p.get("dur", 0.4 if kind == "whoosh" else 1.0), 0.25)
            bus.add(fit("TRANSITIONS/SweepHigh.wav", dur, 0.05, hp=500), t, 0.04 if kind == "whoosh" else 0.025)
        elif kind == "lock":
            lvl = p.get("level", 0.7)
            bus.add(beep(76), t, 0.14 * lvl, -0.1)          # E5
            bus.add(beep(83), t + 0.035, 0.11 * lvl, 0.1)   # B5
        elif kind == "select":
            bus.add(grain(1.0), t, 0.4)
            bus.add(beep(88), t + 0.01, 0.15)               # E6
            bus.add(beep(93), t + 0.07, 0.1)                # A6
        elif kind == "move":
            dur = max(p.get("dur", 0.4), 0.25)
            bus.add(fit("TEXTURES/Spaceship003.wav", dur, 0.5, hp=150), t, 0.018)
        elif kind == "gather":
            bus.add(riser(p.get("dur", 1.2)), t, 0.03)
    return bus.x
