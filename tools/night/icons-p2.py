# Part 2 piece icons (GPT sheet design/night-hunters/img/icons-p2.png, option A, 2026-12-17): door, window, fence, gate.
# cut bone / bone_meal / bone_bundle off the cream background (flood fill from the edges), crop tight + 4 px, 128x128 like the other item icons.
# Run: /usr/bin/python3 tools/night/icons.py
import os
from collections import deque
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
src = Image.open(os.path.join(ROOT, 'design/night-hunters/img/icons-p2.png')).convert('RGBA')
COLS = {'door': (100, 520), 'window': (590, 1010), 'fence': (1070, 1540), 'gate': (1590, 2090)}
def cut(im, lo=6, hi=20):
    # background colour per row = the sheet's own left edge on that row (a soft vertical gradient); pixels reachable from the
    # edges through colours close to it fade out by distance (lo..hi), so edges stay soft and the bone's light tops survive
    W, H = im.size; px = im.load(); ref = [src.getpixel((4, y + 60)) for y in range(H)]; seen = bytearray(W * H); q = deque()
    for x in range(W): q.extend([(x, 0), (x, H - 1)])
    for y in range(H): q.extend([(0, y), (W - 1, y)])
    while q:
        x, y = q.popleft(); i = y * W + x
        if seen[i]: continue
        seen[i] = 1; r, g, b, a = px[x, y]; R = ref[y]; d = max(abs(r - R[0]), abs(g - R[1]), abs(b - R[2]))
        if d >= hi: continue
        px[x, y] = (r, g, b, int(255 * max(0, d - lo) / (hi - lo)))
        if d < (lo + hi) / 2:
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= nx < W and 0 <= ny < H and not seen[ny * W + nx]: q.append((nx, ny))
    # enclosed holes (window panes, the gap between fence rails) never touch the edge: key out background-coloured pixels everywhere too
    for y in range(H):
        R = ref[y]
        for x in range(W):
            r, g, b, a = px[x, y]; d = max(abs(r - R[0]), abs(g - R[1]), abs(b - R[2]))
            if d < hi: px[x, y] = (r, g, b, min(a, int(255 * max(0, d - lo) / (hi - lo))))
    return im
for name, (x0, x1) in COLS.items():
    im = cut(src.crop((x0, 60, x1, 640)).copy())
    bb = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox(); im = im.crop((max(0, bb[0] - 4), max(0, bb[1] - 4), bb[2] + 4, bb[3] + 4))
    s = max(im.size); sq = Image.new('RGBA', (s, s)); sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
    sq.resize((128, 128), Image.LANCZOS).save(os.path.join(ROOT, 'img/items', name + '.png'), optimize=True); print(name, im.size)
