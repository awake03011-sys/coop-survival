"""Pets (baby night visitors), cosmetic hats, decor buildings, emotes."""
from ckit import *
from PIL import Image, ImageDraw

RIB = (255, 120, 160, 255)


def collar(d, x0, x1, y):
    d.line([(x0, y), (x1, y)], fill=RIB, width=2)
    cx = (x0 + x1) // 2
    d.polygon([(cx - 3, y - 2), (cx, y + 1), (cx - 3, y + 3)], fill=RIB)
    d.polygon([(cx + 3, y - 2), (cx, y + 1), (cx + 3, y + 3)], fill=RIB)
    d.ellipse((cx - 1, y, cx + 1, y + 2), fill=(255, 220, 90, 255))


# ---------------- pets: small, drawn around (12..36, 20..46) ----------------
def p_jelly(d, im, st):
    c = (170, 110, 230, 255)
    d.ellipse((14, 24, 34, 44), fill=c); d.rectangle((14, 34, 34, 44), fill=c)
    for x in (14, 20, 26):
        d.ellipse((x, 41, x + 7, 46), fill=c)
    d.ellipse((17, 27, 22, 31), fill=(220, 190, 255, 255))
    face(d, im, 24, 33, gap=6, open_=st.open)
    collar(d, 17, 31, 43)


def p_squirrel(d, im, st):
    o = (200, 120, 70, 255); be = (250, 220, 180, 255)
    d.ellipse((28, 18, 42, 38), fill=o); d.ellipse((31, 22, 39, 34), fill=(220, 150, 90, 255))
    feet(d, (18, 26), 45, o, st, w=5, h=4)
    d.ellipse((12, 26, 32, 45), fill=o); d.ellipse((16, 32, 28, 45), fill=be)
    d.polygon([(14, 28), (15, 21), (19, 27)], fill=o); d.polygon([(24, 26), (28, 20), (29, 28)], fill=o)
    face(d, im, 21, 34, gap=6, open_=st.open)
    collar(d, 16, 28, 42)


def p_bat(d, im, st):
    f = (120, 120, 170, 255); w = (90, 90, 140, 255)
    fl = [-3, 0, 3, 0][st.i] if st.kind == 'walk' else 2
    d.polygon([(18, 32), (6, 24 + fl), (10, 34), (8, 38 + fl // 2), (18, 37)], fill=w)
    d.polygon([(30, 32), (42, 24 + fl), (38, 34), (40, 38 + fl // 2), (30, 37)], fill=w)
    d.ellipse((15, 24, 33, 42), fill=f)
    d.polygon([(17, 27), (16, 20), (21, 25)], fill=f); d.polygon([(27, 25), (32, 20), (31, 27)], fill=f)
    face(d, im, 24, 32, gap=6, mouth='fang', open_=st.open)
    collar(d, 19, 29, 41)


def p_shroom(d, im, st):
    cap = (230, 80, 90, 255); stem = (250, 235, 210, 255)
    feet(d, (21, 27), 46, stem, st, w=4, h=3)
    d.rounded_rectangle((18, 32, 30, 45), 4, fill=stem)
    d.pieslice((10, 20, 38, 44), 180, 360, fill=cap)
    for x, y in ((16, 27), (24, 24), (31, 28)):
        d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(255, 240, 240, 255))
    face(d, im, 24, 37, gap=5, mouth='o', blush=True, open_=st.open)
    collar(d, 19, 29, 44)


def p_cloud(d, im, st):
    c = (230, 236, 255, 255); c2 = (255, 255, 255, 255)
    fl = [0, -2, 0, -2][st.i] if st.kind == 'walk' else -1
    for box in ((10, 26 + fl, 24, 40 + fl), (18, 20 + fl, 32, 34 + fl), (24, 26 + fl, 38, 40 + fl), (14, 30 + fl, 34, 42 + fl)):
        d.ellipse(box, fill=c)
    d.ellipse((20, 23 + fl, 28, 29 + fl), fill=c2)
    face(d, im, 24, 33 + fl, gap=6, open_=st.open)
    for x in (16, 24, 32):  # little rain/sparkle drops
        d.line([(x, 44), (x, 46)], fill=(120, 190, 255, 255))


def p_yarn(d, im, st):
    y = (240, 130, 170, 255); y2 = (210, 90, 140, 255)
    for k, x in enumerate((14, 18, 30, 34)):
        off = st.step * (1 if k % 2 else -1)
        d.line([(x + (4 if x < 24 else -4), 38), (x + off, 34), (x - (3 if x < 24 else -3) + off, 46)], fill=(100, 70, 90, 255))
    d.ellipse((15, 26, 33, 44), fill=y)
    for a in range(0, 360, 60):
        d.arc((16, 27, 32, 43), a, a + 25, fill=y2)
    face(d, im, 24, 35, gap=6, open_=st.open)
    collar(d, 18, 30, 43)


PETS = {
    'pet_jelly': (p_jelly, (210, 170, 255, 255), (110, 60, 170, 255), '아기 젤리 (몸통박치기)'),
    'pet_squirrel': (p_squirrel, (230, 160, 110, 255), (130, 70, 40, 255), '아기 다람쥐 (도토리 주워 오기)'),
    'pet_bat': (p_bat, (170, 170, 220, 255), (60, 60, 100, 255), '아기 박쥐 (밤에 몬스터 알림)'),
    'pet_shroom': (p_shroom, (255, 130, 140, 255), (160, 40, 50, 255), '아기 버섯 (주인 회복)'),
    'pet_cloud': (p_cloud, (255, 255, 255, 255), (150, 160, 200, 255), '아기 구름 (농장에 비 내리기)'),
    'pet_yarn': (p_yarn, (255, 170, 200, 255), (160, 60, 100, 255), '아기 털실 (적 느리게)'),
}


# ---------------- cosmetic hats: 32x24 overlays, anchor = bottom center sits on head top ----------------
def hat_canvas():
    im = Image.new('RGBA', (32, 24), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def h_flower():
    im, d = hat_canvas()
    d.arc((2, 10, 30, 30), 200, 340, fill=(90, 170, 80, 255), width=3)
    for x, c in ((5, (255, 130, 160, 255)), (11, (255, 220, 90, 255)), (16, (170, 140, 255, 255)), (21, (255, 160, 100, 255)), (27, (130, 200, 255, 255))):
        y = 15 + abs(16 - x) // 4
        for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2)):
            d.ellipse((x + dx - 2, y + dy - 2, x + dx + 2, y + dy + 2), fill=c)
        d.point((x, y), fill=(255, 250, 200, 255))
    return im


def h_party():
    im, d = hat_canvas()
    d.polygon([(8, 22), (16, 2), (24, 22)], fill=(110, 190, 255, 255))
    for y, c in ((8, (255, 130, 160, 255)), (14, (255, 220, 90, 255)), (20, (255, 130, 160, 255))):
        w = (y - 2) * 8 // 20
        d.line([(16 - w, y), (16 + w, y)], fill=c, width=2)
    d.ellipse((13, 0, 19, 5), fill=(255, 220, 90, 255))
    return im


def h_crown():
    im, d = hat_canvas()
    d.polygon([(4, 22), (4, 10), (10, 16), (16, 4), (22, 16), (28, 10), (28, 22)], fill=(255, 210, 60, 255))
    d.rectangle((4, 18, 28, 22), fill=(240, 180, 40, 255))
    for x, c in ((10, (255, 90, 120, 255)), (16, (110, 190, 255, 255)), (22, (120, 220, 120, 255))):
        d.ellipse((x - 2, 18, x + 2, 22), fill=c)
    return im


def h_ribbon():
    im, d = hat_canvas()
    d.polygon([(16, 16), (4, 8), (4, 24)], fill=(255, 120, 160, 255))
    d.polygon([(16, 16), (28, 8), (28, 24)], fill=(255, 120, 160, 255))
    d.polygon([(16, 16), (6, 11), (6, 21)], fill=(255, 170, 200, 255))
    d.ellipse((12, 12, 20, 20), fill=(240, 90, 140, 255))
    return im


def h_witch():
    im, d = hat_canvas()
    d.polygon([(8, 20), (22, 20), (20, 4), (26, 0), (14, 6)], fill=(130, 90, 200, 255))
    d.ellipse((1, 17, 31, 24), fill=(110, 70, 180, 255))
    d.rectangle((8, 16, 22, 19), fill=(255, 200, 80, 255))
    d.point((24, 2), fill=(255, 230, 90, 255))
    return im


def h_chef():
    im, d = hat_canvas()
    for box in ((4, 2, 16, 14), (12, 0, 24, 12), (18, 4, 30, 16)):
        d.ellipse(box, fill=(255, 255, 255, 255))
    d.rectangle((7, 12, 25, 22), fill=(255, 255, 255, 255))
    d.line([(7, 18), (25, 18)], fill=(220, 220, 230, 255))
    return im


def h_sunglasses():
    im, d = hat_canvas()
    d.line([(2, 14), (30, 14)], fill=(40, 40, 50, 255), width=2)
    d.rounded_rectangle((3, 13, 14, 21), 3, fill=(40, 40, 60, 255)); d.rounded_rectangle((18, 13, 29, 21), 3, fill=(40, 40, 60, 255))
    d.line([(5, 15), (8, 15)], fill=(140, 200, 255, 255)); d.line([(20, 15), (23, 15)], fill=(140, 200, 255, 255))
    return im


def h_bear_ears():
    im, d = hat_canvas()
    d.arc((4, 12, 28, 32), 190, 350, fill=(140, 90, 60, 255), width=3)
    for x in (6, 26):
        d.ellipse((x - 6, 6, x + 6, 18), fill=(160, 110, 70, 255)); d.ellipse((x - 3, 9, x + 3, 15), fill=(255, 190, 200, 255))
    return im


HATS = {
    'hat_flower': (h_flower, '꽃 화관'), 'hat_party': (h_party, '파티 모자'), 'hat_crown': (h_crown, '보석 왕관'),
    'hat_ribbon': (h_ribbon, '분홍 리본'), 'hat_witch': (h_witch, '마법 모자'), 'hat_chef': (h_chef, '요리사 모자'),
    'hat_sunglasses': (h_sunglasses, '선글라스'), 'hat_bear_ears': (h_bear_ears, '곰돌이 귀'),
}


# ---------------- decor buildings: 48x48, 2 frames ----------------
def deco_canvas():
    im = Image.new('RGBA', (48, 48), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def d_flowerbed(f):
    im, d = deco_canvas()
    d.rounded_rectangle((2, 26, 46, 46), 6, fill=(150, 100, 70, 255)); d.rounded_rectangle((5, 28, 43, 42), 5, fill=(110, 75, 55, 255))
    cols = [(255, 130, 160, 255), (255, 220, 90, 255), (170, 140, 255, 255), (255, 160, 100, 255), (130, 200, 255, 255)]
    for i, x in enumerate(range(8, 44, 7)):
        sway = (1 if (i + f) % 2 else -1)
        top = 16 + (i % 2) * 4
        d.line([(x, 38), (x + sway, top)], fill=(90, 170, 80, 255), width=2)
        d.ellipse((x - 3, top + 4, x + 1, top + 8), fill=(110, 190, 90, 255))
        c = cols[i % len(cols)]
        for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2)):
            d.ellipse((x + sway + dx - 2, top + dy - 2, x + sway + dx + 2, top + dy + 2), fill=c)
        d.point((x + sway, top), fill=(255, 250, 200, 255))
    return im


def d_fountain(f):
    im, d = deco_canvas()
    d.ellipse((2, 28, 46, 46), fill=(180, 190, 210, 255)); d.ellipse((6, 30, 42, 42), fill=(110, 180, 255, 255))
    d.rectangle((20, 16, 28, 36), fill=(180, 190, 210, 255)); d.ellipse((14, 12, 34, 20), fill=(200, 210, 230, 255))
    d.ellipse((17, 13, 31, 18), fill=(130, 200, 255, 255))
    for k, (x, y) in enumerate(((24, 4), (16, 8), (32, 8), (12, 24), (36, 24))):
        yy = y + (2 if (k + f) % 2 else 0)
        d.ellipse((x - 2, yy - 2, x + 2, yy + 2), fill=(190, 230, 255, 255))
    d.point((14 + f * 18, 34), fill=(255, 255, 255, 255))
    return im


def d_flag(f):
    im, d = deco_canvas()
    d.ellipse((14, 40, 30, 46), fill=(120, 110, 100, 255))
    d.line([(20, 4), (20, 44)], fill=(150, 110, 70, 255), width=3)
    d.ellipse((17, 1, 23, 7), fill=(255, 220, 90, 255))
    w = 2 if f else -2
    d.polygon([(22, 8), (44, 10 + w), (42, 18), (44, 26 - w), (22, 24)], fill=(255, 130, 160, 255))
    d.polygon([(28, 12), (31, 15), (28, 18), (25, 15)], fill=(255, 255, 255, 255))
    return im


def d_lanterns(f):
    im, d = deco_canvas()
    d.line([(4, 6), (4, 46)], fill=(150, 110, 70, 255), width=3); d.line([(44, 6), (44, 46)], fill=(150, 110, 70, 255), width=3)
    d.arc((4, -6, 44, 22), 20, 160, fill=(90, 80, 70, 255))
    for k, (x, c) in enumerate(((12, (255, 130, 160, 255)), (24, (255, 220, 90, 255)), (36, (130, 200, 255, 255)))):
        y = 14 + (2 if x == 24 else 0)
        glow = 2 if (k + f) % 2 else 1
        d.ellipse((x - 4 - glow, y - glow, x + 4 + glow, y + 9 + glow), fill=c[:3] + (90,))
        d.ellipse((x - 4, y, x + 4, y + 9), fill=c); d.point((x - 1, y + 3), fill=(255, 255, 255, 255))
    return im


DECOS = {'deco_flowerbed': (d_flowerbed, '꽃밭'), 'deco_fountain': (d_fountain, '분수'),
         'deco_flag': (d_flag, '분홍 깃발'), 'deco_lanterns': (d_lanterns, '등불 줄')}


# ---------------- emotes: 24x24 ----------------
def emote(kind):
    im = Image.new('RGBA', (24, 24), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, 23, 19), 6, fill=(255, 255, 255, 255)); d.polygon([(6, 19), (10, 19), (6, 23)], fill=(255, 255, 255, 255))
    if kind == 'heart':
        d.ellipse((5, 4, 12, 11), fill=(255, 100, 140, 255)); d.ellipse((11, 4, 18, 11), fill=(255, 100, 140, 255)); d.polygon([(5, 8), (18, 8), (11.5, 16)], fill=(255, 100, 140, 255))
    elif kind == 'help':
        d.rectangle((10, 3, 13, 11), fill=(240, 80, 80, 255)); d.rectangle((10, 13, 13, 16), fill=(240, 80, 80, 255))
    elif kind == 'gather':
        d.polygon([(11, 3), (19, 10), (14, 10), (14, 16), (8, 16), (8, 10), (3, 10)], fill=(110, 190, 255, 255))
    elif kind == 'good':
        d.rectangle((5, 9, 9, 16), fill=(255, 200, 120, 255)); d.polygon([(9, 9), (12, 3), (15, 4), (14, 9), (18, 9), (18, 16), (9, 16)], fill=(255, 200, 120, 255))
    elif kind == 'laugh':
        d.ellipse((3, 2, 20, 18), fill=(255, 220, 90, 255)); d.arc((7, 5, 11, 9), 200, 340, fill=EYE); d.arc((13, 5, 17, 9), 200, 340, fill=EYE); d.pieslice((7, 8, 16, 16), 0, 180, fill=EYE)
    elif kind == 'sleepy':
        for x, y, s in ((6, 12, 6), (11, 7, 5), (16, 3, 4)):
            d.line([(x, y), (x + s, y), (x, y + s), (x + s, y + s)], fill=(140, 120, 200, 255), width=1)
    return outline_small(im)


def outline_small(im):
    from kit import outline
    n = max(im.size)
    big = Image.new('RGBA', (n, n), (0, 0, 0, 0)); big.alpha_composite(im, (0, 0))
    return outline(big, (60, 50, 70, 255)).crop((0, 0) + im.size)


EMOTES = {'emote_heart': '하트', 'emote_help': '도와줘', 'emote_gather': '여기 모여', 'emote_good': '좋아', 'emote_laugh': '하하', 'emote_sleepy': '졸려'}
