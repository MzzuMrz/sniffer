"""Pumping score for '9 modules', 128 BPM, A minor, built only from the Odyssey SFX Pro pack.

Am - F - C - G, one chord per bar. Four-on-the-floor heartbeat kick layered with the 808002 thump,
lo-fi snap on 2 and 4, clock ticks in 16ths with circuit air, PulseGrowl003 (a steady C2 growl) retuned
to each root on the off-beats, and a 3-3-2 piano riff. Everything melodic is side-chained to the kick.
"""
from functools import lru_cache

import numpy as np

import sampler as sp
from config import BEAT, DURATION
from odyssey import Bus, reverb
from timeline import MODULES, T_BREAK, T_DROP_A, T_DROP_B, T_GRID, T_HIT, T_LOCKUP, b

SR = sp.SR
RNG = np.random.default_rng(128)
BAR = 4 * BEAT
ROOTS = [55.0, 43.65, 65.41, 49.0]                                   # A1 F1 C2 G1
STABS = [[69, 72, 76], [65, 69, 72], [67, 72, 76], [67, 71, 74]]     # Am F C G, upper voicing
CHORDS = [[45, 57, 64, 69, 72], [41, 53, 60, 65, 69], [48, 55, 64, 67, 72], [43, 55, 62, 67, 71]]
RIFF = [0, 3, 6, 8, 11, 14]                                          # 16ths in the bar: 3-3-2 + 3-3
GROWL_HZ = 65.7


def drop(t):
    return T_DROP_A <= t < T_BREAK or T_DROP_B <= t < T_LOCKUP


# ---- instruments --------------------------------------------------------------------------------
@lru_cache(maxsize=None)
def kick():
    thump = sp.filt(sp.cut("TRANSITIONS/808002.wav", 0.0, 0.32, 0.12), "lowpass", 900)
    return _add(sp.kick() * 0.9, thump * 0.8)


def growl(freq, dur):
    x = sp.load("GROWLS/PulseGrowl003.wav")[:, int(0.08 * SR):]
    x = sp.resample(x, freq / GROWL_HZ)[:, : int(dur * SR)]
    return sp.fades(sp.filt(x, "lowpass", 2600), 0.004, 0.03)


def stab(midi):
    return sp.fades(sp.piano(midi, 0.5)[:, : int(0.22 * SR)], 0.001, 0.08)


# ---- parts --------------------------------------------------------------------------------------
def drums(bus, t, n, intro):
    """One beat of drums. In the intro the kick is muffled and the hats thin out."""
    k = kick()
    bus.hit(sp.filt(k, "lowpass", 260) if intro else k, t, 0.75 if intro else 1.0)
    if not intro and n % 2 == 1:
        bus.hit(sp.snap(), t, 0.9, -0.08)
    for s in range(4):
        if intro and s % 2:
            continue
        vel = [0.45, 0.2, 0.6, 0.22][s]
        tt = t + s * BEAT / 4
        bus.hit(sp.tick(s % 2), tt, vel * 0.5, 0.25 * np.sin(n + s))
        bus.add(sp.air((n + s) % 4), tt, vel * (0.5 if s == 2 else 0.25), -0.3 * np.sin(n + s))


def bass(bus, t, bar_i):
    """Growl and sub on the off-beat, the gap the side-chain opens after each kick."""
    root = ROOTS[bar_i % 4]
    bus.hit(growl(root, BEAT * 0.42), t + BEAT / 2, 0.65)
    bus.hit(sp.bass808(root, BEAT * 0.4), t + BEAT / 2, 0.55)


def riff(bus, t_bar, bar_i, level=1.0):
    notes = STABS[bar_i % 4]
    for k, six in enumerate(RIFF):
        tt = t_bar + six * BEAT / 4
        bus.add(stab(notes[k % 3] + (12 if k == 5 else 0)), tt, 0.55 * level, 0.3 * np.sin(k * 1.7))


def snare_roll(bus, t0, t1):
    """Snaps accelerating from 8ths to 32nds, rising in level: the classic build into a drop."""
    t = t0
    while t < t1 - 0.01:
        k = (t - t0) / (t1 - t0)
        bus.hit(sp.snap(), t, 0.25 + 0.6 * k, 0.3 * np.sin(t * 9))
        t += BEAT / (2 if k < 0.5 else 4 if k < 0.8 else 8)


def stutter_into(bus, t_end, gain=0.5):
    x = sp.load("TRANSITIONS/Stutter001.wav")[:, : int(0.94 * SR)]
    bus.add(sp.fades(sp.filt(x, "highpass", 250), 0.01, 0.02), t_end - x.shape[1] / SR, gain)


def impact(bus, t, growl_file, gain=0.5):
    bus.hit(sp.load("TRANSITIONS/LowBoom.wav"), t, 0.6)
    bus.add(sp.filt(sp.load(growl_file), "highpass", 90), t, gain)
    bus.add(sp.fades(sp.load("TRANSITIONS/SweepHigh.wav")[:, : int(2.5 * SR)], 0.002, 1.0), t, 0.2)


# ---- arrangement --------------------------------------------------------------------------------
def pump_env(n):
    """Side-chain gain: ducks on every kick in the drops and recovers within the beat."""
    t = np.arange(n) / SR
    phase = (t % BEAT) / BEAT
    duck = 0.22 + 0.78 * np.clip(phase / 0.55, 0, 1) ** 1.6
    on = (((t >= T_DROP_A) & (t < T_BREAK)) | ((t >= T_DROP_B) & (t < T_LOCKUP))
          | ((t >= T_DROP_A / 2) & (t < T_DROP_A)))
    return np.where(on, duck, 1.0)


def beat_of(t):
    return round(t / BEAT)


def build_intro(dr, keys, fx):
    """Ticks alone for the first half, then a muffled kick; the riff fades up underneath."""
    n_drop = beat_of(T_DROP_A)
    for n in range(n_drop):
        if n >= n_drop // 2:
            drums(dr, b(n), n, intro=True)
        else:
            dr.hit(sp.tick(n % 2), b(n), 0.3)
    bars = n_drop // 4
    for bar_i in range(bars):
        riff(keys, b(4 * bar_i), bar_i, 0.3 + 0.25 * bar_i / max(bars - 1, 1))
    stutter_into(fx, T_DROP_A, 0.4)
    riser = sp.load("TRANSITIONS/RiserHigh.wav")[:, : int(1.0 * SR)]
    fx.add(sp.fades(riser, 0.6, 0.01), T_DROP_A - 1.0, 0.25)


def module_fills(dr):
    """Four snaps in 16ths on the last beat of each module, so every change is announced."""
    for _mid, _n, _c, _k, start, length in MODULES:
        end = b(start + length)
        if end in (T_BREAK, T_DROP_B, T_GRID) or not (T_DROP_A < end <= T_GRID):
            continue
        for k in range(4):
            dr.hit(sp.snap(), end - BEAT + k * BEAT / 4, 0.35 + 0.15 * k, 0.4 * (k % 2 * 2 - 1))


def build_drops(dr, bass_bus, keys, fx):
    for n in range(beat_of(T_DROP_A), beat_of(T_LOCKUP)):
        t = b(n)
        if T_BREAK <= t < T_DROP_B:
            continue
        drums(dr, t, n, intro=False)
        bass(bass_bus, t, n // 4)
        if n % 4 == 0:
            riff(keys, t, n // 4, 1.0)
    module_fills(dr)
    stutter_into(fx, T_BREAK, 0.45)
    impact(fx, T_DROP_A, "GROWLS/FinalBoss012.wav", 0.35)
    impact(fx, T_DROP_B, "GROWLS/FinalBoss015.wav", 0.45)
    n_bars = round((T_LOCKUP - T_DROP_B) / BAR)
    for k in range(0, n_bars, 2):            # morse blips answer the riff in the second drop
        fx.add(sp.cut("TEXTURES/MorseCode.wav", 0.05, 0.6, 0.1), T_DROP_B + k * BAR + 3.5 * BEAT, 0.12, 0.4)


def build_break(dr, keys, fx):
    for k in range(round((T_DROP_B - T_BREAK) / BAR)):
        keys.add(sum_chord(CHORDS[k % 4]), T_BREAK + k * BAR, 1.0)
    fx.add(sp.bed("TEXTURES/Infinite.wav", T_DROP_B - T_BREAK + 0.3, 3.0, hp=700), T_BREAK, 1.1)
    riser = sp.filt(sp.load("TRANSITIONS/RiserBoom.wav"), "highpass", 250)[:, : int(4.45 * SR)]
    fx.add(riser, T_DROP_B - 4.4, 0.4)
    snare_roll(dr, T_DROP_B - BAR, T_DROP_B)
    for n in range(beat_of(T_BREAK), beat_of(T_DROP_B) - 4, 2):
        dr.hit(sp.dub(), b(n), 0.5)


def build_lockup(dr, bass_bus, keys, fx):
    for n in range(beat_of(T_LOCKUP), beat_of(T_HIT) - 4, 2):     # half-time heartbeat while the mark gathers
        dr.hit(sp.kick(), b(n), 0.6)
    snare_roll(dr, T_HIT - BAR, T_HIT)
    fx.add(sp.bed("TEXTURES/Infinite.wav", T_HIT - T_GRID, 8.0, hp=900), T_GRID, 0.7)
    big = sp.load("TRANSITIONS/BigBoy.wav")
    fx.add(sp.filt(big, "highpass", 120)[:, : int(3.3 * SR)], T_HIT - 3.25, 0.3)
    stutter_into(fx, T_HIT, 0.35)
    # the hit
    dr.hit(kick(), T_HIT, 1.1)
    impact(fx, T_HIT, "GROWLS/FinalBoss009.wav", 0.4)
    bass_bus.hit(sp.bass808(55.0, 3.0), T_HIT, 0.5)
    keys.add(sum_chord([45, 57, 64, 69, 71, 76]), T_HIT, 1.2)
    fx.hit(sp.sonar_a(), T_HIT + 0.02, 0.25, 0.2)
    for k, m in enumerate([81, 84, 88, 93]):                     # a last falling sparkle on the A
        keys.add(sp.piano(m, 2.0), T_HIT + BEAT * (1 + k * 0.5), 0.12, 0.4 * np.sin(k * 2))


def sum_chord(notes, dur=6.0):
    out = None
    for k, m in enumerate(notes):
        x = sp.piano(m, dur) * (0.5 if k == 0 else 0.35)
        out = x if out is None else _add(out, x)
    return out


def _add(a, b_):
    n = max(a.shape[1], b_.shape[1])
    out = np.zeros((2, n))
    out[:, : a.shape[1]] += a
    out[:, : b_.shape[1]] += b_
    return out


def music():
    dr, bass_bus, keys, fx = Bus(DURATION), Bus(DURATION), Bus(DURATION), Bus(DURATION)
    build_intro(dr, keys, fx)
    build_drops(dr, bass_bus, keys, fx)
    build_break(dr, keys, fx)
    build_lockup(dr, bass_bus, keys, fx)
    pump = pump_env(dr.n)
    mix = (reverb(dr.x, 0.6, 0.08) + bass_bus.x * pump * 0.8
           + reverb(keys.x, 1.6, 0.3) * pump * 1.5 + reverb(fx.x, 1.4, 0.2))
    return mix, {"drums": dr.x, "bass": bass_bus.x, "keys": keys.x, "fx": fx.x}
