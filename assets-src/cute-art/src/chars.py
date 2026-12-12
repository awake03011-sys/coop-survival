from ckit import *

W = (255, 255, 255, 255)

# ======================= HEROES =======================
def hedgehog(d, im, st):  # warrior
    sp = (110, 70, 50, 255); be = (246, 220, 180, 255)
    feet(d, (17, 31), 44, sp, st)
    for x in range(10, 40, 4):
        d.polygon([(x, 20), (x + 3, 8 + (x % 3)), (x + 6, 20)], fill=sp)
    d.ellipse((8, 14, 40, 44), fill=sp); d.ellipse((12, 18, 36, 44), fill=be)
    d.ellipse((12, 4, 36, 18), fill=(150, 100, 50, 255)); d.rectangle((12, 12, 36, 16), fill=(120, 80, 40, 255))
    d.line([(24, 4), (24, 1)], fill=(90, 60, 30, 255), width=2)
    face(d, im, 24, 28, open_=st.open)
    a = int(st.open * 14)
    d.line([(12, 36), (2 + a // 3, 18 + a)], fill=(150, 110, 60, 255), width=3)
    d.ellipse((8, 32, 14, 38), fill=be)


def fox(d, im, st):  # hunter
    o = (240, 140, 60, 255); wt = (255, 240, 225, 255); g = (90, 170, 90, 255)
    feet(d, (18, 30), 44, o, st)
    d.polygon([(36, 34), (47, 26), (44, 38)], fill=o); d.polygon([(43, 28), (47, 26), (46, 31)], fill=wt)
    d.polygon([(10, 10), (14, 0), (20, 12)], fill=o); d.polygon([(28, 12), (34, 0), (38, 10)], fill=o)
    d.ellipse((10, 8, 38, 34), fill=o); d.polygon([(14, 24), (24, 34), (34, 24), (24, 30)], fill=wt)
    d.polygon([(10, 30), (38, 30), (40, 42), (8, 42)], fill=g)
    face(d, im, 24, 22, open_=st.open)
    pull = int(st.open * 4)
    d.arc((0, 20, 12, 46), 90, 270, fill=(150, 100, 60, 255), width=2)
    d.line([(6, 21), (6 + pull, 33), (6, 45)], fill=(240, 240, 240, 255))
    if st.kind == 'attack' and st.i == 1:
        d.line([(0, 33), (-6, 33)], fill=(240, 240, 240, 255))


def beaver(d, im, st):  # builder
    b = (150, 100, 70, 255); be = (230, 200, 160, 255); y = (250, 210, 60, 255)
    d.ellipse((32, 30, 47, 46), fill=(110, 70, 50, 255))
    for yy in (34, 38, 42):
        d.line([(34, yy), (45, yy)], fill=(90, 56, 40, 255))
    feet(d, (17, 31), 44, b, st)
    d.ellipse((10, 12, 38, 40), fill=b); d.ellipse((16, 22, 32, 40), fill=be)
    d.pieslice((10, 4, 38, 24), 180, 360, fill=y); d.rectangle((8, 13, 40, 16), fill=(230, 180, 40, 255))
    face(d, im, 24, 24, mouth='o', open_=st.open); d.rectangle((22, 30, 26, 33), fill=W)
    a = int(st.open * 10)
    d.line([(10, 34), (4, 24 + a)], fill=(140, 100, 60, 255), width=2)
    d.rectangle((0, 20 + a, 9, 25 + a), fill=(150, 150, 160, 255))


def frog(d, im, st):  # gatherer
    g = (120, 200, 110, 255); lg = (200, 240, 180, 255)
    feet(d, (16, 30), 44, g, st, w=9)
    d.ellipse((10, 8, 22, 20), fill=g); d.ellipse((26, 8, 38, 20), fill=g)
    d.ellipse((8, 12, 40, 40), fill=g); d.ellipse((14, 24, 34, 40), fill=lg)
    d.polygon([(12, 6), (24, 0), (36, 6), (24, 9)], fill=(80, 160, 70, 255))
    for ex in (16, 32):
        d.ellipse((ex - 3, 11, ex + 2, 16), fill=EYE); im.putpixel((ex - 1, 12), HI)
    d.ellipse((10, 19, 14, 21), fill=BL); d.ellipse((34, 19, 38, 21), fill=BL)
    if st.open > 0.6:
        d.ellipse((21, 18, 27, 24), fill=EYE)
    else:
        d.arc((20, 16, 28, 24), 20, 160, fill=EYE)
    d.rectangle((2, 30, 14, 40), fill=(190, 140, 80, 255)); d.arc((2, 24, 14, 36), 180, 360, fill=(150, 100, 50, 255), width=2)
    for x, c in ((5, (230, 60, 70, 255)), (10, (250, 200, 60, 255))):
        d.ellipse((x - 2, 27, x + 2, 31), fill=c)


def unicorn(d, im, st):  # daughter's class: rainbow unicorn mage
    wt = (255, 250, 252, 255); pk = (255, 190, 220, 255)
    RB = [(255, 110, 120, 255), (255, 180, 80, 255), (255, 230, 90, 255), (120, 210, 130, 255), (110, 170, 255, 255), (180, 130, 240, 255)]
    feet(d, (16, 26, 32, 40), 45, wt, st, w=5)
    d.ellipse((12, 22, 44, 44), fill=wt)
    for k, c in enumerate(RB):  # rainbow tail
        d.line([(42, 26 + k), (47, 20 + k * 2)], fill=c, width=2)
    d.ellipse((4, 8, 30, 32), fill=wt)
    for k, c in enumerate(RB):  # mane
        d.arc((14 + k, 4 + k, 38 - k, 30 - k), 260, 360, fill=c, width=2)
    d.polygon([(12, 10), (16, -2), (19, 10)], fill=(255, 220, 90, 255))
    d.line([(14, 6), (18, 7)], fill=(240, 180, 40, 255)); d.line([(14, 3), (17, 4)], fill=(240, 180, 40, 255))
    face(d, im, 15, 20, gap=8, open_=st.open)
    d.ellipse((4, 24, 10, 30), fill=pk)
    if st.open > 0.6:
        for k, c in enumerate(RB):
            d.line([(14, 1 + k), (0, -6 + k * 3)], fill=c)
    for x, y in ((40, 14), (6, 40)):
        d.line([(x - 2, y), (x + 2, y)], fill=(255, 230, 90, 255)); d.line([(x, y - 2), (x, y + 2)], fill=(255, 230, 90, 255))


# ======================= NIGHT VISITORS (normal) =======================
def sock(d, im, st):  # zombie: slow, tough
    c = (235, 240, 250, 255); s = (120, 180, 230, 255)
    b = st.step
    d.polygon([(14 + b, 6), (34 + b, 6), (34, 30), (44, 34), (42, 44), (16, 42), (14, 30)], fill=c)
    for y in (12, 20):
        d.rectangle((14 + b, y, 34 + b, y + 3), fill=s)
    face(d, im, 24, 28, mouth='o', open_=st.open)
    if st.open > 0.4:
        d.line([(14, 32), (6, 28)], fill=c, width=3)


def squirrel(d, im, st):  # wolf: fast acorn thief
    o = (200, 120, 70, 255); be = (250, 220, 180, 255)
    d.ellipse((26, 6, 46, 34), fill=o); d.ellipse((30, 10, 42, 28), fill=(220, 150, 90, 255))
    feet(d, (14, 26), 44, o, st)
    d.ellipse((8, 18, 32, 44), fill=o); d.ellipse((12, 26, 28, 44), fill=be)
    d.polygon([(10, 20), (12, 10), (17, 18)], fill=o); d.polygon([(22, 16), (27, 8), (28, 19)], fill=o)
    face(d, im, 18, 28, gap=7, mouth='fang', open_=st.open)
    d.ellipse((2, 34, 10, 42), fill=(160, 100, 50, 255)); d.pieslice((2, 31, 10, 39), 180, 360, fill=(110, 70, 40, 255))


def raccoon(d, im, st):  # skeleton archer: slingshot raccoon
    g = (140, 140, 150, 255); dk = (70, 70, 80, 255); wt = (240, 240, 240, 255)
    d.ellipse((32, 28, 46, 40), fill=g)
    for x in (36, 41):
        d.line([(x, 29), (x, 39)], fill=dk, width=2)
    feet(d, (18, 30), 44, dk, st)
    d.ellipse((10, 18, 38, 44), fill=g); d.ellipse((16, 28, 32, 44), fill=wt)
    d.ellipse((10, 6, 38, 30), fill=g)
    d.polygon([(12, 10), (12, 2), (18, 8)], fill=g); d.polygon([(30, 8), (36, 2), (36, 10)], fill=g)
    d.rectangle((12, 14, 36, 20), fill=dk)
    face(d, im, 24, 17, mouth='fang', open_=st.open)
    pull = int(st.open * 4)
    d.line([(8, 30), (6, 40)], fill=(150, 100, 60, 255), width=2)
    d.line([(6, 30), (3, 24)], fill=(150, 100, 60, 255), width=2); d.line([(9, 30), (11, 24)], fill=(150, 100, 60, 255), width=2)
    d.line([(3, 24), (7 + pull, 28), (11, 24)], fill=(200, 80, 80, 255))
    if not (st.kind == 'attack' and st.i == 1):
        d.ellipse((5 + pull, 26, 9 + pull, 30), fill=(200, 60, 60, 255))


def rockbear(d, im, st):  # troll: rock bear (siege)
    st_ = (150, 140, 150, 255); dk = (110, 100, 112, 255)
    feet(d, (14, 34), 45, dk, st, w=9, h=6)
    d.ellipse((6, 12, 44, 46), fill=st_)
    d.ellipse((6, 6, 16, 16), fill=st_); d.ellipse((34, 6, 44, 16), fill=st_)
    for a, b in (((14, 30), (20, 34)), ((30, 18), (36, 22)), ((34, 34), (40, 36))):
        d.line([a, b], fill=dk)
    face(d, im, 22, 24, mouth='grump', eyes='angry', open_=st.open)
    a = int(st.open * 12)
    d.ellipse((0, 26 - a, 12, 38 - a), fill=dk)


def balloonbat(d, im, st):  # bomb bat
    bl = (255, 120, 140, 255); w = (110, 90, 140, 255)
    f = [-4, 0, 4, 0][st.i] if st.kind == 'walk' else 2
    d.line([(24, 40), (22, 47)], fill=(120, 120, 120, 255))
    d.polygon([(14, 22), (2, 14 + f), (6, 26), (2, 32 + f // 2), (14, 30)], fill=w)
    d.polygon([(34, 22), (46, 14 + f), (42, 26), (46, 32 + f // 2), (34, 30)], fill=w)
    r = 2 + int(st.open * 3)
    d.ellipse((12 - r, 10 - r, 36 + r, 40 + r), fill=bl)
    d.ellipse((16, 14, 22, 20), fill=(255, 200, 210, 255))
    face(d, im, 24, 26, mouth='o', open_=st.open, blush=False)
    d.polygon([(22, 40 + r), (26, 40 + r), (24, 43 + r)], fill=bl)


def mole(d, im, st):  # mole: goggles digger
    b = (120, 90, 100, 255); pk = (255, 170, 180, 255)
    d.ellipse((4, 34, 44, 47), fill=(150, 110, 80, 255))
    d.ellipse((8, 10, 40, 42), fill=b)
    d.ellipse((14, 14, 22, 22), fill=(200, 220, 240, 255)); d.ellipse((26, 14, 34, 22), fill=(200, 220, 240, 255))
    d.line([(8, 18), (40, 18)], fill=(80, 60, 70, 255))
    d.ellipse((16, 16, 20, 20), fill=EYE); d.ellipse((28, 16, 32, 20), fill=EYE)
    d.ellipse((20, 24, 28, 30), fill=pk); d.arc((20, 28, 28, 34), 20, 160, fill=EYE)
    a = st.step * 2 + int(st.open * 6)
    for x in (6 - a, 38 + a):
        d.ellipse((x - 4, 30, x + 4, 38), fill=pk)
        for k in (-2, 0, 2):
            d.line([(x + k, 37), (x + k, 40)], fill=W)


def yarnspider(d, im, st):  # spider: yarn ball
    y = (240, 130, 170, 255); y2 = (210, 90, 140, 255)
    for k, x in enumerate((8, 14, 34, 40)):
        off = st.step * (1 if k % 2 else -1) * 2
        d.line([(x + (6 if x < 24 else -6), 30), (x + off, 24), (x - (4 if x < 24 else -4) + off, 46)], fill=(100, 70, 90, 255), width=2)
    d.ellipse((10, 14, 38, 42), fill=y)
    for a in range(0, 360, 45):
        d.arc((12, 16, 36, 40), a, a + 25, fill=y2)
    d.arc((14, 18, 34, 38), 200, 300, fill=y2)
    face(d, im, 24, 28, mouth='fang', open_=st.open)
    d.line([(36, 18), (44, 8)], fill=y)


def potato(d, im, st):  # shield knight: potato with pot-lid shield
    p = (210, 170, 110, 255); pd = (170, 130, 80, 255)
    feet(d, (18, 30), 45, pd, st)
    d.ellipse((12, 8, 40, 44), fill=p)
    for x, y in ((30, 14), (34, 30), (20, 38)):
        d.point((x, y), fill=pd); d.point((x + 1, y), fill=pd)
    d.pieslice((14, 2, 38, 20), 180, 360, fill=(170, 170, 185, 255)); d.rectangle((24, 1, 27, 4), fill=(120, 120, 130, 255))
    face(d, im, 28, 24, mouth='grump', eyes='angry', open_=st.open)
    sx = 0 if st.kind != 'attack' else [0, -4, -1][st.i]
    d.ellipse((2 + sx, 18, 18 + sx, 42), fill=(160, 160, 175, 255))
    d.ellipse((5 + sx, 21, 15 + sx, 39), fill=(190, 190, 205, 255))
    d.rectangle((8 + sx, 28, 12 + sx, 32), fill=(120, 120, 130, 255))


def mushroom(d, im, st):  # shaman: sleepy healer mushroom
    cap = (230, 80, 90, 255); stem = (250, 235, 210, 255)
    feet(d, (19, 29), 45, stem, st, w=5)
    d.rounded_rectangle((16, 24, 32, 44), 5, fill=stem)
    d.pieslice((4, 6, 44, 40), 180, 360, fill=cap)
    for x, y in ((14, 14), (26, 10), (34, 18), (20, 20)):
        d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(255, 240, 240, 255))
    face(d, im, 24, 32, gap=6, eyes='sleepy', mouth='o', open_=st.open)
    if st.open > 0.4:
        for x, y in ((6, 8), (40, 6), (24, 0)):
            d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(150, 255, 150, 255))


def jelly(d, im, st):  # slime: grumpy jelly (splits)
    c = (170, 110, 230, 255)
    d.ellipse((8, 14, 40, 44), fill=c); d.rectangle((8, 30, 40, 44), fill=c)
    for x in (10, 18, 26, 34):
        d.ellipse((x, 40, x + 6, 46), fill=c)
    d.ellipse((14, 18, 22, 24), fill=(220, 190, 255, 255))
    face(d, im, 24, 30, mouth='grump', open_=st.open)


def puffbat(d, im, st):  # giant bat
    f = (120, 120, 170, 255); w = (90, 90, 140, 255)
    fl = [-5, 0, 5, 0][st.i] if st.kind == 'walk' else [-4, 5, 0][min(st.i, 2)]
    d.polygon([(16, 24), (0, 14 + fl), (4, 26), (2, 34 + fl // 2), (14, 30)], fill=w)
    d.polygon([(32, 24), (48, 14 + fl), (44, 26), (46, 34 + fl // 2), (34, 30)], fill=w)
    d.ellipse((12, 14, 36, 38), fill=f)
    d.polygon([(14, 18), (12, 8), (20, 14)], fill=f); d.polygon([(28, 14), (36, 8), (34, 18)], fill=f)
    face(d, im, 24, 26, mouth='fang', open_=st.open)


# ======================= BOSSES (drawn at 48, upscaled x2) =======================
def boss_bear(d, im, st):  # golem: big rock bear king
    rockbear(d, im, st)
    d.polygon([(14, 10), (16, 2), (20, 8), (24, 0), (28, 8), (32, 2), (34, 10)], fill=(255, 210, 60, 255))
    for x in (19, 24, 29):
        d.point((x, 7), fill=(255, 90, 110, 255))


def witchcat(d, im, st):  # lich: witch cat
    b = (60, 50, 80, 255); hat = (110, 70, 170, 255)
    feet(d, (18, 30), 45, b, st)
    d.ellipse((34, 26, 46, 34), fill=b); d.ellipse((40, 18, 47, 28), fill=b)
    d.ellipse((10, 18, 38, 46), fill=b)
    d.ellipse((10, 10, 38, 34), fill=b)
    d.polygon([(12, 14), (12, 6), (18, 12)], fill=b); d.polygon([(30, 12), (36, 6), (36, 14)], fill=b)
    d.polygon([(10, 12), (38, 12), (28, -2), (20, 2)], fill=hat); d.rectangle((6, 11, 42, 14), fill=hat)
    d.point((26, 4), fill=(255, 230, 90, 255))
    for ex in (19, 29):
        d.ellipse((ex - 2, 19, ex + 2, 24), fill=(255, 220, 80, 255)); d.line([(ex, 19), (ex, 24)], fill=EYE)
    d.ellipse((13, 25, 16, 27), fill=BL); d.ellipse((32, 25, 35, 27), fill=BL)
    d.arc((21, 24, 27, 29), 20, 160, fill=(230, 230, 230, 255))
    a = int(st.open * 8)
    d.line([(10, 34), (2, 24 - a)], fill=(150, 100, 60, 255), width=2)
    d.polygon([(0, 20 - a), (2, 16 - a), (4, 20 - a), (2, 24 - a)], fill=(255, 230, 90, 255))


def pepper(d, im, st):  # fire guardian: angry chili pepper
    r = (230, 50, 40, 255); g = (80, 160, 70, 255)
    feet(d, (18, 30), 45, (190, 40, 30, 255), st)
    d.ellipse((10, 8, 38, 44), fill=r)
    d.polygon([(18, 10), (24, 0), (30, 10)], fill=g); d.line([(24, 2), (28, -2)], fill=g, width=2)
    d.ellipse((14, 12, 20, 22), fill=(255, 120, 110, 255))
    face(d, im, 24, 24, eyes='angry', mouth='grump', open_=st.open, blush=False)
    fl = 6 + int(st.open * 8) + (st.i % 2) * 2
    for x in (14, 24, 34):
        d.polygon([(x - 4, 10), (x, 10 - fl), (x + 4, 10)], fill=(255, 170, 50, 200))


def snowman(d, im, st):  # frost guardian: snowman captain
    s = (245, 250, 255, 255); b = (100, 160, 230, 255)
    d.ellipse((8, 22, 40, 47), fill=s); d.ellipse((12, 4, 36, 28), fill=s)
    d.rectangle((14, 0, 34, 6), fill=b); d.rectangle((10, 6, 38, 8), fill=b)
    d.rectangle((10, 24, 38, 27), fill=(230, 80, 90, 255)); d.rectangle((32, 26, 36, 34), fill=(230, 80, 90, 255))
    face(d, im, 24, 15, eyes='angry', mouth='grump', open_=st.open)
    d.polygon([(22, 18), (14, 20), (22, 21)], fill=(255, 150, 60, 255))
    for y in (32, 38):
        d.ellipse((22, y, 26, y + 3), fill=(80, 80, 100, 255))
    a = int(st.open * 10)
    d.line([(10, 30), (0, 22 - a)], fill=(120, 80, 50, 255), width=2)
    for x, y in ((4, 4), (44, 10), (42, 40)):
        d.line([(x - 2, y), (x + 2, y)], fill=b); d.line([(x, y - 2), (x, y + 2)], fill=b)


def queenshroom(d, im, st):  # venom guardian: poison mushroom queen
    cap = (150, 80, 200, 255); stem = (240, 230, 250, 255)
    feet(d, (19, 29), 45, stem, st, w=6)
    d.rounded_rectangle((14, 22, 34, 45), 6, fill=stem)
    d.pieslice((0, 2, 48, 40), 180, 360, fill=cap)
    for x, y in ((10, 14), (24, 8), (38, 14), (18, 18), (32, 18)):
        d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(170, 255, 120, 255))
    d.polygon([(16, 4), (18, -2), (21, 3), (24, -3), (27, 3), (30, -2), (32, 4)], fill=(255, 210, 60, 255))
    face(d, im, 24, 30, eyes='angry', mouth='smile', open_=st.open)
    if st.open > 0.4:
        for x, y in ((4, 26), (44, 24), (2, 40), (46, 38)):
            d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(170, 255, 120, 255))


def owl(d, im, st):  # shadow guardian: night owl
    b = (70, 60, 100, 255); be = (130, 120, 170, 255)
    feet(d, (18, 30), 45, (240, 180, 60, 255), st, w=6, h=4)
    d.ellipse((8, 10, 40, 46), fill=b); d.ellipse((14, 24, 34, 44), fill=be)
    for y in (28, 33, 38):
        d.arc((18, y, 30, y + 4), 20, 160, fill=b)
    d.polygon([(10, 14), (10, 2), (18, 10)], fill=b); d.polygon([(30, 10), (38, 2), (38, 14)], fill=b)
    for ex in (18, 30):
        d.ellipse((ex - 5, 12, ex + 5, 22), fill=(255, 220, 90, 255)); d.ellipse((ex - 2, 15, ex + 2, 19), fill=EYE)
        d.point((ex - 1, 16), fill=HI)
    d.polygon([(22, 20), (26, 20), (24, 25)], fill=(240, 160, 60, 255))
    a = int(st.open * 8)
    d.polygon([(8, 24), (0, 30 - a), (8, 38)], fill=b)
    d.point((20, 6), fill=(255, 230, 90, 255)); d.point((34, 30), fill=(255, 230, 90, 255))


def cloudking(d, im, st):  # overlord: thunder cloud king
    c = (110, 110, 140, 255); c2 = (150, 150, 180, 255)
    for box in ((2, 14, 24, 36), (14, 6, 36, 28), (24, 14, 46, 36), (8, 20, 40, 42)):
        d.ellipse(box, fill=c)
    for box in ((16, 10, 30, 22), (28, 18, 40, 28)):
        d.ellipse(box, fill=c2)
    d.polygon([(12, 2), (14, -2), (18, 2), (22, -3), (26, 2), (30, -2), (34, 2), (34, 6), (12, 6)], fill=(255, 210, 60, 255))
    face(d, im, 22, 26, gap=10, eyes='angry', mouth='grump', open_=st.open)
    n = 1 + int(st.open * 2) + st.i % 2
    for k in range(n):
        x = 12 + k * 10
        d.polygon([(x, 40), (x + 4, 40), (x + 1, 45), (x + 5, 43), (x + 2, 48)], fill=(255, 220, 60, 255))


L = lambda c: c
HEROES = {
    'warrior': (hedgehog, (210, 150, 100, 255), (90, 60, 40, 255), '전사 고슴도치'),
    'hunter': (fox, (255, 180, 100, 255), (170, 80, 30, 255), '사냥꾼 여우'),
    'builder': (beaver, (190, 140, 100, 255), (90, 60, 40, 255), '건축가 비버'),
    'gatherer': (frog, (170, 230, 150, 255), (60, 130, 60, 255), '채집가 개구리'),
    'unicorn': (unicorn, (255, 255, 255, 255), (220, 200, 230, 255), '무지개 유니콘'),
}
MONSTERS = {
    'zombie': (sock, (255, 255, 255, 255), (150, 160, 190, 255), '외짝 양말 유령'),
    'wolf': (squirrel, (230, 160, 110, 255), (130, 70, 40, 255), '도토리 도둑 다람쥐'),
    'skeleton': (raccoon, (180, 180, 190, 255), (70, 70, 80, 255), '새총 너구리'),
    'troll': (rockbear, (190, 180, 190, 255), (90, 80, 92, 255), '바위곰 (건물 부수기)'),
    'bomb_bat': (balloonbat, (255, 170, 180, 255), (160, 60, 80, 255), '풍선 박쥐 (펑!)'),
    'mole': (mole, (160, 130, 140, 255), (80, 60, 70, 255), '고글 두더지'),
    'spider': (yarnspider, (255, 170, 200, 255), (160, 60, 100, 255), '털실 거미'),
    'shield': (potato, (240, 200, 140, 255), (130, 100, 60, 255), '냄비뚜껑 감자기사'),
    'shaman': (mushroom, (255, 130, 140, 255), (160, 40, 50, 255), '잠꾸러기 버섯 (치유)'),
    'slime': (jelly, (210, 170, 255, 255), (110, 60, 170, 255), '심술 젤리 (분열)'),
    'giant_bat': (puffbat, (170, 170, 220, 255), (60, 60, 100, 255), '솜털 박쥐'),
}
BOSSES = {
    'golem': (boss_bear, (190, 180, 190, 255), (90, 80, 92, 255), '바위곰 대왕'),
    'lich': (witchcat, (110, 100, 140, 255), (30, 24, 44, 255), '마녀 고양이'),
    'fire_guardian': (pepper, (255, 110, 100, 255), (150, 20, 20, 255), '화난 고추 (불)'),
    'frost_guardian': (snowman, (255, 255, 255, 255), (150, 180, 220, 255), '눈사람 대장 (얼음)'),
    'venom_guardian': (queenshroom, (190, 130, 240, 255), (90, 40, 130, 255), '독버섯 여왕 (독)'),
    'shadow_guardian': (owl, (120, 110, 160, 255), (30, 24, 50, 255), '밤 부엉이 (어둠)'),
    'overlord': (cloudking, (170, 170, 200, 255), (60, 60, 90, 255), '천둥 먹구름 왕 (끝판왕)'),
}
