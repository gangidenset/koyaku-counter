"""小役カウンターのアイコン（PWA・Android）を作る。

    pip install pillow
    python scripts/make_icons.py

デザイン：アプリの画面と同じ、赤・青・緑・ピンクの 4つのボタン。赤いボタンに「+」。
主な絵は中央 60% 程度に収める（Android の丸い切り抜き・PWA の maskable 用）。
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / 'www' / 'icons'
ASSETS = ROOT / 'assets'
BG = (0x0F, 0x11, 0x15)
BUTTONS = [((0xF2, 0x46, 0x4B), (0xB8, 0x16, 0x1D)), ((0x3B, 0x82, 0xF6), (0x1D, 0x4F, 0xC0)),
           ((0x7A, 0xC9, 0x43), (0x3F, 0x8A, 0x1A)), ((0xF2, 0x60, 0x9B), (0xC2, 0x24, 0x5F))]


def resized(img, size):
    return img.resize((size, size), Image.LANCZOS)


def rounded(img, size, radius=0.2):
    """角を丸めて外側を透過にする（4 倍で描いてなめらかに）。"""
    big = size * 4
    mask = Image.new('L', (big, big), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, big - 1, big - 1), round(big * radius), fill=255)
    out = resized(img, size).convert('RGBA')
    out.putalpha(mask.resize((size, size), Image.LANCZOS))
    return out


def draw(size=2048):
    img = Image.new('RGB', (size, size), BG)
    cell, gap = round(size * 0.29), round(size * 0.035)
    start = (size - cell * 2 - gap) // 2
    mask = Image.new('L', (cell, cell), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, cell - 1, cell - 1), round(cell * 0.24), fill=255)
    for i, (top, bottom) in enumerate(BUTTONS):
        face = Image.new('RGB', (1, cell))
        for y in range(cell):
            t = y / (cell - 1)
            face.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
        img.paste(face.resize((cell, cell)), (start + (i % 2) * (cell + gap), start + (i // 2) * (cell + gap)), mask)
    d = ImageDraw.Draw(img)
    c, arm, w = start + cell // 2, round(cell * 0.27), round(cell * 0.075)
    d.rounded_rectangle((c - arm, c - w, c + arm, c + w), w, fill='white')
    d.rounded_rectangle((c - w, c - arm, c + w, c + arm), w, fill='white')
    return img


def main():
    src = draw()
    WEB.mkdir(parents=True, exist_ok=True)
    ASSETS.mkdir(parents=True, exist_ok=True)
    rounded(src, 192).save(WEB / 'icon-192.png', optimize=True)
    rounded(src, 512).save(WEB / 'icon-512.png', optimize=True)
    resized(src, 512).save(WEB / 'icon-maskable-512.png', optimize=True)
    resized(src, 180).save(WEB / 'apple-touch-icon.png', optimize=True)
    rounded(src, 32, 0.22).save(WEB / 'favicon-32.png', optimize=True)
    for name in ('icon-only', 'icon-foreground'):
        resized(src, 1024).save(ASSETS / f'{name}.png', optimize=True)
    Image.new('RGB', (1024, 1024), BG).save(ASSETS / 'icon-background.png', optimize=True)
    splash = Image.new('RGB', (2732, 2732), BG)
    splash.paste(resized(src, 900), ((2732 - 900) // 2, (2732 - 900) // 2))
    for name in ('splash', 'splash-dark'):
        splash.save(ASSETS / f'{name}.png', optimize=True)


if __name__ == '__main__':
    main()
