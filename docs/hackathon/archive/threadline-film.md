# Threadline promo film archive

Paths in this archive are relative to the repository root.

## The promo film (`src/`, `out/`)

Made when Sniffer was still called Threadline.
A procedural motion-graphics promo for Threadline, made with Python (numpy + Pillow) and ffmpeg. Every frame and every sound comes from code, so the ASCII logo comes out exactly the same in every frame and every export.

### Deliverables (`out/`)

| File | What it is |
|---|---|
| `threadline_promo_30s_1080p.mp4` | final video, 1920x1080, 30 fps, H.264 CRF 12 + AAC 320k, 30.000 s, -16 LUFS |
| `logo/threadline_lockup_white-on-black_3840x2160.png` | lockup (mark + wordmark + tagline), 4K |
| `logo/threadline_lockup_white-on-black_2048.png` / `_white_transparent_2048.png` | square lockup, on black / transparent |
| `logo/threadline_mark_white-on-black_2048.png` / `_white_transparent_2048.png` | mark only |
| `logo/*.svg` | vector versions: glyphs converted to outlines, pixels as rects, so no fonts are needed |
| `logo/threadline_mark.txt` | the mark as plain ASCII (42 x 30) |
| `music/` | score and final mix, see `MUSIC_ATTRIBUTION.md` |

### Rebuild

```
cd src
python build.py                  # everything (~25 s)
python render.py stills 11.9 24.5 # inspect single frames  -> out/frames_check/
python render.py sheet            # contact sheet, 1 frame per second
python logo.py                    # print the mark as text
```

Requirements: Python 3.11+, `numpy`, `pillow`, `scipy`, `fonttools`, and `ffmpeg` on PATH.

### Where to edit

| To change... | Edit |
|---|---|
| copy (headlines, captions, tagline) | `src/timeline.py` |
| timing (everything sits on the 110 BPM grid, `b(n)` = beat n) | `src/timeline.py` |
| the fictional case data (addresses, tables, timeline, evidence) | `src/data.py` |
| the logo geometry or the character ramps | `src/logo.py` (`BRACKET_A`, `SQUARE`, `RAMPS`) |
| wordmark letters | `src/pixelfont.py` |
| one scene | `src/layers/<scene>.py` (each one has `ACTIVE`, `draw(c, t)` and `events()`) |
| where the brackets travel | `src/layers/brackets.py` (`KEYS`) |
| music arrangement / sound design | `src/audio.py` |

Each layer's `events()` feeds the sound design, so changing a scene's timing also moves its sounds.

### Sequence

| Time | Beat | Scene |
|---|---|---|
| 0.0 to 4.9 | 0 | twelve terminal windows open; "Research shouldn't take twelve tabs." |
| 4.9 to 9.8 | 9 | "Bring the pieces together.": windows tile, collapse into one workspace, threadline name reveal |
| 9.8 to 20.7 | 18 | four demos, 2.73 s each: holder graph, deployer trace, permissions table, account history |
| 20.7 to 25.6 | 38 | "Follow the evidence.": selected transfer expands into an evidence panel |
| 25.6 to 30.0 | 47 | characters assemble into the mark; static lockup from 26.93 s (3.07 s hold) |

The demos tell one fictional case: token GRAIN, its deployer, the funder behind a three-wallet holder cluster, and the subject wallet. All addresses and figures are made up, and the screen says "Illustrative interface · fictional data" throughout.

### Verified

- 900 frames, 30.000 s, 1920x1080, yuv420p
- largest frame-to-frame change in average brightness: 0.5/255 (no flashes)
- final lockup completely still for its last 3.07 s
- integrated loudness -16.1 LUFS, true peak -0.6 dBFS
