"""AI rival villages: 6 cute factions (residents + chief hall + flag)."""
import os, json
from PIL import Image, ImageDraw, ImageFont
from ckit import render, strip, N, face, feet, EYE, HI, BL
from extras import outline_small

OUT = '/home/claude/cute/out/rivals'
W = (255, 255, 255, 255)


def spear(d, st, col=(150, 110, 70, 255), tip=(200, 200, 215, 255)):
    a = int(st.open * 10)
    d.line([(10, 40), (2 - a // 2, 14 + a)], fill=col, width=2)
    d.polygon([(0 - a // 2, 10 + a), (4 - a // 2, 12 + a), (1 - a // 2, 16 + a)], fill=tip)


def penguin(d, im, st):  # 6시
    b = (50, 60, 90, 255)
    feet(d, (18, 30), 45, (255, 170, 60, 255), st, w=7, h=4)
    d.ellipse((10, 10, 38, 46), fill=b); d.ellipse((15, 20, 33, 45), fill=W)
    d.polygon([(22, 24), (26, 24), (24, 27)], fill=(255, 170, 60, 255))
    face(d, im, 24, 20, gap=8, open_=st.open, eyes='angry', blush=True)
    d.rectangle((10, 12, 38, 15), fill=(120, 190, 255, 255))  # headband
    spear(d, st)


def redpanda(d, im, st):  # 3시
    o = (210, 90, 50, 255); dk = (90, 40, 30, 255)
    d.ellipse((32, 26, 46, 40), fill=o); d.line([(36, 28), (36, 38)], fill=dk, width=2); d.line([(41, 28), (41, 38)], fill=dk, width=2)
    feet(d, (18, 30), 45, dk, st)
    d.ellipse((10, 22, 36, 46), fill=o); d.ellipse((16, 30, 30, 46), fill=dk)
    d.ellipse((8, 6, 38, 32), fill=o)
    d.polygon([(10, 10), (10, 2), (17, 8)], fill=o); d.polygon([(31, 8), (38, 2), (38, 10)], fill=o)
    d.ellipse((14, 16, 34, 30), fill=W)
    face(d, im, 24, 21, gap=8, open_=st.open, eyes='angry', blush=False)
    a = int(st.open * 10)
    d.line([(10, 36), (2, 26 + a)], fill=(150, 150, 160, 255), width=3)  # club
    d.ellipse((-2, 20 + a, 6, 28 + a), fill=(150, 150, 160, 255))


def otter(d, im, st):  # 7시
    b = (140, 100, 70, 255); be = (230, 205, 170, 255)
    d.polygon([(32, 38), (46, 42), (44, 46), (32, 44)], fill=b)
    feet(d, (18, 30), 45, b, st)
    d.rounded_rectangle((12, 16, 36, 46), 10, fill=b); d.ellipse((16, 26, 32, 44), fill=be)
    d.ellipse((12, 6, 36, 28), fill=b); d.ellipse((16, 14, 32, 27), fill=be)
    d.ellipse((12, 6, 17, 11), fill=b); d.ellipse((31, 6, 36, 11), fill=b)
    face(d, im, 24, 18, gap=8, open_=st.open, eyes='angry', mouth='fang', blush=False)
    d.ellipse((4 + int(st.open * -4), 28, 14 + int(st.open * -4), 36), fill=(150, 150, 165, 255))  # stone in hand
    d.point((8, 30), fill=(210, 210, 220, 255))


def sheep(d, im, st):  # 1시
    wo = (245, 240, 235, 255); fc = (70, 60, 70, 255)
    feet(d, (16, 22, 28, 34), 45, fc, st, w=4, h=5)
    for box in ((8, 18, 26, 34), (20, 16, 40, 34), (10, 26, 40, 44), (26, 24, 44, 40)):
        d.ellipse(box, fill=wo)
    d.ellipse((6, 10, 24, 30), fill=fc)
    d.ellipse((4, 14, 10, 20), fill=fc); d.ellipse((20, 14, 26, 20), fill=fc)
    d.arc((2, 8, 12, 20), 90, 300, fill=(230, 200, 120, 255), width=3); d.arc((18, 8, 28, 20), 240, 90, fill=(230, 200, 120, 255), width=3)
    for ex in (11, 19):
        d.ellipse((ex - 2, 17, ex + 1, 20), fill=(255, 230, 90, 255)); d.point((ex, 18), fill=EYE)
    d.line([(12, 25), (18, 25)], fill=(255, 120, 140, 255))
    if st.open > 0.4:
        d.line([(4, 22), (-2, 24)], fill=(255, 255, 255, 255))


def hippo(d, im, st):  # 9시
    g = (150, 140, 180, 255); pk = (240, 170, 190, 255)
    feet(d, (14, 34), 45, (120, 110, 150, 255), st, w=9, h=6)
    d.ellipse((6, 16, 44, 46), fill=g)
    d.ellipse((6, 6, 34, 30), fill=g); d.ellipse((4, 18, 30, 34), fill=(170, 160, 200, 255))
    d.ellipse((8, 4, 14, 10), fill=g); d.ellipse((26, 4, 32, 10), fill=g)
    face(d, im, 19, 13, gap=8, open_=st.open * 0, eyes='angry', blush=False)
    d.point((12, 24), fill=(90, 80, 110, 255)); d.point((24, 24), fill=(90, 80, 110, 255))
    jaw = int(st.open * 4)
    d.rectangle((8, 28, 28, 30 + jaw), fill=(90, 40, 60, 255)); d.rectangle((10, 28, 12, 31 + jaw), fill=W); d.rectangle((24, 28, 26, 31 + jaw), fill=W)
    d.rectangle((14, 34, 36, 40), fill=(130, 90, 60, 255)); d.line([(14, 37), (36, 37)], fill=(200, 170, 100, 255))  # belt


def dragon(d, im, st):  # 12시
    gr = (110, 190, 130, 255); be = (240, 220, 150, 255); wg = (255, 140, 120, 255)
    fl = [-3, 0, 3, 0][st.i] if st.kind == 'walk' else 2
    d.polygon([(30, 20), (46, 8 + fl), (44, 22), (36, 28)], fill=wg)
    d.polygon([(34, 40), (47, 44), (40, 46)], fill=gr)
    feet(d, (18, 30), 45, gr, st)
    d.ellipse((10, 20, 38, 46), fill=gr); d.ellipse((16, 28, 32, 46), fill=be)
    for y in (32, 37, 42):
        d.line([(18, y), (30, y)], fill=(220, 195, 120, 255))
    d.ellipse((8, 4, 34, 28), fill=gr); d.ellipse((4, 14, 18, 26), fill=gr)
    d.polygon([(14, 6), (12, -2), (19, 5)], fill=be); d.polygon([(26, 5), (30, -2), (31, 8)], fill=be)
    face(d, im, 22, 14, gap=8, open_=0, eyes='angry', blush=True)
    d.point((7, 19), fill=(40, 60, 40, 255))
    if st.open > 0.6:
        d.polygon([(4, 20), (-4, 16), (-4, 26)], fill=(255, 170, 60, 255)); d.polygon([(4, 21), (-1, 19), (-1, 23)], fill=(255, 235, 140, 255))
    else:
        d.arc((6, 20, 14, 26), 0, 120, fill=EYE)


FACTIONS = [
    # key, pos, mult, name, draw, light, dark, roof colour, emblem
    ('penguin', '6시', 2, '펭귄 마을', penguin, (120, 140, 180, 255), (30, 36, 60, 255), (120, 190, 255), 'fish'),
    ('redpanda', '3시', 4, '레서판다 마을', redpanda, (240, 130, 90, 255), (90, 40, 30, 255), (220, 90, 70), 'leaf'),
    ('otter', '7시', 6, '수달 마을', otter, (190, 150, 110, 255), (80, 56, 40, 255), (90, 180, 170), 'shell'),
    ('sheep', '1시', 8, '양 마을', sheep, (255, 255, 255, 255), (190, 180, 170, 255), (245, 225, 150), 'moon'),
    ('hippo', '9시', 10, '하마 마을', hippo, (190, 180, 220, 255), (90, 80, 120, 255), (170, 120, 220), 'drop'),
    ('dragon', '12시', 12, '꼬마용 마을', dragon, (160, 230, 170, 255), (50, 110, 70, 255), (255, 200, 60), 'flame'),
]


def emblem(d, kind, x, y, col=(255, 255, 255, 255)):
    if kind == 'fish':
        d.ellipse((x - 4, y - 2, x + 2, y + 2), fill=col); d.polygon([(x + 2, y), (x + 5, y - 3), (x + 5, y + 3)], fill=col)
    elif kind == 'leaf':
        d.polygon([(x - 5, y + 3), (x - 1, y - 2), (x + 5, y - 5), (x + 2, y + 1)], fill=col); d.line([(x - 5, y + 3), (x + 4, y - 4)], fill=(90, 160, 80, 255))
    elif kind == 'shell':
        d.pieslice((x - 4, y - 4, x + 4, y + 4), 180, 360, fill=col); d.line([(x, y - 4), (x, y)], fill=(90, 90, 90, 255))
    elif kind == 'moon':
        d.ellipse((x - 4, y - 4, x + 4, y + 4), fill=col); d.ellipse((x - 2, y - 5, x + 5, y + 2), fill=(0, 0, 0, 0))
    elif kind == 'drop':
        d.polygon([(x, y - 5), (x - 3, y + 1), (x + 3, y + 1)], fill=col); d.ellipse((x - 3, y - 1, x + 3, y + 4), fill=col)
    else:
        d.polygon([(x - 3, y + 4), (x - 2, y - 2), (x, y + 1), (x + 1, y - 5), (x + 3, y + 4)], fill=col)


def hall(roof, kind, ruined=False):
    im = Image.new('RGBA', (64, 64), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    if ruined:
        d.polygon([(6, 62), (10, 40), (20, 46), (28, 34), (40, 44), (52, 38), (58, 62)], fill=(170, 150, 130, 255))
        d.line([(18, 50), (24, 58)], fill=(120, 100, 90, 255)); d.line([(40, 50), (46, 56)], fill=(120, 100, 90, 255))
        d.line([(32, 30), (32, 12)], fill=(150, 110, 70, 255), width=2)
        d.polygon([(33, 12), (48, 15), (33, 20)], fill=(255, 255, 255, 255)); d.point((38, 15), fill=(255, 130, 160, 255))
        return outline_small(im)
    d.rectangle((8, 28, 56, 62), fill=(240, 225, 195, 255))
    for x in range(10, 56, 6):
        d.line([(x, 30), (x, 61)], fill=(225, 205, 170, 255))
    d.polygon([(2, 30), (32, 6), (62, 30)], fill=roof + (255,)); d.polygon([(10, 28), (32, 10), (54, 28)], fill=tuple(min(255, c + 30) for c in roof) + (255,))
    d.rounded_rectangle((26, 44, 38, 62), 4, fill=(120, 80, 60, 255))
    d.rectangle((12, 36, 22, 44), fill=(170, 220, 255, 255)); d.rectangle((42, 36, 52, 44), fill=(170, 220, 255, 255))
    d.ellipse((24, 16, 40, 30), fill=(255, 255, 255, 255)); emblem(d, kind, 32, 23, roof + (255,))
    d.line([(32, 6), (32, 0)], fill=(150, 110, 70, 255), width=2); d.polygon([(33, 0), (44, 3), (33, 6)], fill=roof + (255,))
    return outline_small(im)


def flag(roof, kind):
    im = Image.new('RGBA', (24, 32), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.line([(4, 2), (4, 31)], fill=(150, 110, 70, 255), width=2)
    d.polygon([(5, 3), (22, 6), (20, 12), (22, 18), (5, 17)], fill=roof + (255,))
    emblem(d, kind, 12, 10)
    return outline_small(im)


def main():
    os.makedirs(OUT, exist_ok=True)
    man = {}
    F = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc', 16); TX = (90, 70, 60, 255)
    img = Image.new('RGBA', (1250, 6 * 200 + 40), (250, 244, 232, 255)); dd = ImageDraw.Draw(img)
    for i, (key, pos, mult, name, fn, l, dk, roof, kind) in enumerate(FACTIONS):
        fr = render(fn, l, dk)
        for k, v in fr.items():
            strip(v).save(f'{OUT}/{key}_{k}.png')
        h = hall(roof, kind); h.save(f'{OUT}/{key}_hall.png')
        hall(roof, kind, ruined=True).save(f'{OUT}/{key}_hall_ruined.png')
        fl = flag(roof, kind); fl.save(f'{OUT}/{key}_flag.png')
        man[key] = {'pos': pos, 'mult': mult, 'name': name, 'tint': '#%02x%02x%02x' % roof}
        y = 20 + i * 200
        dd.text((16, y + 70), f'{pos} · {name}\n세기 ×{mult}', fill=TX, font=F)
        x = 200
        for f in (fr['walk'][0], fr['attack'][1]):
            img.alpha_composite(f.resize((N * 3, N * 3), Image.NEAREST), (x, y)); x += N * 3 + 10
        img.alpha_composite(h.resize((192, 192), Image.NEAREST), (x + 10, y - 6)); x += 220
        img.alpha_composite(hall(roof, kind, True).resize((192, 192), Image.NEAREST), (x, y - 6)); x += 210
        img.alpha_composite(fl.resize((72, 96), Image.NEAREST), (x, y + 40))
    img.convert('RGB').save(f'{OUT}/preview_rivals.png')
    json.dump(man, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1); print('ok')


if __name__ == '__main__':
    main()
