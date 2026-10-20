"""Seamless 8-bar loop of the drop for the web's guided tour.

  python loop.py   -> web/audio/tour_loop.mp3 (15 s at 128 BPM, -18 LUFS, loops without a click)

Same kit and side-chain as score.py. Reverb and note tails that run past the end are folded back onto the
start, so the loop point is inaudible.
"""
import _paths  # noqa: F401  (film first, shared engine second)
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy.io import wavfile

import score
from config import BEAT, ROOT, SAMPLE_RATE as SR
from odyssey import Bus, reverb

BARS = 8
LOOP = BARS * 4 * BEAT
TAIL = 2.0
OUT = ROOT / "web" / "audio" / "tour_loop.mp3"
TARGET_LUFS = -18.0


def pump(n):
    phase = (np.arange(n) / SR % BEAT) / BEAT
    return 0.22 + 0.78 * np.clip(phase / 0.55, 0, 1) ** 1.6


def render():
    dur = LOOP + TAIL
    dr, bass, keys = Bus(dur), Bus(dur), Bus(dur)
    for n in range(BARS * 4):
        t = n * BEAT
        score.drums(dr, t, n, intro=False)
        score.bass(bass, t, n // 4)
        if n % 4 == 0:
            score.riff(keys, t, n // 4, 1.0)
    for k in range(4):                                       # snap fill on the last beat, into the repeat
        dr.hit(score.sp.snap(), LOOP - BEAT + k * BEAT / 4, 0.35 + 0.15 * k, 0.4 * (k % 2 * 2 - 1))
    g = pump(dr.n)
    mix = reverb(dr.x, 0.6, 0.08) + bass.x * g * 0.8 + reverb(keys.x, 1.6, 0.3) * g * 1.5
    n = int(LOOP * SR)
    loop = mix[:, :n].copy()
    loop[:, : mix.shape[1] - n] += mix[:, n:]
    return loop / np.max(np.abs(loop)) * 0.89


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "loop.wav"
        wavfile.write(wav, SR, (render().T * 32767).astype(np.int16))
        # one linear gain to the target loudness: a dynamic normaliser would break the loop point
        res = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(wav), "-af", "ebur128", "-f", "null", "-"],
                             capture_output=True, text=True)
        measured = float(res.stderr.rsplit("I:", 1)[1].split("LUFS")[0])
        gain = min(TARGET_LUFS - measured, 0.0)
        subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(wav), "-af",
                        f"volume={gain:.2f}dB", "-c:a", "libmp3lame", "-b:a", "160k", str(OUT)], check=True)
    print(OUT, f"{LOOP:.3f}s", f"gain {gain:.1f} dB")


if __name__ == "__main__":
    main()
