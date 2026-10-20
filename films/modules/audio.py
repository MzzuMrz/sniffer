"""Score + event-driven sound design, both from the Odyssey pack.

  python audio.py   -> build/modules/score.wav (music only) and build/modules/mix.wav (music + sound design)
"""
import _paths  # noqa: F401  (film first, shared engine second)
import numpy as np
from scipy.io import wavfile

import odyssey_sfx
import score
from config import BUILD_DIR, DURATION, SAMPLE_RATE as SR
from odyssey import reverb

SFX_DB = -7.0          # sound design sits this far under the music, RMS


def rms(x):
    return float(np.sqrt(np.mean(x ** 2)))


def master(bus):
    n = bus.shape[1]
    fade = np.ones(n)
    k = int(0.8 * SR)
    fade[-k:] = np.linspace(1, 0, k) ** 2
    bus = bus * fade
    peak = np.max(np.abs(bus))
    return bus / peak * 0.89 if peak > 0 else bus


def write(path, bus):
    wavfile.write(path, SR, (np.clip(bus.T, -1, 1) * 32767).astype(np.int16))
    print(path)


def main():
    from scene import all_events
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    events = [e for e in all_events() if e[1] != "final"]      # the score plays the hit itself
    mus, stems = score.music()
    for name, x in stems.items():
        print(f"  {name:6s} {20 * np.log10(rms(x) + 1e-12):6.1f} dBFS rms")
    sfx = reverb(odyssey_sfx.sound_design(events, DURATION), 0.9, 0.15)
    sfx *= rms(mus) * 10 ** (SFX_DB / 20) / rms(sfx)
    write(BUILD_DIR / "score.wav", master(mus))
    write(BUILD_DIR / "mix.wav", master(mus + sfx))


if __name__ == "__main__":
    main()
