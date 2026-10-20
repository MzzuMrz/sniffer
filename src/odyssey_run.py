"""Swaps a film's synthesised music for the Odyssey score and remuxes it onto the video already in build/.

The event-driven sound design keeps its events and timing but now comes from the pack too (odyssey_sfx.py).
Music and SFX are each scaled to the RMS of the synthesised bus they replace, so the approved balance stays put. Nothing approved is
overwritten: outputs get an `_odyssey` suffix.
"""
import shutil

import numpy as np

import odyssey
import odyssey_sfx


def rms(x):
    return float(np.sqrt(np.mean(x ** 2)))


def run(film, audio, build, build_dir, final_mp4, score_out):
    from scene import all_events
    events = all_events()
    finals = [t for t, kind, _ in events if kind == "final"]
    film = dict(film, t_final=finals[0] if finals else film["t_lock"] + 1.2)
    events = [e for e in events if e[1] != "final"]

    old = audio.reverb(audio.music(), 1.8, 0.28)
    mus, stems = odyssey.score(film)
    mus *= rms(old) / rms(mus)
    for name, x in stems.items():
        print(f"  {name:6s} {20 * np.log10(rms(x) + 1e-12):6.1f} dBFS rms")

    old_sfx = audio.reverb(audio.sound_design(events), 0.9, 0.18)
    sfx = audio.reverb(odyssey_sfx.sound_design(events, film["duration"]), 0.9, 0.18)
    sfx *= rms(old_sfx) / rms(sfx)
    audio.write(build_dir / "odyssey_score.wav", audio.master(mus))
    audio.write(build_dir / "odyssey_mix.wav", audio.master(mus + sfx * 0.9))
    build.loudnorm(build_dir / "odyssey_mix.wav", build_dir / "odyssey_mix_norm.wav")
    build.loudnorm(build_dir / "odyssey_score.wav", build_dir / "odyssey_score_norm.wav")
    build.run(["ffmpeg", "-y", "-hide_banner", "-i", str(build_dir / "video.mp4"),
               "-i", str(build_dir / "odyssey_mix_norm.wav"), "-map", "0:v", "-map", "1:a", "-c:v", "copy",
               "-c:a", "aac", "-b:a", "320k", "-shortest", "-movflags", "+faststart", str(final_mp4)])
    score_out.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(build_dir / "odyssey_score_norm.wav", score_out)
    print("final:", final_mp4)
