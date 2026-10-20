"""Global constants for the ASCII logo sting (intro / outro). Same frame, palette and tempo as the promo."""
from pathlib import Path

FILM = Path(__file__).resolve().parent
ROOT = FILM.parent.parent
FONT_DIR = ROOT / "assets" / "fonts"
OUT_DIR = ROOT / "out" / "sting"
BUILD_DIR = ROOT / "build" / "sting"

W, H = 1920, 1080
FPS = 30
DURATION = 6.0
N_FRAMES = int(round(DURATION * FPS))

BPM = 110
BEAT = 60.0 / BPM

WHITE = 1.0
GRAY = 0.58
DIM = 0.34
FAINT = 0.17

SAMPLE_RATE = 48000
