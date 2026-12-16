"""상자 고양이 (box cat): 3D hidden character, pre-rendered with smooth shading. Faces LEFT."""
import os, json, math
import numpy as np
from PIL import Image
from sdf import Scene, render, rot_y, rot_z, rot_x, sd_sphere, sd_ellipsoid, sd_round_box, sd_capsule, sd_cone_y

OUT = '/home/claude/boxcat/out'
os.makedirs(OUT, exist_ok=True)

MATS = [
    ((206, 156, 98), 0.05),   # 0 cardboard
    ((236, 214, 160), 0.25),  # 1 tape
    ((246, 162, 82), 0.15),   # 2 orange fur
    ((255, 238, 214), 0.15),  # 3 cream fur
    ((40, 30, 46), 0.9),      # 4 eye
    ((255, 150, 170), 0.3),   # 5 pink (nose, ear inner, beans)
    ((120, 84, 50), 0.05),    # 6 cardboard print / dark
    ((180, 128, 74), 0.05),   # 7 flap (inner, darker)
]


def cat_scene(st):
    """st: dict with yaw, bob, lean, legs, paw, squash, blink"""
    S = Scene()
    yaw, bob, lean, sq = st['yaw'], st['bob'], st['lean'], st['squash']

    def T(p):
        q = rot_y(p, -yaw)
        q = q - np.array([0, bob, 0])
        q = rot_z(q - np.array([0, 0.1, 0]), -lean) + np.array([0, 0.1, 0])
        if sq:
            q = q * np.array([1 / (1 + sq), 1 / (1 - sq), 1 / (1 + sq)])
        return q

    W = lambda f: (lambda p: f(T(p)))
    # box
    S.add(W(lambda q: sd_round_box(q, np.array([0, 0.58, 0]), (0.52, 0.38, 0.44), 0.05)), 0)
    # hollow top so head sits inside: subtract by drawing head over; flaps
    S.add(W(lambda q: sd_round_box(rot_x(q - np.array([0, 0.97, 0.47]), -0.55), np.array([0, 0.0, 0.1]), (0.5, 0.012, 0.14), 0.01)), 7)
    S.add(W(lambda q: sd_round_box(rot_x(q - np.array([0, 0.97, -0.47]), 0.55), np.array([0, 0.0, -0.1]), (0.5, 0.012, 0.14), 0.01)), 7)
    # tape on box side facing camera (+z) and front (-x)
    S.add(W(lambda q: sd_round_box(q, np.array([0, 0.58, 0.445]), (0.08, 0.385, 0.01), 0.005)), 1)
    S.add(W(lambda q: sd_round_box(q, np.array([-0.525, 0.58, 0]), (0.01, 0.385, 0.08), 0.005)), 1)
    # "this side up" arrows on +z face
    for ax in (0.26, -0.3):
        S.add(W(lambda q, ax=ax: sd_round_box(q, np.array([ax, 0.5, 0.448]), (0.022, 0.1, 0.008), 0.006)), 6)
        S.add(W(lambda q, ax=ax: sd_round_box(rot_z(q - np.array([ax - 0.04, 0.6, 0.448]), 0.7), np.zeros(3), (0.02, 0.06, 0.008), 0.006)), 6)
        S.add(W(lambda q, ax=ax: sd_round_box(rot_z(q - np.array([ax + 0.04, 0.6, 0.448]), -0.7), np.zeros(3), (0.02, 0.06, 0.008), 0.006)), 6)
    # head
    hc = np.array([-0.12, 1.12, 0])
    S.add(W(lambda q: sd_ellipsoid(q, hc, np.array([0.36, 0.32, 0.38]))), 2)
    # ears
    for ez in (0.2, -0.2):
        S.add(W(lambda q, ez=ez: sd_cone_y(rot_x(q - np.array([-0.12, 1.33, ez]), -ez * 1.2), np.zeros(3), 0.24, 0.13)), 2)
        S.add(W(lambda q, ez=ez: sd_cone_y(rot_x(q - np.array([-0.165, 1.35, ez]), -ez * 1.2), np.zeros(3), 0.17, 0.07)), 5)
    # muzzle + nose
    S.add(W(lambda q: sd_ellipsoid(q, np.array([-0.4, 1.03, 0]), np.array([0.1, 0.09, 0.17]))), 3)
    S.add(W(lambda q: sd_sphere(q, np.array([-0.49, 1.08, 0]), 0.035)), 5)
    # eyes
    for ez in (0.14, -0.14):
        if st['blink']:
            S.add(W(lambda q, ez=ez: sd_ellipsoid(q, np.array([-0.425, 1.17, ez]), np.array([0.03, 0.012, 0.05]))), 4)
        else:
            S.add(W(lambda q, ez=ez: sd_sphere(q, np.array([-0.41, 1.17, ez]), 0.06)), 4)
    # front paws on box rim (one reaches out on attack)
    pr = st['paw']
    S.add(W(lambda q: sd_sphere(q, np.array([-0.53 - pr, 0.96 + pr * 0.3, 0.17]), 0.085 + pr * 0.03)), 3)
    S.add(W(lambda q: sd_sphere(q, np.array([-0.53, 0.96, -0.17]), 0.085)), 3)
    if pr > 0.05:
        S.add(W(lambda q: sd_sphere(q, np.array([-0.61 - pr, 0.99 + pr * 0.3, 0.17]), 0.04)), 5)
    # legs under the box
    for i, (lx, lz) in enumerate(((-0.3, 0.26), (0.3, 0.26), (-0.3, -0.26), (0.3, -0.26))):
        sw = st['legs'] * (1 if i in (0, 3) else -1)
        S.add(W(lambda q, lx=lx, lz=lz, sw=sw: sd_capsule(q, (lx, 0.22, lz), (lx + sw, 0.07, lz), 0.075)), 2)
    # tail curling up from the back
    tw = st.get('tail', 0)
    pts = [(0.5, 0.55, 0), (0.72, 0.7, 0.05), (0.82, 0.95, 0.08 + tw), (0.74, 1.15, 0.1 + tw)]
    for a, b in zip(pts, pts[1:]):
        S.add(W(lambda q, a=a, b=b: sd_capsule(q, a, b, 0.07)), 2)
    S.add(W(lambda q: sd_sphere(q, np.array(pts[-1]), 0.08)), 3)
    return S


BASE = dict(yaw=0.5, bob=0.0, lean=0.0, legs=0.0, paw=0.0, squash=0.0, blink=False, tail=0.0)
FRAMES = {
    'walk': [dict(legs=0.1, bob=0.0, yaw=0.45, tail=0.04), dict(legs=0.0, bob=0.05, yaw=0.5),
             dict(legs=-0.1, bob=0.0, yaw=0.55, tail=-0.04), dict(legs=0.0, bob=0.05, yaw=0.5)],
    'attack': [dict(lean=-0.12, paw=0.05, squash=0.06), dict(lean=0.18, paw=0.32, bob=0.03), dict(lean=0.05, paw=0.1)],
    'hit': [dict(lean=-0.25, squash=0.12, blink=True), dict(lean=-0.1, squash=0.05, blink=True)],
}
CAM = dict(cam=(-1.6, 2.6, 5.4), target=(-0.05, 0.70, 0), fov=0.172)


def frame(over, size=112):
    st = dict(BASE); st.update(over)
    return render(cat_scene(st), MATS, size=size, **CAM)


if __name__ == '__main__':
    import sys
    if sys.argv[1:] == ['test']:
        frame({}).resize((336, 336), Image.LANCZOS).save(f'{OUT}/test.png')
        sys.exit()
    meta = {}
    for k, lst in FRAMES.items():
        ims = [frame(o) for o in lst]
        n = ims[0].size[0]
        strip = Image.new('RGBA', (n * len(ims), n), (0, 0, 0, 0))
        for i, im in enumerate(ims):
            strip.alpha_composite(im, (i * n, 0))
        strip.save(f'{OUT}/boxcat_{k}.png')
        meta[k] = len(ims)
        print(k)
    frame({}, size=224).save(f'{OUT}/boxcat_reveal_x2.png')
    json.dump({'boxcat': {'group': 'players', 'name': '상자 고양이', 'frame': 112, **meta,
                          'facing': 'left', 'filter': 'linear', 'drawScale': 0.5}},
              open(f'{OUT}/manifest.json', 'w'), ensure_ascii=False, indent=1)
