"""Original score and sound design, synthesised from scratch (no samples, no third-party audio).

  python audio.py   -> build/score.wav (music only) and build/mix.wav (music + sound design)

Music: 110 BPM, A minor. Restrained bass pulse, dry percussion, granular digital texture, soft pad.
Sound design is driven by the same events the video layers emit (scene.all_events), so every tick,
blip and lock lands on the frame that causes it.
"""
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

from config import BUILD_DIR, DURATION, SAMPLE_RATE as SR
from timeline import DEMOS, T_EVIDENCE, T_LOCKUP, b

N = int(DURATION * SR)
RNG = np.random.default_rng(1405)
TOTAL_BEATS = int(DURATION / b(1))

A1, E1, F1, G1, C2 = 55.0, 41.2, 43.65, 49.0, 65.41
CHORDS = {
    "Am9": [110.0, 164.81, 196.0, 246.94, 261.63],
    "Fmaj7": [87.31, 130.81, 164.81, 220.0, 261.63],
    "Em7": [82.41, 123.47, 146.83, 196.0, 246.94],
}


# ---- utilities --------------------------------------------------------------------------------
def sos(kind, f, order=2):
    return butter(order, f, btype=kind, fs=SR, output="sos")


def filt(x, kind, f, order=2):
    return sosfilt(sos(kind, f, order), x)


def tvec(dur):
    return np.arange(int(dur * SR)) / SR


def place(bus, sig, t, gain=1.0, pan=0.0):
    """Adds a mono signal to a stereo bus at time t with constant-power panning."""
    i = int(t * SR)
    if i >= N or i + len(sig) <= 0:
        return
    s = sig[max(0, -i): N - i] if i < 0 else sig[: N - i]
    i = max(i, 0)
    ang = (pan + 1) * np.pi / 4
    bus[0, i:i + len(s)] += s * gain * np.cos(ang)
    bus[1, i:i + len(s)] += s * gain * np.sin(ang)


def noise(dur):
    return RNG.standard_normal(int(dur * SR))


def reverb(bus, seconds=1.6, wet=0.25):
    ir_t = tvec(seconds)
    out = np.zeros_like(bus)
    for ch in range(2):
        ir = RNG.standard_normal(len(ir_t)) * np.exp(-ir_t / (seconds / 5))
        ir = filt(ir, "lowpass", 4500)
        ir /= np.sqrt(np.sum(ir ** 2))
        out[ch] = fftconvolve(bus[ch], ir)[:N]
    return bus + out * wet


# ---- instruments ------------------------------------------------------------------------------
def kick(level=1.0):
    t = tvec(0.42)
    f = 44 + 78 * np.exp(-t / 0.032)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.15)
    click = filt(noise(0.42), "highpass", 2500) * np.exp(-t / 0.002) * 0.15
    return (body + click) * level


def hat(level=1.0):
    t = tvec(0.06)
    return filt(noise(0.06), "highpass", 7500, 4) * np.exp(-t / 0.011) * 0.35 * level


def rim(level=1.0):
    t = tvec(0.08)
    tone = np.sin(2 * np.pi * 1730 * t) * np.exp(-t / 0.009)
    body = filt(noise(0.08), "bandpass", [1600, 3600]) * np.exp(-t / 0.014)
    return (0.5 * tone + body) * 0.35 * level


def accent(level=1.0):
    """Low, dry hit that marks each scene change."""
    t = tvec(0.6)
    f = 70 + 40 * np.exp(-t / 0.05)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22)
    air = filt(noise(0.6), "bandpass", [300, 1400]) * np.exp(-t / 0.06) * 0.25
    return (body + air) * 0.55 * level


def bass(freq, dur, level=1.0):
    t = tvec(dur)
    saw = 2 * ((t * freq) % 1.0) - 1
    sub = np.sin(2 * np.pi * freq * t)
    tone = filt(0.55 * saw, "lowpass", 260) + 0.75 * sub
    env = np.minimum(1, t / 0.004) * np.exp(-t / 0.2)
    env *= np.minimum(1, (dur - t) / 0.01)
    return tone * env * level


def pad(chord, dur, level=1.0):
    t = tvec(dur)
    out = np.zeros_like(t)
    for k, f in enumerate(chord):
        for det in (-0.12, 0.12):
            ph = 2 * np.pi * (f * (1 + det / 100)) * t + k
            tri = 2 / np.pi * np.arcsin(np.sin(ph))
            out += tri * (0.9 if k == 0 else 0.6)
    out = filt(out, "lowpass", 950)
    env = np.minimum(1, t / 0.9) * np.minimum(1, (dur - t) / 0.9)
    return out * env * 0.035 * level


def bell(freq, dur=3.2, level=1.0):
    t = tvec(dur)
    partials = [(1, 1.0, 1.4), (2.0, 0.35, 0.8), (3.01, 0.18, 0.5), (4.2, 0.08, 0.3)]
    out = sum(a * np.sin(2 * np.pi * freq * r * t) * np.exp(-t / d) for r, a, d in partials)
    return out * np.minimum(1, t / 0.003) * level


def grain(freq, dur):
    t = tvec(dur)
    win = np.sin(np.pi * t / dur) ** 2
    return np.sin(2 * np.pi * freq * t) * win


def tick(level=1.0, bright=1.0):
    t = tvec(0.012)
    n = filt(noise(0.012), "highpass", 2800 + 2500 * bright) * np.exp(-t / 0.0016)
    return n * 0.3 * level


def blip(freq, level=1.0):
    t = tvec(0.07)
    return np.sin(2 * np.pi * freq * t) * np.exp(-t / 0.018) * np.minimum(1, t / 0.002) * 0.12 * level


def whoosh(dur, level=1.0):
    n = noise(dur)
    t = tvec(dur)
    out = np.zeros_like(n)
    steps = 12
    for s in range(steps):
        lo = 350 * (9 ** (s / steps))
        seg = slice(int(len(n) * s / steps), int(len(n) * (s + 1) / steps))
        out[seg] = filt(n, "bandpass", [lo, lo * 2.2])[seg]
    return out * np.sin(np.pi * t / dur) ** 2 * 0.05 * level


# ---- arrangement ------------------------------------------------------------------------------
def music():
    mus = np.zeros((2, N))
    beat = b(1)
    demo_beats = [round(d / beat) for d in DEMOS] + [round(T_EVIDENCE / beat)]
    lock_beat = round(T_LOCKUP / beat)

    # pad: one chord per 8 beats, slow crossfades
    plan = ["Am9", "Am9", "Fmaj7", "Am9", "Em7", "Am9", "Fmaj7"]
    for k, name in enumerate(plan):
        t0 = k * 8 * beat - 0.5
        place(mus, pad(CHORDS[name], 8 * beat + 1.0, 1.0), max(t0, 0), 1.0, 0.0)

    roots = [A1, A1, F1, F1, A1, A1, G1, G1, A1, A1, F1, C2]
    for n in range(TOTAL_BEATS):
        t = n * beat
        bar = n // 4
        in_build = 9 <= n < 18
        in_demo = 18 <= n < 38
        in_tension = 38 <= n < lock_beat
        # hats: 8ths in the intro, 16ths once the workspace exists
        if 1 <= n < lock_beat:
            subdiv = 4 if n >= 9 else 2
            for s in range(subdiv):
                vel = [0.55, 0.18, 0.35, 0.2][s * (4 // subdiv)] * (0.7 if n < 9 else 1.0)
                place(mus, hat(vel), t + s * beat / subdiv, 1.0, 0.25 * np.sin(n + s))
        # kick: sparse in the build, steady in the demos, half time under the evidence
        if (in_build and n % 2 == 1) or in_demo or (in_tension and n % 2 == 0):
            place(mus, kick(0.8 if in_demo else 0.65), t, 0.72)
        if in_demo and n % 2 == 1:
            place(mus, rim(0.8), t, 1.0, -0.15)
        # bass pulse in 8ths
        if 9 <= n < lock_beat:
            root = E1 if in_tension else roots[bar % len(roots)]
            for s in range(2):
                if in_tension and s == 1:
                    continue
                vel = 1.0 if s == 0 else 0.55
                place(mus, bass(root, beat * (0.95 if in_tension else 0.45), vel), t + s * beat / 2, 0.36)
    for nb in demo_beats:
        place(mus, accent(0.9), nb * beat, 1.0)

    # granular texture: density follows the story, building into the lockup
    def density(t):
        if t < b(9):
            return 5
        if t < b(38):
            return 9
        if t < T_LOCKUP:
            return 9 + 26 * (t - b(38)) / (T_LOCKUP - b(38))
        if t < T_LOCKUP + 1.2:
            return 55
        return 2

    t = 0.0
    while t < DURATION - 0.3:
        d = density(t)
        t += RNG.exponential(1.0 / d)
        f = RNG.choice([1760, 2093, 2637, 3136, 3520, 4186]) * (1 + RNG.normal(0, 0.004))
        if T_LOCKUP < t < T_LOCKUP + 1.2:      # converge on A as the mark assembles
            f = 1760 * RNG.choice([1, 1.5, 2]) * (1 + RNG.normal(0, 0.01 * (T_LOCKUP + 1.2 - t)))
        place(mus, grain(f, RNG.uniform(0.008, 0.03)), t, RNG.uniform(0.01, 0.035), RNG.uniform(-0.8, 0.8))
    return mus


def final_hit(bus, t):
    place(bus, kick(1.0), t, 1.0)
    place(bus, bass(A1, 2.8, 1.0) * np.exp(-tvec(2.8) / 1.2), t, 0.7)
    for k, f in enumerate([440.0, 659.25, 880.0, 987.77]):
        place(bus, bell(f, 3.2, 1.0), t + 0.004 * k, 0.05 if k else 0.07, [-0.3, 0.3, -0.15, 0.15][k])


# ---- sound design from video events -----------------------------------------------------------
def sound_design(events):
    sfx = np.zeros((2, N))
    for t, kind, p in events:
        if kind == "blip":
            i = p.get("i", 0)
            place(sfx, blip(1100 + 220 * (i % 5)), t, 1.0, ((i * 0.37) % 1.6) - 0.8)
        elif kind == "type":
            n, dur, lvl = p.get("n", 8), p.get("dur", 0.4), p.get("level", 0.7)
            for _ in range(n):
                place(sfx, tick(lvl, RNG.uniform(0, 1)), t + RNG.uniform(0, dur), 0.8, RNG.uniform(-0.5, 0.5))
        elif kind == "data":
            dur, lvl = p.get("dur", 0.5), p.get("level", 0.6)
            for _ in range(int(dur * 42)):
                tt = t + RNG.uniform(0, dur)
                place(sfx, tick(lvl * 0.7, RNG.uniform(0.3, 1)), tt, 0.8, RNG.uniform(-0.7, 0.7))
                if RNG.random() < 0.25:
                    place(sfx, blip(RNG.choice([2093, 2637, 3136]), lvl * 0.35), tt, 1.0, RNG.uniform(-0.6, 0.6))
        elif kind == "whoosh":
            place(sfx, whoosh(p.get("dur", 0.4)), t, 1.0)
        elif kind == "sweep":
            place(sfx, whoosh(p.get("dur", 1.0), 0.55), t, 1.0, 0.0)
        elif kind == "lock":
            lvl = p.get("level", 0.7)
            place(sfx, blip(660, lvl * 1.3), t, 1.0, -0.1)
            place(sfx, blip(990, lvl * 1.0), t + 0.035, 1.0, 0.1)
        elif kind == "select":
            place(sfx, tick(1.2, 1.0), t, 1.0)
            place(sfx, blip(1320, 1.2), t + 0.01, 1.0)
            place(sfx, blip(1760, 0.8), t + 0.07, 1.0)
        elif kind == "move":
            place(sfx, whoosh(max(p.get("dur", 0.4), 0.25), 0.35), t, 1.0)
        elif kind == "gather":
            place(sfx, whoosh(p.get("dur", 1.2), 0.8), t, 1.0)
        elif kind == "final":
            final_hit(sfx, t)
    return sfx


def master(bus):
    fade = np.ones(N)
    k = int(0.6 * SR)
    fade[-k:] = np.linspace(1, 0, k) ** 2
    bus = bus * fade
    peak = np.max(np.abs(bus))
    return bus / peak * 0.89 if peak > 0 else bus


def write(path, bus):
    data = (np.clip(bus.T, -1, 1) * 32767).astype(np.int16)
    wavfile.write(path, SR, data)
    print(path)


def main():
    from scene import all_events
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    events = all_events()
    finals = [t for t, kind, _ in events if kind == "final"]
    mus = music()
    if finals:
        final_hit(mus, finals[0])
        events = [e for e in events if e[1] != "final"]
    mus = reverb(mus, 1.8, 0.28)
    sfx = reverb(sound_design(events), 0.9, 0.18)
    write(BUILD_DIR / "score.wav", master(mus))
    write(BUILD_DIR / "mix.wav", master(mus + sfx * 0.9))


if __name__ == "__main__":
    main()
