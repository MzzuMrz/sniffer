"""Deterministic 28-second editorial cut of the preserved proof captures.

Uses only local screenshots/PDFs, the product's logotype and bundled fonts.
The original score is synthesized here: no recordings, voices or licensed samples.
Run with --stills for a contact sheet, or without arguments to encode the MP4.
"""
from functools import lru_cache
from pathlib import Path
import argparse
import json
import math
import re
import subprocess
import wave

import numpy as np
import pymupdf
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'web/public/proof'
BUILD = ROOT / 'build/proof/short-cut'
BUILD.mkdir(parents=True, exist_ok=True)
W, H, FPS, DURATION = 1920, 1080, 30, 28
BG, WHITE, MUTED, CYAN, LINE = '#080c0d', '#edf3ee', '#98aaa6', '#8fe8ce', '#263c38'
STARTS = [0, 3, 8, 13, 18, 23]
NAMES = ['LA PREGUNTA', 'EL RESULTADO', 'LA EVIDENCIA', 'LOS MERCADOS', 'EL REPORTE', 'SNIFFER']
CUES = [
    (0, 3, '¿Qué hay detrás de un número?'),
    (3, 8, '0,7%. Uno de 150 tokens tuvo volumen suficiente en o después del día 7 observado. Pump.fun: ensayo histórico de cuatro horas. IC 95%: 0,1–3,7%.'),
    (8, 13, 'Del número al token. Su mercado, su fecha y su fuente. Captura del 3 de diciembre de 2026.'),
    (13, 18, 'Cada mercado, su historia. Cuatro mercados independientes. Replay de registros del 2 de diciembre de 2026, sin consultas nuevas.'),
    (18, 23, 'La prueba va con vos. PDF técnico, datos y fuentes para reproducir el resultado.'),
    (23, 28, 'Sniffer. Abrí. Verificá. Reproducí. Pruebas históricas adjuntas; el caso de la demo interactiva es ficticio.'),
]


def clamp(x): return max(0., min(1., x))
def ease(x): return 1 - (1 - clamp(x)) ** 3

def color(hex_value, amount=1):
    return tuple(round(int(hex_value[i:i+2], 16) * amount) for i in (1, 3, 5))


@lru_cache(None)
def font(size, weight='Medium'):
    return ImageFont.truetype(str(ROOT / f'assets/fonts/JetBrainsMono-{weight}.ttf'), size)


def text(im, value, x, y, size=30, fill=WHITE, weight='Medium', anchor=None):
    d = ImageDraw.Draw(im)
    d.text((round(x), round(y)), value, font=font(size, weight), fill=fill, anchor=anchor, spacing=14)


def line(im, xy, fill=LINE, width=1):
    ImageDraw.Draw(im).line(xy, fill=fill, width=width)


study = Image.open(OUT / 'study.png').convert('RGB')
tokens = Image.open(OUT / 'tokens.png').convert('RGB')
markets = Image.open(OUT / 'markets.png').convert('RGB')
# Preserve the pixels of the actual product. Only framing and scale change.
study_detail = study.crop((164, 290, 1005, 975))
token_detail = tokens.crop((168, 86, 1272, 265))
market_cards = [markets.crop(box) for box in [
    (148, 299, 710, 535), (730, 299, 1292, 535),
    (148, 554, 710, 791), (730, 554, 1292, 791),
]]
with pymupdf.open(OUT / 'markets-replay.pdf') as doc:
    pix = doc[0].get_pixmap(matrix=pymupdf.Matrix(1.5, 1.5), alpha=False)
    report = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)

# Parse the existing character artwork rather than drawing a substitute brand.
logo_source = (ROOT / 'web/src/components/Logotype.jsx').read_text()
logo_rows = json.loads(re.search(r'export const LOGO = (\[.*?\]);', logo_source, re.S)[1])
logo = Image.new('RGBA', (max(map(len, logo_rows)) * 8, len(logo_rows) * 16))
d = ImageDraw.Draw(logo)
for row, chars in enumerate(logo_rows):
    for col, char in enumerate(chars):
        x, y = col * 8, row * 16
        if char in '█▀▄':
            top, height = {'█': (0, 16), '▀': (0, 8), '▄': (8, 8)}[char]
            d.rectangle((x, y + top, x + 7, y + top + height - 1), fill=WHITE)
        elif char == '▒':
            for stripe in (0, 2, 4, 6):
                d.rectangle((x + stripe, y, x + stripe, y + 15), fill=WHITE)


def draw_logo(im, x, y, width, reveal=1):
    size = (round(width), round(width * logo.height / logo.width))
    scaled = logo.resize(size, Image.Resampling.NEAREST)
    # A single left-to-right reveal: no flashing or faux data.
    if reveal < 1:
        scaled = scaled.crop((0, 0, max(1, round(size[0] * reveal)), size[1]))
    im.paste(scaled, (round(x), round(y)), scaled)


base = Image.new('RGB', (W, H), BG)
bd = ImageDraw.Draw(base)
# Quiet terminal registration grid, not a chart.
for x in range(96, W - 64, 48):
    for y in range(145, 980, 48): bd.point((x, y), fill='#1c2a27')
line(base, (96, 115, 1824, 115))
line(base, (96, 985, 1824, 985))


def chrome(im, index, t, foot):
    draw_logo(im, 96, 50, 178)
    text(im, 'PRUEBAS DEL PRODUCTO', 330, 57, 22, MUTED)
    text(im, 'Data by Coingecko API', 1000, 57, 22, MUTED)
    text(im, f'{index + 1:02d} / 06', 1824, 57, 22, CYAN, anchor='ra')
    text(im, foot, 96, 1014, 21, MUTED, 'Regular')
    text(im, f'{min(28, int(t)):02d}s / 28s', 1824, 1014, 21, CYAN, anchor='ra')
    line(im, (96, 984, 96 + 1728 * min(t / DURATION, 1), 984), CYAN, 3)


def paste_card(im, source, x, y, width, zoom=1, border=True):
    height = round(width * source.height / source.width)
    sw, sh = round(width * zoom), round(height * zoom)
    resized = source.resize((sw, sh), Image.Resampling.LANCZOS)
    dx, dy = (sw - width) // 2, (sh - height) // 2
    resized = resized.crop((dx, dy, dx + width, dy + height))
    im.paste(resized, (round(x), round(y)))
    if border: ImageDraw.Draw(im).rectangle((x-1, y-1, x+width, y+height), outline=LINE, width=2)


def entrance(im, value, x, y, size, local, delay=0, fill=WHITE):
    p = ease((local - delay) / .55)
    if p == 0: return
    layer = Image.new('RGB', im.size, BG)
    text(layer, value, x, y + 30 * (1 - p), size, fill)
    # Mask only the glyphs, leaving the background underneath intact.
    mask = layer.convert('L').point(lambda c: 0 if c <= 14 else round(255 * p))
    im.paste(layer, (0, 0), mask)


def scene(index, t):
    s = t - STARTS[index]
    im = base.copy()
    if index == 0:
        text(im, 'UN RESULTADO NO TERMINA EN EL PORCENTAJE.', 96, 190, 24, CYAN)
        entrance(im, '¿Qué hay detrás', 90, 308, 122, s)
        entrance(im, 'de un número?', 90, 467, 122, s, .16)
        # Editorial question marker resolves into an evidence locator.
        px = 1635
        d = ImageDraw.Draw(im)
        radius = 92 + 10 * math.sin(s * 1.3)
        d.ellipse((px-radius, 478-radius, px+radius, 478+radius), outline=CYAN, width=3)
        line(im, (px+64, 548, px+139, 623), CYAN, 4)
        text(im, '?', px, 397, 116, CYAN, anchor='ma')
        text(im, 'SEGUÍ LA EVIDENCIA  →', 96, 772, 32, MUTED)
        chrome(im, index, t, 'Sniffer · investigación de tokens de Solana')
    elif index == 1:
        text(im, '01 / UN ENSAYO HISTÓRICO', 96, 169, 24, CYAN)
        entrance(im, '0,7%', 80, 231, 215, s)
        entrance(im, '1 de 150', 96, 510, 58, s, .12)
        text(im, 'tuvo volumen suficiente', 96, 601, 29)
        text(im, 'en o después del día 7.', 96, 643, 29)
        text(im, 'pump.fun · muestra de cuatro horas', 96, 733, 24, MUTED)
        text(im, 'IC 95%: 0,1–3,7%', 96, 779, 24, MUTED)
        text(im, 'No representa a todo el launchpad.', 96, 842, 22, MUTED)
        y = 222 + round(28 * (1 - ease(s/.65)))
        paste_card(im, study_detail, 925, y, 899, zoom=1 + .015 * clamp(s/5))
        text(im, 'CAPTURA REAL DE LA INTERFAZ', 925, 171, 22, MUTED)
        chrome(im, index, t, 'Snapshot 03 DIC 2026 · 6.285 contados / 158 seguidos / 150 con trading')
    elif index == 2:
        text(im, '02 / ABRÍ LO QUE SOSTIENE EL DATO', 96, 169, 24, CYAN)
        entrance(im, 'Del número al token.', 90, 260, 103, s)
        text(im, 'Su mercado. Su fecha. Su fuente.', 96, 411, 32, MUTED)
        y = 535 + round(36 * (1 - ease(s/.7)))
        paste_card(im, token_detail, 96, y, 1728, border=False)
        # Highlight the real pool link in its preserved UI row.
        p = ease((s - .6) / .7)
        if p:
            left, top = 1537, y + 127
            line(im, (left, top+48, left+118*p, top+48), CYAN, 4)
            line(im, (left+55, top+70, left+55, top+112*p), CYAN, 2)
        text(im, 'El token detrás del día 7', 96, 890, 28, CYAN)
        chrome(im, index, t, 'Captura histórica · 03 DIC 2026 · enlace al pool de GeckoTerminal')
    elif index == 3:
        text(im, '03 / HISTORIAS DE MERCADO', 96, 153, 24, CYAN)
        entrance(im, 'Cada mercado, su historia.', 91, 199, 78, s)
        for k, card in enumerate(market_cards):
            x = 96 + (k % 2) * 810
            y = 328 + (k // 2) * 314 + round(22 * (1 - ease((s-k*.10)/.5)))
            paste_card(im, card, x, y, 720)
        # A margin label makes the source boundary persistent.
        text(im, 'REPLAY', 1824, 361, 22, CYAN, anchor='ra')
        text(im, '4 mercados', 1824, 402, 19, MUTED, anchor='ra')
        text(im, 'independientes', 1824, 433, 19, MUTED, anchor='ra')
        text(im, '0 consultas', 1824, 682, 19, MUTED, anchor='ra')
        text(im, 'nuevas', 1824, 713, 19, MUTED, anchor='ra')
        chrome(im, index, t, 'Registros 02 DIC 2026 · CoinGecko + Solana / Helius · sin creador común atribuido')
    elif index == 4:
        text(im, '04 / EVIDENCIA QUE PODÉS LLEVARTE', 96, 169, 24, CYAN)
        entrance(im, 'La prueba', 90, 288, 112, s)
        entrance(im, 'va con vos.', 90, 431, 112, s, .1)
        text(im, 'PDF  +  DATOS  +  FUENTES', 96, 670, 36, CYAN)
        text(im, 'Inspeccioná el resultado.', 96, 766, 29, MUTED)
        text(im, 'Reproducí el cálculo.', 96, 810, 29, MUTED)
        report_width = 516
        x = 1245 + round(75 * (1 - ease(s/.75)))
        paste_card(im, report, x, 201, report_width)
        text(im, 'PDF TÉCNICO / REPLAY', 1245, 165, 20, CYAN)
        chrome(im, index, t, 'PDF mostrado: replay histórico · el PDF del caso de ejemplo es ficticio')
    else:
        text(im, 'DE LA PREGUNTA A LA EVIDENCIA.', W//2, 216, 28, CYAN, anchor='ma')
        draw_logo(im, 360, 343, 1200, ease(s/.75))
        entrance(im, 'Abrí. Verificá. Reproducí.', (W - font(60).getlength('Abrí. Verificá. Reproducí.')) / 2, 714, 60, s, .25)
        text(im, 'VIDEO · PDF · CAPTURAS · DATOS · GUÍA', W//2, 845, 26, MUTED, anchor='ma')
        chrome(im, index, t, 'Pruebas históricas adjuntas · demo interactiva con datos ficticios')
    return im


def frame(t):
    index = max(i for i, start in enumerate(STARTS) if t >= start)
    current = scene(index, t)
    # Short dissolves on beats; the final card holds long enough to read.
    elapsed = t - STARTS[index]
    if index and elapsed < .2:
        current = Image.blend(scene(index - 1, STARTS[index] - .001), current, elapsed / .2)
    return current


def score():
    sr = 48000
    n = DURATION * sr
    bus = np.zeros((n, 2), dtype=np.float64)
    rng = np.random.default_rng(6142)
    def add(signal, at, gain=1., pan=0.):
        pos = round(at*sr)
        if pos >= n: return
        end = min(n, pos+len(signal))
        a = (pan+1)*math.pi/4
        bus[pos:end, 0] += signal[:end-pos]*gain*math.cos(a)
        bus[pos:end, 1] += signal[:end-pos]*gain*math.sin(a)
    def times(duration): return np.arange(round(sr*duration))/sr
    # Restrained 120 BPM pulse. Every scene cut falls on a beat.
    for beat in range(56):
        at = beat * .5
        if at >= 26: continue
        ts = times(.28)
        kick = np.sin(2*np.pi*(48*ts + 3*(1-np.exp(-ts/.025))))*np.exp(-ts/.065)
        add(kick, at, .22 if beat%4==0 else .12)
        ts = times(.045)
        noise = rng.standard_normal(len(ts)); noise = np.diff(noise, prepend=noise[0])
        add(noise*np.exp(-ts/.009), at+.25, .015, (-1)**beat*.35)
        ts = times(.3)
        freq = [110, 110, 130.81, 98][(beat//8)%4]
        bass = (np.sin(2*np.pi*freq*ts) + .16*np.sin(2*np.pi*2*freq*ts))
        bass *= np.minimum(1,ts/.008)*np.exp(-ts/.10)
        add(bass, at, .065)
    for start in STARTS:
        ts = times(1.5)
        hit = sum(np.sin(2*np.pi*f*ts)*np.exp(-ts/.45) for f in (440,659.25,880))/3
        hit *= np.minimum(1,ts/.008)
        add(hit, start, .10)
        add(hit, start+.19, .026, -.4)
    ts = times(DURATION)
    pad = sum(np.sin(2*np.pi*f*ts + .2*np.sin(2*np.pi*.12*ts)) for f in (110,164.81,220))/3
    env = np.minimum(1,ts/2)*np.minimum(1,(DURATION-ts)/2)
    add(pad*env, 0, .04)
    fade = np.minimum(1,np.arange(n)/(.03*sr))*np.minimum(1,(n-1-np.arange(n))/(1.3*sr))
    bus *= fade[:, None]
    assert np.max(np.abs(bus)) < 1, 'score must not clip'
    wav = BUILD/'score.wav'
    with wave.open(str(wav), 'wb') as w:
        w.setparams((2,2,sr,n,'NONE','not compressed'))
        w.writeframes((bus*32767).astype('<i2').tobytes())
    return wav


def stamp(seconds): return f'00:00:{seconds:02d}.000'

def metadata():
    (OUT/'walkthrough.vtt').write_text('WEBVTT\n\n'+'\n'.join(f'{stamp(a)} --> {stamp(b)}\n{c}\n' for a,b,c in CUES))
    (OUT/'transcript.txt').write_text('SNIFFER / 28 SEGUNDOS\nMontaje de capturas históricas. Música y efectos originales sintetizados; sin locución.\nEl texto aparece en pantalla.\n\n'+'\n'.join(f'{stamp(a)}–{stamp(b)}\n{c}\n' for a,b,c in CUES)+'\nFuentes y límites completos: reproduce.html y manifest.json.\n')
    frame(1.7).save(OUT/'walkthrough-poster.png')


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--stills',action='store_true')
    args=parser.parse_args()
    picks=[1.7, 5.2, 10.7, 15.7, 20.7, 26.2]
    sheet=Image.new('RGB',(1440,810),'#101514')
    for i,t in enumerate(picks):
        still=frame(t)
        still.save(BUILD/f'scene-{i+1}.png')
        sheet.paste(still.resize((480,270)),((i%3)*480,(i//3)*270))
    sheet=sheet.crop((0,0,1440,540))
    sheet.save(BUILD/'contact.png')
    if args.stills:
        print(f'Preview: {BUILD / "contact.png"}',flush=True)
    else:
        audio=score()
        target=OUT/'walkthrough.mp4'
        temp=BUILD/'walkthrough.mp4'
        cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','pipe:0','-i',str(audio),'-map','0:v','-map','1:a','-c:v','libx264','-crf','20','-preset','medium','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-af','loudnorm=I=-18:TP=-1.5:LRA=9','-t',str(DURATION),'-movflags','+faststart',str(temp)]
        proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
        try:
            for i in range(DURATION*FPS):
                proc.stdin.write(frame(i/FPS).tobytes())
                if i % (FPS*4)==0: print(f'Rendered {i//FPS:02d}/{DURATION}s',flush=True)
            proc.stdin.close()
            if proc.wait(): raise RuntimeError('FFmpeg encoding failed')
        except BaseException:
            proc.kill(); proc.wait(); raise
        temp.replace(target)
        metadata()
        print(f'Encoded {DURATION}s / {W}×{H} / original stereo score: {target}',flush=True)
