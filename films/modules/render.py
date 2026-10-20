"""Renders the picture track.

  python render.py video              -> build/modules/video.mp4 (silent, 1920x1080, 30 fps)
  python render.py stills 2.5 7.9     -> out/modules/frames_check/t02.50.png ...
  python render.py sheet              -> out/modules/frames_check/contact_sheet.png (one frame per second)
"""
import _paths  # noqa: F401  (film first, shared engine second)
import os
import subprocess
import sys
import time
from multiprocessing import Pool

import numpy as np
from PIL import Image

from config import BUILD_DIR, FPS, H, N_FRAMES, OUT_DIR, W

CHECK_DIR = OUT_DIR / "frames_check"


def _frame(i):
    from scene import render
    return render(i / FPS).tobytes()


def video(path=BUILD_DIR / "video.mp4"):
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{W}x{H}",
           "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "slow", "-crf", "12", "-tune", "animation",
           "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709",
           "-color_trc", "bt709", "-movflags", "+faststart", str(path)]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    start = time.time()
    with Pool(max(1, (os.cpu_count() or 2) - 1)) as pool:
        for i, data in enumerate(pool.imap(_frame, range(N_FRAMES), chunksize=4)):
            proc.stdin.write(data)
            if i % 90 == 0:
                print(f"frame {i}/{N_FRAMES}  {time.time() - start:.1f}s", flush=True)
    proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError("ffmpeg failed while encoding the picture track")
    print(f"done: {path}  {time.time() - start:.1f}s")


def stills(times):
    from scene import render
    CHECK_DIR.mkdir(parents=True, exist_ok=True)
    for t in times:
        frame = int(round(t * FPS))
        Image.fromarray(render(frame / FPS)).save(CHECK_DIR / f"t{t:05.2f}.png")
        print(CHECK_DIR / f"t{t:05.2f}.png")


def sheet(times=None, cols=5, scale=0.25):
    from scene import render
    times = times or [i + 0.5 for i in range(32)]
    w, h = int(W * scale), int(H * scale)
    rows = (len(times) + cols - 1) // cols
    out = Image.new("L", (cols * (w + 8), rows * (h + 8)), 40)
    for k, t in enumerate(times):
        img = Image.fromarray(render(int(round(t * FPS)) / FPS)).resize((w, h), Image.LANCZOS)
        out.paste(img, ((k % cols) * (w + 8), (k // cols) * (h + 8)))
    CHECK_DIR.mkdir(parents=True, exist_ok=True)
    out.save(CHECK_DIR / "contact_sheet.png")
    print(CHECK_DIR / "contact_sheet.png")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "video"
    if mode == "video":
        video()
    elif mode == "stills":
        stills([float(v) for v in sys.argv[2:]])
    elif mode == "sheet":
        sheet([float(v) for v in sys.argv[2:]] or None)
    else:
        sys.exit(f"unknown mode {mode!r}")
