import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from PIL import Image, ImageDraw
from kit import render, strip, eye_pixels
from monsters import MONSTERS

only = sys.argv[1:]
OUT = "/home/claude/sprites/out"
os.makedirs(OUT, exist_ok=True)
tables = [("monsters", MONSTERS, 64)]
try:
    from bosses import BOSSES
    tables.append(("bosses", BOSSES, 128))
except ImportError:
    pass

manifest = {}
for group, table, n in tables:
    os.makedirs(f"{OUT}/{group}", exist_ok=True)
    rows = []
    for name, (fn, light, dark) in table.items():
        if only and name not in only:
            continue
        fr = render(fn, n, light, dark)
        for kind, frames in fr.items():
            strip(frames).save(f"{OUT}/{group}/{name}_{kind}.png")
        eyes = eye_pixels(fr["walk"][0])
        manifest[name] = {"group": group, "frame": n, "walk": 4, "attack": 3, "hit": 2,
                          "facing": "left", "eyes": eyes[:8]}
        rows.append((name, fr))
    if not rows:
        continue
    S = 3 if n == 64 else 2
    cols = 9
    pad = 4
    W = cols * (n * S + pad) + 160
    H = len(rows) * (n * S + pad)
    sheet = Image.new("RGBA", (W, H), (58, 62, 92, 255))
    d = ImageDraw.Draw(sheet)
    for r, (name, fr) in enumerate(rows):
        y = r * (n * S + pad)
        d.text((6, y + 6), name, fill=(230, 230, 230, 255))
        x = 160
        for kind in ("walk", "attack", "hit"):
            for f in fr[kind]:
                sheet.alpha_composite(f.resize((n * S, n * S), Image.NEAREST), (x, y))
                x += n * S + pad
    sheet.save(f"{OUT}/preview_{group}.png")

old = {}
mp = f"{OUT}/manifest.json"
if only and os.path.exists(mp):
    old = json.load(open(mp))
old.update(manifest)
json.dump(old, open(mp, "w"), indent=1)
print("ok", list(manifest))
