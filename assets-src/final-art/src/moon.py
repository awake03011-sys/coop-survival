"""Final boss: Sleepy Moon (잠꾸러기 달님), 3 phases + projectiles."""
import os, json, math
from PIL import Image, ImageDraw, ImageFont
from ckit import render, strip, N, EYE, HI, BL
from extras import outline_small

OUT = '/home/claude/cute/out/moon'
MOON = (255, 236, 150, 255); MOON2 = (245, 215, 110, 255); CRATER = (230, 196, 100, 255)
CAP = (110, 120, 220, 255); CAP2 = (150, 160, 240, 255); STAR = (255, 250, 200, 255)


def body(d, im, st, phase):
    """Crescent moon facing left, nightcap, face on the inner curve."""
    bob = [0, -1, 0, 1][st.i] if st.kind == 'walk' else 0
    # outer disc minus inner disc -> crescent
    d.ellipse((4, 4 + bob, 44, 44 + bob), fill=MOON)
    d.ellipse((22, 2 + bob, 56, 36 + bob), fill=(0, 0, 0, 0))
    # craters
    for x, y, r in ((10, 30, 3), (14, 14, 2), (12, 38, 2)):
        d.ellipse((x - r, y - r + bob, x + r, y + r + bob), fill=CRATER)
    # nightcap only on the top horn tip
    d.polygon([(14, 8 + bob), (22, 2 + bob), (30, 4 + bob), (40, 0 + bob), (34, 10 + bob), (24, 12 + bob)], fill=CAP)
    d.polygon([(30, 4 + bob), (40, 0 + bob), (36, 6 + bob)], fill=CAP2)
    d.ellipse((38, -3 + bob, 44, 3 + bob), fill=(255, 255, 255, 255))
    d.line([(14, 9 + bob), (25, 12 + bob)], fill=(255, 255, 255, 255), width=2)
    for x, y in ((22, 6), (30, 7)):
        d.point((x, y + bob), fill=STAR)
    # face along the inner edge (x ~ 14..20)
    ey = 20 + bob
    if phase == 1:  # sleeping
        d.arc((10, ey - 2, 16, ey + 2), 20, 160, fill=EYE)
        d.ellipse((8, ey + 4, 12, ey + 6), fill=BL)
        d.ellipse((13, ey + 9, 16, ey + 12), fill=EYE)  # tiny snoring mouth
        z = 4 + (st.i % 2) * 2
        for k, (x, y) in enumerate(((2, ey - 8), (-2, ey - 14), (-6, ey - 20))):
            s = 2 + k
            d.line([(x, y - z // 2), (x + s, y - z // 2), (x, y + s - z // 2), (x + s, y + s - z // 2)], fill=(200, 210, 255, 255))
    elif phase == 2:  # grumpy, half-open
        d.line([(9, ey - 3), (16, ey - 1)], fill=EYE)
        d.pieslice((10, ey - 2, 16, ey + 3), 0, 180, fill=EYE); d.point((12, ey), fill=HI)
        d.ellipse((8, ey + 4, 12, ey + 6), fill=BL)
        d.arc((11, ey + 8, 17, ey + 13), 200, 340, fill=EYE)
    else:  # furious full awake
        d.ellipse((9, ey - 3, 17, ey + 3), fill=(255, 255, 255, 255))
        d.ellipse((11, ey - 2, 15, ey + 2), fill=(255, 60, 80, 255)); d.point((12, ey - 1), fill=HI)
        d.line([(8, ey - 5), (17, ey - 2)], fill=EYE)
        d.polygon([(10, ey + 7), (18, ey + 7), (16, ey + 13), (12, ey + 13)], fill=EYE)
        for x in (12, 15):
            d.line([(x, ey + 7), (x, ey + 9)], fill=(255, 255, 255, 255))
        # orbiting angry stars
        for k in range(5):
            a = (k / 5 + st.i * 0.1) * 6.283
            x, y = 24 + math.cos(a) * 26, 24 + bob + math.sin(a) * 26
            d.polygon([(x, y - 3), (x + 1, y - 1), (x + 3, y), (x + 1, y + 1), (x, y + 3), (x - 1, y + 1), (x - 3, y), (x - 1, y - 1)], fill=(255, 200, 80, 255))
    # attack pose: casting glow at the lower horn
    if st.open > 0.6:
        c = [(180, 200, 255, 255), (255, 210, 120, 255), (255, 120, 140, 255)][phase - 1]
        d.ellipse((2, 34 + bob, 12, 44 + bob), fill=c)
        d.ellipse((5, 37 + bob, 9, 41 + bob), fill=(255, 255, 255, 255))


def phase_fn(p):
    return lambda d, im, st: body(d, im, st, p)


def proj(fn, n=24):
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0)); fn(ImageDraw.Draw(im), n); return outline_small(im)


def p_star(d, n):
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5; r = 10 if k % 2 == 0 else 4
        pts.append((12 + math.cos(a) * r, 12 + math.sin(a) * r))
    d.polygon(pts, fill=(255, 230, 110, 255)); d.point((11, 9), fill=(255, 255, 255, 255))


def p_zzz(d, n):
    d.ellipse((2, 2, 22, 22), fill=(190, 200, 255, 200))
    d.line([(7, 7), (16, 7), (7, 16), (16, 16)], fill=(90, 100, 200, 255), width=2)


def p_crescent(d, n):
    d.ellipse((2, 2, 22, 22), fill=(255, 240, 170, 255)); d.ellipse((8, 0, 26, 18), fill=(0, 0, 0, 0))


def p_pillow(d, n):
    d.rounded_rectangle((2, 6, 22, 18), 5, fill=(255, 255, 255, 255)); d.line([(6, 12), (18, 12)], fill=(220, 220, 240, 255))
    d.ellipse((10, 9, 14, 13), fill=(255, 170, 200, 255))


def p_meteor(d, n):
    d.line([(2, 2), (14, 14)], fill=(255, 190, 110, 255), width=5); d.line([(4, 4), (14, 14)], fill=(255, 235, 170, 255), width=2)
    d.ellipse((11, 11, 22, 22), fill=(255, 120, 90, 255)); d.ellipse((14, 14, 19, 19), fill=(255, 220, 140, 255))


def beam_segment():
    im = Image.new('RGBA', (32, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rectangle((0, 2, 31, 13), fill=(200, 215, 255, 170)); d.rectangle((0, 5, 31, 10), fill=(255, 255, 255, 230))
    return im


PROJ = {'proj_star': (p_star, '별 탄막'), 'proj_zzz': (p_zzz, '졸음 방울 (맞으면 잠깐 느려짐)'), 'proj_crescent': (p_crescent, '초승달 칼날 (부메랑)'),
        'proj_pillow': (p_pillow, '베개 폭탄 (터지면 넉백)'), 'proj_meteor': (p_meteor, '별똥별 (떨어지는 곳 예고)')}


def main():
    os.makedirs(OUT, exist_ok=True)
    man = {'boss': {}, 'proj': {}}
    S = 4
    sheets = {}
    for p, name in ((1, '1페이즈 쿨쿨 (잠든 채 탄막)'), (2, '2페이즈 뒤척뒤척 (반쯤 깸)'), (3, '3페이즈 버럭 (완전히 깸)')):
        fr = render(phase_fn(p), (255, 250, 210, 255), (200, 160, 80, 255), up=S)
        for k, v in fr.items():
            strip(v).save(f'{OUT}/moon_p{p}_{k}.png')
        man['boss'][f'moon_p{p}'] = {'name': name, 'frame': N * S, 'walk': 4, 'attack': 3, 'hit': 2, 'facing': 'left'}
        sheets[p] = fr
    for k, (fn, name) in PROJ.items():
        proj(fn).save(f'{OUT}/{k}.png'); man['proj'][k] = name
    beam_segment().save(f'{OUT}/proj_moonbeam.png'); man['proj']['proj_moonbeam'] = '달빛 광선 (가로로 이어 붙이는 32x16 조각)'
    json.dump(man, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)

    F = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc', 18)
    W, H = 1500, 880
    img = Image.new('RGBA', (W, H), (34, 36, 80, 255)); d = ImageDraw.Draw(img)
    for x, y in ((40, 600), (300, 640), (700, 620), (1100, 660), (1400, 600), (900, 40), (1300, 80)):
        d.point((x, y), fill=STAR)
    for i, p in enumerate((1, 2, 3)):
        x = 20 + i * 490
        d.text((x + 10, 10), man['boss'][f'moon_p{p}']['name'], fill=(255, 245, 200, 255), font=F)
        img.alpha_composite(sheets[p]['walk'][0].resize((448, 448), Image.NEAREST), (x, 30))
    d.text((20, 500), '공격 자세 (페이즈 1 · 2 · 3)', fill=(255, 245, 200, 255), font=F)
    for i, p in enumerate((1, 2, 3)):
        img.alpha_composite(sheets[p]['attack'][1].resize((224, 224), Image.NEAREST), (20 + i * 240, 520))
    d.text((760, 500), '기술', fill=(255, 245, 200, 255), font=F)
    for i, (k, (fn, name)) in enumerate(PROJ.items()):
        x = 760 + (i % 3) * 245; y = 530 + (i // 3) * 170
        img.alpha_composite(Image.open(f'{OUT}/{k}.png').resize((96, 96), Image.NEAREST), (x + 60, y))
        d.text((x, y + 100), name, fill=(255, 245, 200, 255), font=F)
    bm = beam_segment().resize((128, 64), Image.NEAREST)
    img.alpha_composite(bm, (760 + 2 * 245 + 20, 700)); img.alpha_composite(bm, (760 + 2 * 245 + 20 + 120, 700))
    d.text((760 + 2 * 245, 800), '달빛 광선', fill=(255, 245, 200, 255), font=F)
    img.convert('RGB').save(f'{OUT}/preview_moon.png'); print('ok')


if __name__ == '__main__':
    main()
