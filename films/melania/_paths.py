"""Puts this film first on sys.path and the shared engine (src/) right after it.

Film modules (config, timeline, scene, layers, audio) shadow the promo's; canvas, glyphs, motion, logo and
pixelfont come from src/ and read this film's config.
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ENGINE = HERE.parent.parent / "src"
for p in (str(ENGINE), str(HERE)):
    if p in sys.path:
        sys.path.remove(p)
sys.path[:0] = [str(HERE), str(ENGINE)]
