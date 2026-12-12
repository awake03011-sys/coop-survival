"""Normal monsters, 64x64, facing left."""
from kit import *


# ---------------- zombie -> crawler ----------------
def zombie(c, p):
    sk = (70, 82, 62, 255); dk = (44, 52, 40, 255)
    s = p.sw * 3
    c.line([(44, 36), (50 - s, 46), (46 - s, 56), (50 - s, 58)], dk, 3)
    c.line([(38, 38), (42 + s, 48), (36 + s, 57), (40 + s, 58)], sk, 3)
    c.ell((14, 26, 52, 44), sk)
    c.poly([(16, 34), (30, 24), (46, 28), (52, 36), (46, 40), (20, 42)], sk)
    for x in range(20, 48, 3):
        c.poly([(x, 27), (x + 2, 22 + abs(34 - x) // 5), (x + 3, 28)], BONE)
    for x in range(24, 44, 3):
        c.d.arc(tuple(c.T([(x - 2, 32), (x + 4, 44)])[0] + c.T([(x - 2, 32), (x + 4, 44)])[1]), 200, 340, fill=dk)
    reach = int(p.open * 6)
    c.line([(20, 34), (10 - reach, 42), (8 - reach, 54 - reach)], sk, 3)
    c.line([(24, 36), (18 + s, 46), (20 + s, 56)], dk, 3)
    for dx in (-2, 0, 2):
        c.line([(8 - reach, 54 - reach), (6 + dx - reach, 59 - reach)], BONE)
        c.line([(20 + s, 56), (19 + dx + s, 60)], BONE)
    jaw = int(p.open * 4)
    c.ell((4, 22, 22, 38), sk)
    c.poly([(4, 32), (18, 30), (20, 40 + jaw), (6, 44 + jaw)], K)
    for x in range(6, 19, 2):
        c.px(x, 31, BONE); c.px(x, 32, BONE)
    for x in range(7, 19, 2):
        c.px(x, 42 + jaw - (x - 7) // 6, BONE)
    c.line([(8, 38 + jaw), (14, 37 + jaw)], BLD2)
    c.ell((7, 25, 10, 28), K); c.ell((13, 24, 16, 27), K)
    c.px(8, 26, EYE); c.px(14, 25, EYE)
    for x, l in ((9, 5), (13, 8), (16, 4)):
        c.line([(x, 43 + jaw), (x, 43 + jaw + l)], BLD)


# ---------------- wolf -> hellhound ----------------
def wolf(c, p):
    fur = (30, 22, 30, 255); fur2 = (50, 36, 46, 255)
    s = p.sw * 3
    for x0, col, ph in ((42, fur, 1), (48, fur2, -1), (16, fur, -1), (22, fur2, 1)):
        k = s * ph
        c.line([(x0, 38), (x0 + 2 + k, 48), (x0 - 1 + k, 58)], col, 3)
        for dx in (-2, 0, 2):
            c.line([(x0 - 1 + k, 58), (x0 - 2 + dx + k, 61)], BONE)
    c.poly([(14, 26), (30, 22), (48, 26), (56, 32), (52, 40), (36, 42), (18, 40)], fur)
    c.poly([(26, 30), (40, 29), (40, 40), (26, 40)], K)
    for x in range(27, 40, 3):
        (a, b), (e, f) = c.T([(x - 3, 28), (x + 3, 42)])
        c.d.arc((a, b, e, f), 270, 90, fill=BONE)
    for x in range(16, 54, 4):
        c.poly([(x, 26), (x + 2, 17 + ((x * 7) % 5)), (x + 4, 27)], fur2)
    c.line([(54, 32), (60, 24 + p.bob * 2), (62, 18 + p.bob * 2)], fur, 2)
    jaw = int(p.open * 5)
    c.poly([(2, 26), (10, 16), (20, 18), (22, 30), (16, 36), (4, 36)], fur)
    c.poly([(8, 12), (10, 4), (13, 14)], fur2); c.poly([(14, 14), (18, 6), (19, 16)], fur)
    c.poly([(1, 28), (14, 28), (12, 38 + jaw), (2, 38 + jaw)], K)
    for x in range(2, 14, 2):
        c.line([(x, 28), (x + 1, 31)], BONE)
    for x in range(3, 12, 2):
        c.line([(x, 38 + jaw), (x, 35 + jaw)], BONE)
    c.line([(3, 38 + jaw), (3, 44 + jaw)], (180, 200, 190, 255)); c.line([(8, 38 + jaw), (8, 42 + jaw)], (180, 200, 190, 255))
    c.ell((10, 20, 14, 24), K); c.px(12, 22, EYE); c.px(11, 22, EYE)


# ---------------- skeleton archer ----------------
def skeleton(c, p):
    rag = (40, 34, 44, 255); rag2 = (62, 52, 64, 255)
    s = p.sw * 2
    # legs: bones
    c.line([(30, 42), (28 + s, 52), (30 + s, 61)], BONE, 2)
    c.line([(36, 42), (38 - s, 52), (36 - s, 61)], BONE2, 2)
    # tattered cloak
    c.poly([(24, 18), (42, 18), (46, 44), (40, 40), (37, 46), (32, 41), (27, 47), (22, 42)], rag)
    c.poly([(26, 20), (40, 20), (42, 36), (24, 36)], rag2)
    # ribcage peeking
    c.rect((28, 24, 37, 34), K)
    for y in (25, 28, 31):
        c.line([(29, y), (36, y)], BONE)
    c.line([(32, 24), (32, 35)], BONE2)
    # bow arm: draw string back with open
    pull = int(p.open * 6)
    c.line([(26, 24), (18, 28), (12, 28)], BONE, 2)
    (a, b), (e, f) = c.T([(4, 12), (16, 46)])
    c.d.arc((a, b, e, f), 100, 260, fill=(110, 70, 40, 255), width=2)
    c.line([(10, 13), (14 + pull, 29), (10, 45)], (200, 190, 170, 255))
    c.line([(38, 24), (22 + pull, 29)], BONE2, 2)
    if p.kind != "hit":
        c.line([(6 - pull // 2, 29), (22 + pull, 29)], (150, 110, 70, 255))
        c.poly([(3 - pull // 2, 29), (7 - pull // 2, 27), (7 - pull // 2, 31)], (200, 200, 210, 255))
    # hooded skull
    c.poly([(22, 14), (32, 2), (44, 12), (44, 22), (22, 22)], rag)
    c.ell((25, 8, 39, 22), BONE)
    c.ell((26, 12, 30, 16), K); c.ell((33, 12, 37, 16), K)
    c.px(28, 14, EYE); c.px(35, 14, EYE)
    c.rect((28, 18, 36, 21), K)
    c.teeth(28, 18, 36, 1)
    c.poly([(22, 14), (32, 4), (44, 12), (40, 10), (32, 6), (26, 12)], rag2)


# ---------------- troll (siege brute) ----------------
def troll(c, p):
    sk = (96, 70, 62, 255); dk = (62, 44, 42, 255); hide = (44, 30, 30, 255)
    s = p.sw * 3
    c.line([(34, 44), (30 + s, 54), (32 + s, 62)], dk, 6); c.line([(46, 44), (50 - s, 54), (48 - s, 62)], sk, 6)
    # hunched back, huge shoulders, belly
    c.poly([(16, 20), (30, 8), (48, 10), (60, 24), (56, 44), (30, 48), (18, 36)], sk)
    c.ell((26, 26, 52, 50), dk)
    c.poly([(30, 38), (52, 38), (50, 48), (30, 48)], hide)
    for x in range(32, 50, 4):
        c.line([(x, 39), (x + 1, 47)], (30, 20, 20, 255))
    for x, y in ((34, 9), (43, 9), (52, 14), (58, 22)):
        c.poly([(x - 3, y + 3), (x + 1, y - 7), (x + 3, y + 3)], BONE)
    # scars / blood
    c.line([(38, 16), (46, 24)], BLD); c.line([(40, 26), (48, 20)], BLD)
    # head low and forward
    c.ell((10, 16, 26, 32), sk)
    c.rect((11, 25, 24, 30), K)
    c.teeth(12, 25, 23, 2)
    c.line([(12, 30), (12, 21)], BONE, 1); c.line([(22, 30), (22, 22)], BONE, 1)
    c.eye(15, 21, big=True); c.eye(21, 21, big=True)
    c.line([(12, 18), (24, 20)], K)
    # arm + big spiked club
    if p.kind == "attack":
        ang = [1.0, -0.6, -0.2][p.i]
    else:
        ang = 0.1 * p.sw
    c.line([(26, 22), (16, 34), (10, 40)], sk, 6)
    import math
    L = 26
    a = math.radians(-100 + ang * 70)
    hx, hy = 10, 40
    tx, ty = hx + math.cos(a) * L, hy + math.sin(a) * L
    c.line([(hx, hy), (tx, ty)], (78, 54, 36, 255), 4)
    c.ell((tx - 5, ty - 5, tx + 5, ty + 5), (94, 66, 44, 255))
    for k in range(6):
        b = k / 6 * 6.283
        c.line([(tx + math.cos(b) * 4, ty + math.sin(b) * 4), (tx + math.cos(b) * 8, ty + math.sin(b) * 8)], (190, 190, 200, 255))
    c.px(tx, ty + 6, BLD2); c.px(tx + 1, ty + 7, BLD2)
    c.ell((6, 38, 14, 46), dk)
    # other arm dragging
    c.line([(52, 26), (58, 40), (56, 52)], dk, 6)
    for d in (-2, 0, 2):
        c.line([(56 + d, 52), (56 + d, 57)], BONE)


# ---------------- bomb bat ----------------
def bomb_bat(c, p):
    m = (46, 30, 44, 255); w = (30, 18, 30, 255)
    BULB = glow((140, 230, 60, 255)); BULB2 = glow((80, 160, 30, 255))
    f = [-8, 0, 8, 0][p.i] if p.kind == "walk" else [-4, 6, 0][min(p.i, 2)]
    for sx in (-1, 1):
        cx = 32
        tip = (cx + sx * 30, 22 - f)
        c.poly([(cx + sx * 6, 26), tip, (cx + sx * 22, 34 - f // 2), (cx + sx * 16, 30), (cx + sx * 12, 36)], w)
        c.line([(cx + sx * 6, 26), tip], (70, 50, 66, 255))
    # bloated glowing belly
    pul = 1 + int(p.open * 2)
    c.ell((20 - pul, 24 - pul, 44 + pul, 50 + pul), m)
    c.ell((24 - pul, 32 - pul, 40 + pul, 48 + pul), BULB2)
    c.ell((27, 35, 37, 45), BULB)
    for x, y in ((25, 36), (39, 40), (30, 47)):
        c.px(x, y, (220, 255, 140, 255))
    # head
    c.ell((24, 12, 40, 28), m)
    c.poly([(25, 15), (23, 4), (29, 13)], w); c.poly([(35, 13), (41, 4), (39, 15)], w)
    c.px(28, 19, EYE); c.px(36, 19, EYE)
    c.rect((28, 23, 36, 26), K); c.teeth(28, 23, 36, 1)
    c.line([(26, 50), (24, 56)], BONE); c.line([(38, 50), (40, 56)], BONE)


# ---------------- mole (eyeless burrower) ----------------
def mole(c, p):
    fl = (96, 64, 70, 255); dk = (62, 40, 46, 255)
    s = p.sw * 2
    # dirt mound under
    c.ell((10, 50, 58, 62), (60, 44, 34, 255))
    c.ell((16, 24, 56, 58), fl)
    c.ell((20, 34, 52, 56), dk)
    for x in range(22, 54, 5):
        c.line([(x, 30), (x + 3, 34)], dk)
    # circular lamprey mouth, front-left
    r = 9 + int(p.open * 3)
    c.ell((6 - r // 3, 34 - r, 6 + 2 * r - r // 3, 34 + r), dk)
    c.ell((9 - r // 3, 37 - r, 3 + 2 * r - r // 3, 31 + r), K)
    import math
    cx, cy = 6 + r - r // 3 + 0.5, 34
    for k in range(12):
        a = k / 12 * 6.283
        x = cx + math.cos(a) * (r - 3); y = cy + math.sin(a) * (r - 3)
        x2 = cx + math.cos(a) * (r - 6); y2 = cy + math.sin(a) * (r - 6)
        c.line([(x, y), (x2, y2)], BONE)
    c.ell((cx - 2 - c.ox * 0, cy - 2, cx + 2, cy + 2), BLD)
    # giant digging claws
    for dy, ph in ((0, 1), (10, -1)):
        k = s * ph + int(p.open * 4) * (1 if dy == 0 else 0)
        c.line([(24, 44 + dy), (14 - k, 50 + dy)], fl, 4)
        for d in (-3, 0, 3):
            c.line([(14 - k, 50 + dy + d // 2), (6 - k, 52 + dy + d)], BONE, 2)


# ---------------- spider ----------------
def spider(c, p):
    b = (26, 20, 28, 255); b2 = (48, 36, 50, 255)
    s = p.sw * 2
    for i, (x, y) in enumerate(((24, 34), (28, 34), (32, 34), (36, 34))):
        ph = 1 if i % 2 else -1
        k = s * ph
        c.line([(x, y), (x - 14 + k, y - 12), (x - 20 + k, y + 22)], b2 if i % 2 else b, 2)
        c.line([(x + 4, y), (x + 16 - k, y - 10), (x + 22 - k, y + 22)], b if i % 2 else b2, 2)
    # abdomen with skull pattern
    c.ell((30, 16, 60, 46), b)
    c.ell((38, 22, 54, 38), BONE2)
    c.ell((40, 25, 44, 29), K); c.ell((47, 25, 51, 29), K)
    c.rect((42, 32, 50, 35), K); c.teeth(42, 32, 50, 1)
    # cephalothorax
    c.ell((12, 24, 34, 42), b)
    for x, y in ((15, 29), (18, 27), (21, 26), (24, 27), (17, 31), (22, 30)):
        c.px(x, y, EYE)
    fang = int(p.open * 4)
    c.line([(14, 38), (12, 44 + fang)], BONE, 2); c.line([(20, 39), (19, 45 + fang)], BONE, 2)
    c.px(12, 45 + fang, (120, 230, 80, 255)); c.px(19, 46 + fang, (120, 230, 80, 255))


# ---------------- shield (dead knight) ----------------
def shield(c, p):
    ar = (70, 66, 72, 255); ar2 = (46, 42, 50, 255); rust = (110, 60, 40, 255)
    s = p.sw * 2
    c.line([(30, 44), (28 + s, 62)], ar2, 4); c.line([(38, 44), (40 - s, 62)], ar, 4)
    c.poly([(24, 20), (44, 20), (46, 46), (22, 46)], ar)
    c.poly([(26, 30), (42, 30), (44, 46), (24, 46)], ar2)
    for x, y in ((28, 24), (40, 36), (33, 42)):
        c.px(x, y, rust); c.px(x + 1, y, rust)
    # helm with slit
    c.poly([(26, 4), (42, 4), (44, 20), (24, 20)], ar)
    c.rect((27, 11, 41, 13), K)
    c.px(31, 12, EYE); c.px(37, 12, EYE)
    c.line([(34, 1), (34, 4)], (120, 20, 20, 255), 2)
    for x in range(28, 42, 3):
        c.px(x, 17, K)
    # sword behind (strike swings)
    if p.kind == "attack":
        tip = [(52, 2), (6, 40), (20, 50)][p.i]
    else:
        tip = (52, 6)
    c.line([(44, 28), tip], (150, 150, 160, 255), 2)
    c.line([(44, 28), (48, 32)], (90, 60, 40, 255), 2)
    # tower shield in front with skull
    lift = int(p.open * 3) if p.kind != "attack" else 0
    sx = -2 if p.kind != "attack" else [0, 4, 2][p.i]
    c.poly([(8 + sx, 16 - lift), (24 + sx, 14 - lift), (26 + sx, 50 - lift), (16 + sx, 58 - lift), (6 + sx, 50 - lift)], (60, 54, 52, 255))
    c.poly([(10 + sx, 18 - lift), (22 + sx, 17 - lift), (24 + sx, 48 - lift), (16 + sx, 55 - lift), (8 + sx, 48 - lift)], (84, 74, 64, 255))
    c.ell((10 + sx, 24 - lift, 22 + sx, 36 - lift), BONE)
    c.rect((12 + sx, 28 - lift, 14 + sx, 31 - lift), K); c.rect((18 + sx, 28 - lift, 20 + sx, 31 - lift), K)
    c.px(13 + sx, 29 - lift, EYE2); c.px(19 + sx, 29 - lift, EYE2)
    c.rect((13 + sx, 33 - lift, 19 + sx, 36 - lift), K)
    c.teeth(13 + sx, 33 - lift, 19 + sx, 1)
    c.line([(16 + sx, 24 - lift), (15 + sx, 28 - lift)], K)
    c.line([(16 + sx, 38 - lift), (16 + sx, 46 - lift)], BLD)


# ---------------- shaman (ghoul priest) ----------------
def shaman(c, p):
    rb = (44, 28, 40, 255); rb2 = (70, 40, 62, 255)
    G = glow((120, 255, 120, 255)); G2 = glow((60, 180, 70, 255))
    s = p.sw
    c.poly([(22, 18), (44, 18), (50, 58), (44, 54 + s), (38, 60), (32, 54 - s), (26, 60), (18, 56)], rb)
    c.poly([(26, 22), (40, 22), (44, 50), (22, 50)], rb2)
    # hood + face
    c.poly([(22, 20), (33, 2), (46, 18), (44, 26), (22, 26)], rb)
    c.ell((26, 10, 40, 26), (60, 74, 54, 255))
    c.ell((27, 13, 31, 17), K); c.ell((34, 13, 38, 17), K)
    c.px(29, 15, G); c.px(36, 15, G)
    c.rect((29, 20, 37, 23), K); c.teeth(29, 20, 37, 1)
    # bone necklace
    for x in range(26, 41, 3):
        c.px(x, 28, BONE)
    # staff with skull and glow
    raise_ = int(p.open * 6)
    c.line([(22, 30), (14, 34 - raise_)], rb2, 3)
    c.line([(12, 6 - raise_), (14, 60 - raise_)], (80, 56, 40, 255), 2)
    c.ell((7, 0 - raise_, 18, 10 - raise_), BONE)
    c.px(10, 4 - raise_, G); c.px(14, 4 - raise_, G)
    if p.open > 0.5:
        c.ell((4, -3 - raise_, 21, 13 - raise_), None)
    for k in range(3):
        c.px(8 + k * 4, 12 - raise_ + k, G2)


# ---------------- slime (flesh blob) ----------------
def slime(c, p):
    fl = (120, 30, 40, 255); fl2 = (160, 50, 56, 255); dk = (80, 14, 24, 255)
    sq = [0, 3, 0, -2][p.i] if p.kind == "walk" else (p.i * 2 - 2)
    c.ell((8 - sq, 20 + sq, 56 + sq, 60), fl)
    c.ell((14 - sq, 26 + sq, 50 + sq, 56), fl2)
    # things floating inside
    for x, y in ((20, 38), (40, 34), (30, 48)):
        c.ell((x - 3, y - 3, x + 3, y + 3), BONE2)
        c.px(x, y, K)
    c.ell((22, 28 + sq, 28, 34 + sq), BONE); c.px(25, 31 + sq, EYE)
    c.ell((34, 27 + sq, 40, 33 + sq), BONE); c.px(37, 30 + sq, EYE)
    # mouth
    o = int(p.open * 4)
    c.rect((20, 40 + sq // 2, 42, 44 + sq // 2 + o), K)
    c.teeth(20, 40 + sq // 2, 42, 2)
    c.teeth(21, 44 + sq // 2 + o, 41, 2, down=False)
    for x in (12, 26, 50):
        c.line([(x, 56), (x, 61)], dk, 2)


def slime_small(c, p):
    slime(c, p)


# ---------------- giant bat (demon bat) ----------------
def giant_bat(c, p):
    m = (36, 26, 38, 255); w = (22, 14, 24, 255); mem = (60, 24, 34, 255)
    f = [-10, 0, 10, 0][p.i] if p.kind == "walk" else [-8, 8, 0][min(p.i, 2)]
    for sx in (-1, 1):
        cx = 32
        pts = [(cx + sx * 6, 22), (cx + sx * 31, 8 - f), (cx + sx * 28, 30 - f // 2), (cx + sx * 22, 26), (cx + sx * 18, 36), (cx + sx * 12, 30), (cx + sx * 8, 38)]
        c.poly(pts, mem)
        c.line([(cx + sx * 6, 22), (cx + sx * 31, 8 - f)], w, 2)
        c.line([(cx + sx * 31, 8 - f), (cx + sx * 22, 26)], w)
        c.line([(cx + sx * 31, 8 - f), (cx + sx * 18, 36)], w)
        c.px(cx + sx * 31, 7 - f, BONE)
    c.ell((22, 16, 42, 46), m)
    for y in (28, 32, 36):
        c.line([(26, y), (38, y)], w)
    # head with huge ears + snarl
    c.ell((23, 6, 41, 24), m)
    c.poly([(24, 10), (20, -4), (30, 8)], m); c.poly([(34, 8), (44, -4), (40, 10)], m)
    c.eye(28, 13, big=True); c.eye(36, 13, big=True)
    o = int(p.open * 3)
    c.rect((26, 18, 38, 21 + o), K)
    c.teeth(26, 18, 38, 2)
    c.line([(28, 21 + o), (28, 24 + o)], BONE); c.line([(36, 21 + o), (36, 24 + o)], BONE)
    # dangling claws
    c.line([(26, 46), (24, 54)], w, 2); c.line([(38, 46), (40, 54)], w, 2)
    for d in (-1, 1):
        c.px(24 + d, 55, BONE); c.px(40 + d, 55, BONE)


MONSTERS = {
    # name: (fn, light, dark)
    "zombie": (zombie, (110, 120, 90, 255), (28, 34, 26, 255)),
    "wolf": (wolf, (76, 58, 72, 255), (14, 10, 14, 255)),
    "skeleton": (skeleton, (90, 78, 96, 255), (20, 16, 22, 255)),
    "troll": (troll, (120, 88, 80, 255), (36, 24, 24, 255)),
    "bomb_bat": (bomb_bat, (76, 54, 72, 255), (18, 10, 18, 255)),
    "mole": (mole, (132, 94, 96, 255), (40, 24, 30, 255)),
    "spider": (spider, (72, 58, 74, 255), (12, 8, 14, 255)),
    "shield": (shield, (110, 104, 112, 255), (30, 26, 34, 255)),
    "shaman": (shaman, (96, 64, 88, 255), (26, 14, 24, 255)),
    "slime": (slime, (196, 80, 84, 255), (60, 8, 16, 255)),
    "giant_bat": (giant_bat, (70, 50, 70, 255), (12, 6, 12, 255)),
}
