"""Bosses and guardians, 128x128, facing left."""
import math
from kit import *

FIRE = glow((255, 150, 40, 255)); FIRE2 = glow((255, 220, 110, 255)); FIRE3 = glow((200, 60, 20, 255))
ICE = glow((150, 220, 255, 255)); ICE2 = glow((220, 245, 255, 255))
VEN = glow((140, 240, 70, 255)); VEN2 = glow((210, 255, 150, 255))
VIO = glow((190, 90, 255, 255)); VIO2 = glow((240, 190, 255, 255))


def beye(c, x, y, col=EYE, col2=EYE2, w=5, h=3):
    c.rect((x - w // 2 - 1, y - h // 2 - 1, x + w // 2 + 1, y + h // 2 + 1), K)
    c.rect((x - w // 2, y - h // 2, x + w // 2, y + h // 2), col2)
    c.rect((x - w // 2, y - h // 2, x + w // 2 - 1, y + h // 2 - 1), col)


def claws(c, x, y, dx, dy, n=3, col=BONE, L=8, spread=3):
    for k in range(n):
        o = (k - (n - 1) / 2) * spread
        c.line([(x, y + o), (x + dx * L, y + o + dy * L)], col, 2)


def grin(c, x0, y0, x1, h, open_=0):
    c.rect((x0, y0, x1, y0 + h + open_), K)
    c.teeth(x0 + 1, y0, x1 - 1, h // 2, step=3)
    c.teeth(x0 + 2, y0 + h + open_, x1 - 1, h // 2, down=False, step=3)


# ---------------- golem: stone and flesh colossus ----------------
def golem(c, p):
    st = (92, 88, 96, 255); st2 = (64, 60, 70, 255); fl = (120, 40, 44, 255)
    LAVA = glow((255, 110, 40, 255))
    s = p.sw * 4
    c.poly([(46, 92), (40 + s, 112), (34 + s, 124), (56 + s, 124), (60, 94)], st2)
    c.poly([(74, 92), (80 - s, 112), (76 - s, 124), (96 - s, 124), (90, 92)], st)
    c.poly([(30, 40), (56, 22), (92, 24), (112, 48), (104, 92), (40, 96), (24, 70)], st)
    c.poly([(44, 52), (90, 50), (94, 88), (46, 90)], st2)
    # exposed flesh core + ribs of stone
    c.ell((56, 58, 84, 84), fl)
    c.ell((62, 64, 78, 78), BLD2)
    for y in (56, 64, 72, 80):
        c.line([(50, y), (90, y + 2)], st, 3)
    for (a, b) in (((40, 40), (52, 70)), ((96, 36), (104, 60)), ((60, 26), (70, 44))):
        c.line([a, b], LAVA, 2)
    # boulders on shoulders
    c.poly([(84, 36), (88, 16), (100, 8), (114, 18), (116, 40)], st2); c.poly([(20, 46), (24, 30), (36, 22), (48, 30), (46, 48)], st2)
    c.line([(92, 18), (100, 30)], K); c.line([(30, 30), (38, 40)], K)
    # head: small skull pressed into rock
    c.ell((28, 28, 54, 54), (200, 192, 170, 255))
    c.rect((32, 36, 38, 42), K); c.rect((44, 36, 50, 42), K)
    beye(c, 35, 39); beye(c, 47, 39)
    grin(c, 33, 46, 50, 4, int(p.open * 3))
    # arms: huge fists
    lift = int(p.open * 20) if p.kind == "attack" else int(p.open * 4)
    c.line([(36, 52), (22, 72 - lift), (16, 90 - lift)], st, 12)
    c.ell((4, 84 - lift, 28, 106 - lift), st2)
    claws(c, 10, 104 - lift, -0.2, 1, 3, BONE, 6, 6)
    c.line([(104, 56), (114, 78), (112, 98)], st2, 12)
    c.ell((100, 94, 124, 114), st)


# ---------------- lich: crowned stalker ----------------
def lich(c, p):
    body = (28, 22, 34, 255); robe = (40, 26, 52, 255); robe2 = (60, 38, 76, 255)
    s = p.sw * 2
    c.poly([(44, 46), (84, 44), (96, 120), (86, 112 + s), (76, 124), (64, 114), (54, 124), (44, 112 - s), (34, 120)], robe)
    c.poly([(50, 52), (78, 50), (84, 100), (46, 100)], robe2)
    c.rect((56, 56, 74, 80), K)
    for y in (60, 66, 72):
        c.line([(58, y), (72, y)], BONE)
    c.line([(65, 56), (65, 82)], BONE2)
    # arms extremely long
    r = int(p.open * 10)
    c.line([(46, 50), (30, 66 - r), (20, 90 - r), (16, 108 - r)], body, 4)
    claws(c, 16, 108 - r, -0.3, 1, 4, BONE, 10, 3)
    c.line([(82, 48), (100, 64), (108, 88), (110, 106)], body, 4)
    claws(c, 110, 106, 0.2, 1, 4, BONE, 10, 3)
    # head: elongated skull with huge grin
    c.ell((44, 8, 84, 50), body)
    c.ell((48, 12, 80, 46), (54, 44, 60, 255))
    c.ell((50, 20, 60, 30), K); c.ell((68, 20, 78, 30), K)
    beye(c, 55, 25, VIO, VIO2); beye(c, 73, 25, VIO, VIO2)
    grin(c, 50, 34, 78, 6, int(p.open * 4))
    for x in (56, 64, 72):
        c.line([(x, 42), (x, 50 + (x % 3) * 2)], BLD2)
    # crown of bone spikes
    for i, x in enumerate(range(46, 84, 6)):
        c.poly([(x, 14), (x + 3, 0 - (i % 2) * 4), (x + 6, 14)], (190, 160, 80, 255))
    c.rect((46, 12, 82, 16), (150, 120, 60, 255))
    c.px(64, 6, VIO)


# ---------------- fire guardian: burning horned demon ----------------
def fire_guardian(c, p):
    sk = (70, 24, 20, 255); sk2 = (110, 36, 26, 255)
    s = p.sw * 4
    c.line([(54, 92), (48 + s, 110), (52 + s, 124)], sk, 10); c.line([(76, 92), (82 - s, 110), (78 - s, 124)], sk2, 10)
    c.poly([(36, 40), (64, 28), (96, 34), (104, 64), (90, 96), (44, 98), (32, 70)], sk2)
    c.poly([(46, 54), (88, 52), (86, 94), (48, 94)], sk)
    # molten cracks
    for pts in (((52, 50), (60, 66), (56, 80), (64, 92)), ((84, 46), (76, 62), (82, 78)), ((68, 40), (70, 56))):
        c.line(list(pts), FIRE, 2)
    c.ell((62, 64, 76, 78), FIRE2)
    # flames on back/shoulders (flicker by frame)
    f = p.i % 2
    for x, h in ((40, 22), (56, 30), (74, 28), (92, 22), (102, 16)):
        hh = h + (4 if (x // 8 + f) % 2 else 0)
        c.poly([(x - 6, 40), (x, 40 - hh), (x + 6, 40)], FIRE3)
        c.poly([(x - 3, 40), (x, 40 - hh * 0.6), (x + 3, 40)], FIRE)
    # head with ram horns
    c.ell((30, 20, 62, 52), sk2)
    c.line([(34, 26), (22, 12), (26, 2), (36, 4)], (60, 44, 36, 255), 5)
    c.line([(58, 24), (66, 8), (60, 0)], (60, 44, 36, 255), 5)
    beye(c, 40, 32, FIRE2, FIRE); beye(c, 52, 32, FIRE2, FIRE)
    grin(c, 36, 40, 56, 6, int(p.open * 4))
    c.ell((40, 44, 52, 50), FIRE) if p.open > 0.7 else None
    # arms with flaming claws
    r = int(p.open * 14)
    c.line([(38, 52), (24, 68 - r), (14, 86 - r)], sk2, 8)
    claws(c, 14, 86 - r, -0.6, 1, 4, FIRE2, 9, 4)
    c.line([(98, 52), (110, 70), (112, 90)], sk, 8)
    claws(c, 112, 90, 0.3, 1, 4, FIRE, 9, 4)


# ---------------- frost guardian: antlered wendigo ----------------
def frost_guardian(c, p):
    sk = (150, 160, 176, 255); sk2 = (96, 108, 128, 255); dk = (54, 62, 80, 255)
    s = p.sw * 4
    c.line([(56, 88), (50 + s, 108), (54 + s, 124)], dk, 6); c.line([(74, 88), (80 - s, 108), (76 - s, 124)], sk2, 6)
    # gaunt torso with ribs
    c.poly([(48, 44), (82, 42), (88, 70), (80, 92), (52, 92), (44, 70)], sk2)
    c.rect((54, 52, 78, 80), dk)
    for y in range(54, 80, 5):
        c.line([(55, y), (77, y + 1)], sk)
    # icicles hanging
    for x in range(50, 86, 6):
        c.poly([(x, 90), (x + 2, 100 + (x % 4) * 2), (x + 4, 90)], ICE)
    # deer skull head + antlers
    c.poly([(44, 28), (60, 20), (70, 30), (66, 46), (48, 44)], (226, 222, 210, 255))
    c.poly([(30, 36), (48, 30), (48, 42), (34, 44)], (210, 206, 196, 255))
    c.rect((50, 28, 56, 34), K); beye(c, 53, 31, ICE2, ICE)
    c.rect((32, 40, 46, 44), K); c.teeth(33, 40, 45, 2)
    for side in (0, 1):
        bx = 58 + side * 6
        c.line([(bx, 22), (bx - 8 + side * 16, 8), (bx - 16 + side * 30, 0)], (200, 196, 184, 255), 3)
        c.line([(bx - 8 + side * 16, 8), (bx - 4 + side * 20, 0)], (200, 196, 184, 255), 2)
        c.line([(bx - 4 + side * 8, 14), (bx - 14 + side * 22, 12)], (200, 196, 184, 255), 2)
    # long arms
    r = int(p.open * 14)
    c.line([(48, 48), (32, 64 - r), (22, 88 - r), (20, 104 - r)], sk2, 5)
    claws(c, 20, 104 - r, -0.3, 1, 4, ICE2, 12, 3)
    c.line([(84, 46), (100, 66), (106, 90), (104, 104)], dk, 5)
    claws(c, 104, 104, 0.2, 1, 4, ICE, 12, 3)
    for x, y in ((40, 70), (96, 40), (60, 12), (110, 80)):
        c.px(x, y, ICE2); c.px(x + 1, y + 1, ICE)


# ---------------- venom guardian: spider queen horror ----------------
def venom_guardian(c, p):
    b = (30, 38, 24, 255); b2 = (54, 70, 40, 255)
    s = p.sw * 4
    for i in range(4):
        k = s * (1 if i % 2 else -1)
        x = 48 + i * 6
        c.line([(x, 70), (x - 28 + k, 46), (x - 40 + k, 116)], b2 if i % 2 else b, 4)
        c.line([(x + 10, 70), (x + 38 - k, 44), (x + 50 - k, 116)], b if i % 2 else b2, 4)
    # swollen abdomen with glowing sacs
    c.ell((64, 28, 124, 96), b)
    for x, y, r in ((80, 50, 7), (100, 44, 6), (96, 70, 8), (112, 62, 5)):
        c.ell((x - r, y - r, x + r, y + r), VEN)
        c.ell((x - r // 2, y - r // 2, x + r // 2, y + r // 2), VEN2)
    # humanoid upper torso rising from thorax
    c.ell((30, 56, 74, 90), b2)
    c.poly([(36, 30), (60, 28), (62, 64), (40, 66)], b2)
    c.rect((42, 40, 58, 58), K)
    for y in (42, 47, 52):
        c.line([(43, y), (57, y)], BONE2)
    # head: many eyes + mandibles
    c.ell((32, 4, 64, 36), b)
    for x, y in ((38, 14), (44, 11), (50, 11), (56, 14), (41, 19), (53, 19), (47, 16)):
        beye(c, x, y, w=3 if x != 47 else 5, h=3)
    o = int(p.open * 6)
    c.line([(38, 30), (30, 40 + o), (34, 46 + o)], BONE, 3)
    c.line([(58, 30), (52, 42 + o), (46, 46 + o)], BONE, 3)
    c.rect((40, 28, 56, 32 + o), K)
    c.line([(44, 32 + o), (44, 40 + o)], VEN); c.line([(52, 32 + o), (52, 38 + o)], VEN)
    # scythe arms
    r = int(p.open * 12)
    c.line([(36, 36), (20, 30 - r), (8, 50 - r)], b2, 4)
    c.line([(8, 50 - r), (2, 70 - r)], BONE, 3)
    c.line([(60, 36), (76, 20), (84, 6)], b, 4)


# ---------------- shadow guardian: many-eyed shadow stalker ----------------
def shadow_guardian(c, p):
    sh = (14, 10, 20, 255); sh2 = (30, 20, 42, 255)
    s = p.sw * 3
    # wispy body
    c.poly([(40, 30), (88, 28), (100, 80), (92, 124), (80, 108 + s), (70, 124), (60, 106 - s), (48, 124), (32, 84)], sh)
    c.poly([(48, 40), (80, 38), (88, 80), (44, 82)], sh2)
    for x in range(36, 100, 8):
        c.line([(x, 96), (x - 4 + (x % 3) * 3, 126)], sh, 2)
    # dozens of eyes scattered across body
    for x, y in ((52, 50), (74, 46), (62, 62), (84, 64), (50, 76), (70, 82), (88, 90), (58, 96)):
        beye(c, x, y, VIO, VIO2, w=5 if (x + y) % 3 == 0 else 3, h=3)
    # head: void with huge grin
    c.ell((38, 2, 90, 46), sh)
    c.ell((44, 8, 84, 42), sh2)
    beye(c, 54, 18); beye(c, 74, 18)
    grin(c, 46, 26, 82, 8, int(p.open * 5))
    for x in (54, 62, 70):
        c.line([(x, 38 + int(p.open * 5)), (x, 46)], BLD2)
    # tendrils / arms
    r = int(p.open * 16)
    c.line([(42, 40), (24, 54 - r), (12, 76 - r), (6, 96 - r)], sh, 5)
    claws(c, 6, 96 - r, -0.2, 1, 5, BONE, 12, 3)
    c.line([(88, 40), (106, 56), (116, 80), (118, 100)], sh, 5)
    claws(c, 118, 100, 0.1, 1, 5, BONE, 12, 3)


# ---------------- overlord: winged chaos demon ----------------
def overlord(c, p):
    sk = (60, 14, 22, 255); sk2 = (96, 24, 34, 255); w = (30, 8, 14, 255); mem = (70, 16, 26, 255)
    s = p.sw * 4
    f = [-10, 0, 10, 0][p.i] if p.kind == "walk" else [-12, 12, 0][min(p.i, 2)]
    for sx in (-1, 1):
        cx = 66
        tip = (cx + sx * 62, 6 - f)
        c.poly([(cx + sx * 16, 40), tip, (cx + sx * 58, 56 - f // 2), (cx + sx * 46, 52), (cx + sx * 40, 72), (cx + sx * 28, 60), (cx + sx * 22, 74)], mem)
        c.line([(cx + sx * 16, 40), tip], w, 3)
        c.line([tip, (cx + sx * 46, 52)], w); c.line([tip, (cx + sx * 40, 72)], w)
    c.line([(54, 96), (48 + s, 112), (52 + s, 126)], sk, 10); c.line([(78, 96), (84 - s, 112), (80 - s, 126)], sk2, 10)
    c.poly([(40, 40), (66, 30), (94, 40), (100, 76), (88, 100), (46, 100), (34, 76)], sk2)
    # belly maw
    o = int(p.open * 6)
    c.ell((48, 62, 86, 92 + o), K)
    for k in range(10):
        a = k / 10 * 6.283
        x, y = 67 + math.cos(a) * 16, 77 + o / 2 + math.sin(a) * (13 + o / 2)
        c.line([(x, y), (67 + math.cos(a) * 10, 77 + o / 2 + math.sin(a) * 8)], BONE, 2)
    c.ell((62, 72 + o // 2, 72, 82 + o // 2), BLD2)
    # chest eyes
    for x, y in ((52, 50), (66, 46), (80, 50)):
        beye(c, x, y)
    # head with four horns, crown of fire
    c.ell((48, 6, 86, 42), sk)
    for (a, b, d) in (((52, 14), (36, 0), (30, -4)), ((82, 14), (98, 0), (104, -4)), ((58, 8), (54, -6), (50, -8)), ((76, 8), (80, -6), (84, -8))):
        c.line([a, b, d], (40, 30, 30, 255), 5)
    for x, y in ((58, 20), (67, 18), (76, 20), (62, 26), (72, 26)):
        beye(c, x, y, w=5 if x == 67 else 3, h=3)
    grin(c, 54, 30, 80, 6, int(p.open * 3))
    # arms
    r = int(p.open * 16)
    c.line([(40, 50), (24, 66 - r), (14, 88 - r)], sk2, 10)
    claws(c, 14, 88 - r, -0.5, 1, 4, BONE, 12, 5)
    c.line([(94, 50), (110, 68), (114, 90)], sk, 10)
    claws(c, 114, 90, 0.2, 1, 4, BONE, 12, 5)
    for x, y in ((30, 30), (104, 28), (66, -2)):
        c.px(x, y + 4, FIRE); c.px(x, y + 3, FIRE2)


BOSSES = {
    "golem": (golem, (130, 126, 134, 255), (36, 34, 40, 255)),
    "lich": (lich, (86, 66, 104, 255), (18, 12, 22, 255)),
    "fire_guardian": (fire_guardian, (170, 70, 40, 255), (40, 12, 10, 255)),
    "frost_guardian": (frost_guardian, (200, 214, 230, 255), (36, 42, 56, 255)),
    "venom_guardian": (venom_guardian, (90, 110, 60, 255), (16, 20, 12, 255)),
    "shadow_guardian": (shadow_guardian, (52, 36, 70, 255), (6, 4, 8, 255)),
    "overlord": (overlord, (150, 44, 56, 255), (30, 6, 10, 255)),
}
