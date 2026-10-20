"""Sample loader for the Odyssey SFX Pro pack: tuned piano notes, sliced one-shots and texture beds.

Everything returns stereo float arrays shaped (2, n) at 48 kHz. Samples are cached, so slicing the same
one-shot many times is cheap. The pack lives outside the repo; point ODYSSEY_PACK at it if it moves.
"""
import os
import warnings
from functools import lru_cache
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

PACK = Path(os.environ.get("ODYSSEY_PACK", r"E:\Happy Editing - Odyssey SFX Pro"))
SR = 48000

# Piano001_C is C6 (MIDI 84) and the files walk down chromatically to Piano013_C, C5 (MIDI 72).
PIANO_FILES = {84 - k: f"PIANOS/Piano{k + 1:03d}_{name}.wav" for k, name in enumerate(
    ["C", "B", "A#", "A", "G#", "G", "F#", "F", "E", "D#", "D", "C#", "C"])}


def midi_hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, f, btype=kind, fs=SR, output="sos"), x, axis=-1)


@lru_cache(maxsize=None)
def load(rel):
    """Reads a pack file as stereo float (2, n), resampled to 48 kHz if needed."""
    path = PACK / rel
    if not path.exists():
        raise FileNotFoundError(f"Odyssey pack sample missing: {path} (set ODYSSEY_PACK)")
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")      # the pack carries non-data chunks scipy warns about
        sr, x = wavfile.read(path)
    if x.dtype.kind in "iu":
        x = x / float(np.iinfo(x.dtype).max)
    x = np.atleast_2d(x.astype(float).T)
    if x.shape[0] == 1:
        x = np.vstack([x, x])
    return resample(x, sr / SR) if sr != SR else x


def resample(x, ratio):
    """Plays x faster by `ratio` (2.0 = an octave up, half as long). Linear interpolation is enough here."""
    n = int(x.shape[1] / ratio)
    pos = np.arange(n) * ratio
    return np.vstack([np.interp(pos, np.arange(x.shape[1]), ch) for ch in x])


def fades(x, fin=0.002, fout=0.03):
    x = x.copy()
    a, b = max(1, int(fin * SR)), max(1, int(fout * SR))
    a, b = min(a, x.shape[1]), min(b, x.shape[1])
    x[:, :a] *= np.linspace(0, 1, a)
    x[:, -b:] *= np.linspace(1, 0, b)
    return x


def cut(rel, t0, dur, fout=0.03):
    x = load(rel)
    return fades(x[:, int(t0 * SR): int((t0 + dur) * SR)], 0.002, fout)


def onset(x, thresh=0.3):
    """Seconds until the signal first reaches `thresh` of its peak; used to land hits on the beat."""
    env = np.abs(x).max(axis=0)
    return int(np.argmax(env >= env.max() * thresh)) / SR


def _f0(x, lo, hi):
    s = x.mean(axis=0)[int(0.1 * SR): int(1.1 * SR)] * np.hanning(SR)
    sp = np.abs(np.fft.rfft(s, len(s) * 8))
    fr = np.fft.rfftfreq(len(s) * 8, 1 / SR)
    k = (fr > lo) & (fr < hi)
    return fr[k][np.argmax(sp[k])]


@lru_cache(maxsize=None)
def _tuned_piano(src_midi):
    """The source note retuned to concert pitch (the pack sits roughly 10 cents sharp)."""
    x = load(PIANO_FILES[src_midi])
    want = midi_hz(src_midi)
    got = _f0(x, want * 0.94, want * 1.06)
    return resample(x, want / got)


@lru_cache(maxsize=None)
def piano(midi, dur=4.0):
    """A piano note at any pitch: the closest source of the same pitch class, moved by whole octaves."""
    src = min((m for m in PIANO_FILES if (m - midi) % 12 == 0), key=lambda m: abs(m - midi))
    x = resample(_tuned_piano(src), 2 ** ((midi - src) / 12))
    return fades(x[:, int(onset(x, 0.05) * SR): int(onset(x, 0.05) * SR) + int(dur * SR)], 0.001, 0.4)


def reversed_piano(midi, dur=1.6):
    """A note played backwards: swells up to the moment it ends."""
    x = piano(midi, 6.0)[:, : int(dur * SR)]
    return fades(x[:, ::-1], 0.3, 0.01)


@lru_cache(maxsize=None)
def bass808(freq, dur):
    """808001 sits on A1 (55 Hz); retune by playback rate and gate to the note length."""
    x = resample(load("TRANSITIONS/808001.wav"), freq / 55.0)
    x = filt(x, "lowpass", 420)
    return fades(x[:, : int(dur * SR)], 0.001, min(0.06, dur / 4))


# ---- percussion one-shots sliced out of the pack ------------------------------------------------
def kick():
    """The 'lub' of the slow heartbeat, tightened at the top."""
    return filt(cut("TEXTURES/Heartbeat002_Slow.wav", 0.10, 0.26, 0.06), "lowpass", 2400)


def dub():
    """The second heartbeat stroke: softer, used for ghost notes and scene accents."""
    return filt(cut("TEXTURES/Heartbeat002_Slow.wav", 0.355, 0.3, 0.08), "lowpass", 2000)


def tick(which=0):
    """Clock003 alternates tick and tock every 0.25 s; 0 = tick, 1 = tock."""
    t0 = 0.17 + 0.25 * which
    return filt(cut("TEXTURES/Clock003_Fast.wav", t0, 0.12, 0.04), "highpass", 1400)


@lru_cache(maxsize=None)
def air(k=0):
    """A 25 ms sliver of circuit noise above 6 kHz: the shimmer the clock ticks lack. k picks the slice."""
    x = cut("GLITCHES/Circuits002.wav", 0.12 + 0.07 * k, 0.025, 0.012)
    x = filt(x, "bandpass", [6500, 15000], 2)
    return x / (np.abs(x).max() + 1e-9)


def snap():
    """Dry lo-fi hit used as the backbeat."""
    return filt(cut("GLITCHES/Lofi004.wav", 0.0, 0.3, 0.12), "highpass", 260)


def sonar_a():
    """Sonar ping (about 1053 Hz) pulled down to A5 so it rings inside the key."""
    x = load("TEXTURES/Sonar.wav")
    x = x[:, int(max(onset(x, 0.2) - 0.005, 0) * SR):]
    return fades(resample(x, 880.0 / 1052.8)[:, : int(4.0 * SR)], 0.002, 1.0)


def bed(rel, dur, t0=0.0, hp=None, lp=None):
    """A slice of a long texture with slow fades, optionally band-limited."""
    x = load(rel)[:, int(t0 * SR): int((t0 + dur) * SR)]
    if hp:
        x = filt(x, "highpass", hp)
    if lp:
        x = filt(x, "lowpass", lp)
    return fades(x, min(1.0, dur / 4), min(1.0, dur / 4))
