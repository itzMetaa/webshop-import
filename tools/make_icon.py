"""Generates assets/icon.ico (Windows shortcut) and assets/icon.svg (browser tab icon).
Design on a 64-unit grid: blue tile, white price-list sheet, green import arrow."""
import os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets')
os.makedirs(OUT, exist_ok=True)

BLUE, BLUE_D, ROW, GREEN, WHITE = '#2563eb', '#1d4ed8', '#bfdbfe', '#16a34a', '#ffffff'

SVG = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect x="2" y="2" width="60" height="60" rx="14" fill="{BLUE}"/>
  <rect x="2" y="34" width="60" height="28" rx="14" fill="{BLUE_D}" opacity=".35"/>
  <rect x="13" y="9" width="31" height="44" rx="4" fill="{WHITE}"/>
  <rect x="18" y="17" width="21" height="4" rx="2" fill="{BLUE}"/>
  <rect x="18" y="25" width="21" height="3" rx="1.5" fill="{ROW}"/>
  <rect x="18" y="31" width="21" height="3" rx="1.5" fill="{ROW}"/>
  <rect x="18" y="37" width="12" height="3" rx="1.5" fill="{ROW}"/>
  <circle cx="45" cy="45" r="14" fill="{WHITE}"/>
  <circle cx="45" cy="45" r="11.5" fill="{GREEN}"/>
  <path d="M45 37.5v12M39.5 44.5l5.5 5.5 5.5-5.5" stroke="{WHITE}" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
'''


def draw(px):
    s = px * 4 / 64  # 4x supersampling
    im = Image.new('RGBA', (px * 4, px * 4), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    R = lambda x0, y0, w, h, r, fill: d.rounded_rectangle([x0 * s, y0 * s, (x0 + w) * s, (y0 + h) * s], r * s, fill=fill)
    R(2, 2, 60, 60, 14, BLUE)
    shade = Image.new('RGBA', im.size, (0, 0, 0, 0))
    ImageDraw.Draw(shade).rounded_rectangle([2 * s, 34 * s, 62 * s, 62 * s], 14 * s, fill=(29, 78, 216, 90))
    im = Image.alpha_composite(im, shade)
    d = ImageDraw.Draw(im)
    R(13, 9, 31, 44, 4, WHITE)
    R(18, 17, 21, 4, 2, BLUE)
    for y, w in ((25, 21), (31, 21), (37, 12)):
        R(18, y, w, 3, 1.5, ROW)
    C = lambda cx, cy, r, fill: d.ellipse([(cx - r) * s, (cy - r) * s, (cx + r) * s, (cy + r) * s], fill=fill)
    C(45, 45, 14, WHITE)
    C(45, 45, 11.5, GREEN)
    w = int(3.2 * s)
    d.line([(45 * s, 37.5 * s), (45 * s, 49.5 * s)], fill=WHITE, width=w)
    d.line([(39.5 * s, 44.5 * s), (45 * s, 50 * s), (50.5 * s, 44.5 * s)], fill=WHITE, width=w, joint='curve')
    for x, y in ((45, 37.5), (39.5, 44.5), (50.5, 44.5), (45, 50)):
        C(x, y, 1.6, WHITE)
    return im.resize((px, px), Image.LANCZOS)


if __name__ == '__main__':
    open(os.path.join(OUT, 'icon.svg'), 'w', encoding='utf-8').write(SVG)
    big = draw(256)
    big.save(os.path.join(OUT, 'icon.png'))
    big.save(os.path.join(OUT, 'icon.ico'), sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
    print('assets/icon.ico, icon.png, icon.svg')
