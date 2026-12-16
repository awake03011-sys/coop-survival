"""Hidden character 3: 숨은 화가 (painter, a person in a beret). Faces LEFT like the other heroes.
Also draws the lottery easel (그림 복권 이젤) and a brush-stroke stamp."""
import os, json
from PIL import Image, ImageDraw
from ckit import render, strip, N, face, feet, EYE, HI

OUT = '/home/claude/cute/out/painter'
os.makedirs(OUT, exist_ok=True)

SKIN = (255, 224, 196, 255)
HAIR = (110, 72, 50, 255)
BERET = (214, 84, 126, 255)
BERET2 = (240, 120, 156, 255)
SMOCK = (255, 214, 96, 255)
STRIPE = (255, 250, 240, 255)
SHIRT = (170, 214, 160, 255)
WOOD = (196, 146, 92, 255)
WOOD2 = (150, 104, 62, 255)
PAINT = [(255, 120, 140, 255), (255, 196, 70, 255), (110, 200, 120, 255), (90, 160, 255, 255), (186, 130, 240, 255)]


def painter(d, im, st):
    sw = st.open  # brush swing
    # legs/shoes
    feet(d, (18, 30), 45, (70, 60, 70, 255), st, w=7, h=5)
    # smock body (striped shirt peeking at neck, paint splats)
    d.polygon([(13, 26), (35, 26), (37, 36), (11, 36)], fill=SHIRT)
    d.polygon([(14, 33), (34, 33), (38, 44), (10, 44)], fill=SMOCK)
    d.rectangle((17, 30, 31, 35), fill=SMOCK)
    d.line([(17, 30), (15, 26)], fill=SMOCK, width=2); d.line([(31, 30), (33, 26)], fill=SMOCK, width=2)
    d.point((18, 32), fill=(160, 110, 40, 255)); d.point((30, 32), fill=(160, 110, 40, 255))
    for (x, y), c in zip(((16, 34), (30, 38), (24, 41), (33, 31)), PAINT):
        d.ellipse((x - 2, y - 2, x + 1, y + 1), fill=c)
    # back arm holding palette
    d.ellipse((33, 28, 47, 38), fill=WOOD)
    for k, c in enumerate(PAINT[:4]):
        d.ellipse((35 + k * 3, 30 + (k % 2) * 3, 37 + k * 3, 32 + (k % 2) * 3), fill=c)
    d.ellipse((41, 34, 44, 37), fill=(0, 0, 0, 0))  # thumb hole
    # head
    d.ellipse((10, 6, 36, 30), fill=SKIN)
    # hair tufts at the back/side
    d.pieslice((22, 6, 38, 26), 270, 90, fill=HAIR)
    for cx, cy in ((33, 12), (36, 17), (34, 23), (10, 12), (8, 17)):
        d.ellipse((cx - 4, cy - 4, cx + 4, cy + 4), fill=HAIR)
    # beret (tilted, with the little stem)
    d.ellipse((8, 1, 36, 13), fill=BERET)
    d.ellipse((11, 2, 30, 9), fill=BERET2)
    d.line([(22, 1), (23, -2)], fill=BERET, width=2)
    face(d, im, 18, 19, gap=8, open_=0.0 if sw < 0.6 else 0.7)
    # paint smudge on the cheek
    d.point((12, 23), fill=PAINT[3])
    # brush arm (front)
    a = int(sw * 12)
    hx, hy = 10, 33
    bx, by = 2 - a // 2, 22 - a
    d.line([(hx, hy), (bx + 4, by + 6)], fill=SKIN, width=3)
    d.line([(bx + 4, by + 6), (bx, by)], fill=WOOD2, width=2)
    d.polygon([(bx - 2, by - 3), (bx + 2, by - 3), (bx + 1, by + 1), (bx - 1, by + 1)], fill=PAINT[int(sw * 4) % 5])
    if st.kind == 'attack' and st.i == 1:  # brush stroke trail
        for k, c in enumerate(PAINT):
            d.arc((-6, 4 + k, 18, 30 + k), 150, 250, fill=c)


def easel(scratched=False, size=64):
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    o = (60, 40, 30, 255)
    # legs
    d.line([(18, 62), (28, 10)], fill=o, width=5); d.line([(18, 62), (28, 10)], fill=WOOD, width=3)
    d.line([(46, 62), (36, 10)], fill=o, width=5); d.line([(46, 62), (36, 10)], fill=WOOD, width=3)
    d.line([(32, 60), (32, 30)], fill=o, width=5); d.line([(32, 60), (32, 30)], fill=WOOD2, width=3)
    d.rectangle((14, 44, 50, 47), fill=o); d.rectangle((15, 45, 49, 46), fill=WOOD)
    # canvas
    d.rectangle((12, 8, 52, 44), fill=o)
    d.rectangle((14, 10, 50, 42), fill=(250, 246, 236, 255))
    if not scratched:
        # covered in thick paint blobs (to be scratched)
        import random
        rng = random.Random(4)
        for _ in range(60):
            x, y = rng.randint(14, 48), rng.randint(10, 40)
            c = PAINT[rng.randint(0, 4)]
            d.ellipse((x - 3, y - 2, x + 3, y + 2), fill=c)
        # silver scratch panel in the middle
        d.rounded_rectangle((21, 18, 43, 34), radius=3, fill=(196, 200, 214, 255), outline=(150, 154, 170, 255))
        for k in range(4):
            d.line([(24 + k * 5, 31), (28 + k * 5, 21)], fill=(226, 230, 240, 255))
        d.point((40, 20), fill=(255, 255, 255, 255))
    else:
        # revealed: a star prize picture with scratch marks
        d.polygon([(32, 14), (35, 23), (45, 23), (37, 29), (40, 38), (32, 32), (24, 38), (27, 29), (19, 23), (29, 23)],
                  fill=(255, 214, 90, 255), outline=(220, 160, 40, 255))
        for x in (16, 47):
            d.line([(x, 12), (x + (2 if x < 30 else -2), 40)], fill=PAINT[0])
    # little beret hung on the easel top
    d.ellipse((24, 2, 40, 10), fill=BERET); d.line([(32, 2), (33, 0)], fill=BERET, width=2)
    return im


def stroke_stamp(size=96):
    """Rainbow brush stroke used when a summon is painted in."""
    im = Image.new('RGBA', (size, size // 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    for k, c in enumerate(PAINT):
        d.arc((4, 6 + k * 4, size - 4, size - 30 + k * 4), 200, 340, fill=c, width=4)
    return im


if __name__ == '__main__':
    fr = render(painter, (255, 255, 255, 255), (214, 206, 230, 255))
    for k, v in fr.items():
        strip(v).save(f'{OUT}/painter_{k}.png')
    fr['walk'][0].resize((N * 4, N * 4), Image.NEAREST).save(f'{OUT}/painter_reveal_x4.png')
    easel(False).save(f'{OUT}/easel_lottery.png')
    easel(True).save(f'{OUT}/easel_lottery_open.png')
    stroke_stamp().save(f'{OUT}/brush_stroke.png')
    json.dump({'painter': {'group': 'players', 'name': '숨은 화가', 'frame': N, 'walk': 4, 'attack': 3, 'hit': 2,
                           'facing': 'left'}}, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
    S = 4
    img = Image.new('RGBA', (9 * (N * S + 8) + 8 + 2 * (64 * 3 + 8), N * S + 16), (60, 110, 70, 255))
    x = 8
    for k in ('walk', 'attack', 'hit'):
        for f in fr[k]:
            img.alpha_composite(f.resize((N * S, N * S), Image.NEAREST), (x, 8)); x += N * S + 8
    for e in ('easel_lottery.png', 'easel_lottery_open.png'):
        img.alpha_composite(Image.open(f'{OUT}/{e}').resize((192, 192), Image.NEAREST), (x, 16)); x += 200
    img.convert('RGB').save(f'{OUT}/preview_painter.png')
    print('ok')
