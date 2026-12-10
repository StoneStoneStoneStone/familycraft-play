# Copies the premium fishing art (design/fishing/premium/final, owner pick "A mixed with B", 2026-12-10) into the game.
# Run with a Python that has Pillow:  /usr/bin/python3 tools/fishing-premium-assets.py
#  - 25 item icons -> img/fishing/items/<same name>.png, cropped to the visible (alpha) box + 4 px, so every UI scales them by what you see
#    (long thin fish read as big as round ones) and the bag slots match the older tight-cut item icons.
#  - painted UI (frames, badges, coin, pedestal, glow) -> img/fishing/<same name>.png, re-saved optimised.
#    fishing_bubble_9s.png is an atlas (208 x 160 body + 48 px tail at the right): the body keeps the name, the tail goes to fishing_bubble_tail.png.
#  - opaque washes (reveal animal / odd find, book paper, shop card water) -> .jpg q86 (no alpha, a fraction of the PNG size).
#  - reveal_rays 1024 -> 512 (a soft light; shown about 430 px wide); reveal_pedestal to 256 colours (no visible change).
#  Not copied: fishing_cat_crest / fishing_cat_minimap (a generic cat, not ours), fishing_bite_ring, fishing_ribbon_9s and fishing_title_plaque_9s (not used in this pass), the review sheets.
import os, shutil
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'design/fishing/premium/final'); OUT = os.path.join(ROOT, 'img/fishing'); ITEMS = os.path.join(OUT, 'items')
os.makedirs(ITEMS, exist_ok=True)
def save_png(im, path): im.save(path, optimize=True)
for f in sorted(os.listdir(SRC)):
    if not f.endswith('.png'): continue
    p = os.path.join(SRC, f); stem = f[:-4]
    if stem.split('_')[0] in ('fish', 'bait', 'junk'):
        im = Image.open(p).convert('RGBA'); a = im.getchannel('A').point(lambda v: 255 if v > 8 else 0); x0, y0, x1, y1 = a.getbbox()
        x0, y0, x1, y1 = max(0, x0 - 4), max(0, y0 - 4), min(im.width, x1 + 4), min(im.height, y1 + 4)
        save_png(im.crop((x0, y0, x1, y1)), os.path.join(ITEMS, f)); continue
    if stem in ('fishing_cat_crest', 'fishing_cat_minimap', 'fishing_bite_ring', 'fishing_ribbon_9s', 'fishing_title_plaque_9s', 'sheet-icons', 'sheet-ui'): continue
    im = Image.open(p)
    if stem in ('fishing_reveal_animal', 'fishing_reveal_odd_find', 'fishing_book_paper', 'fishing_shop_card_water'):
        im.convert('RGB').save(os.path.join(OUT, stem + '.jpg'), quality=86, optimize=True, progressive=True); continue
    im = im.convert('RGBA')
    if stem == 'fishing_bubble_9s':
        save_png(im.crop((0, 0, 208, 160)), os.path.join(OUT, f)); t = im.crop((208, 0, 256, 160)); save_png(t.crop(t.getchannel('A').getbbox()), os.path.join(OUT, 'fishing_bubble_tail.png')); continue
    if stem == 'reveal_rays': im = im.resize((512, 512), Image.LANCZOS)
    if stem == 'reveal_pedestal': im = im.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)   # hard-edged carving: 256 colours look the same (222 -> 36 KB); the soft rays/glow and the icons stay full colour (they band)
    save_png(im, os.path.join(OUT, f))
tot = sum(os.path.getsize(os.path.join(d, f)) for d in (OUT, ITEMS) for f in os.listdir(d) if os.path.isfile(os.path.join(d, f)))
print('img/fishing total', tot // 1024, 'KB')
