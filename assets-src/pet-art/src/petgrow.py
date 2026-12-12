"""Pet growth stages (baby/child/adult), pet house, yard fence, bowls, more decor."""
import os, json
from PIL import Image, ImageDraw, ImageFont
import ckit
from ckit import render, strip, N, EYE, HI
from extras import PETS, outline_small

OUT = '/home/claude/cute/out/petgrow'
STAGES = [('baby', 1.0), ('child', 1.22), ('adult', 1.45)]
GOLD = (255, 210, 60, 255); PINK = (255, 130, 170, 255); SKY = (130, 200, 255, 255)


def crown(d, x, y):
    d.polygon([(x - 5, y + 4), (x - 5, y), (x - 2, y + 2), (x, y - 3), (x + 2, y + 2), (x + 5, y), (x + 5, y + 4)], fill=GOLD)
    d.point((x, y + 2), fill=(255, 90, 120, 255))


def scarf(d, x0, x1, y, c=SKY):
    d.rectangle((x0, y, x1, y + 2), fill=c); d.rectangle((x1 - 3, y + 2, x1 - 1, y + 6), fill=c)


def star(d, x, y, c=GOLD):
    d.polygon([(x, y - 3), (x + 1, y - 1), (x + 3, y - 1), (x + 1, y + 1), (x + 2, y + 3), (x, y + 2), (x - 2, y + 3), (x - 1, y + 1), (x - 3, y - 1), (x - 1, y - 1)], fill=c)


# stage accessories, in baby coordinates (they scale with the pet)
ACC = {
    'pet_jelly': {'child': lambda d: star(d, 19, 26), 'adult': lambda d: (crown(d, 24, 19), star(d, 19, 26))},
    'pet_squirrel': {'child': lambda d: d.ellipse((30, 30, 36, 36), fill=(160, 100, 50, 255)),
                     'adult': lambda d: (d.rounded_rectangle((28, 28, 38, 40), 2, fill=(150, 100, 70, 255)), d.ellipse((30, 24, 36, 30), fill=(160, 100, 50, 255)), d.pieslice((30, 22, 36, 28), 180, 360, fill=(110, 70, 40, 255)))},
    'pet_bat': {'child': lambda d: star(d, 24, 22), 'adult': lambda d: (scarf(d, 18, 30, 37, (255, 130, 170, 255)), star(d, 8, 28), star(d, 40, 28))},
    'pet_shroom': {'child': lambda d: d.ellipse((22, 20, 26, 24), fill=(255, 240, 120, 255)),
                   'adult': lambda d: (d.ellipse((14, 22, 18, 26), fill=(255, 240, 120, 255)), d.ellipse((22, 18, 26, 22), fill=(255, 240, 120, 255)), d.ellipse((30, 22, 34, 26), fill=(255, 240, 120, 255)))},
    'pet_cloud': {'child': lambda d: star(d, 32, 22), 'adult': lambda d: [d.arc((10, 36, 38, 56), 200, 340, fill=c, width=2) for c in ((255, 120, 130, 255),)] + [d.arc((12, 38, 36, 56), 200, 340, fill=(255, 220, 90, 255), width=2), d.arc((14, 40, 34, 56), 200, 340, fill=SKY, width=2)]},
    'pet_yarn': {'child': lambda d: d.line([(33, 28), (40, 24)], fill=(255, 220, 90, 255), width=2),
                 'adult': lambda d: (scarf(d, 17, 31, 40, (255, 220, 90, 255)), d.line([(33, 28), (41, 22)], fill=(130, 200, 255, 255), width=2))},
}


def grown(key, stage, scale):
    fn = PETS[key][0]
    acc = ACC[key].get(stage)

    def draw(d, im, st):
        ckit.SCALE[0] = scale
        fn(d, im, st)
        if acc:
            acc(d)
        ckit.SCALE[0] = 1.0
    return draw


# ---------------- pet house / yard / bowls ----------------
def pet_house():
    im = Image.new('RGBA', (48, 48), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle((6, 20, 42, 44), fill=(250, 220, 170, 255))
    for x in range(8, 42, 5):
        d.line([(x, 21), (x, 43)], fill=(235, 200, 150, 255))
    d.polygon([(2, 22), (24, 4), (46, 22)], fill=(255, 140, 170, 255)); d.polygon([(8, 20), (24, 8), (40, 20)], fill=(255, 170, 195, 255))
    d.pieslice((14, 26, 34, 52), 180, 360, fill=(90, 60, 60, 255)); d.rectangle((14, 39, 34, 44), fill=(90, 60, 60, 255))
    d.ellipse((20, 12, 28, 19), fill=(255, 255, 255, 255))
    d.ellipse((21, 13, 24, 16), fill=(255, 100, 140, 255)); d.ellipse((24, 13, 27, 16), fill=(255, 100, 140, 255)); d.polygon([(21, 15), (27, 15), (24, 18)], fill=(255, 100, 140, 255))
    d.ellipse((36, 40, 46, 46), fill=(120, 190, 255, 255)); d.ellipse((38, 41, 44, 44), fill=(200, 235, 255, 255))
    return outline_small(im)


def fence(kind):
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    wood = (250, 240, 225, 255)
    if kind == 'h':
        d.rectangle((0, 16, 31, 19), fill=wood); d.rectangle((0, 24, 31, 27), fill=wood)
        for x in (3, 27):
            d.rectangle((x - 2, 10, x + 2, 30), fill=wood); d.polygon([(x - 2, 10), (x, 7), (x + 2, 10)], fill=wood)
    elif kind == 'v':
        d.rectangle((14, 0, 17, 31), fill=wood); d.rectangle((14, 4, 18, 6), fill=(235, 220, 200, 255))
        d.rectangle((13, 10, 18, 30), fill=wood)
    else:  # gate
        d.rectangle((1, 10, 5, 30), fill=wood); d.rectangle((26, 10, 30, 30), fill=wood)
        d.arc((4, 6, 28, 26), 180, 360, fill=PINK, width=3)
        for x in (9, 15, 21):
            d.rectangle((x, 16, x + 3, 30), fill=wood)
        d.rectangle((6, 21, 26, 23), fill=wood)
    return outline_small(im)


def bowl(food):
    im = Image.new('RGBA', (16, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.pieslice((1, 2, 15, 16), 0, 180, fill=(255, 140, 170, 255)); d.rectangle((1, 8, 15, 9), fill=(255, 170, 195, 255))
    if food:
        for x in (4, 7, 10, 12):
            d.ellipse((x - 2, 5, x + 1, 8), fill=(200, 140, 80, 255))
    else:
        d.ellipse((3, 6, 13, 9), fill=(130, 200, 255, 255))
    return outline_small(im)


# ---------------- more decor 48x48, 2 frames ----------------
def deco(fn):
    frs = []
    for f in (0, 1):
        im = Image.new('RGBA', (48, 48), (0, 0, 0, 0)); fn(ImageDraw.Draw(im), f); frs.append(outline_small(im))
    s = Image.new('RGBA', (96, 48), (0, 0, 0, 0)); s.alpha_composite(frs[0], (0, 0)); s.alpha_composite(frs[1], (48, 0))
    return s, frs[0]


def dc_bench(d, f):
    w = (200, 140, 90, 255)
    d.rectangle((4, 24, 44, 28), fill=w); d.rectangle((4, 16, 44, 20), fill=w)
    for x in (8, 40):
        d.rectangle((x - 2, 28, x + 2, 40), fill=(120, 110, 120, 255))
    d.ellipse((30, 20, 36, 26), fill=(255, 130, 170, 255))


def dc_swing(d, f):
    w = (160, 110, 70, 255)
    d.line([(6, 44), (12, 4)], fill=w, width=3); d.line([(42, 44), (36, 4)], fill=w, width=3); d.line([(10, 5), (38, 5)], fill=w, width=3)
    sw = 3 if f else -3
    d.line([(18, 6), (18 + sw, 32)], fill=(240, 240, 240, 255)); d.line([(30, 6), (30 + sw, 32)], fill=(240, 240, 240, 255))
    d.rectangle((15 + sw, 32, 33 + sw, 35), fill=(255, 130, 170, 255))


def dc_picnic(d, f):
    d.ellipse((2, 24, 46, 46), fill=(255, 255, 255, 255))
    for x in range(4, 46, 6):
        d.line([(x, 25), (x, 45)], fill=(255, 140, 160, 255), width=2)
    d.ellipse((10, 26, 20, 32), fill=(190, 140, 90, 255)); d.ellipse((12, 24, 18, 28), fill=(240, 70, 90, 255))
    d.rectangle((26, 26, 34, 34), fill=(250, 220, 140, 255)); d.line([(26, 30), (34, 30)], fill=(200, 160, 90, 255))
    d.ellipse((36, 30, 42, 36), fill=(255, 140, 50, 255))


def dc_mailbox(d, f):
    d.rectangle((22, 24, 26, 44), fill=(160, 110, 70, 255))
    d.rounded_rectangle((12, 10, 36, 26), 6, fill=(130, 200, 255, 255)); d.rectangle((12, 18, 36, 26), fill=(130, 200, 255, 255))
    d.ellipse((14, 14, 22, 22), fill=(90, 160, 230, 255))
    d.line([(34, 12), (34, 4 + f * 2)], fill=(120, 100, 90, 255), width=2); d.rectangle((34, 4 + f * 2, 40, 8 + f * 2), fill=(255, 100, 120, 255))
    if f:
        d.rectangle((16, 6, 26, 12), fill=(255, 255, 255, 255)); d.polygon([(16, 6), (21, 10), (26, 6)], fill=(255, 140, 170, 255))


def dc_lamp(d, f):
    d.rectangle((22, 14, 26, 44), fill=(90, 90, 110, 255)); d.ellipse((16, 40, 32, 46), fill=(90, 90, 110, 255))
    g = 4 + f * 2
    d.polygon([(16, 14), (24, 4), (32, 14)], fill=(110, 110, 130, 255)); d.rectangle((18, 6, 30, 14), fill=(255, 235, 150, 255))
    d.polygon([(16, 6), (24, 0), (32, 6)], fill=(110, 110, 130, 255))


def dc_arch(d, f):
    d.arc((4, 4, 44, 60), 180, 360, fill=(90, 170, 80, 255), width=5)
    for k, (x, y) in enumerate(((6, 30), (8, 18), (14, 10), (24, 6), (34, 10), (40, 18), (42, 30))):
        c = [(255, 130, 160), (255, 220, 90), (170, 140, 255), (255, 255, 255)][(k + f) % 4]
        for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2)):
            d.ellipse((x + dx - 2, y + dy - 2, x + dx + 2, y + dy + 2), fill=c + (255,))
    d.rectangle((4, 32, 8, 46), fill=(90, 170, 80, 255)); d.rectangle((40, 32, 44, 46), fill=(90, 170, 80, 255))


def dc_duckpond(d, f):
    d.ellipse((2, 18, 46, 46), fill=(150, 200, 120, 255)); d.ellipse((6, 22, 42, 42), fill=(120, 190, 255, 255))
    x = 18 + f * 4
    d.ellipse((x - 5, 28, x + 5, 36), fill=(255, 230, 90, 255)); d.ellipse((x - 7, 24, x - 1, 30), fill=(255, 230, 90, 255))
    d.polygon([(x - 10, 27), (x - 7, 26), (x - 7, 28)], fill=(255, 150, 60, 255)); d.point((x - 5, 26), fill=EYE)
    d.arc((x - 9, 34, x + 9, 40), 200, 340, fill=(200, 235, 255, 255))


def dc_rainbow(d, f):
    cols = [(255, 120, 130), (255, 180, 80), (255, 230, 90), (120, 210, 130), (110, 170, 255), (180, 130, 240)]
    for k, c in enumerate(cols):
        d.arc((2 + k * 2, 8 + k * 2, 46 - k * 2, 70 - k * 2), 180, 360, fill=c + (255,), width=3)
    for x in (6, 42):
        for dx in (-5, -1, 3):
            d.ellipse((x + dx - 3, 34 + (1 if f else 0), x + dx + 3, 42), fill=(255, 255, 255, 255))


DECOS2 = {'deco_bench': (dc_bench, '분홍 쿠션 벤치'), 'deco_swing': (dc_swing, '그네'), 'deco_picnic': (dc_picnic, '피크닉 돗자리'),
          'deco_mailbox': (dc_mailbox, '우체통'), 'deco_lamp': (dc_lamp, '가로등'), 'deco_flower_arch': (dc_arch, '꽃 아치'),
          'deco_duck_pond': (dc_duckpond, '오리 연못'), 'deco_rainbow': (dc_rainbow, '무지개 구름')}


def main():
    for sub in ('', '/pets', '/yard', '/decor'):
        os.makedirs(OUT + sub, exist_ok=True)
    man = {'pets': {}, 'yard': {}, 'decor': {}}
    F = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc', 16); TX = (90, 70, 60, 255)
    img = Image.new('RGBA', (1300, 2200), (250, 244, 232, 255)); dd = ImageDraw.Draw(img)
    dd.text((16, 8), '펫 성장: 아기 → 어린이 → 어른', fill=TX, font=F)
    y = 36
    for key, (fn, l, dk, name) in PETS.items():
        dd.text((16, y + 70), name.split(' (')[0], fill=TX, font=F)
        x = 170
        for stage, sc in STAGES:
            fr = render(grown(key, stage, sc), l, dk)
            for k, v in fr.items():
                strip(v).save(f'{OUT}/pets/{key}_{stage}_{k}.png')
            man['pets'][f'{key}_{stage}'] = {'frame': N, 'walk': 4, 'attack': 3, 'hit': 2, 'facing': 'left'}
            img.alpha_composite(fr['walk'][0].resize((N * 3, N * 3), Image.NEAREST), (x, y))
            x += N * 3 + 20
        y += N * 3 - 10
    # yard
    y += 10; dd.text((16, y), '펫 집 · 펫 마당 울타리 · 밥그릇', fill=TX, font=F); y += 28
    ph = pet_house(); ph.save(f'{OUT}/yard/pet_house.png'); man['yard']['pet_house'] = '48x48 펫 집'
    img.alpha_composite(ph.resize((192, 192), Image.NEAREST), (16, y))
    x = 230
    for k in ('h', 'v', 'gate'):
        fe = fence(k); fe.save(f'{OUT}/yard/fence_{k}.png'); man['yard'][f'fence_{k}'] = '32x32 울타리 (' + {'h': '가로', 'v': '세로', 'gate': '문'}[k] + ')'
        img.alpha_composite(fe.resize((128, 128), Image.NEAREST), (x, y + 30)); x += 140
    for k, food in (('bowl_food', True), ('bowl_water', False)):
        b = bowl(food); b.save(f'{OUT}/yard/{k}.png'); man['yard'][k] = '16x16 ' + ('밥그릇' if food else '물그릇')
        img.alpha_composite(b.resize((96, 96), Image.NEAREST), (x, y + 50)); x += 110
    y += 210
    dd.text((16, y), '꾸미기 건물 추가 8종', fill=TX, font=F); y += 28
    for i, (k, (fn, name)) in enumerate(DECOS2.items()):
        s, f0 = deco(fn); s.save(f'{OUT}/decor/{k}.png'); man['decor'][k] = name
        x = 16 + (i % 4) * 300; yy = y + (i // 4) * 240
        img.alpha_composite(f0.resize((192, 192), Image.NEAREST), (x, yy)); dd.text((x + 40, yy + 196), name, fill=TX, font=F)
    y += 2 * 240 + 10
    img.crop((0, 0, 1300, y)).convert('RGB').save(f'{OUT}/preview_petgrow.png')
    json.dump(man, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1); print('ok')


if __name__ == '__main__':
    main()
