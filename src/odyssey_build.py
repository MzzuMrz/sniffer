"""Promo with the Odyssey score: python odyssey_build.py -> out/threadline_promo_30s_1080p_odyssey.mp4

Needs build/video.mp4 from a previous `python build.py`.
"""
import audio
import build
import odyssey_run
from config import BEAT, BUILD_DIR, DURATION, OUT_DIR
from timeline import T_LOCKUP

A1, E1, F1, G1, C2 = 55.0, 41.2, 43.65, 49.0, 65.41

FILM = dict(
    duration=DURATION, beat=BEAT, t_lock=T_LOCKUP,
    sections=[(1, 9, "intro"), (9, 18, "build"), (18, 38, "groove"), (38, 47, "tension")],
    chord_plan=["Am9", "Am9", "Fmaj7", "Am9", "Em7", "Am9", "Fmaj7"],
    roots=[A1, A1, F1, F1, A1, A1, G1, G1, A1, A1, F1, C2], pedal=E1,
    accents=[18, 23, 28, 33, 38],
)

if __name__ == "__main__":
    odyssey_run.run(FILM, audio, build, BUILD_DIR, OUT_DIR / "threadline_promo_30s_1080p_odyssey.mp4",
                    OUT_DIR / "music" / "threadline_score_odyssey_110bpm.wav")
