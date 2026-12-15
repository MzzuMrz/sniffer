"""The film's sound: original, synthesised here, and cold. A power line's hum that never leaves, a slow minor
drone over it, a small machine pulse, glass notes with a long echo, and the terminal itself: a tick per typed
character, a burst of interference on every cut, a low hit when a figure lands.

make_wired(timeline) reads the timeline render-film.mjs writes (the scenes, and what lands when), so the sound
follows the picture. NumPy only. bed.py is a different piece and stays as it is.
"""
import wave
from pathlib import Path

import numpy as np

SR = 48_000
BPM = 120
BEAT = 60 / BPM
BAR = 4 * BEAT
MAINS = 50.0          # the hum of a 50 Hz grid, and its harmonics

# How much of each layer a scene gets: hum, drone, pulse, hats, bass, glass.
LEVELS = {
    "gate":     (1.0, 0.45, 0.0, 0.0, 0.0, 0.25),
    "case":     (0.6, 0.8, 0.6, 0.5, 0.6, 0.0),
    "pattern":  (0.5, 0.9, 0.8, 0.7, 0.8, 0.6),
    "rollcall": (0.5, 0.8, 1.0, 1.0, 0.9, 0.3),
    "markets":  (0.4, 1.0, 1.0, 0.8, 1.0, 0.9),
    "track":    (0.4, 1.0, 0.9, 0.8, 1.0, 0.8),
    "evidence": (0.9, 0.7, 0.0, 0.35, 0.3, 0.25),
    "report":   (0.5, 0.9, 1.0, 1.0, 1.0, 0.6),
    "study":    (0.5, 1.0, 0.9, 0.8, 1.0, 0.9),
    "close":    (0.8, 1.0, 0.5, 0.3, 0.7, 1.0),
    "bait":     (1.0, 0.5, 0.0, 0.0, 0.0, 0.3),
    "contract": (0.6, 0.8, 0.9, 0.8, 0.8, 0.4),
    "levels":   (0.5, 1.0, 1.0, 1.0, 1.0, 0.9),
}
# D minor: a ninth chord that leans on B flat every eight bars and comes back.
CHORDS = [
    {"root": 73.42, "drone": [73.42, 110.0, 174.61, 329.63], "glass": [293.66, 349.23, 440.0, 523.25, 659.26, 587.33]},
    {"root": 58.27, "drone": [58.27, 116.54, 174.61, 220.0, 329.63], "glass": [349.23, 440.0, 466.16, 587.33, 659.26, 523.25]},
]
CHORD_BARS = 8


def _filter(x, low=None, high=None, order=4):
    """A zero-phase band limit: `low` cuts below, `high` cuts above."""
    spectrum = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    gain = np.ones_like(f)
    if high:
        gain /= np.sqrt(1 + (f / high) ** (2 * order))
    if low:
        gain /= np.sqrt(1 + (low / np.maximum(f, 1e-6)) ** (2 * order))
    return np.fft.irfft(spectrum * gain, len(x))


def _convolve(x, impulse):
    n = len(x) + len(impulse) - 1
    size = 1 << (n - 1).bit_length()
    return np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(impulse, size), size)[:len(x)]


def _room(mono, rng, seconds=3.2, dark=3800.0):
    """A long, dark room: two decaying noises, one per ear."""
    n = int(seconds * SR)
    decay = np.exp(-np.arange(n) / (seconds * SR / 6.9))
    out = []
    for _ in range(2):
        impulse = _filter(rng.standard_normal(n) * decay, low=180, high=dark, order=2)
        out.append(_convolve(mono, impulse / np.sqrt(np.sum(impulse ** 2))))
    return np.stack(out)


def _echo(stereo, delay, feedback=0.45, taps=6):
    """A ping-pong echo: each repeat lands in the other ear."""
    out = stereo.copy()
    step = int(delay * SR)
    for k in range(1, taps + 1):
        if k * step >= stereo.shape[1]:
            break
        gain = feedback ** k
        src = stereo[::-1] if k % 2 else stereo
        out[:, k * step:] += gain * src[:, :-k * step]
    return out


def _add(buffer, at, sound, gain=1.0, pan=0.0):
    """Mixes a mono sound into a buffer at `at` seconds. In a stereo buffer, pan runs from -1 (left) to 1."""
    i = int(round(at * SR))
    if i >= buffer.shape[-1] or i < 0:
        return
    sound = sound[:buffer.shape[-1] - i]
    if buffer.ndim == 1:
        buffer[i:i + len(sound)] += sound * gain
        return
    buffer[0, i:i + len(sound)] += sound * gain * np.sqrt((1 - pan) / 2)
    buffer[1, i:i + len(sound)] += sound * gain * np.sqrt((1 + pan) / 2)


def _automation(total, scenes, column, ramp=BAR):
    """A layer's level over the film: each scene's value, eased across the cut."""
    n = int(total * SR)
    level = np.zeros(n)
    for scene in scenes:
        a, b = int(scene["from"] * SR), min(n, int(scene["to"] * SR))
        level[a:b] = LEVELS.get(scene["name"], LEVELS["pattern"])[column]
    width = int(ramp * SR)
    kernel = np.hanning(width)
    padded = np.concatenate([np.full(width, level[0]), level, np.full(width, level[-1])])
    return _convolve(padded, kernel / kernel.sum())[width + width // 2:][:n]


def _hum(total, rng):
    """The wires: 50 Hz and its harmonics, uneven and slowly beating, with the faint fizz of a corona."""
    n = int(total * SR)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for k, amp in [(1, 0.2), (2, 0.7), (3, 1.0), (4, 0.5), (5, 0.8), (6, 0.3), (7, 0.6), (9, 0.4), (11, 0.28), (13, 0.2), (15, 0.14), (17, 0.1)]:
        wobble = 1 + 0.25 * np.sin(2 * np.pi * rng.uniform(0.03, 0.12) * t + rng.uniform(0, 6.28))
        for ear in range(2):
            out[ear] += amp * wobble * np.sin(2 * np.pi * MAINS * k * (1 + (ear - 0.5) * 0.0006) * t + rng.uniform(0, 6.28))
    fizz = _filter(rng.standard_normal(n), low=2500, high=7000, order=2) * np.abs(np.sin(2 * np.pi * MAINS * t)) ** 6
    out += 0.9 * np.stack([fizz, np.roll(fizz, 211)])
    return out / np.sqrt(np.mean(out ** 2))


def _upsample(x, factor):
    spectrum = np.fft.rfft(x, axis=-1)
    return np.fft.irfft(spectrum, x.shape[-1] * factor, axis=-1) * factor


def _drone(total, rng):
    """A slow minor chord: each note a stack of partials that fade in and out on their own, so it never sits still.
    Nothing in it is above 2.6 kHz, so it is drawn at a quarter of the rate and brought up."""
    n = int(total * SR) // 4
    t = np.arange(n) / (SR / 4)
    out = np.zeros((2, n))
    span = CHORD_BARS * BAR
    for index, chord in enumerate(CHORDS):
        # this chord's turn: every other span, crossfading over a bar
        away = np.abs(((t / span + index + 0.5) % 2) - 1)   # 0 in the middle of its span, 1 in the middle of the other's
        turn = np.clip((1 - 2 * away) * span / (2 * BAR) + 0.5, 0, 1)
        voice = np.zeros((2, n))
        for note in chord["drone"]:
            weight = 0.45 if note < 100 else 1.0   # the low notes hold the chord up; the middle carries it
            for detune in (-0.0035, 0.0035):
                ear = 0 if detune < 0 else 1
                for k in range(1, 13):
                    if note * k > 2600:
                        break
                    swell = 0.5 + 0.5 * np.sin(2 * np.pi * rng.uniform(0.02, 0.09) * t + rng.uniform(0, 6.28))
                    partial = weight * swell * np.sin(2 * np.pi * note * k * (1 + detune) * t + rng.uniform(0, 6.28)) / k ** 1.1
                    voice[ear] += partial
                    voice[1 - ear] += 0.35 * partial
        out += voice * turn
    out = _upsample(out, 4)
    return out / np.sqrt(np.mean(out ** 2))


def _kick():
    n = int(0.32 * SR)
    t = np.arange(n) / SR
    pitch = 44 + 70 * np.exp(-t / 0.028)
    body = np.sin(2 * np.pi * np.cumsum(pitch) / SR) * np.exp(-t / 0.11)
    return body + 0.25 * np.exp(-t / 0.002) * np.sin(2 * np.pi * 1800 * t)


def _tick(rng, bright=5200.0, length=0.012):
    n = int(length * SR)
    t = np.arange(n) / SR
    return rng.standard_normal(n) * np.exp(-t / (length / 5)) * np.sin(2 * np.pi * bright * t + rng.uniform(0, 6.28))


def _glass(freq, length=2.4):
    """A struck glass note: a sine bent by a faster one that dies first."""
    n = int(length * SR)
    t = np.arange(n) / SR
    bend = 2.2 * np.exp(-t / 0.18) * np.sin(2 * np.pi * freq * 3.51 * t)
    return np.sin(2 * np.pi * freq * t + bend) * np.exp(-t / 0.55) * np.minimum(1, t / 0.003)


def _rhythm(total, scenes, rng):
    """The machine: a kick like a slow heartbeat, a dry click, and a stream of hats that drops bits."""
    n = int(total * SR)
    pulse, hats, bass = np.zeros((2, n)), np.zeros((2, n)), np.zeros((2, n))
    kick = _kick()
    bars = int(total / BAR)
    for bar in range(bars):
        start = bar * BAR
        chord = CHORDS[(bar // CHORD_BARS) % 2]
        for beat in (0, 2.5) + ((3.75,) if bar % 4 == 3 else ()):
            _add(pulse, start + beat * BEAT, kick, 1.0)
            note = int(1.4 * BEAT * SR)
            t = np.arange(note) / SR
            sub = (np.sin(2 * np.pi * chord["root"] * t) + 0.3 * np.sin(2 * np.pi * chord["root"] * 2 * t)) * np.exp(-t / 0.45) * np.minimum(1, t / 0.01)
            _add(bass, start + beat * BEAT, sub, 1.0)
        for beat in (1, 3):
            _add(pulse, start + beat * BEAT, _tick(rng, 2100, 0.05), 0.5, 0.15)
        for step in range(16):
            if rng.random() < (0.9 if step % 2 == 0 else 0.55):
                late = 0.018 if step % 2 else 0.0   # the off steps drag a little
                _add(hats, start + step * BEAT / 4 + late, _tick(rng, rng.choice([7800, 9400, 11000]), 0.01),
                     rng.uniform(0.35, 1.0) * (1.0 if step % 4 == 2 else 0.6), rng.uniform(-0.6, 0.6))
        # a burst of data: quick, thin tones at no particular pitch, as if something were being read
        if rng.random() < 0.55:
            first = int(rng.integers(0, 24))
            for k in range(int(rng.integers(5, 13))):
                m = int(0.045 * SR)
                t = np.arange(m) / SR
                freq = 880 * 2 ** (rng.integers(0, 20) / 10)
                bleep = (np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * 3 * freq * t)) * np.exp(-t / 0.014) * np.minimum(1, t / 0.001)
                _add(hats, start + (first + k) * BEAT / 8, bleep, rng.uniform(0.12, 0.3), rng.uniform(-0.8, 0.8))
    return pulse, hats, bass


def _melody(total, rng):
    """Glass notes from the chord, mostly silence, each with a long echo behind it."""
    n = int(total * SR)
    dry = np.zeros((2, n))
    for bar in range(int(total / BAR)):
        chord = CHORDS[(bar // CHORD_BARS) % 2]
        for step in range(8):
            if rng.random() < (0.5 if step in (0, 3, 6) else 0.14):
                freq = chord["glass"][int(rng.integers(len(chord["glass"])))]
                _add(dry, bar * BAR + step * BEAT / 2, _glass(freq), rng.uniform(0.5, 1.0), rng.uniform(-0.5, 0.5))
    wet = _echo(dry, 0.75 * BEAT, 0.5)
    return wet + 0.6 * (_room(wet[0], rng) + _room(wet[1], rng)[::-1]) / 2


def _effects(total, sfx, rng):
    """The terminal's own sounds, placed where the picture says they happen."""
    n = int(total * SR)
    dry, wet = np.zeros((2, n)), np.zeros(n)
    for event in sfx:
        at, kind = event["t"], event["kind"]
        if kind == "type":
            # one tick per character, thinned so fast typing stays a patter and never becomes a tone
            every = max(1, int(np.ceil(event["cps"] / 24)))
            for i in range(0, event["n"], every):
                _add(dry, at + i / event["cps"] + rng.uniform(0, 0.006), _tick(rng, rng.uniform(3200, 4600), 0.009), rng.uniform(0.25, 0.5), rng.uniform(-0.3, 0.3))
        elif kind == "tick":
            m = int(0.09 * SR)
            t = np.arange(m) / SR
            blip = np.sin(2 * np.pi * 1760 * t) * np.exp(-t / 0.018)
            _add(dry, at, blip, 0.5, 0.2)
            _add(wet, at, blip, 0.35)
        elif kind == "cut":
            # interference: a few steps of held noise, a falling tone, and a thump under them
            m = int(0.11 * SR)
            t = np.arange(m) / SR
            held = np.repeat(rng.uniform(-1, 1, m // 9 + 1), 9)[:m] * np.exp(-t / 0.05)
            fall = np.sin(2 * np.pi * np.cumsum(2600 * np.exp(-t / 0.03) + 240) / SR) * np.exp(-t / 0.04)
            _add(dry, at - 0.01, _filter(held, low=700, high=9000, order=2), 0.9, -0.25)
            _add(dry, at, fall, 0.5, 0.3)
            _add(dry, at, _kick(), 0.9)
            _add(wet, at, held, 0.25)
        elif kind == "hit":
            m = int(1.2 * SR)
            t = np.arange(m) / SR
            low = np.sin(2 * np.pi * np.cumsum(38 + 60 * np.exp(-t / 0.06)) / SR) * np.exp(-t / 0.32)
            _add(dry, at, low, 1.0)
            _add(dry, at, _glass(880.0, 1.6), 0.28, -0.2)
            _add(wet, at, _glass(880.0, 1.6) + rng.standard_normal(int(1.6 * SR)) * np.exp(-np.arange(int(1.6 * SR)) / (0.02 * SR)), 0.5)
    return dry + 0.5 * _room(wet, rng, 2.6)


def _rms(x):
    return float(np.sqrt(np.mean(x ** 2))) or 1.0


def make_wired(timeline: dict) -> np.ndarray:
    """The bed for a timeline: 2 × n at SR, peaking near -3 dBFS."""
    total, scenes = timeline["duration"], timeline["scenes"]
    rng = np.random.default_rng(1998)
    n = int(total * SR)
    level = [_automation(total, scenes, column) for column in range(6)]
    pulse, hats, bass = _rhythm(total, scenes, rng)
    stems = [
        (_hum(total, rng), 0.06, level[0]),
        (_drone(total, rng), 0.085, level[1]),
        (pulse, None, level[2]),
        (hats, None, level[3]),
        (bass, None, level[4]),
        (_melody(total, rng), None, level[5]),
    ]
    # the struck layers are levelled by their own loudness, measured where they play
    targets = [None, None, 0.05, 0.024, 0.045, 0.055]
    mix = np.zeros((2, n))
    for (stem, fixed, automation), target in zip(stems, targets):
        stem = stem[:, :n]
        mix += stem * (fixed if fixed is not None else target / _rms(stem)) * automation
    mix += _effects(total, timeline["sfx"], rng)[:, :n] * 0.085
    mix = np.stack([_filter(channel, low=38, order=2) for channel in mix])

    # the film opens and closes on the hum alone; the last thing heard is the set switching off
    t = np.arange(n) / SR
    mix *= np.minimum(1, t / 1.5) * np.clip((total - 0.12 - t) / 0.9, 0, 1) ** 0.5
    mix = np.tanh(mix * 1.3) / 1.3
    return mix * 0.7 / np.max(np.abs(mix))


def under(bed: np.ndarray, voice: np.ndarray, depth=0.42) -> np.ndarray:
    """The bed with room made for a narration (mono, at SR): it dips while the voice speaks and comes back after."""
    n = bed.shape[1]
    width = int(0.35 * SR)
    spoken = (np.abs(voice[:n]) > 0.004).astype(float)
    kernel = np.hanning(width)
    near = _convolve(np.concatenate([np.zeros(width), spoken, np.zeros(width)]), kernel / kernel.sum())[width + width // 2:][:n]
    return bed * (1 - depth * np.clip(near * 1.6, 0, 1))


def write(path: Path, stereo: np.ndarray) -> None:
    pcm = (np.clip(stereo.T, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(SR)
        out.writeframes(pcm.tobytes())
