"""Génère les icônes de l'application à partir de tools/logo/source.webp.
Usage : python3 tools/gen-icons-logo.py"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'icons'
src = Image.open(ROOT / 'tools' / 'logo' / 'source.webp').convert('RGB')
W, H = src.size

# 1. Fond extérieur (blanc autour du carré arrondi) : remplissage depuis les coins.
probe = src.copy()
MARK = (255, 0, 255)
for c in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)]:
    ImageDraw.floodfill(probe, c, MARK, thresh=60)
mask = Image.new('L', src.size, 0)
pm, mm = probe.load(), mask.load()
for y in range(H):
    for x in range(W):
        if pm[x, y] != MARK:
            mm[x, y] = 255
box = mask.getbbox()
side = max(box[2] - box[0], box[3] - box[1])
cx, cy = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2
sq = (cx - side // 2, cy - side // 2, cx - side // 2 + side, cy - side // 2 + side)

# 2. Couleur du fond : médiane des pixels sombres du carré.
crop = src.crop(sq)
dark = sorted(p for p in crop.resize((200, 200)).get_flattened_data() if sum(p) < 150)
NAVY = dark[len(dark) // 2]

# 3. Carré plein (sans coins blancs) : les pixels extérieurs prennent la couleur du fond.
full = crop.copy()
cm = mask.crop(sq).filter(ImageFilter.MinFilter(9))  # rogne le liseré clair du bord
full.paste(Image.new('RGB', full.size, NAVY), (0, 0), Image.eval(cm, lambda v: 255 - v))

# 4. Le dessin seul (sans le fond), pour l'icône maskable et le badge.
lum = full.convert('L')
m = int(full.width * 0.06)  # ignore le liseré du bord d'origine
inner = lum.point(lambda v: 255 if v > 90 else 0).crop((m, m, full.width - m, full.height - m)).getbbox()
content = (inner[0] + m, inner[1] + m, inner[2] + m, inner[3] + m)
logo = full.crop(content)

def rounded(size, radius=0.225):
    """Carré arrondi propre (coins transparents), dessiné en grand puis réduit."""
    big = full.resize((size * 4, size * 4), Image.LANCZOS).convert('RGBA')
    m = Image.new('L', big.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, big.width - 1, big.height - 1], radius=int(big.width * radius), fill=255)
    big.putalpha(m)
    return big.resize((size, size), Image.LANCZOS)

def padded(size, ratio):
    """Fond plein, dessin centré occupant `ratio` du côté (zone sûre des icônes maskable : 80 %)."""
    canvas = Image.new('RGB', (size, size), NAVY)
    s = int(size * ratio)
    l = logo.copy(); l.thumbnail((s, s), Image.LANCZOS)
    canvas.paste(l, ((size - l.width) // 2, (size - l.height) // 2))
    return canvas

OUT.mkdir(parents=True, exist_ok=True)
rounded(192).save(OUT / 'icon-192.png', optimize=True)
rounded(512).save(OUT / 'icon-512.png', optimize=True)
padded(512, 0.72).save(OUT / 'icon-maskable.png', optimize=True)
padded(180, 0.78).save(OUT / 'apple-touch-icon.png', optimize=True)   # iOS arrondit lui-même
rounded(32).save(OUT / 'favicon-32.png', optimize=True)
rounded(64).save(ROOT / 'public' / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

# 5. Badge des notifications Android : silhouette blanche sur fond transparent.
b = 96
sil = lum.crop(content); sil.thumbnail((int(b * 0.86), int(b * 0.86)), Image.LANCZOS)
alpha = sil.point(lambda v: max(0, min(255, (v - 60) * 3)))
badge = Image.new('RGBA', (b, b), (255, 255, 255, 0))
white = Image.new('RGBA', sil.size, (255, 255, 255, 255)); white.putalpha(alpha)
badge.paste(white, ((b - sil.width) // 2, (b - sil.height) // 2), white)
badge.save(OUT / 'badge.png', optimize=True)
print('fond', '#%02x%02x%02x' % NAVY, 'icônes écrites dans', OUT)
