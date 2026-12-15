"""Hidden character: 아기 달토끼 (baby moon rabbit). Faces LEFT like the other heroes."""
import os, json
from PIL import Image, ImageDraw, ImageFont
from ckit import render, strip, N, face, feet

OUT = '/home/claude/cute/out/hidden'
os.makedirs(OUT, exist_ok=True)

WT = (255, 253, 248, 255)
PK = (255, 186, 206, 255)
GD = (255, 214, 90, 255)
GD2 = (236, 168, 40, 255)
NV = (70, 76, 160, 255)
NV2 = (52, 56, 128, 255)
RB = [(255, 110, 120, 255), (255, 180, 80, 255), (255, 230, 90, 255), (120, 210, 130, 255),
      (110, 170, 255, 255), (180, 130, 240, 255)]
TK = (255, 236, 240, 255)   # rice cake
TK2 = (255, 196, 214, 255)


def moonbunny(d, im, st):
    sway = st.step
    # back ear (flopped, behind)
    d.ellipse((24 + sway, -2, 32 + sway, 20), fill=WT)
    d.ellipse((26 + sway, 2, 30 + sway, 16), fill=PK)
    # rainbow ribbon on back ear
    for k, c in enumerate(RB[:3]):
        d.line([(31 + sway, 8 + k), (36 + sway, 6 + k * 2)], fill=c, width=1)
    # tail puff
    d.ellipse((38, 30, 47, 39), fill=WT)
    feet(d, (16, 24, 32, 38), 45, WT, st, w=6)
    # body
    d.ellipse((12, 22, 42, 45), fill=WT)
    # starry navy cape
    d.polygon([(18, 24), (40, 26), (44, 40), (30, 42), (20, 36)], fill=NV)
    d.line([(18, 24), (40, 26)], fill=NV2, width=2)
    for x, y in ((30, 32), (37, 36), (26, 38)):
        d.point((x, y), fill=GD)
    # head
    d.ellipse((4, 8, 32, 33), fill=WT)
    # front ear (upright, slightly tilted)
    d.ellipse((10 - sway, -6, 18 - sway, 14), fill=WT)
    d.ellipse((12 - sway, -3, 16 - sway, 10), fill=PK)
    # crescent moon hairpin on forehead
    d.ellipse((18, 9, 26, 17), fill=GD)
    d.ellipse((20, 8, 28, 16), fill=WT)
    d.point((19, 12), fill=GD2)
    face(d, im, 14, 21, gap=8, open_=st.open)
    d.ellipse((3, 22, 7, 25), fill=PK)  # nose/snout
    # paw holding rice cake
    if st.kind == 'attack' and st.i == 1:
        # throwing: rice cake leaves the paw
        d.ellipse((4, 30, 10, 36), fill=WT)
        d.ellipse((-4, 22, 4, 29), fill=TK)
        d.arc((-4, 22, 4, 29), 200, 340, fill=TK2)
        for k in range(3):
            d.point((6 + k * 2, 26 - k), fill=GD)
    else:
        lift = 2 if st.kind == 'attack' and st.i == 0 else 0
        d.ellipse((6, 30 - lift, 12, 36 - lift), fill=WT)
        d.ellipse((2, 27 - lift, 10, 34 - lift), fill=TK)
        d.arc((2, 27 - lift, 10, 34 - lift), 200, 340, fill=TK2)
    # sparkles
    for x, y in ((42, 14), (4, 42)):
        d.line([(x - 2, y), (x + 2, y)], fill=GD)
        d.line([(x, y - 2), (x, y + 2)], fill=GD)


def tteok(n=12):
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse((1, 2, n - 2, n - 2), fill=(90, 60, 80, 255))
    d.ellipse((2, 3, n - 3, n - 3), fill=TK)
    d.arc((2, 3, n - 3, n - 3), 200, 340, fill=TK2)
    d.point((4, 5), fill=(255, 255, 255, 255))
    return im


if __name__ == '__main__':
    fr = render(moonbunny, (255, 255, 255, 255), (214, 206, 230, 255))
    for k, v in fr.items():
        strip(v).save(f'{OUT}/moonbunny_{k}.png')
    tteok().save(f'{OUT}/proj_tteok.png')
    # big portrait for the unlock reveal (x4 of walk frame 0)
    big = fr['walk'][0].resize((N * 4, N * 4), Image.NEAREST)
    big.save(f'{OUT}/moonbunny_reveal_x4.png')
    json.dump({'moonbunny': {'group': 'players', 'name': '아기 달토끼', 'frame': N, 'walk': 4, 'attack': 3,
                             'hit': 2, 'facing': 'left'}}, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
    # preview
    S = 4
    W = 9 * (N * S + 8) + 8
    img = Image.new('RGBA', (W, N * S + 16), (40, 38, 90, 255))
    x = 8
    for k in ('walk', 'attack', 'hit'):
        for f in fr[k]:
            img.alpha_composite(f.resize((N * S, N * S), Image.NEAREST), (x, 8))
            x += N * S + 8
    img.convert('RGB').save(f'{OUT}/preview_moonbunny.png')
    print('ok')
