"""Logo sting with the Odyssey score: python odyssey_build.py -> out/sting/threadline_sting_6s_1080p_odyssey.mp4

Needs build/sting/video.mp4 from a previous `python build.py`.
"""
import _paths  # noqa: F401  (film first, shared engine second)
import audio
import build
import odyssey_run
from config import BEAT, BUILD_DIR, DURATION, OUT_DIR
from timeline import T_HIT, T_LOCK

E1 = 41.2

FILM = dict(
    duration=DURATION, beat=BEAT, t_lock=T_LOCK,
    sections=[(1, round(T_HIT / BEAT), "rise")],
    chord_plan=["Em7"], roots=[E1], pedal=E1, accents=[],
)

if __name__ == "__main__":
    odyssey_run.run(FILM, audio, build, BUILD_DIR, OUT_DIR / "threadline_sting_6s_1080p_odyssey.mp4",
                    OUT_DIR / "sting_score_odyssey_110bpm.wav")
