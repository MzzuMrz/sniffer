"""Explainer thread for X: 8 cards, dark, 3200x1800.

The engraving bookends the thread (cards 1, 2, 8); data cards stay clean.
Tokenomics and roadmap are MOCK content.
Run: C:\\Python314\\python.exe thread_cards.py
"""
from PIL import Image, ImageDraw

from make_cards import (H, M, OUT, THEMES, W, art, brackets, card_last_post,
                        font, lockup, runs)

N = 8
C = THEMES["dark"]
FG, DIM = C["fg"], C["dim"]
FAINT = (70, 70, 70)
def base(i, with_art=False):
    im = Image.new("RGB", (W, H), C["bg"])
    if with_art:
        layer = art("dark", True)
        im.paste(layer, ((W - layer.width) // 2, H - layer.height), layer)
    d = ImageDraw.Draw(im)
    lockup(d, M, 128, 6, FG)
    f = font("Regular", 46)
    tag = f"{i + 1}/{N}"
    d.text((W - M, 128 + 48), tag, font=f, fill=DIM, anchor="rm")
    return im, d


def headline(d, y, text, size=150, accent=None):
    """One headline line; accent wraps that substring in the logo brackets."""
    f = font("Light", size)
    if accent and accent in text:
        pre, post = text.split(accent, 1)
        b = runs(d, M, y, [(pre, f, FG), (accent, f, FG), (post, f, FG)])
        brackets(d, b[accent], FG, pad=(44, 40), t=9)
    else:
        runs(d, M, y, [(text, f, FG)])


def body(d, y, lines, size=56, gap=88, color=DIM):
    for k, line in enumerate(lines):
        runs(d, M, y + k * gap, [(line, font("Light", size), color)])


# ---- cards -----------------------------------------------------------------

def c_cover(i):
    im = Image.new("RGB", (W, H), C["bg"])
    layer = art("dark", False)
    im.paste(layer, ((W - layer.width) // 2, H - layer.height), layer)
    d = ImageDraw.Draw(im)
    lockup(d, M, 128, 6, FG)
    d.text((W - M, 176), f"1/{N}", font=font("Regular", 46), fill=DIM, anchor="rm")
    headline(d, 520, "Every token leaves", 190)
    headline(d, 740, "a thread", 190, accent="thread")
    body(d, 900, ["We follow it: from the mint, to the deployer, to the", "wallets behind the supply. Here's what we're building."], 58, 90)
    return im


def c_problem(i):
    im, d = base(i, with_art=True)
    headline(d, 470, "The evidence is public.", 150)
    headline(d, 660, "It's just scattered", 150, accent="scattered")
    body(d, 840, ["Explorers, cluster maps, screenshots, forty open tabs.",
                  "By the time you connect them, the chart already moved."])
    return im


MODULES = [("01", "overview", "the case at a glance"), ("02", "holders", "clusters + supply"),
           ("03", "security", "authorities, mint, freeze"), ("04", "deployer", "history of the dev"),
           ("05", "funding", "where the SOL came from"), ("06", "social", "accounts and claims"),
           ("07", "summary", "what we can say"), ("08", "watchlists", "alerts on wallets"),
           ("09", "cases", "save, compare, share")]


def c_product(i):
    im, d = base(i)
    headline(d, 400, "One case. Nine modules", 150, accent="Nine modules")
    body(d, 530, ["Paste a mint. Threadline builds the case and every module reads it."], 54)
    cw, chh, gx, gy = 920, 260, 36, 36
    x0, y0 = M, 660
    for k, (num, name, desc) in enumerate(MODULES):
        x, y = x0 + (k % 3) * (cw + gx), y0 + (k // 3) * (chh + gy)
        d.rectangle((x, y, x + cw, y + chh), outline=FAINT, width=3)
        d.text((x + 44, y + 70), num, font=font("Regular", 44), fill=DIM, anchor="ls")
        d.text((x + 44, y + 160), name, font=font("Light", 84), fill=FG, anchor="ls")
        d.text((x + 44, y + 220), desc, font=font("Light", 42), fill=DIM, anchor="ls")
    return im


def dashed(d, a, b, on, off, width):
    (x0, y), (x1, _) = a, b
    x = x0
    while x < x1:
        d.line((x, y, min(x + on, x1), y), fill=FG, width=width)
        x += on + off


STATES = [("detected", "onchain fact, reproducible", "solid"),
          ("context", "true, but not proof on its own", "outline"),
          ("unverified", "a claim we couldn't confirm", "dashed"),
          ("weak", "timing or pattern only", "dotted")]


def c_states(i):
    im, d = base(i)
    headline(d, 420, "We show how sure we are.", 150, accent="how sure")
    body(d, 550, ["Every link carries its evidence and one of four states. Shape, not color."], 54)
    y = 720
    for name, desc, style in STATES:
        ax, bx = M + 24, M + 760
        for nx in (ax, bx):
            d.rectangle((nx - 24, y - 24, nx + 24, y + 24), fill=FG)
        a, b = (ax + 44, y), (bx - 44, y)
        if style == "solid":
            d.line((*a, *b), fill=FG, width=12)
        elif style == "outline":
            d.rectangle((a[0], y - 8, b[0], y + 8), outline=FG, width=3)
        elif style == "dashed":
            dashed(d, a, b, 48, 28, 8)
        else:
            dashed(d, a, b, 8, 22, 8)
        d.text((M + 880, y + 22), name, font=font("Light", 72), fill=FG, anchor="ls")
        d.text((M + 1420, y + 22), desc, font=font("Light", 50), fill=DIM, anchor="ls")
        y += 150
    return im


PHASES = [("PHASE 1", "Read", "now", ["9 modules on Solana", "cases + shared views", "evidence drawer"]),
          ("PHASE 2", "Watch", "next", ["wallet + cluster alerts", "case snapshots, diff", "Telegram + webhooks"]),
          ("PHASE 3", "Open", "later", ["public evidence API", "researcher bounties", "EVM chains"])]
GATES = [("GATE A", "10k cases built"), ("GATE B", "API audited")]


def c_roadmap(i):
    im, d = base(i)
    headline(d, 400, "Roadmap, in three stops", 150, accent="three stops")
    body(d, 530, ["No dates. Each phase opens when the one before it holds up."], 54)
    y = 820
    xs = [M + 40, M + 1040, M + 2040]
    d.line((M, y, W - M, y), fill=FG, width=6)                       # the thread
    for k, (tag, name, when, items) in enumerate(PHASES):
        x = xs[k]
        s = 40
        if k == 0:
            d.rectangle((x - s, y - s, x + s, y + s), fill=FG)
        else:
            d.rectangle((x - s, y - s, x + s, y + s), fill=C["bg"], outline=FG, width=6)
        d.text((x - s, y - 90), f"{tag}  ·  {when}", font=font("Regular", 42), fill=DIM, anchor="ls")
        d.text((x - s, y + 170), name, font=font("Light", 110), fill=FG, anchor="ls")
        for j, it in enumerate(items):
            d.text((x - s, y + 260 + j * 70), f"+ {it}", font=font("Light", 48), fill=DIM, anchor="ls")
        if k < 2:
            gx = (xs[k] + xs[k + 1]) // 2 + 120
            d.line((gx, y - 50, gx, y + 50), fill=FG, width=6)
            for j, part in enumerate(GATES[k]):
                d.text((gx, y + 100 + j * 50), part, font=font("Regular", 36), fill=DIM, anchor="ms")
    return im


ALLOC = [("Community + research rewards", 40, "emitted over 48 mo"), ("Treasury", 18, "multisig, 24 mo unlock"),
         ("Core team", 15, "12 mo cliff, 36 mo vest"), ("Liquidity", 12, "at TGE, LP locked 12 mo"),
         ("Ecosystem grants", 10, "per approved proposal"), ("Early backers", 5, "6 mo cliff, 18 mo vest")]


def c_tokenomics(i):
    im, d = base(i)
    headline(d, 460, "$THREAD", 170, accent="$THREAD")
    body(d, 590, ["1,000,000,000 supply · fixed · no mint authority after TGE"], 54, color=FG)
    y, bar_x = 770, M + 1060
    for name, pct, note in ALLOC:
        d.text((M, y), name, font=font("Light", 54), fill=FG, anchor="ls")
        d.text((bar_x - 40, y), f"{pct:>2}%", font=font("Regular", 54), fill=FG, anchor="rs")
        bar = "#" * round(pct * 1.2)
        rest = "." * (48 - len(bar))
        f = font("Regular", 50)
        d.text((bar_x, y), bar, font=f, fill=FG, anchor="ls")
        d.text((bar_x + f.getlength(bar), y), rest, font=f, fill=FAINT, anchor="ls")
        d.text((W - M, y + 56), note, font=font("Light", 38), fill=DIM, anchor="rs")
        y += 160
    return im


UTILITY = [("STAKE", "to unlock", ["watchlists + alerts", "deeper holder graphs", "priority case builds"]),
           ("SPEND", "to build", ["one case = one fee", "fees split: 50% burn,", "50% to rewards pool"]),
           ("EARN", "by proving", ["submit evidence", "reviewers verify it", "accepted links pay out"])]


def c_utility(i):
    im, d = base(i)
    headline(d, 420, "What the token does.", 150, accent="does")
    body(d, 550, ["Three verbs. If it doesn't do one of these, it doesn't ship."], 54)
    colw = (W - 2 * M) // 3
    for k, (verb, sub, items) in enumerate(UTILITY):
        x = M + k * colw
        d.text((x, 760), verb, font=font("Light", 110), fill=FG, anchor="ls")
        d.text((x, 830), sub, font=font("Regular", 44), fill=DIM, anchor="ls")
        for j, it in enumerate(items):
            d.text((x, 930 + j * 72), f"+ {it}", font=font("Light", 50), fill=FG, anchor="ls")
    return im


def c_last(i):
    im = card_last_post("dark")
    ImageDraw.Draw(im).text((W - M, 176), f"{N}/{N}", font=font("Regular", 46), fill=DIM, anchor="rm")
    return im


CARDS = [c_cover, c_problem, c_product, c_states, c_roadmap, c_tokenomics, c_utility, c_last]


def main():
    out = OUT / "thread"
    out.mkdir(parents=True, exist_ok=True)
    thumbs = []
    for i, fn in enumerate(CARDS):
        im = fn(i)
        name = f"threadline_thread_{i + 1:02d}_{fn.__name__[2:]}"
        im.save(out / f"{name}_3200.png")
        small = im.resize((1600, 900), Image.LANCZOS)
        small.save(out / f"{name}_1600.png")
        thumbs.append(small)
    sheet = Image.new("RGB", (1600 * 2 + 60, 900 * 4 + 100), (40, 40, 40))
    for k, t in enumerate(thumbs):
        sheet.paste(t, (20 + (k % 2) * 1620, 20 + (k // 2) * 920))
    sheet.save(out / "thread_sheet.png")
    print("ok", len(CARDS))


if __name__ == "__main__":
    main()
