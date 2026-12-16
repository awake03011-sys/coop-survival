"""User's own character: 나비넥타이 여우 (gentleman fox), drawn in the game's pixel style. Faces LEFT."""
import os, json
from PIL import Image
from ckit import render, strip, N, feet, EYE, HI

OUT = '/home/claude/cute/out/gentfox'
os.makedirs(OUT, exist_ok=True)

FUR = (252, 232, 150, 255)
FUR2 = (236, 208, 112, 255)
EAR = (236, 70, 150, 255)
BROW = (130, 78, 40, 255)
NOSE = (30, 26, 36, 255)
TIE = (240, 90, 170, 255)
TIE2 = (255, 150, 200, 255)
KNOT = (255, 170, 40, 255)
SHIRT = (255, 255, 255, 255)
DOT = (70, 120, 230, 255)
WHISK = (40, 40, 60, 255)


def gentfox(d, im, st):
    smug = st.kind != 'hit'
    # body: white shirt with blue polka dots
    feet(d, (19, 31), 45, (70, 110, 210, 255), st, w=7)
    d.polygon([(14, 30), (36, 30), (38, 44), (12, 44)], fill=SHIRT)
    for x, y in ((17, 38), (24, 41), (31, 37), (27, 34), (20, 34), (34, 42)):
        d.rectangle((x - 1, y - 1, x, y), fill=DOT)
    # tail (back)
    d.polygon([(36, 36), (47, 28), (46, 40)], fill=FUR)
    d.polygon([(44, 30), (47, 28), (47, 33)], fill=(255, 255, 255, 255))
    # ears: tall, pointy, magenta inside
    d.polygon([(20, 14), (22, -3), (29, 12)], fill=FUR)
    d.polygon([(22, 11), (23, 1), (27, 11)], fill=EAR)
    d.polygon([(29, 12), (35, -2), (37, 14)], fill=FUR)
    d.polygon([(31, 11), (35, 2), (35, 12)], fill=EAR)
    # head (big rounded) + long snout to the left
    d.ellipse((14, 8, 40, 32), fill=FUR)
    d.polygon([(16, 16), (2, 23), (4, 26), (18, 28)], fill=FUR)
    d.ellipse((1, 22, 6, 27), fill=NOSE); im.putpixel((2, 23), HI)
    d.line([(16, 27), (24, 28)], fill=FUR2)  # jaw shade
    # smug mouth
    if st.open > 0.6:
        d.ellipse((12, 25, 16, 29), fill=EYE)
    elif smug:
        d.line([(14, 27), (17, 26)], fill=EYE)
    else:
        d.line([(13, 27), (17, 27)], fill=EYE)
    # thick brown eyebrows (one raised = smug)
    d.line([(20, 13), (25, 12)], fill=BROW, width=2)
    d.line([(28, 13), (33, 13 if smug else 11)], fill=BROW, width=2)
    # eyes: small vertical ovals
    for ex in (22, 30):
        if st.kind == 'hit':
            d.line([(ex - 1, 18), (ex + 1, 18)], fill=EYE)
        else:
            d.ellipse((ex - 1, 16, ex + 1, 20), fill=EYE)
    # blush
    d.ellipse((30, 22, 34, 24), fill=(255, 170, 190, 255))
    # whiskers lines near the snout tip (motion marks like the drawing)
    if st.kind == 'walk':
        for k in range(2):
            d.arc((-7 - k * 4, 19 - k * 2, 1 - k * 4, 31 + k * 2), 135, 225, fill=WHISK)
    # bow tie
    d.polygon([(18, 29), (24, 32), (18, 35)], fill=TIE)
    d.polygon([(32, 29), (26, 32), (32, 35)], fill=TIE)
    d.line([(19, 31), (22, 32)], fill=TIE2); d.line([(31, 31), (28, 32)], fill=TIE2)
    d.ellipse((23, 30, 27, 34), fill=KNOT)
    # paw: adjusting the bow tie (smug) / swinging when attacking
    a = int(st.open * 10)
    if st.kind == 'attack':
        d.line([(16, 36), (6 - a // 2, 30 - a)], fill=FUR, width=4)
        d.ellipse((2 - a // 2, 26 - a, 8 - a // 2, 32 - a), fill=FUR)
    else:
        d.line([(16, 38), (18, 33)], fill=FUR, width=4)
        d.ellipse((15, 31, 20, 36), fill=FUR)


if __name__ == '__main__':
    fr = render(gentfox, (255, 255, 255, 255), (214, 206, 230, 255))
    for k, v in fr.items():
        strip(v).save(f'{OUT}/gentfox_{k}.png')
    fr['walk'][0].resize((N * 4, N * 4), Image.NEAREST).save(f'{OUT}/gentfox_reveal_x4.png')
    json.dump({'gentfox': {'group': 'players', 'name': '나비넥타이 여우', 'frame': N, 'walk': 4, 'attack': 3,
                           'hit': 2, 'facing': 'left'}}, open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
    S = 4
    img = Image.new('RGBA', (9 * (N * S + 8) + 8, N * S + 16), (90, 140, 90, 255))
    x = 8
    for k in ('walk', 'attack', 'hit'):
        for f in fr[k]:
            img.alpha_composite(f.resize((N * S, N * S), Image.NEAREST), (x, 8)); x += N * S + 8
    img.convert('RGB').save(f'{OUT}/preview_gentfox.png')
    print('ok')
