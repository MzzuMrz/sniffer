"""Assemble the actual public-case captures and their timed English narration."""
from pathlib import Path
import json
import re
import subprocess

from PIL import Image, ImageDraw, ImageFont
import pymupdf

REPO = Path(__file__).resolve().parents[2]
OUT = REPO / "output" / "long-tail"
TEMP = REPO / "tmp" / "long-tail" / "video"
TEMP.mkdir(parents=True, exist_ok=True)
W, H = 1920, 1080

def run(*args):
    subprocess.run(args, check=True)

def seconds(mark):
    m, s = map(int, mark.split(":"))
    return 60 * m + s

def stamp(t):
    return f"00:{t // 60:02}:{t % 60:02}.000"

def font(size, weight="Regular"):
    return ImageFont.truetype(str(REPO / "assets" / "fonts" / f"JetBrainsMono-{weight}.ttf"), size)

def frame(screenshot, caption, dest):
    canvas = Image.new("RGB", (W, H), "#101010")
    source = Image.open(OUT / screenshot).convert("RGB")
    if screenshot == "05-report-evidence.png":
        source = source.crop((0, 0, source.width, int(source.height * .68)))
    source.thumbnail((1720, 910), Image.Resampling.LANCZOS)
    canvas.paste(source, ((W - source.width) // 2, 58))
    d = ImageDraw.Draw(canvas)
    d.text((66, 24), "SNIFFER  /  LONG TAIL", fill="#fff", font=font(23, "Medium"))
    d.text((1854, 24), "PUBLIC CASE CAPTURE  ·  14 DEC 2026 UTC", fill="#bcbcbc", font=font(20), anchor="ra")
    d.line((66, 980, 1854, 980), fill="#4a4a4a", width=1)
    d.text((66, 1006), caption, fill="#eee", font=font(26))
    if screenshot == "06-recorded-study.png":
        d.text((66, 1045), "sniffer.mmrzz.com/?case=ifcred9501am#deployer", fill="#bcbcbc", font=font(19))
    canvas.save(dest)

def clip(index, shot, caption, audio, offset, duration):
    still = TEMP / f"{index:02}.png"
    path = TEMP / f"{index:02}.mp4"
    frame(shot, caption, still)
    run("ffmpeg", "-v", "error", "-y", "-loop", "1", "-framerate", "24", "-i", str(still),
        "-ss", str(offset), "-i", str(audio), "-af", "apad", "-t", str(duration),
        "-c:v", "libx264", "-preset", "fast", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac",
        "-ar", "48000", "-ac", "1", "-b:a", "128k", str(path))
    return path

def main():
    capture = json.loads((OUT / "capture.json").read_text())
    if not capture.get("download"):
        raise SystemExit("This cut depends on an actual public PDF download.")
    expected = "In 8 of 15 earlier launches, the deployer sold its entire allocation within 24 hours."
    assert capture["pattern"] == expected and capture["launch"]["peak"] == "$2.07M"
    assert capture["citedRecord"] == "E-63" and "8.03574656 SOL" in capture["evidenceText"]
    with pymupdf.open(OUT / capture["download"]["file"]) as report:
        evidence_page = next(page for _, title, page in report.get_toc() if "Evidence" in title)
        assert "386 cited records" in report[evidence_page - 1].get_text()
        report[evidence_page - 1].get_pixmap(matrix=pymupdf.Matrix(1.65, 1.65), alpha=False).save(OUT / "05-report-evidence.png")
    script = (REPO / "docs" / "hackathon" / "demo-script.md").read_text()
    scenes = re.findall(r"^\| (\d+:\d+)–(\d+:\d+) \| [^|]+ \| ([^|]+) \|$", script, re.M)
    story = [
        [("01-token.png", "LIVE CASE  /  Solana mint and dated source reads", 14)],
        [("02-deployer.png", "DEPLOYER  /  8 of 15 earlier launches · observed sales within 24 hours", 20)],
        [("03-launches.png", "MARKET HISTORY  /  Data by Coingecko API · GeckoTerminal", 26)],
        [("04-evidence.png", "E-63  /  Verify the funding transfer on Solscan", 21)],
        [("05-export.png", "REPORT  /  Download from the public case", 5),
         ("05-report-evidence.png", "REPORT  /  386 cited records in the deployed PDF", 18)],
        [("06-recorded-study.png", "HISTORICAL TRIAL  /  4 counted hours · Data by Coingecko API", 22)],
    ]
    assert len(scenes) == len(story)
    clips = []
    vtt = ["WEBVTT", ""]
    for i, ((start, end, narration), shots) in enumerate(zip(scenes, story)):
        t = seconds(end) - seconds(start)
        assert t == sum(x[2] for x in shots)
        audio = TEMP / f"{i}.aiff"
        run("say", "-v", "Samantha", "-r", "165", "-o", str(audio), narration)
        spoken = float(subprocess.check_output([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(audio)
        ], text=True))
        if spoken > t - .2:
            run("say", "-v", "Samantha", "-r", str(round(165 * spoken / (t - .7))), "-o", str(audio), narration)
        offset = 0
        for screenshot, caption, duration in shots:
            clips.append(clip(len(clips), screenshot, caption, audio, offset, duration))
            offset += duration
        sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z])", narration)
        total = sum(len(s.split()) for s in sentences)
        elapsed = 0
        for sentence in sentences:
            begin = seconds(start) + round(t * elapsed / total)
            elapsed += len(sentence.split())
            finish = seconds(start) + round(t * elapsed / total)
            vtt.extend([f"{stamp(begin)} --> {stamp(finish)}", sentence, ""])
    assert seconds(scenes[-1][1]) <= 150
    (OUT / "sniffer-live-demo.en.vtt").write_text("\n".join(vtt))
    manifest = TEMP / "concat.txt"
    manifest.write_text("".join(f"file '{p.name}'\n" for p in clips))
    run("ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(manifest),
        "-c", "copy", "-movflags", "+faststart", str(OUT / "sniffer-live-demo.mp4"))

if __name__ == "__main__":
    main()
