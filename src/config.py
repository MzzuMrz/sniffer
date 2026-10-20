"""Global constants for the Threadline promo. Every scene reads its timing from here or timeline.py."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FONT_DIR = ROOT / "assets" / "fonts"
OUT_DIR = ROOT / "out"
BUILD_DIR = ROOT / "build"

W, H = 1920, 1080
FPS = 30
DURATION = 30.0
N_FRAMES = int(round(DURATION * FPS))

BPM = 110
BEAT = 60.0 / BPM

# Tonal values on a black (0.0) to white (1.0) scale. Gray is reserved for hierarchy.
WHITE = 1.0
GRAY = 0.58
DIM = 0.34
FAINT = 0.17

SAMPLE_RATE = 48000
