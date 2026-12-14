# Génère les icônes « 5:20 » (heure où commence la journée) sur papier ligné.
# Prérequis : pip install pillow fonttools brotli
import sys, tempfile, os
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ttf = os.path.join(tempfile.mkdtemp(), 'literata.ttf')
f = TTFont(os.path.join(ROOT, 'public/fonts/literata-var.woff2')); f.flavor = None; f.save(ttf)

INK = (31, 61, 138, 255); PAPER = (251, 251, 250, 255); RULE = (205, 212, 224, 255); MARGIN = (214, 120, 120, 255)

def font(px):
    ft = ImageFont.truetype(ttf, px)
    try: ft.set_variation_by_axes([72, 600])
    except Exception: pass
    return ft

def icon(size, safe, path, rounded=True):
    S = size * 4
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.2) if rounded else 0, fill=PAPER)
    lw = max(2, S // 160)
    for i in range(1, 7):
        y = int(S * (0.12 + i * 0.125)); d.line([(0, y), (S, y)], fill=RULE, width=lw)
    d.line([(int(S * 0.12), 0), (int(S * 0.12), S)], fill=MARGIN, width=lw)
    m = int(S * safe); ft = font(int((S - 2 * m) * 0.40))
    bb = d.textbbox((0, 0), '5:20', font=ft); w = bb[2] - bb[0]; h = bb[3] - bb[1]
    d.text(((S - w) / 2 - bb[0] + S * 0.05, (S - h) / 2 - bb[1]), '5:20', font=ft, fill=INK)
    im.resize((size, size), Image.LANCZOS).save(path)

out = os.path.join(ROOT, 'public/icons/')
icon(192, 0.12, out + 'icon-192.png'); icon(512, 0.12, out + 'icon-512.png')
icon(512, 0.24, out + 'icon-maskable.png', rounded=False)
S = 384; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); ft = font(150)
bb = d.textbbox((0, 0), '5:20', font=ft)
d.text(((S - (bb[2] - bb[0])) / 2 - bb[0], (S - (bb[3] - bb[1])) / 2 - bb[1]), '5:20', font=ft, fill=(255, 255, 255, 255))
im.resize((96, 96), Image.LANCZOS).save(out + 'badge.png')
print('icônes générées')
