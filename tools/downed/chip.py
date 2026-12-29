"""Rebuild recovery art with /usr/bin/python3 tools/downed/chip.py."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'img/ui/downed'
OUT.mkdir(parents=True, exist_ok=True)


def source(name):
    return Image.open(ROOT / 'design/downed/gen' / (name + '.png')).convert('RGBA')


def save(im, name, size=128):
    im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 16 else 0).getbbox())
    s = max(im.size) + 6
    square = Image.new('RGBA', (s, s))
    square.paste(im, ((s-im.width)//2, (s-im.height)//2))
    square.resize((size, size), Image.LANCZOS).save(OUT / (name+'.png'), optimize=True)


# Key by green excess so the mint glass on the pad stays opaque.
for sheet, names in [('icons', ['hand','cloud']), ('icons2', ['warp','badge','pin'])]:
    im = source(sheet)
    for i, name in enumerate(names):
        part = im.crop((724*i, 0, 724*(i+1), 724))
        px = part.load()
        for y in range(part.height):
            for x in range(part.width):
                r,g,b,_ = px[x,y]
                a = min(1, (196 - (g-max(r,b))) / 153)
                if a <= 0:
                    px[x,y] = (0,0,0,0)
                    continue
                rgb = [max(0,min(255,round((v-(1-a)*k)/a))) for v,k in zip((r,g,b),(18,240,20))]
                px[x,y] = (*rgb,round(a*255))
        save(part,name)


# These two sources are in-world illustrations. Preserve the green quilt and leaves.
def cut(name, box, outline, size):
    part = source(name).crop(box)
    mask = Image.new('L',part.size)
    ImageDraw.Draw(mask).polygon(outline,fill=255)
    part.putalpha(mask.filter(ImageFilter.GaussianBlur(.9)))
    save(part,name,size)


cut('pouch',(720,305,970,555),[
    (51,101),(36,85),(35,72),(42,61),(37,47),(41,38),(59,24),(77,18),(88,20),
    (98,41),(110,33),(122,32),(120,23),(125,22),(130,29),(142,19),(155,18),
    (160,23),(154,34),(160,42),(170,35),(179,36),(177,17),(182,6),(190,5),
    (195,13),(206,4),(214,5),(218,14),(214,29),(224,28),(229,36),(224,44),
    (205,49),(205,63),(213,75),(211,88),(196,101),(211,120),(222,139),(225,162),
    (216,184),(196,203),(168,216),(133,222),(101,221),(70,214),(44,201),(26,179),
    (22,158),(26,135),(37,116)],192)
cut('bed',(530,180,1160,660),[
    (15,75),(48,64),(65,68),(73,51),(97,43),(165,25),(181,27),(208,18),
    (240,25),(241,55),(263,71),(283,109),(303,116),(309,134),(294,151),
    (340,165),(378,155),(403,157),(429,172),(484,181),(542,218),(544,199),
    (570,186),(610,197),(602,342),(578,357),(544,349),(437,409),(436,443),
    (404,462),(360,447),(360,429),(151,354),(150,340),(70,315),(70,326),
    (55,332),(22,320)],128)
