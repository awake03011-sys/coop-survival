"""AI fortress tiers 1-4: wall, tower, gate, hall. Banners are white (tinted in game)."""
import os, json
from PIL import Image, ImageDraw, ImageFont
from extras import outline_small

OUT = '/home/claude/cute/out/fortress'
BANNER = (255, 255, 255, 255); BANNER2 = (225, 225, 235, 255)
T = {
    1: dict(name='나무 울타리', a=(170, 120, 80), b=(140, 95, 60), top=(120, 80, 50)),
    2: dict(name='돌 성벽', a=(160, 160, 170), b=(125, 125, 138), top=(110, 110, 122)),
    3: dict(name='탑 성벽', a=(150, 150, 175), b=(110, 110, 140), top=(90, 90, 120)),
    4: dict(name='금빛 요새', a=(230, 215, 170), b=(200, 180, 120), top=(255, 210, 70)),
}


def c(t, k, a=255):
    return T[t][k] + (a,)


def bricks(d, x0, y0, x1, y1, t):
    d.rectangle((x0, y0, x1, y1), fill=c(t, 'a'))
    if t == 1:
        for x in range(x0, x1, 5):
            d.line([(x, y0), (x, y1)], fill=c(t, 'b'))
        return
    row = 0
    for y in range(y0 + 4, y1, 5):
        d.line([(x0, y), (x1, y)], fill=c(t, 'b'))
        off = 0 if row % 2 else 4
        for x in range(x0 + off, x1, 8):
            d.line([(x, y - 4), (x, y)], fill=c(t, 'b'))
        row += 1


def battlements(d, x0, x1, y, t):
    if t == 1:
        for x in range(x0, x1, 5):
            d.polygon([(x, y + 4), (x + 2, y - 2), (x + 4, y + 4)], fill=c(t, 'a'))
        return
    for x in range(x0, x1, 8):
        d.rectangle((x, y - 4, x + 4, y + 1), fill=c(t, 'top') if t == 4 else c(t, 'a'))


def wall(t):
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    bricks(d, 0, 10, 31, 31, t); battlements(d, 0, 32, 10, t)
    if t >= 3:
        d.rectangle((13, 16, 18, 26), fill=(50, 50, 70, 255))  # arrow slit
    if t == 4:
        d.line([(0, 12), (31, 12)], fill=c(4, 'top'), width=2)
    return outline_small(im)


def tower(t):
    im = Image.new('RGBA', (32, 48), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    w = [10, 12, 14, 15][t - 1]
    bricks(d, 16 - w, 14, 15 + w, 47, t); battlements(d, 16 - w, 16 + w, 14, t)
    d.rectangle((14, 22, 17, 30), fill=(50, 50, 70, 255))
    if t >= 2:
        d.line([(16, 10), (16, 0)], fill=(120, 100, 80, 255), width=2)
        d.polygon([(17, 0), (28, 3), (17, 7)], fill=BANNER)
    if t >= 3:
        d.polygon([(16 - w, 10), (16, 2 if t == 3 else 0), (15 + w, 10)], fill=c(t, 'top'))
        d.line([(16, 2), (16, -2)], fill=(120, 100, 80, 255))
    if t == 4:
        d.ellipse((12, 34, 20, 42), fill=c(4, 'top')); d.point((16, 38), fill=(255, 90, 110, 255))
    return outline_small(im)


def gate(t):
    im = Image.new('RGBA', (64, 48), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for x0 in (0, 46):
        bricks(d, x0, 8, x0 + 17, 47, t); battlements(d, x0, x0 + 18, 8, t)
    bricks(d, 18, 14, 45, 26, t); battlements(d, 18, 46, 14, t)
    d.pieslice((20, 24, 44, 60), 180, 360, fill=(60, 45, 40, 255)); d.rectangle((20, 42, 44, 47), fill=(60, 45, 40, 255))
    if t >= 2:  # portcullis
        for x in range(22, 44, 4):
            d.line([(x, 30), (x, 47)], fill=(140, 140, 150, 255))
        d.line([(20, 38), (44, 38)], fill=(140, 140, 150, 255))
    d.polygon([(24, 16), (40, 16), (40, 24), (32, 28), (24, 24)], fill=BANNER)
    d.ellipse((29, 18, 35, 24), fill=BANNER2)
    if t >= 3:
        for x0 in (0, 46):
            d.polygon([(x0, 8), (x0 + 9, 0), (x0 + 17, 8)], fill=c(t, 'top'))
    return outline_small(im)


def hall(t):
    n = [64, 64, 96, 96][t - 1]
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if t == 1:  # hut
        d.rectangle((10, 30, 54, 62), fill=(200, 160, 110, 255))
        d.polygon([(4, 32), (32, 8), (60, 32)], fill=(150, 110, 70, 255))
        d.rounded_rectangle((26, 44, 38, 62), 3, fill=(110, 75, 50, 255))
        d.polygon([(40, 14), (52, 17), (40, 20)], fill=BANNER); d.line([(40, 12), (40, 26)], fill=(110, 80, 50, 255))
    elif t == 2:  # stone manor
        bricks(d, 6, 26, 57, 63, 2); battlements(d, 6, 58, 26, 2)
        d.polygon([(10, 22), (32, 4), (54, 22)], fill=(120, 80, 70, 255))
        d.rounded_rectangle((25, 44, 39, 63), 4, fill=(90, 60, 45, 255))
        for x in (12, 44):
            d.rectangle((x, 34, x + 7, 41), fill=(170, 220, 255, 255))
        d.polygon([(26, 28), (38, 28), (38, 38), (32, 41), (26, 38)], fill=BANNER)
    else:  # castle (3) / grand citadel (4)
        bricks(d, 8, 40, 87, 95, t); battlements(d, 8, 88, 40, t)
        for x0 in (0, 74):
            bricks(d, x0, 20, x0 + 21, 95, t); battlements(d, x0, x0 + 22, 20, t)
            d.polygon([(x0 - 1, 20), (x0 + 11, 4), (x0 + 22, 20)], fill=c(t, 'top'))
            d.polygon([(x0 + 11, 4), (x0 + 11, -2), (x0 + 19, 0)], fill=BANNER)
        bricks(d, 30, 14, 65, 40, t); battlements(d, 30, 66, 14, t)
        d.polygon([(28, 14), (48, -2 if t == 4 else 2), (68, 14)], fill=c(t, 'top'))
        d.pieslice((36, 66, 60, 104), 180, 360, fill=(60, 45, 40, 255)); d.rectangle((36, 84, 60, 95), fill=(60, 45, 40, 255))
        for x in range(38, 59, 4):
            d.line([(x, 72), (x, 95)], fill=(140, 140, 150, 255))
        for x in (6, 80, 40, 52):
            d.rectangle((x, 50 if x < 30 or x > 70 else 22, x + 4, 58 if x < 30 or x > 70 else 30), fill=(50, 50, 70, 255))
        d.polygon([(38, 44), (58, 44), (58, 58), (48, 63), (38, 58)], fill=BANNER)
        d.ellipse((44, 47, 52, 55), fill=BANNER2)
        if t == 4:
            d.line([(8, 42), (88, 42)], fill=c(4, 'top'), width=2)
            for x in (11, 85, 48):
                d.ellipse((x - 3, 60 if x != 48 else 6, x + 3, 66 if x != 48 else 12), fill=(255, 90, 110, 255))
    return outline_small(im)


def main():
    os.makedirs(OUT, exist_ok=True)
    man = {}
    for t in range(1, 5):
        for k, fn in (('wall', wall), ('tower', tower), ('gate', gate), ('hall', hall)):
            fn(t).save(f'{OUT}/t{t}_{k}.png')
        man[f't{t}'] = T[t]['name']
    json.dump(man, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
    # preview: each tier a little fortress scene
    F = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc', 18)
    S = 2; W = 4 * 330 + 20
    img = Image.new('RGBA', (W, 420), (124, 197, 106, 255)); d = ImageDraw.Draw(img)
    tint = [(120, 190, 255), (220, 90, 70), (170, 120, 220), (255, 200, 60)]
    for i, t in enumerate(range(1, 5)):
        scene = Image.new('RGBA', (160, 180), (0, 0, 0, 0))
        def tinted(im):
            px = im.load(); im = im.copy(); px = im.load()
            for y in range(im.size[1]):
                for x in range(im.size[0]):
                    r, g, b, a = px[x, y]
                    if a and r > 215 and g > 215 and b > 215:
                        px[x, y] = tint[i] + (a,)
            return im
        hl = tinted(Image.open(f'{OUT}/t{t}_hall.png')); scene.alpha_composite(hl, ((160 - hl.size[0]) // 2, 10 if hl.size[0] == 96 else 40))
        wl = tinted(Image.open(f'{OUT}/t{t}_wall.png')); tw = tinted(Image.open(f'{OUT}/t{t}_tower.png')); gt = tinted(Image.open(f'{OUT}/t{t}_gate.png'))
        scene.alpha_composite(tw, (0, 132)); scene.alpha_composite(wl, (30, 148)); scene.alpha_composite(gt, (48, 132)); scene.alpha_composite(wl, (98, 148)); scene.alpha_composite(tw, (128, 132))
        x = 20 + i * 330
        d.text((x + 10, 8), f'{t}단계 · {T[t]["name"]}', fill=(40, 40, 50, 255), font=F)
        img.alpha_composite(scene.resize((160 * S, 180 * S), Image.NEAREST), (x - 10, 36))
    img.convert('RGB').save(f'{OUT}/preview_fortress.png'); print('ok')


if __name__ == '__main__':
    main()
