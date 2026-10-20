"""Global constants for '9 modules in 30 seconds'. Same frame and palette as the promo, faster grid (128 BPM)."""
from pathlib import Path

FILM = Path(__file__).resolve().parent
ROOT = FILM.parent.parent
FONT_DIR = ROOT / "assets" / "fonts"
OUT_DIR = ROOT / "out" / "modules"
BUILD_DIR = ROOT / "build" / "modules"

W, H = 1920, 1080
FPS = 30
DURATION = 56.25          # 30 bars at 128 BPM, see timeline.py
N_FRAMES = int(round(DURATION * FPS))

BPM = 128
BEAT = 60.0 / BPM

WHITE = 1.0
GRAY = 0.58
DIM = 0.34
FAINT = 0.17

SAMPLE_RATE = 48000
