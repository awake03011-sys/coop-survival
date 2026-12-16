"""Tiny numpy SDF ray-marcher for the 3D hidden character (상자 고양이)."""
import numpy as np


def norm(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


def rot_y(p, a):
    c, s = np.cos(a), np.sin(a)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    return np.stack([c * x + s * z, y, -s * x + c * z], -1)


def rot_z(p, a):
    c, s = np.cos(a), np.sin(a)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    return np.stack([c * x - s * y, s * x + c * y, z], -1)


def rot_x(p, a):
    c, s = np.cos(a), np.sin(a)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    return np.stack([x, c * y - s * z, s * y + c * z], -1)


def sd_sphere(p, c, r):
    return np.linalg.norm(p - c, axis=-1) - r


def sd_ellipsoid(p, c, r):
    q = (p - c) / r
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / r, axis=-1)
    return k0 * (k0 - 1.0) / (k1 + 1e-9)


def sd_round_box(p, c, b, r):
    q = np.abs(p - c) - (np.array(b) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(np.max(q, axis=-1), 0) - r


def sd_capsule(p, a, b, r):
    a = np.array(a, float); b = np.array(b, float)
    pa = p - a; ba = b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return np.linalg.norm(pa - h[..., None] * ba, axis=-1) - r


def sd_cone_y(p, c, h, r):
    """Rounded cone pointing +y, base radius r at c, height h."""
    q = p - c
    rad = np.sqrt(q[..., 0] ** 2 + q[..., 2] ** 2)
    t = np.clip(q[..., 1] / h, 0, 1)
    d_side = (rad - r * (1 - t)) * (h / np.hypot(h, r))
    d_cap = np.maximum(-q[..., 1], q[..., 1] - h)
    return np.maximum(d_side, d_cap) - 0.02


class Scene:
    """Collects (sdf_fn, material) pairs; evaluate returns min distance and material index."""

    def __init__(self):
        self.parts = []

    def add(self, fn, mat):
        self.parts.append((fn, mat))

    def eval(self, p):
        d = np.full(p.shape[:-1], 1e9)
        m = np.zeros(p.shape[:-1], int)
        for fn, mat in self.parts:
            di = fn(p)
            sel = di < d
            d = np.where(sel, di, d)
            m = np.where(sel, mat, m)
        return d, m

    def dist(self, p):
        return self.eval(p)[0]


def render(scene, mats, size=112, ss=2, cam=(3.4, 3.2, 5.0), target=(0, 0.55, 0), fov=0.42,
           light=(-0.5, 1.0, 0.7), steps=90):
    W = size * ss
    cam = np.array(cam, float)
    tgt = np.array(target, float)
    fwd = norm(tgt - cam)
    right = norm(np.cross(fwd, [0, 1, 0]))
    up = np.cross(right, fwd)
    ys, xs = np.mgrid[0:W, 0:W]
    u = (xs + 0.5) / W * 2 - 1
    v = 1 - (ys + 0.5) / W * 2
    rd = norm(fwd + fov * (u[..., None] * right + v[..., None] * up))
    ro = np.broadcast_to(cam, rd.shape).copy()
    t = np.zeros(rd.shape[:-1])
    hit = np.zeros(t.shape, bool)
    alive = np.ones(t.shape, bool)
    for _ in range(steps):
        p = ro + rd * t[..., None]
        d = scene.dist(p)
        newhit = alive & (d < 0.002)
        hit |= newhit
        alive &= ~newhit & (t < 20)
        t = np.where(alive, t + d * 0.9, t)
    p = ro + rd * t[..., None]
    _, mat = scene.eval(p)
    e = 0.002
    n = np.stack([
        scene.dist(p + [e, 0, 0]) - scene.dist(p - [e, 0, 0]),
        scene.dist(p + [0, e, 0]) - scene.dist(p - [0, e, 0]),
        scene.dist(p + [0, 0, e]) - scene.dist(p - [0, 0, e]),
    ], -1)
    n = norm(n)
    L = norm(np.array(light, float))
    # soft shadow
    sh = np.ones(t.shape)
    ts = np.full(t.shape, 0.03)
    for _ in range(28):
        q = p + n * 0.004 + L * ts[..., None]
        d = scene.dist(q)
        sh = np.minimum(sh, np.clip(10 * d / ts, 0, 1))
        ts = ts + np.clip(d, 0.02, 0.2)
    # ambient occlusion
    ao = np.ones(t.shape)
    for k in range(1, 6):
        h = 0.04 * k
        ao -= (h - scene.dist(p + n * h)) * (0.5 ** k) * 4
    ao = np.clip(ao, 0.35, 1)
    base = np.zeros(t.shape + (3,))
    spec_k = np.zeros(t.shape)
    for i, (col, sp) in enumerate(mats):
        sel = mat == i
        base[sel] = np.array(col) / 255.0
        spec_k[sel] = sp
    diff = np.clip((n * L).sum(-1), 0, 1) * sh
    hemi = 0.5 + 0.5 * n[..., 1]
    view = -rd
    hlf = norm(L + view)
    spec = np.clip((n * hlf).sum(-1), 0, 1) ** 40 * spec_k * sh
    rim = (1 - np.clip((n * view).sum(-1), 0, 1)) ** 3 * 0.35
    col = base * (0.30 * hemi[..., None] * ao[..., None] + 0.85 * diff[..., None]) \
        + spec[..., None] + rim[..., None] * np.array([1.0, 0.95, 0.85])
    col = np.clip(col, 0, 1) ** (1 / 1.15)
    rgba = np.zeros(t.shape + (4,))
    rgba[..., :3] = col
    rgba[..., 3] = hit.astype(float)
    # drop shadow on ground plane y=0 (soft blob): rays that missed but hit plane
    tg = np.where(rd[..., 1] < 0, -ro[..., 1] / rd[..., 1], 1e9)
    pg = ro + rd * tg[..., None]
    sh2 = np.ones(t.shape)
    ts = np.full(t.shape, 0.05)
    for _ in range(24):
        q = pg + np.array([0, 1, 0]) * ts[..., None]
        d = scene.dist(q)
        sh2 = np.minimum(sh2, np.clip(6 * d / ts, 0, 1))
        ts = ts + np.clip(d, 0.03, 0.25)
    gmask = (~hit) & (tg < 1e8) & (np.hypot(pg[..., 0], pg[..., 2]) < 1.6)
    ga = (1 - sh2) * 0.45 * gmask
    rgba[..., :3] = np.where(gmask[..., None] & (rgba[..., 3:] == 0), 0.12, rgba[..., :3])
    rgba[..., 3] = np.where(hit, 1.0, ga)
    from PIL import Image
    img = Image.fromarray((rgba * 255).astype(np.uint8), 'RGBA')
    return img.resize((size, size), Image.LANCZOS)
