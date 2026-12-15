"""Goodnight Critters logo (pixel style). Base art at 1x, exported x1/x2/x4."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
import random

POP = '/usr/share/fonts/truetype/google-fonts/Poppins-Bold.ttf'
KR = '/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc'
OUT = '/home/claude/cute/out'

NAVY = (42, 36, 84, 255)
NAVY_D = (24, 20, 52, 255)


def mask_text(text, font, thicken=1):
    w = int(font.getlength(text)) + 8
    asc, desc = font.getmetrics()
    m = Image.new('L', (w, asc + desc + 8), 0)
    d = ImageDraw.Draw(m)
    d.fontmode = '1'
    d.text((4, 4), text, font=font, fill=255)
    if thicken:
        m = m.filter(ImageFilter.MaxFilter(2 * thicken + 1)) if thicken > 1 else ImageChops.lighter(m, ImageChops.offset(m, 1, 0))
    return m.crop(m.getbbox())


def shade_letter(mask, base, light, dark):
    """Colour a 1-bit mask: light top band, dark bottom band, white top-left glint edge."""
    w, h = mask.size
    img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    px = img.load()
    mp = mask.load()
    for y in range(h):
        for x in range(w):
            if mp[x, y] < 128:
                continue
            t = y / max(1, h - 1)
            c = light if t < 0.38 else (base if t < 0.72 else dark)
            # top edge glint
            if y == 0 or mp[x, y - 1] < 128:
                c = (255, 255, 245) if t < 0.5 else light
            px[x, y] = c + (255,) if len(c) == 3 else c
    return img


def outline(img, r1=2, extrude=4):
    a = img.split()[3]
    o = a.filter(ImageFilter.MaxFilter(2 * r1 + 1))
    w, h = img.size
    out = Image.new('RGBA', (w + 2 * r1, h + 2 * r1 + extrude), (0, 0, 0, 0))
    oo = Image.new('L', out.size, 0)
    oo.paste(o, (r1, r1))
    # extrude shadow
    for k in range(extrude, 0, -1):
        sh = Image.new('RGBA', out.size, NAVY_D)
        out.paste(sh, (0, k), oo)
    out.paste(Image.new('RGBA', out.size, NAVY), (0, 0), oo)
    out.alpha_composite(img, (2 * r1 - r1 + 0, r1)) if False else out.alpha_composite(img, (r1 + 0, r1))
    return out


def word(text, font, colors, bounce=None, gap=1):
    """Each letter separately coloured, optional vertical bounce."""
    letters = []
    for i, ch in enumerate(text):
        m = mask_text(ch, font)
        base, light, dark = colors[i % len(colors)]
        letters.append(shade_letter(m, base, light, dark))
    asc, _ = font.getmetrics()
    # place by font advance using bbox offsets
    total = 0
    pos = []
    x = 0
    for i, ch in enumerate(text):
        bb = font.getbbox(ch)
        pos.append((x + bb[0], bb[1]))
        x += int(font.getlength(ch)) + gap
    W = x + 10
    H = asc + 20
    canvas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for i, (L, (px_, py_)) in enumerate(zip(letters, pos)):
        dy = bounce[i % len(bounce)] if bounce else 0
        canvas.alpha_composite(L, (px_ + 2, py_ + 2 + dy))
    canvas = canvas.crop(canvas.getbbox())
    return outline(canvas)


def frame(path, i=0, size=None):
    im = Image.open(path).convert('RGBA')
    s = size or im.size[1]
    f = im.crop((i * s, 0, i * s + s, s))
    return f.crop(f.getbbox())


def star(d, x, y, c=(255, 236, 150, 255), big=False):
    d.point((x, y), fill=(255, 255, 255, 255))
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        d.point((x + dx, y + dy), fill=c)
    if big:
        for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2)):
            d.point((x + dx, y + dy), fill=c)


def build(korean=False):
    W, H = 700, 420
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    moon = frame(f'{OUT}/moon/moon_p1_walk.png', 0, 224)
    cream = [((255, 224, 120), (255, 244, 190), (236, 176, 70))]
    f1 = ImageFont.truetype(POP, 50)
    f2 = ImageFont.truetype(POP, 76)
    l1 = word('Goodnight', f1, cream, bounce=[0, -1, 0, 1, 0, -1, 0, 1, 0])
    pastel = [
        ((255, 150, 180), (255, 200, 218), (222, 100, 140)),
        ((255, 178, 102), (255, 214, 160), (226, 128, 60)),
        ((130, 214, 140), (190, 240, 190), (78, 168, 96)),
        ((120, 190, 255), (186, 224, 255), (70, 136, 220)),
        ((190, 156, 255), (222, 204, 255), (140, 104, 220)),
        ((255, 214, 92), (255, 238, 170), (220, 166, 40)),
    ]
    l2 = word('Critters', f2, pastel, bounce=[0, -2, 0, 2, -1, 1, -2, 0])
    x2 = 20
    y1 = 70
    x1 = x2 + 6
    y2 = y1 + l1.size[1] - 4
    mx = x1 + l1.size[0] - 6
    my = y1 - 70
    img.alpha_composite(moon, (mx, my))
    img.alpha_composite(l1, (x1, y1))
    img.alpha_composite(l2, (x2, y2))
    names = ['warrior', 'hunter', 'unicorn', 'builder', 'gatherer']
    sprites = [frame(f'{OUT}/players/{n}_walk.png', 0, 56) for n in names]
    sprites[0] = sprites[0].transpose(Image.FLIP_LEFT_RIGHT)
    sprites[1] = sprites[1].transpose(Image.FLIP_LEFT_RIGHT)
    gap = 10
    total = sum(s.size[0] for s in sprites) + gap * 4
    right = max(x2 + l2.size[0], mx + moon.size[0])
    sx = x2 + (right - x2 - total) // 2
    ground = y2 + l2.size[1] + 52
    for s in sprites:
        img.alpha_composite(s, (sx, ground - s.size[1]))
        sx += s.size[0] + gap
    d = ImageDraw.Draw(img)
    for (x, y, b) in [(14, 40, True), (130, 30, False), (230, 50, True), (330, 24, False),
                      (600, 230, False), (470, 20, True), (8, 150, False)]:
        star(d, x, y, big=b)
    if korean:
        fk = ImageFont.truetype(KR, 24, index=0)
        kr = word('굿나잇 크리터즈', fk, [((255, 244, 210), (255, 255, 240), (236, 206, 150))], gap=1)
        img.alpha_composite(kr, (x2 + (right - x2 - kr.size[0]) // 2, ground + 8))
    img = img.crop(img.getbbox())
    return img


def on_bg(img, pad=24, scale=2):
    W, H = img.size
    bg = Image.new('RGBA', (W + 2 * pad, H + 2 * pad), (30, 32, 70, 255))
    # vertical gradient night
    d = ImageDraw.Draw(bg)
    for y in range(bg.size[1]):
        t = y / bg.size[1]
        c = (int(26 + 30 * t), int(28 + 22 * t), int(66 + 30 * t), 255)
        d.line([(0, y), (bg.size[0], y)], fill=c)
    bg.alpha_composite(img, (pad, pad))
    return bg.resize((bg.size[0] * scale, bg.size[1] * scale), Image.NEAREST)


if __name__ == '__main__':
    import os
    os.makedirs('/home/claude/logo/out', exist_ok=True)
    for kr in (False, True):
        lg = build(kr)
        tag = '_kr' if kr else ''
        lg.save(f'/home/claude/logo/out/logo{tag}_x1.png')
        lg.resize((lg.size[0] * 2, lg.size[1] * 2), Image.NEAREST).save(f'/home/claude/logo/out/logo{tag}_x2.png')
        lg.resize((lg.size[0] * 4, lg.size[1] * 4), Image.NEAREST).save(f'/home/claude/logo/out/logo{tag}_x4.png')
        on_bg(lg).save(f'/home/claude/logo/out/preview{tag}.png')
        print(lg.size)
