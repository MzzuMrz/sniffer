"""$MELANIA case with the Odyssey score: python odyssey_build.py -> out/melania/..._odyssey.mp4

Needs build/melania/video.mp4 from a previous `python build.py`.
"""
import _paths  # noqa: F401  (film first, shared engine second)
import audio
import build
import odyssey_run
from config import BEAT, BUILD_DIR, DURATION, OUT_DIR
from timeline import SCENE_BEATS, T_LOCKUP

A1, E1, F1, G1, C2 = 55.0, 41.2, 43.65, 49.0, 65.41

FILM = dict(
    duration=DURATION, beat=BEAT, t_lock=T_LOCKUP,
    sections=[(1, 10, "hook"), (10, 40, "groove"), (40, 48, "tension")],
    chord_plan=["Em7", "Am9", "Am9", "Fmaj7", "Am9", "Em7", "Em7", "Am9"],
    roots=[A1, A1, F1, F1, A1, A1, G1, G1, A1, A1, F1, C2], pedal=E1,
    accents=SCENE_BEATS,
)

if __name__ == "__main__":
    odyssey_run.run(FILM, audio, build, BUILD_DIR, OUT_DIR / "threadline_case_melania_32s_1080p_odyssey.mp4",
                    OUT_DIR / "melania_score_odyssey_110bpm.wav")
