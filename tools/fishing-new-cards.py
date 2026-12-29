# Copies the 8 new fish-book icons (fishing redesign A, owner pick 2026-12-16) into the game, the same way tools/fishing-premium-assets.py
# did the first 25: GPT ImageGen 256 x 256 transparent icons (design/fishing/redesign-2026-12-16/cards, brief.md there; the approved
# mackerel / tilapia / catfish / barb / mullet icons were the style anchors), cropped to the visible (alpha) box + 4 px -> img/fishing/items/.
# Run with a Python that has Pillow:  /usr/bin/python3 tools/fishing-new-cards.py
import os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'design/fishing/redesign-2026-12-16/cards'); ITEMS = os.path.join(ROOT, 'img/fishing/items')
for fid in ('anchovy', 'sardine', 'rasbora', 'gourami', 'goldfish', 'carp', 'archerfish', 'barramundi'):
    im = Image.open(os.path.join(SRC, 'fish_%s.png' % fid)).convert('RGBA'); a = im.getchannel('A').point(lambda v: 255 if v > 8 else 0); x0, y0, x1, y1 = a.getbbox()
    x0, y0, x1, y1 = max(0, x0 - 4), max(0, y0 - 4), min(im.width, x1 + 4), min(im.height, y1 + 4)
    out = os.path.join(ITEMS, 'fish_%s.png' % fid); im.crop((x0, y0, x1, y1)).save(out, optimize=True); print(out, x1 - x0, 'x', y1 - y0, os.path.getsize(out) // 1024, 'KB')
