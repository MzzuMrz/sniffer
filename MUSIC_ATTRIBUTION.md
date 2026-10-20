# Music and audio attribution

**Track:** "Threadline (score)", 30 s, 110 BPM, A minor
**Composer / sound design:** original work created for this promo. Every sound is synthesised from code in `src/audio.py`. No samples, loops, presets or third-party recordings are used.
**Rights:** the score belongs to the project owner, like the rest of the promo. No licence fees, no attribution required on publication, and no Content ID claims expected (it is not registered with any rights organisation).

| Element | How it is made |
|---|---|
| Bass pulse | sine sub + low-passed saw, 8th notes, enters at 0:04.9 |
| Percussion | synthesised kick, filtered-noise hats and rim clicks (dry) |
| Pad | detuned triangle chords (Am9, Fmaj7, Em7), low-passed |
| Granular texture | short windowed sine grains (1.7 to 4.2 kHz), density follows the edit |
| Final hit | kick + sustained A1 + bell partials (A, E, A, B) |
| Sound design | terminal ticks, blips, locks and filtered-noise moves, triggered by the same events that drive the animation |

**Files**
- `out/music/threadline_score_original_110bpm.wav`: music only, 48 kHz / 16-bit, -16 LUFS
- `out/music/threadline_mix_music_plus_sfx.wav`: the mix in the video, music + sound design, -16 LUFS integrated, true peak below -0.5 dBFS

## Typeface

**JetBrains Mono** (Regular, Medium) by JetBrains, under the SIL Open Font License 1.1. The licence is in `assets/fonts/OFL.txt`. The OFL allows use in video, images and logos. The "threadline" wordmark is a custom pixel font drawn in `src/pixelfont.py` and has no licence restrictions.
