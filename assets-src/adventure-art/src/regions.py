"""Adventure mode art: region ground tiles, props, region trees, waystone, monster camp."""
import os, json, random, sys
sys.path.insert(0, '/home/claude/sprites/art')
from PIL import Image, ImageDraw, ImageFont
from kit import outline

OUT = '/home/claude/cute/out/adventure'
T = 32
OL = (60, 50, 70, 255)


def sq_outline(im, col=OL):
    n = max(im.size)
    big = Image.new('RGBA', (n, n), (0, 0, 0, 0)); big.alpha_composite(im, (0, 0))
    return outline(big, col).crop((0, 0) + im.size)


def hexc(h, a=255):
    return ((h >> 16) & 255, (h >> 8) & 255, h & 255, a)


def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (255,)


REG = {
    'meadow':  dict(base=(124, 197, 106), dots=[(150, 215, 120), (104, 176, 92)], spec=[(255, 240, 120), (255, 170, 190), (255, 255, 255)]),
    'forest':  dict(base=(79, 154, 74), dots=[(98, 172, 86), (62, 128, 62)], spec=[(170, 120, 80), (120, 190, 100)]),
    'hills':   dict(base=(176, 168, 120), dots=[(196, 188, 140), (150, 142, 100)], spec=[(130, 124, 110), (210, 204, 170)]),
    'swamp':   dict(base=(95, 127, 106), dots=[(112, 146, 118), (76, 104, 88)], spec=[(70, 110, 120), (150, 190, 120)]),
    'ashland': dict(base=(138, 106, 90), dots=[(156, 122, 104), (110, 84, 74)], spec=[(255, 140, 60), (80, 66, 62)]),
    'shadow':  dict(base=(90, 79, 114), dots=[(108, 96, 136), (72, 62, 94)], spec=[(190, 150, 255), (140, 230, 255)]),
}


def ground(rid, v):
    r = random.Random(hash((rid, v)) & 0xffff)
    p = REG[rid]
    im = Image.new('RGBA', (T, T), p['base'] + (255,)); d = ImageDraw.Draw(im)
    for _ in range(26):
        x, y = r.randrange(T), r.randrange(T)
        c = r.choice(p['dots'])
        d.point((x, y), fill=c + (255,)); d.point(((x + 1) % T, y), fill=c + (255,))
    for _ in range(v % 3):
        x, y = r.randrange(2, T - 2), r.randrange(2, T - 2)
        c = r.choice(p['spec'])
        if rid == 'meadow':
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                d.point((x + dx, y + dy), fill=c + (255,))
            d.point((x, y), fill=(255, 220, 90, 255))
        elif rid == 'ashland' and c[0] == 255:
            d.line([(x, y), (x + 3, y + 1), (x + 5, y)], fill=c + (255,))
        elif rid == 'shadow':
            d.point((x, y), fill=c + (255,)); d.point((x, y - 1), fill=(255, 255, 255, 255))
        elif rid == 'swamp' and v % 2:
            d.ellipse((x - 3, y - 2, x + 3, y + 2), fill=(70, 110, 120, 255)); d.point((x - 1, y - 1), fill=(150, 200, 210, 255))
        else:
            d.ellipse((x - 1, y - 1, x + 1, y + 1), fill=c + (255,))
    return im


# ---------------- props (small decorations, 32x32, walkable) ----------------
def prop(fn):
    im = Image.new('RGBA', (T, T), (0, 0, 0, 0)); fn(ImageDraw.Draw(im), im); return sq_outline(im)


def pr_flowers(d, im):
    for x, y, c in ((9, 20, (255, 130, 160)), (16, 15, (255, 220, 90)), (23, 21, (170, 140, 255))):
        d.line([(x, y), (x, y + 8)], fill=(90, 170, 80, 255))
        for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2)):
            d.ellipse((x + dx - 2, y + dy - 2, x + dx + 1, y + dy + 1), fill=c + (255,))
        d.point((x, y), fill=(255, 250, 200, 255))


def pr_mushrooms(d, im):
    for x, y, s in ((10, 22, 6), (20, 18, 8)):
        d.rectangle((x - 1, y, x + 1, y + 6), fill=(250, 235, 210, 255))
        d.pieslice((x - s, y - s // 2 - 2, x + s, y + s // 2 + 2), 180, 360, fill=(230, 120, 80, 255))
        d.point((x - 2, y - 3), fill=(255, 240, 230, 255)); d.point((x + 2, y - 2), fill=(255, 240, 230, 255))


def pr_pebbles(d, im):
    for x, y, w in ((8, 22, 7), (18, 20, 9), (24, 25, 5)):
        d.ellipse((x - w // 2, y - w // 3, x + w // 2, y + w // 3), fill=(150, 146, 140, 255))
        d.point((x - 1, y - 1), fill=(200, 196, 190, 255))


def pr_lily(d, im):
    d.ellipse((4, 14, 28, 28), fill=(80, 130, 140, 255))
    d.pieslice((8, 16, 22, 26), 30, 330, fill=(110, 180, 100, 255))
    d.ellipse((17, 17, 21, 21), fill=(255, 170, 200, 255)); d.point((19, 19), fill=(255, 240, 120, 255))
    for x in (24, 27):
        d.line([(x, 22), (x, 8)], fill=(120, 150, 80, 255)); d.ellipse((x - 1, 6, x + 1, 11), fill=(140, 100, 70, 255))


def pr_embers(d, im):
    d.polygon([(6, 26), (12, 18), (18, 24), (24, 16), (28, 26)], fill=(90, 74, 70, 255))
    for x, y in ((12, 21), (22, 20)):
        d.line([(x - 2, y + 2), (x, y), (x + 2, y + 2)], fill=(255, 140, 60, 255))
    for x, y in ((10, 10), (20, 6), (16, 13)):
        d.point((x, y), fill=(255, 200, 80, 255))


def pr_crystals(d, im):
    for x, h, c in ((10, 14, (170, 130, 255)), (17, 20, (140, 220, 255)), (24, 12, (200, 160, 255))):
        d.polygon([(x - 3, 28), (x, 28 - h), (x + 3, 28)], fill=c + (255,))
        d.line([(x - 1, 27), (x - 1, 30 - h)], fill=(255, 255, 255, 255))


PROPS = {'meadow': pr_flowers, 'forest': pr_mushrooms, 'hills': pr_pebbles, 'swamp': pr_lily, 'ashland': pr_embers, 'shadow': pr_crystals}


# ---------------- region trees (32x48, solid resource skins) ----------------
def tree(rid):
    im = Image.new('RGBA', (T, 48), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    trunk = (130, 90, 60, 255)
    if rid == 'meadow':
        d.rectangle((14, 30, 18, 44), fill=trunk)
        d.ellipse((4, 8, 28, 34), fill=(110, 190, 90, 255)); d.ellipse((8, 10, 20, 22), fill=(150, 215, 120, 255))
        for x, y in ((10, 24), (20, 16), (22, 28)):
            d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(255, 140, 160, 255))
    elif rid == 'forest':
        d.rectangle((14, 34, 18, 46), fill=trunk)
        for k, (w, y) in enumerate(((12, 4), (14, 14), (15, 24))):
            d.polygon([(16 - w, y + 14), (16, y), (16 + w, y + 14)], fill=shade((60, 140, 70), 1 - k * 0.08))
    elif rid == 'hills':
        d.rectangle((14, 28, 18, 44), fill=trunk)
        d.ellipse((6, 10, 26, 30), fill=(160, 170, 80, 255)); d.ellipse((10, 4, 22, 18), fill=(180, 190, 100, 255))
    elif rid == 'swamp':
        d.line([(16, 44), (15, 30), (17, 18)], fill=(110, 90, 70, 255), width=4)
        d.ellipse((2, 4, 30, 24), fill=(100, 140, 90, 255))
        for x in range(4, 30, 4):
            d.line([(x, 18), (x + (1 if x % 8 else -1), 34)], fill=(110, 150, 100, 255), width=2)
    elif rid == 'ashland':
        d.line([(16, 46), (16, 14)], fill=(70, 56, 52, 255), width=4)
        d.line([(16, 26), (8, 16), (6, 10)], fill=(70, 56, 52, 255), width=2); d.line([(16, 22), (24, 12), (27, 8)], fill=(70, 56, 52, 255), width=2)
        d.point((6, 9), fill=(255, 140, 60, 255)); d.point((27, 7), fill=(255, 140, 60, 255)); d.point((16, 13), fill=(255, 200, 80, 255))
    else:  # shadow crystal tree
        d.rectangle((14, 30, 18, 46), fill=(80, 64, 100, 255))
        d.polygon([(4, 30), (16, 2), (28, 30)], fill=(150, 110, 230, 255))
        d.polygon([(10, 28), (16, 10), (20, 28)], fill=(190, 160, 255, 255))
        d.line([(16, 6), (16, 26)], fill=(240, 220, 255, 255))
    return sq_outline(im)


# ---------------- waystone: 32x64, 4 frames (off, on0, on1, on2) ----------------
def waystone(on, f=0):
    im = Image.new('RGBA', (T, 64), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse((2, 54, 30, 63), fill=(150, 146, 160, 255))
    d.polygon([(8, 58), (6, 20), (16, 6), (26, 20), (24, 58)], fill=(170, 176, 196, 255))
    d.polygon([(10, 56), (9, 22), (16, 11), (16, 56)], fill=(196, 202, 220, 255))
    rune = (130, 200, 255, 255) if on else (120, 124, 140, 255)
    import math
    pts = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5
        rr = 8 if k % 2 == 0 else 3.5
        pts.append((16 + math.cos(a) * rr, 36 + math.sin(a) * rr))
    d.polygon(pts, fill=rune)
    d.arc((7, 26, 25, 46), 200, 340, fill=rune)
    im = sq_outline(im)
    if on:
        g = Image.new('RGBA', (T, 64), (0, 0, 0, 0)); gd = ImageDraw.Draw(g)
        for k in range(3):
            y = 50 - ((f * 6 + k * 14) % 44)
            x = 6 + (k * 9 + f * 3) % 22
            gd.line([(x - 1, y), (x + 1, y)], fill=(200, 240, 255, 255)); gd.line([(x, y - 1), (x, y + 1)], fill=(200, 240, 255, 255))
        gd.ellipse((10, 2 + (f % 2), 22, 8 + (f % 2)), fill=(170, 230, 255, 160))
        im.alpha_composite(g)
    return im


# ---------------- monster camp: 96x96, active 2 frames + cleared ----------------
def camp(state, f=0):
    im = Image.new('RGBA', (96, 96), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.ellipse((4, 54, 92, 94), fill=(150, 120, 90, 255)); d.ellipse((10, 58, 86, 90), fill=(170, 140, 104, 255))
    if state == 'active':
        # grumpy tent with patches + messy totem + flag
        d.polygon([(20, 78), (44, 30), (70, 78)], fill=(150, 90, 170, 255))
        d.polygon([(36, 78), (44, 54), (52, 78)], fill=(70, 50, 80, 255))
        d.rectangle((52, 60, 58, 66), fill=(230, 180, 90, 255)); d.rectangle((26, 66, 31, 71), fill=(120, 200, 230, 255))
        d.line([(44, 30), (44, 18)], fill=(110, 80, 60, 255), width=2)
        w = 2 if f else -2
        d.polygon([(45, 18), (60, 21 + w), (45, 26)], fill=(110, 90, 140, 255))
        # angry face on tent
        for ex in (39, 49):
            d.line([(ex - 2, 44), (ex + 2, 46)] if ex < 44 else [(ex - 2, 46), (ex + 2, 44)], fill=(40, 30, 50, 255))
            d.ellipse((ex - 1, 47, ex + 1, 49), fill=(40, 30, 50, 255))
        # totem of stacked grumpy faces
        for k, c in enumerate(((200, 120, 80), (230, 160, 90), (200, 120, 80))):
            y = 50 + k * 10
            d.rounded_rectangle((74, y, 86, y + 10), 3, fill=c + (255,))
            d.line([(77, y + 3), (79, y + 4)], fill=(40, 30, 50, 255)); d.line([(83, y + 4), (85, y + 3)], fill=(40, 30, 50, 255))
            d.line([(78, y + 7), (83, y + 7)], fill=(40, 30, 50, 255))
        d.polygon([(72, 50), (80, 42), (88, 50)], fill=(255, 210, 60, 255))
        # campfire with purple flame
        d.ellipse((10, 74, 24, 80), fill=(110, 80, 60, 255))
        h = 8 + f * 2
        d.polygon([(12, 76), (17, 76 - h), (22, 76)], fill=(190, 120, 255, 255)); d.polygon([(15, 76), (17, 70 - f), (19, 76)], fill=(240, 200, 255, 255))
    else:
        # cleared: tidy tent turned into flower picnic + heart flag
        d.polygon([(24, 78), (44, 40), (64, 78)], fill=(255, 190, 210, 255))
        d.polygon([(38, 78), (44, 60), (50, 78)], fill=(255, 240, 245, 255))
        d.line([(44, 40), (44, 24)], fill=(150, 110, 70, 255), width=2)
        d.polygon([(45, 24), (60, 28), (45, 32)], fill=(255, 120, 160, 255))
        d.ellipse((47, 26, 51, 30), fill=(255, 255, 255, 255))
        for x, y, c in ((16, 70, (255, 220, 90)), (72, 66, (170, 140, 255)), (80, 76, (255, 130, 160)), (26, 84, (130, 200, 255)), (66, 86, (255, 160, 100))):
            for dx, dy in ((-2, 0), (2, 0), (0, -2), (0, 2)):
                d.ellipse((x + dx - 2, y + dy - 2, x + dx + 2, y + dy + 2), fill=c + (255,))
            d.point((x, y), fill=(255, 250, 200, 255))
    return sq_outline(im)


def main():
    os.makedirs(OUT, exist_ok=True)
    for sub in ('ground', 'props', 'trees', 'landmarks'):
        os.makedirs(f'{OUT}/{sub}', exist_ok=True)
    man = {'tile': T, 'regions': {}}
    for rid in REG:
        sheet = Image.new('RGBA', (T * 4, T), (0, 0, 0, 0))
        for v in range(4):
            sheet.alpha_composite(ground(rid, v), (v * T, 0))
        sheet.save(f'{OUT}/ground/{rid}.png')
        prop(PROPS[rid]).save(f'{OUT}/props/{rid}_prop.png')
        tree(rid).save(f'{OUT}/trees/{rid}_tree.png')
        man['regions'][rid] = {'ground': f'ground/{rid}.png (4 variants 32x32)', 'prop': f'props/{rid}_prop.png', 'tree': f'trees/{rid}_tree.png (32x48)'}
    ws = Image.new('RGBA', (T * 4, 64), (0, 0, 0, 0))
    ws.alpha_composite(waystone(False), (0, 0))
    for f in range(3):
        ws.alpha_composite(waystone(True, f), ((f + 1) * T, 0))
    ws.save(f'{OUT}/landmarks/waystone.png')
    cs = Image.new('RGBA', (96 * 3, 96), (0, 0, 0, 0))
    cs.alpha_composite(camp('active', 0), (0, 0)); cs.alpha_composite(camp('active', 1), (96, 0)); cs.alpha_composite(camp('cleared'), (192, 0))
    cs.save(f'{OUT}/landmarks/monster_camp.png')
    man['landmarks'] = {'waystone': 'landmarks/waystone.png 32x64 x4: [0]=꺼짐, [1..3]=켜짐 반복',
                        'monster_camp': 'landmarks/monster_camp.png 96x96 x3: [0,1]=진지(반복), [2]=정복 후'}
    json.dump(man, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)

    # preview: each region a 5x4 patch with trees/props, plus landmarks
    F = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Black.ttc', 16)
    names = {'meadow': '마을 들판', 'forest': '속삭이는 숲', 'hills': '바위 언덕', 'swamp': '안개 늪', 'ashland': '잿빛 화산', 'shadow': '그림자 땅'}
    S = 2; pw, ph = 6 * T, 4 * T
    img = Image.new('RGBA', (3 * (pw * S + 16) + 16, 2 * (ph * S + 40) + 260 * 1 + 40), (250, 244, 232, 255)); dd = ImageDraw.Draw(img)
    for i, rid in enumerate(REG):
        patch = Image.new('RGBA', (pw, ph))
        r = random.Random(i)
        sheet = Image.open(f'{OUT}/ground/{rid}.png')
        for ty in range(4):
            for tx in range(6):
                v = r.randrange(4)
                patch.alpha_composite(sheet.crop((v * T, 0, v * T + T, T)), (tx * T, ty * T))
        patch.alpha_composite(Image.open(f'{OUT}/props/{rid}_prop.png'), (T * 1, T * 2))
        patch.alpha_composite(Image.open(f'{OUT}/props/{rid}_prop.png'), (T * 4, T * 3))
        tr = Image.open(f'{OUT}/trees/{rid}_tree.png')
        patch.alpha_composite(tr, (T * 3, T * 0 + 8)); patch.alpha_composite(tr, (T * 5, T * 1))
        x = 16 + (i % 3) * (pw * S + 16); y = 10 + (i // 3) * (ph * S + 40)
        dd.text((x, y), names[rid], fill=(90, 70, 60, 255), font=F)
        img.alpha_composite(patch.resize((pw * S, ph * S), Image.NEAREST), (x, y + 24))
    y = 10 + 2 * (ph * S + 40)
    dd.text((16, y), '순간이동 돌 (꺼짐 / 켜짐)          몬스터 진지 (진지 / 정복 후)', fill=(90, 70, 60, 255), font=F)
    img.alpha_composite(ws.resize((T * 4 * 3, 64 * 3), Image.NEAREST), (16, y + 30))
    img.alpha_composite(cs.crop((0, 0, 96, 96)).resize((192, 192), Image.NEAREST), (440, y + 30))
    img.alpha_composite(cs.crop((192, 0, 288, 96)).resize((192, 192), Image.NEAREST), (650, y + 30))
    img.convert('RGB').save(f'{OUT}/preview_adventure.png')
    print('ok')


if __name__ == '__main__':
    main()
