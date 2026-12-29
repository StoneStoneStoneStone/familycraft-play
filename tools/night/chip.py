# Night hunter edge chip art (GPT, design/night-hunters/img/chip.png on flat cyan, 2026-12-17): key the cyan out (alpha from the red
# channel: every colour of the art is warm, cyan has none), un-mix the cyan from soft edges, crop each object, save img/ui/night-chip.png
# (128 px) and night-tip.png (64 px). Run: /usr/bin/python3 tools/night/chip.py
import os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
im = Image.open(os.path.join(ROOT, 'design/night-hunters/img/chip.png')).convert('RGBA'); px = im.load(); W, H = im.size; K = (0, 255, 255)
for y in range(H):
    for x in range(W):
        r, g, b, _ = px[x, y]; a = max(0.0, min(1.0, (r - 25) / 110))
        if a <= 0: px[x, y] = (0, 0, 0, 0); continue
        c = [max(0, min(255, round((v - (1 - a) * k) / a))) for v, k in zip((r, g, b), K)]; px[x, y] = (*c, round(a * 255))
def save(box, name, size):
    p = im.crop(box); bb = p.getchannel('A').point(lambda v: 255 if v > 10 else 0).getbbox(); p = p.crop((bb[0] - 3, bb[1] - 3, bb[2] + 3, bb[3] + 3))
    s = max(p.size); sq = Image.new('RGBA', (s, s)); sq.paste(p, ((s - p.width) // 2, (s - p.height) // 2)); sq.resize((size, size), Image.LANCZOS).save(os.path.join(ROOT, 'img/ui', name), optimize=True)
save((0, 0, W // 2 + 60, H), 'night-chip.png', 128); save((W // 2 + 60, 0, W, H), 'night-tip.png', 64); print('ok')
