"""One command for every deliverable.

  python build.py   -> out/threadline_promo_30s_1080p.mp4, out/music/, out/logo/
"""
import json
import shutil
import subprocess

import audio
import export_logo
import render
from config import BUILD_DIR, OUT_DIR

FINAL = OUT_DIR / "threadline_promo_30s_1080p.mp4"
TARGET_LUFS, TARGET_TP = -16.0, -1.5


def run(cmd):
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"{cmd[0]} failed:\n{res.stderr[-2000:]}")
    return res


def loudnorm(src, dst):
    """Two-pass EBU R128 normalisation so the mix lands at a consistent level on any platform."""
    flt = f"loudnorm=I={TARGET_LUFS}:TP={TARGET_TP}:LRA=11"
    res = run(["ffmpeg", "-hide_banner", "-i", str(src), "-af", flt + ":print_format=json", "-f", "null", "-"])
    stats = json.loads(res.stderr[res.stderr.rindex("{"):res.stderr.rindex("}") + 1])
    second = (f"{flt}:measured_I={stats['input_i']}:measured_TP={stats['input_tp']}:"
              f"measured_LRA={stats['input_lra']}:measured_thresh={stats['input_thresh']}:"
              f"offset={stats['target_offset']}:linear=true,"
              f"alimiter=limit={10 ** ((TARGET_TP - 0.5) / 20):.3f}:level=false")
    run(["ffmpeg", "-y", "-hide_banner", "-i", str(src), "-af", second, "-ar", "48000", str(dst)])


def main():
    render.video()
    audio.main()
    loudnorm(BUILD_DIR / "mix.wav", BUILD_DIR / "mix_norm.wav")
    loudnorm(BUILD_DIR / "score.wav", BUILD_DIR / "score_norm.wav")
    run(["ffmpeg", "-y", "-hide_banner", "-i", str(BUILD_DIR / "video.mp4"), "-i", str(BUILD_DIR / "mix_norm.wav"),
         "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "320k", "-shortest",
         "-movflags", "+faststart", str(FINAL)])
    music_dir = OUT_DIR / "music"
    music_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy(BUILD_DIR / "score_norm.wav", music_dir / "threadline_score_original_110bpm.wav")
    shutil.copy(BUILD_DIR / "mix_norm.wav", music_dir / "threadline_mix_music_plus_sfx.wav")
    export_logo.main()
    print("final:", FINAL)


if __name__ == "__main__":
    main()
