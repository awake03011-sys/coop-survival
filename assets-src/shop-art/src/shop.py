"""Shop art: shop building, merchant (alpaca), star-candy coin, item icons."""
import os, json, math
from PIL import Image, ImageDraw, ImageFont
from ckit import render, strip, N, face, feet, EYE, HI, BL
from extras import outline_small

OUT = '/home/claude/cute/out/shop'


# ---------------- shop building 64x64, 2 frames ----------------
def shop(f):
    im = Image.new('RGBA', (64, 64), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle((6, 26, 58, 60), fill=(240, 220, 180, 255))
    for x in range(8, 58, 6):
        d.line([(x, 28), (x, 59)], fill=(225, 200, 160, 255))
    # striped awning
    for k in range(8):
        c = (255, 130, 160, 255) if k % 2 == 0 else (255, 255, 255, 255)
        d.polygon([(4 + k * 7, 18), (11 + k * 7, 18), (11 + k * 7, 28), (4 + k * 7, 28)], fill=c)
        d.pieslice((4 + k * 7, 24, 11 + k * 7, 32), 0, 180, fill=c)
    # roof
    d.polygon([(2, 18), (32, 2), (62, 18)], fill=(190, 110, 90, 255))
    d.polygon([(8, 16), (32, 5), (56, 16)], fill=(210, 130, 106, 255))
    # door + window with goods
    d.rounded_rectangle((26, 40, 38, 60), 4, fill=(150, 100, 70, 255)); d.point((35, 50), fill=(255, 220, 90, 255))
    d.rectangle((10, 36, 22, 48), fill=(170, 220, 255, 255)); d.rectangle((42, 36, 54, 48), fill=(170, 220, 255, 255))
    for x, c in ((13, (255, 110, 120)), (17, (120, 200, 255)), (45, (255, 200, 80)), (50, (180, 130, 240))):
        d.ellipse((x - 2, 42, x + 2, 47), fill=c + (255,))
    # hanging sign with coin, sways
    sw = 1 if f else -1
    d.line([(32, 5), (32 + sw, 11)], fill=(120, 90, 60, 255))
    d.ellipse((27 + sw, 10, 37 + sw, 20), fill=(255, 210, 60, 255)); d.ellipse((29 + sw, 12, 35 + sw, 18), fill=(255, 235, 140, 255))
    d.point((32 + sw, 15), fill=(230, 150, 40, 255))
    # crates outside
    d.rectangle((0, 50, 8, 60), fill=(190, 140, 90, 255)); d.line([(0, 55), (8, 55)], fill=(150, 100, 60, 255))
    d.ellipse((1, 46, 4, 50), fill=(255, 110, 120, 255)); d.ellipse((4, 46, 7, 50), fill=(255, 160, 80, 255))
    return outline_small(im)


# ---------------- merchant: alpaca with backpack (56 canvas via ckit) ----------------
def alpaca(d, im, st):
    w = (250, 240, 225, 255); w2 = (235, 220, 200, 255); bag = (160, 110, 80, 255)
    feet(d, (18, 30), 45, (200, 180, 160, 255), st, w=5, h=5)
    d.rounded_rectangle((30, 18, 46, 40), 4, fill=bag); d.rectangle((32, 22, 44, 26), fill=(130, 90, 60, 255))
    d.ellipse((36, 12, 44, 20), fill=(255, 130, 160, 255))  # bedroll
    d.ellipse((10, 22, 38, 46), fill=w)
    for x, y in ((14, 26), (30, 24), (22, 40), (34, 36)):
        d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=w2)
    # long neck + head
    d.rounded_rectangle((14, 10, 26, 32), 5, fill=w)
    d.ellipse((10, 4, 30, 22), fill=w)
    # curly tuft (small, same family colour)
    for x in (14, 18, 22):
        d.ellipse((x - 2, 1, x + 4, 7), fill=w2)
    # big floppy ears
    d.polygon([(11, 8), (4, 2), (7, 10)], fill=w2); d.polygon([(29, 8), (36, 2), (33, 10)], fill=w2)
    d.polygon([(10, 8), (6, 4), (8, 9)], fill=(255, 190, 200, 255)); d.polygon([(30, 8), (34, 4), (32, 9)], fill=(255, 190, 200, 255))
    # snout
    d.ellipse((13, 14, 27, 22), fill=(255, 248, 238, 255))
    face(d, im, 20, 12, gap=8, open_=st.open, mouth='o')
    d.line([(19, 16), (21, 16)], fill=(120, 90, 80, 255))
    # little scarf
    d.rectangle((12, 26, 28, 29), fill=(120, 190, 255, 255)); d.rectangle((14, 29, 17, 34), fill=(120, 190, 255, 255))
    # waving hoof on attack (greeting)
    if st.kind == 'attack':
        a = [2, 8, 4][st.i]
        d.line([(12, 32), (4, 30 - a)], fill=w, width=4)
        d.ellipse((1, 26 - a, 6, 31 - a), fill=(200, 180, 160, 255))


# ---------------- coin: 16x16 star candy, 4 spin frames ----------------
def coin(f, n=16):
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    wscale = [1.0, 0.6, 0.2, 0.6][f]
    cx, cy, R = n / 2 - 0.5, n / 2 - 0.5, n / 2 - 1.5
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5
        r = R if k % 2 == 0 else R * 0.5
        pts.append((cx + math.cos(a) * r * wscale, cy + math.sin(a) * r))
    d.polygon(pts, fill=(255, 205, 70, 255))
    inner = [(cx + (x - cx) * 0.55, cy + (y - cy) * 0.55) for x, y in pts]
    d.polygon(inner, fill=(255, 235, 150, 255))
    if f == 0:
        d.point((int(cx) - 1, int(cy) - 2), fill=(255, 255, 255, 255))
    return outline_small(im)


# ---------------- item icons 24x24 ----------------
def icon(draw):
    im = Image.new('RGBA', (24, 24), (0, 0, 0, 0)); draw(ImageDraw.Draw(im)); return outline_small(im)


def seed_pouch(c):
    def f(d):
        d.ellipse((4, 8, 20, 22), fill=(220, 190, 140, 255)); d.rectangle((8, 5, 16, 10), fill=(220, 190, 140, 255))
        d.line([(7, 9), (17, 9)], fill=(150, 100, 60, 255), width=2)
        draw_mini = {'carrot': lambda: (d.polygon([(10, 13), (14, 13), (12, 20)], fill=(255, 140, 50, 255)), d.line([(11, 13), (10, 11)], fill=(90, 170, 80, 255)), d.line([(13, 13), (14, 11)], fill=(90, 170, 80, 255))),
                     'berry': lambda: (d.polygon([(8, 13), (16, 13), (12, 20)], fill=(240, 70, 90, 255)), d.point((10, 15), fill=(255, 230, 120, 255)), d.point((13, 16), fill=(255, 230, 120, 255)), d.line([(10, 13), (14, 13)], fill=(90, 170, 80, 255))),
                     'sunflower': lambda: (d.ellipse((7, 11, 17, 21), fill=(255, 210, 60, 255)), d.ellipse((10, 14, 14, 18), fill=(140, 90, 50, 255)))}
        draw_mini[c]()
    return f


def potion(col, shape):
    def f(d):
        d.rectangle((10, 2, 14, 7), fill=(200, 150, 100, 255))
        d.ellipse((4, 7, 20, 23), fill=(220, 240, 255, 255))
        d.pieslice((5, 8, 19, 22), 0, 180, fill=col + (255,)); d.rectangle((5, 14, 19, 15), fill=col + (255,))
        d.point((8, 11), fill=(255, 255, 255, 255))
        if shape == 'heart':
            d.ellipse((9, 15, 12, 18), fill=(255, 255, 255, 255)); d.ellipse((12, 15, 15, 18), fill=(255, 255, 255, 255)); d.polygon([(9, 17), (15, 17), (12, 20)], fill=(255, 255, 255, 255))
        elif shape == 'bolt':
            d.polygon([(13, 14), (10, 18), (12, 18), (11, 21), (14, 17), (12, 17)], fill=(255, 255, 255, 255))
        else:
            d.polygon([(12, 14), (13, 17), (16, 17), (13, 19), (14, 22), (12, 20), (10, 22), (11, 19), (8, 17), (11, 17)], fill=(255, 255, 255, 255))
    return f


def cookie(d):
    d.ellipse((3, 3, 21, 21), fill=(220, 170, 110, 255))
    for x, y in ((8, 8), (15, 9), (10, 15), (16, 16)):
        d.ellipse((x - 1, y - 1, x + 1, y + 1), fill=(110, 70, 50, 255))
    d.polygon([(12, 11), (10, 13), (12, 15), (14, 13)], fill=(255, 130, 160, 255))


def jelly_treat(d):
    d.rounded_rectangle((4, 8, 20, 20), 4, fill=(150, 220, 255, 255)); d.rectangle((4, 8, 20, 11), fill=(255, 140, 170, 255))
    d.point((7, 13), fill=(255, 255, 255, 255)); d.ellipse((10, 4, 14, 8), fill=(240, 70, 90, 255))


def gift(d):
    d.rectangle((3, 9, 21, 22), fill=(170, 140, 255, 255)); d.rectangle((2, 7, 22, 11), fill=(190, 160, 255, 255))
    d.rectangle((11, 7, 13, 22), fill=(255, 210, 60, 255))
    d.ellipse((6, 2, 12, 8), outline=(255, 210, 60, 255), width=2); d.ellipse((12, 2, 18, 8), outline=(255, 210, 60, 255), width=2)
    d.text((7, 12), '?', fill=(255, 255, 255, 255))


def deco_box(d):
    d.rectangle((3, 9, 21, 22), fill=(190, 140, 90, 255)); d.line([(3, 15), (21, 15)], fill=(150, 100, 60, 255))
    for x, c in ((7, (255, 130, 160)), (12, (255, 220, 90)), (17, (130, 200, 255))):
        d.line([(x, 9), (x, 4)], fill=(90, 170, 80, 255)); d.ellipse((x - 2, 2, x + 2, 6), fill=c + (255,))


def scroll(d):
    d.rectangle((5, 5, 19, 19), fill=(250, 235, 200, 255))
    d.ellipse((3, 3, 7, 8), fill=(220, 190, 140, 255)); d.ellipse((17, 16, 21, 21), fill=(220, 190, 140, 255))
    d.polygon([(12, 7), (13, 10), (16, 10), (14, 12), (15, 15), (12, 13), (9, 15), (10, 12), (8, 10), (11, 10)], fill=(110, 170, 255, 255))


ITEMS = {
    'seed_carrot': (seed_pouch('carrot'), '당근 씨앗'),
    'seed_berry': (seed_pouch('berry'), '딸기 씨앗'),
    'seed_sunflower': (seed_pouch('sunflower'), '해바라기 씨앗'),
    'potion_heal': (potion((255, 110, 130), 'heart'), '하트 물약 (회복)'),
    'potion_speed': (potion((110, 180, 255), 'bolt'), '번개 물약 (빨라짐)'),
    'potion_power': (potion((255, 170, 70), 'star'), '별 물약 (강해짐)'),
    'pet_cookie': (cookie, '펫 쿠키 (펫 기분↑)'),
    'pet_jelly': (jelly_treat, '말랑 젤리 (펫 성장)'),
    'gift_hat': (gift, '깜짝 선물 (랜덤 모자)'),
    'deco_box': (deco_box, '꾸미기 상자 (랜덤 꾸미기)'),
    'teleport_scroll': (scroll, '귀환 두루마리 (마을로)'),
}


def main():
    for sub in ('', '/items'):
        os.makedirs(OUT + sub, exist_ok=True)
    s = Image.new('RGBA', (128, 64), (0, 0, 0, 0)); s.alpha_composite(shop(0), (0, 0)); s.alpha_composite(shop(1), (64, 0)); s.save(f'{OUT}/shop_building.png')
    fr = render(alpaca, (255, 255, 255, 255), (200, 180, 160, 255))
    for k, v in fr.items():
        strip(v).save(f'{OUT}/merchant_{k}.png')
    c16 = Image.new('RGBA', (64, 16), (0, 0, 0, 0)); c24 = Image.new('RGBA', (96, 24), (0, 0, 0, 0))
    for f in range(4):
        c16.alpha_composite(coin(f, 16), (f * 16, 0)); c24.alpha_composite(coin(f, 24), (f * 24, 0))
    c16.save(f'{OUT}/coin16.png'); c24.save(f'{OUT}/coin24.png')
    man = {'shop_building': '64x64 x2 (간판 흔들림), 2x2 타일', 'merchant': f'{N}x{N} walk4/attack3(인사)/hit2, 왼쪽을 봄',
           'coin16': '16x16 x4 회전', 'coin24': '24x24 x4 회전', 'items': {}}
    for k, (fn, name) in ITEMS.items():
        icon(fn).save(f'{OUT}/items/{k}.png'); man['items'][k] = name
    json.dump(man, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)

    F = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc', 16)
    img = Image.new('RGBA', (1200, 640), (250, 244, 232, 255)); d = ImageDraw.Draw(img); TX = (90, 70, 60, 255)
    d.text((16, 10), '상점 건물', fill=TX, font=F); img.alpha_composite(shop(0).resize((256, 256), Image.NEAREST), (16, 36))
    d.text((300, 10), '알파카 상인 (걷기 / 인사)', fill=TX, font=F)
    img.alpha_composite(fr['walk'][0].resize((N * 4, N * 4), Image.NEAREST), (290, 36)); img.alpha_composite(fr['attack'][1].resize((N * 4, N * 4), Image.NEAREST), (520, 36))
    d.text((770, 10), '별사탕 코인 (회전)', fill=TX, font=F)
    for f in range(4):
        img.alpha_composite(coin(f, 24).resize((96, 96), Image.NEAREST), (770 + f * 100, 60))
    d.text((16, 310), '상점 물건', fill=TX, font=F)
    for i, (k, (fn, name)) in enumerate(ITEMS.items()):
        x = 16 + (i % 6) * 195; y = 340 + (i // 6) * 150
        img.alpha_composite(icon(fn).resize((96, 96), Image.NEAREST), (x + 40, y))
        d.text((x, y + 100), name, fill=TX, font=F)
    img.convert('RGB').save(f'{OUT}/preview_shop.png'); print('ok')


if __name__ == '__main__':
    main()
