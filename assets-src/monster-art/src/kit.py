"""Pixel monster kit: draw with primitives at native res, then outline + rim light.
Every monster faces LEFT. Frames: walk 4, attack 3 (windup, strike, recover), hit 2.
"""
from PIL import Image, ImageDraw

K = (6, 4, 10, 255)
EYE = (255, 40, 40, 255)
EYE2 = (150, 0, 10, 255)
BONE = (224, 214, 186, 255)
BONE2 = (160, 150, 124, 255)
BLD = (130, 0, 10, 255)
BLD2 = (200, 20, 30, 255)
PROTECT = {K[:3], EYE[:3], EYE2[:3], BONE[:3], BONE2[:3], BLD[:3], BLD2[:3]}

# glow colours that must not be outlined/rimmed (eyes of other colours etc.)
GLOWS = set()


def glow(c):
    GLOWS.add(c[:3])
    return c


class Pose:
    def __init__(self, kind, i):
        self.kind, self.i = kind, i
        if kind == "walk":
            self.bob = [0, 1, 0, 1][i]
            self.sw = [-1, 0, 1, 0][i]      # leg swing -1..1
            self.lunge = 0
            self.open = [0, 0.3, 0, 0.3][i]  # mouth/arm open
            self.recoil = 0
        elif kind == "attack":
            self.bob = [1, 0, 1][i]
            self.sw = [1, -1, 0][i]
            self.lunge = [3, -5, -1][i]      # +back / -forward (facing left)
            self.open = [0.6, 1.0, 0.4][i]
            self.recoil = 0
        else:  # hit
            self.bob = [1, 0][i]
            self.sw = [0, 0][i]
            self.lunge = [4, 2][i]
            self.open = [0.8, 0.3][i]
            self.recoil = [1, 0.5][i]


class Canvas:
    def __init__(self, n, pose):
        self.n = n
        self.im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)
        self.p = pose
        self.ox = 0
        self.oy = 0

    def T(self, pts, dx=0, dy=0):
        return [(x + self.ox + dx, y + self.oy + dy) for x, y in pts]

    def line(self, pts, c, w=1, dx=0, dy=0):
        self.d.line(self.T(pts, dx, dy), fill=c, width=w)

    def poly(self, pts, c, dx=0, dy=0):
        self.d.polygon(self.T(pts, dx, dy), fill=c)

    def ell(self, box, c, dx=0, dy=0):
        x0, y0, x1, y1 = box
        (a, b), (e, f) = self.T([(x0, y0), (x1, y1)], dx, dy)
        self.d.ellipse((a, b, e, f), fill=c)

    def rect(self, box, c, dx=0, dy=0):
        x0, y0, x1, y1 = box
        (a, b), (e, f) = self.T([(x0, y0), (x1, y1)], dx, dy)
        self.d.rectangle((a, b, e, f), fill=c)

    def px(self, x, y, c, dx=0, dy=0):
        X, Y = int(x + self.ox + dx), int(y + self.oy + dy)
        if 0 <= X < self.n and 0 <= Y < self.n:
            self.im.putpixel((X, Y), c)

    def eye(self, x, y, dx=0, dy=0, big=False, col=EYE, col2=EYE2):
        if big:
            self.rect((x - 1, y - 1, x + 1, y + 1), K, dx, dy)
            self.rect((x - 1, y, x, y), col, dx, dy)
            self.px(x + 1, y, col2, dx, dy)
        else:
            self.px(x, y, col, dx, dy)

    def teeth(self, x0, y0, x1, h, dx=0, dy=0, down=True, step=2):
        for x in range(int(x0), int(x1) + 1, step):
            if down:
                self.line([(x, y0), (x, y0 + h)], BONE, 1, dx, dy)
            else:
                self.line([(x, y0), (x, y0 - h)], BONE, 1, dx, dy)

    def finish(self, light, dark, hit=False):
        im = rim(self.im, light, dark)
        im = outline(im)
        if hit:
            # a pale flash tint baked into first hit frame
            px = im.load()
            for y in range(self.n):
                for x in range(self.n):
                    r, g, b, a = px[x, y]
                    if a and (r, g, b) != K[:3]:
                        px[x, y] = (min(255, r + 90), min(255, g + 70), min(255, b + 70), a)
        return im


def outline(im, col=K):
    n = im.size[0]
    out = im.copy()
    p = im.load()
    o = out.load()
    for y in range(n):
        for x in range(n):
            if p[x, y][3] == 0:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    X, Y = x + dx, y + dy
                    if 0 <= X < n and 0 <= Y < n and p[X, Y][3] and p[X, Y][:3] != col[:3]:
                        o[x, y] = col
                        break
    return out


def rim(im, light, dark):
    n = im.size[0]
    p = im.load()
    out = im.copy()
    o = out.load()
    for y in range(n):
        for x in range(n):
            c = p[x, y]
            if not c[3] or c[:3] in PROTECT or c[:3] in GLOWS:
                continue
            up = p[x, y - 1] if y > 0 else (0, 0, 0, 0)
            lf = p[x - 1, y] if x > 0 else (0, 0, 0, 0)
            dn = p[x, y + 1] if y < n - 1 else (0, 0, 0, 0)
            if up[3] == 0 or lf[3] == 0:
                o[x, y] = light
            elif dn[3] == 0:
                o[x, y] = dark
    return out


FRAMES = [("walk", 4), ("attack", 3), ("hit", 2)]


def render(fn, n, light, dark):
    """fn(canvas, pose) draws one frame. Returns dict kind -> list of images."""
    out = {}
    for kind, count in FRAMES:
        frames = []
        for i in range(count):
            pose = Pose(kind, i)
            cv = Canvas(n, pose)
            m = n // 64
            cv.ox = pose.lunge * m
            cv.oy = pose.bob * m
            fn(cv, pose)
            frames.append(cv.finish(light, dark, hit=(kind == "hit" and i == 0)))
        out[kind] = frames
    return out


def strip(frames):
    n = frames[0].size[0]
    s = Image.new("RGBA", (n * len(frames), n), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        s.alpha_composite(f, (i * n, 0))
    return s


def eye_pixels(frame):
    """Return list of (x,y) eye pixels for the given frame (bright red or registered glows)."""
    pts = []
    p = frame.load()
    n = frame.size[0]
    for y in range(n):
        for x in range(n):
            c = p[x, y]
            if c[3] and (c[:3] == EYE[:3]):
                pts.append((x, y))
    return pts
