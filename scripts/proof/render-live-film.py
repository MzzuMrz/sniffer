"""Builds the Long Tail film and its teaser from the captures capture-live.mjs took.
     python3 scripts/proof/render-live-film.py            picture, then sound
     python3 scripts/proof/render-live-film.py --sound    only the sound, over the pictures already drawn
render-film.mjs draws the picture from film/film.html; wired.py is the bed. The narrator is SNIFFER_VOICE,
family:voice, and every voice is free and runs on this machine:
  qwen3:<speaker>        Qwen3-TTS 1.7B CustomVoice (Apache-2.0) through mlx-audio, Apple silicon
  vibevoice:<name>       VibeVoice Realtime 0.5B (MIT) through mlx-audio: Carter, Davis, Frank, Mike
  chatterbox:default     Chatterbox Turbo (MIT) through mlx-audio
  kokoro:<voice>         kokoro-onnx, with KOKORO_DIR holding kokoro-v1.0.onnx and voices-v1.0.bin
The mlx-audio voices need the script run by a Python that has mlx-audio (pip install mlx-audio);
SNIFFER_VOICE_MODEL can name a local copy of the model instead of its Hugging Face repo. Each sentence
is kept in output/long-tail/film/voice, so a later run reads it back without any model. A cut without narration
is written either way, because the picture carries its own text. The teaser has no voice. Output:
output/long-tail/. Needs Node with Playwright's Chromium, NumPy and ffmpeg.
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from wired import SR, make_wired, under, write  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "output/long-tail"
WORK = OUT / "film"
VOICE = os.environ.get("SNIFFER_VOICE", "qwen3:ryan")
SPEED = float(os.environ.get("SNIFFER_VOICE_SPEED", "1.0"))
LEAD, GAP = 0.9, 0.32     # seconds before a scene's first sentence, and between sentences
NAMES = {"film": "sniffer-live-film", "teaser": "sniffer-teaser"}
STYLE = "Calm, warm and grounded. A natural documentary narrator, unhurried and conversational."
MLX = {"qwen3": "mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-bf16",
       "vibevoice": "mlx-community/VibeVoice-Realtime-0.5B-fp16",
       "chatterbox": "mlx-community/chatterbox-turbo-fp16"}

# What is written for the eye and what is said: figures and names a voice model would stumble on.
SPOKEN = [
    ("$2.07M", "two point oh seven million dollars"), ("$39K", "thirty-nine thousand dollars"),
    ("8.04 SOL", "eight point oh four Sol"), ("E-63", "E sixty-three"), ("pump.fun", "pump dot fun"),
    ("Solscan", "Sol scan"), ("CoinGecko", "Coin Gecko"), ("8 of 15", "eight of fifteen"),
    ("10 of 14", "ten of fourteen"), ("4 of 11", "four of eleven"), ("1 of 150", "one of a hundred and fifty"),
    ("92 pages", "ninety-two pages"), ("386", "three hundred and eighty-six"), ("December 6", "December sixth"),
    ("November 20", "November twentieth"), ("day 7", "day seven"), ("after 30", "after thirty"),
    ("after 7 days", "after seven days"), ("16 minutes", "sixteen minutes"), ("15 launches", "fifteen launches"),
    ("10 seconds", "ten seconds"), ("56", "fifty-six"), ("41 days", "forty-one days"), ("9 days", "nine days"),
    ("24 hours", "twenty-four hours"),
]


def spoken(text):
    for written, said in SPOKEN:
        text = text.replace(written, said)
    if re.search(r"\d", text):
        raise SystemExit(f"a figure reaches the voice unspelled: {text}")
    return text


class Narrator:
    """The voice SNIFFER_VOICE names. The model loads on the first sentence that is not kept yet."""

    def __init__(self, voice):
        self.family, _, self.name = voice.partition(":")
        if self.family not in (*MLX, "kokoro"):
            raise SystemExit(f"SNIFFER_VOICE={voice}: the family is one of {', '.join((*MLX, 'kokoro'))}")
        self.model = None

    def load(self):
        if self.family == "kokoro":
            from kokoro_onnx import Kokoro
            folder = Path(os.environ["KOKORO_DIR"])
            return Kokoro(str(folder / "kokoro-v1.0.onnx"), str(folder / "voices-v1.0.bin"))
        from mlx_audio.tts.utils import load_model
        return load_model(os.environ.get("SNIFFER_VOICE_MODEL") or MLX[self.family])

    def create(self, text):
        """One sentence as samples and their rate. The seed comes from the sentence, so a rerun says it the same way."""
        self.model = self.model or self.load()
        if self.family == "kokoro":
            return self.model.create(text, voice=self.name, speed=SPEED, lang="en-us")
        import mlx.core as mx
        # A sampled voice can loop or babble on a take. A take far slower than speech (2.1 words a second) is
        # drawn again with the next seed, and the shortest of the takes is kept.
        words, best = len(text.split()), None
        for attempt in range(5):
            mx.random.seed(int(hashlib.sha1(f"{text}|{attempt}".encode()).hexdigest()[:8], 16))
            if self.family == "qwen3":
                parts = self.model.generate_custom_voice(text=text, speaker=self.name, language="English", instruct=STYLE)
            elif self.family == "vibevoice":
                parts = self.model.generate(text=text, voice=f"en-{self.name}_man")
            else:
                parts = self.model.generate(text=text)
            parts = list(parts)
            take = np.concatenate([np.asarray(r.audio, dtype=np.float32).reshape(-1) for r in parts]), parts[0].sample_rate
            if best is None or len(take[0]) / take[1] < len(best[0]) / best[1]:
                best = take
            if len(take[0]) / take[1] <= words / 2.1 + 0.6:
                break
            print(f"  take {attempt + 1} of “{text[:48]}” runs {len(take[0]) / take[1]:.1f} s for {words} words: again", flush=True)
        return best


def stretch(samples, rate, speed):
    """The sentence `speed` times faster at the same pitch (FFmpeg's atempo)."""
    if speed == 1:
        return samples
    out = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "pipe:",
                          "-af", f"atempo={speed}", "-f", "f32le", "pipe:"],
                         input=np.asarray(samples, dtype=np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype=np.float32)


def say(model, text):
    """One sentence at SR, trimmed to the speech itself. What the model said is kept, so a second run, or one at
    another SNIFFER_VOICE_SPEED, only reads it back."""
    said = spoken(text)
    key = f"{VOICE}|{SPEED}|{said}" if VOICE.startswith("kokoro:") else f"{VOICE}|{said}"
    cache = WORK / "voice" / f"{hashlib.sha1(key.encode()).hexdigest()[:16]}.npz"
    if cache.exists():
        kept = np.load(cache)
        samples, rate = kept["samples"], int(kept["rate"])
    else:
        samples, rate = model.create(said)
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.savez(cache, samples=np.asarray(samples, dtype=np.float32).reshape(-1), rate=rate)
    if not VOICE.startswith("kokoro:"):
        samples = stretch(samples, rate, SPEED)
    samples = np.asarray(samples, dtype=np.float64).reshape(-1)
    loud = np.flatnonzero(np.abs(samples) > 0.01)
    samples = samples[max(0, loud[0] - rate // 50):loud[-1] + rate // 10]
    up = np.fft.irfft(np.fft.rfft(samples), round(len(samples) * SR / rate)) * SR / rate   # to SR, from any rate
    spectrum = np.fft.rfft(up)
    f = np.fft.rfftfreq(len(up), 1 / SR)
    up = np.fft.irfft(spectrum / np.sqrt(1 + (75 / np.maximum(f, 1e-6)) ** 8), len(up))   # nothing below the voice
    edge = SR // 200
    up[:edge] *= np.linspace(0, 1, edge)
    up[-edge:] *= np.linspace(1, 0, edge)
    return up


def narration(model, timeline):
    """The narration as one track, and when each sentence is said."""
    n = int(timeline["duration"] * SR)
    track, cues, over = np.zeros(n), [], []
    for scene in timeline["scenes"]:
        at = scene["from"] + LEAD
        for text in scene["vo"]:
            clip = say(model, text)
            end = at + len(clip) / SR
            if end > scene["to"] - 0.15:
                over.append(f"{scene['name']}: the narration ends at {end - scene['from']:.2f} s of {scene['to'] - scene['from']} s")
            seg = track[int(at * SR):int(at * SR) + len(clip)]
            seg += clip[:len(seg)]
            cues.append((at, end, text, scene["name"], at - scene["from"]))
            at = end + GAP
    if over:
        raise SystemExit("\n".join(over) + "\nGive the scene another bar, say less, or raise SNIFFER_VOICE_SPEED.")
    active = track[np.abs(track) > 0.004]
    return track * 0.11 / np.sqrt(np.mean(active ** 2)), cues


def stamp(seconds):
    return f"{int(seconds // 3600):02d}:{int(seconds // 60 % 60):02d}:{seconds % 60:06.3f}"


def loudness(path):
    report = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128", "-f", "null", "-"],
                            capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", report)[-1])


def mux(picture, sound, target, file):
    """The picture with a sound brought to `target` LUFS, with a ceiling at -1.5 dBFS. The limiter works at four
    times the rate, so peaks between samples are held too."""
    gain = target - loudness(sound)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(picture), "-i", str(sound),
                    "-filter_complex", f"[1:a]volume={gain:.2f}dB,aresample=192000,alimiter=limit=0.84:level=disabled,aresample={SR}[a]",
                    "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
                    "-movflags", "+faststart", "-shortest", str(file)], check=True)
    print(f"{file.relative_to(REPO)} · {loudness(file):.1f} LUFS")


def main(kind, draw):
    if draw:
        subprocess.run(["node", str(Path(__file__).with_name("render-film.mjs")), kind], check=True)
    timeline = json.loads((WORK / f"{kind}.timeline.json").read_text())
    picture = WORK / f"{kind}.picture.mp4"
    name = NAMES[kind]
    bed = make_wired(timeline)
    write(WORK / f"{kind}.bed.wav", bed)
    model = Narrator(VOICE) if any(scene["vo"] for scene in timeline["scenes"]) else None
    if model is None:
        mux(picture, WORK / f"{kind}.bed.wav", -15, OUT / f"{name}.mp4")
        return
    voice, cues = narration(model, timeline)
    for at, end, text, scene, within in cues:
        print(f"  {scene:9} {within:5.1f}–{within + end - at:5.1f}  {text[:70]}")
    spoken_rms = np.sqrt(np.mean(voice[np.abs(voice) > 0.004] ** 2))
    quiet = bed * spoken_rms * 10 ** (-8.5 / 20) / np.sqrt(np.mean(bed ** 2))
    write(WORK / f"{kind}.mix.wav", under(quiet, voice) + voice)
    (OUT / f"{name}.en.vtt").write_text("WEBVTT\n\n" + "".join(f"{stamp(at)} --> {stamp(end)}\n{text}\n\n" for at, end, text, *_ in cues))
    mux(picture, WORK / f"{kind}.mix.wav", -14, OUT / f"{name}.mp4")
    mux(picture, WORK / f"{kind}.bed.wav", -15, OUT / f"{name}-no-voice.mp4")


if __name__ == "__main__":
    for kind in NAMES:
        main(kind, "--sound" not in sys.argv)
