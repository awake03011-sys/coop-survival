"""Cute kit: 48px drawings, feet/mouth driven by pose, then squash/bob/lunge transforms.
All characters face LEFT (props on the left side read as 'front')."""
import sys
sys.path.insert(0, '/home/claude/sprites/art')
from PIL import Image, ImageDraw
from kit import outline, rim, K

N = 56
OX, OY = 4, 7
SCALE = [1.0]  # pet growth: scale around (24, 46)
EYE = (30, 22, 30, 255); HI = (255, 255, 255, 255); BL = (255, 150, 160, 255)


class St:
    def __init__(self, kind, i):
        self.kind, self.i = kind, i
        if kind == 'walk':
            self.step = [-1, 0, 1, 0][i]; self.open = 0; self.bob = [0, -1, 0, -1][i]
            self.sq = [0.0, -0.06, 0.0, -0.06][i]; self.lunge = 0; self.flash = False
        elif kind == 'attack':
            self.step = [0, 1, 0][i]; self.open = [0.5, 1, 0.3][i]; self.bob = [0, -2, 0][i]
            self.sq = [0.12, -0.1, 0.04][i]; self.lunge = [2, -4, -1][i]; self.flash = False
        else:
            self.step = 0; self.open = [1, 0.4][i]; self.bob = 0
            self.sq = [0.15, 0.06][i]; self.lunge = [3, 1][i]; self.flash = (i == 0)


class _Img:
    """putpixel with offset; everything else passes through."""
    def __init__(self, im): self._im = im
    def putpixel(self, xy, c):
        x, y = _p(xy[0], xy[1]); x, y = int(x), int(y)
        if 0 <= x < self._im.size[0] and 0 <= y < self._im.size[1]: self._im.putpixel((x, y), c)
    def __getattr__(self, k): return getattr(self._im, k)


def _p(x, y):
    s = SCALE[0]
    return ((x - 24) * s + 24 + OX, (y - 46) * s + 46 + OY)


def _sh(a):
    if isinstance(a, (list, tuple)) and a and isinstance(a[0], (list, tuple)):
        return [_p(p[0], p[1]) for p in a]
    if isinstance(a, (list, tuple)) and len(a) == 4 and all(isinstance(v, (int, float)) for v in a):
        x0, y0 = _p(a[0], a[1]); x1, y1 = _p(a[2], a[3])
        return (x0, y0, x1, y1)
    if isinstance(a, (list, tuple)) and len(a) == 2 and all(isinstance(v, (int, float)) for v in a):
        return _p(a[0], a[1])
    return a


class _Draw:
    def __init__(self, d): self._d = d
    def __getattr__(self, k):
        f = getattr(self._d, k)
        def g(xy, *a, **kw): return f(_sh(xy), *a, **kw)
        return g


def new(n=N):
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def face(d, im, x, y, gap=8, mouth='smile', blush=True, open_=0, eyes='dot'):
    for ex in (x - gap // 2, x + gap // 2):
        if eyes == 'dot':
            d.ellipse((ex - 2, y - 2, ex + 1, y + 1), fill=EYE); im.putpixel((ex - 1, y - 1), HI)
        elif eyes == 'sleepy':
            d.line([(ex - 2, y), (ex + 1, y)], fill=EYE)
        elif eyes == 'angry':
            d.ellipse((ex - 2, y - 1, ex + 1, y + 2), fill=EYE); im.putpixel((ex - 1, y), HI)
            sgn = 1 if ex < x else -1
            d.line([(ex - 3, y - 3 - sgn), (ex + 2, y - 3 + sgn)], fill=EYE)
    if blush:
        d.ellipse((x - gap // 2 - 5, y + 2, x - gap // 2 - 2, y + 4), fill=BL)
        d.ellipse((x + gap // 2 + 1, y + 2, x + gap // 2 + 4, y + 4), fill=BL)
    if open_ > 0.6:
        d.ellipse((x - 2, y + 2, x + 2, y + 6), fill=EYE); d.point((x, y + 5), fill=(240, 110, 120, 255))
    elif mouth == 'smile':
        d.arc((x - 2, y, x + 2, y + 4), 20, 160, fill=EYE)
    elif mouth == 'o':
        d.ellipse((x - 1, y + 2, x + 1, y + 4), fill=EYE)
    elif mouth == 'grump':
        d.arc((x - 3, y + 3, x + 3, y + 7), 200, 340, fill=EYE)
    elif mouth == 'fang':
        d.arc((x - 2, y, x + 2, y + 4), 20, 160, fill=EYE); d.point((x - 1, y + 4), fill=HI); d.point((x + 2, y + 4), fill=HI)


def transform(im, st, scale=1):
    n = im.size[0]
    w = max(1, int(n * (1 + st.sq))); h = max(1, int(n * (1 - st.sq)))
    sq = im.resize((w, h), Image.NEAREST)
    x = (n - w) // 2 + st.lunge * scale
    y = n - h + st.bob * scale
    tmp = Image.new('RGBA', (n * 2, n * 2), (0, 0, 0, 0))
    tmp.alpha_composite(sq, (n // 2 + x, n // 2 + y))
    out = tmp.crop((n // 2, n // 2, n // 2 + n, n // 2 + n))
    if st.flash:
        px = out.load()
        for yy in range(n):
            for xx in range(n):
                r, g, b, a = px[xx, yy]
                if a:
                    px[xx, yy] = (min(255, r + 80), min(255, g + 80), min(255, b + 80), a)
    return out


FRAMES = [('walk', 4), ('attack', 3), ('hit', 2)]


def render(fn, light, dark, up=1):
    """fn(d, im, st) draws on 48x48. up=2 -> output 96 (bosses)."""
    out = {}
    for kind, cnt in FRAMES:
        fr = []
        for i in range(cnt):
            st = St(kind, i)
            im, d = new()
            fn(_Draw(d), _Img(im), st)
            im = outline(rim(im, light, dark))
            if up > 1:
                im = im.resize((N * up, N * up), Image.NEAREST)
            fr.append(transform(im, st, up))
        out[kind] = fr
    return out


def strip(frames):
    n = frames[0].size[0]
    s = Image.new('RGBA', (n * len(frames), n), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        s.alpha_composite(f, (i * n, 0))
    return s


def feet(d, xs, y, col, st, w=6, h=5):
    for k, x in enumerate(xs):
        off = st.step * (1 if k % 2 == 0 else -1) * 2
        d.ellipse((x - w // 2 + off, y - h // 2 - abs(off) // 2, x + w // 2 + off, y + h // 2 - abs(off) // 2), fill=col)
