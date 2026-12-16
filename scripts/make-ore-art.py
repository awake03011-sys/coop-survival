#!/usr/bin/env python3
"""
50단계: ore-art 브랜치의 광석 그림(assets-src/ores/*_128.png · *_48.png)으로 게임 그림 만들기.

  python3 scripts/make-ore-art.py <assets-src/ores 폴더>

만드는 것 (client/public/assets/ores/):
  node_<이름>.png      필드 광석 노드 (가장 긴 변 112px + 밝고 아주 얇은 테두리, 화면에는 0.4배)
  node_<이름>_c1.png   캐다가 금 간 그림 (1단계)
  node_<이름>_c2.png   캐다가 더 금 간 그림 (2단계)
  rem_<이름>.png       다 캔 자리 (작고 어둡게 납작한 부스러기)
  icon_<이름>.png      자원 아이콘 48px (원석)
  icon_<이름>_bar.png  자원 아이콘 48px + 작은 반짝임 (정제 자원)
이름: iron · copper · gold · crystal · silver(돌)
"""
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

NAMES = ["iron", "copper", "gold", "crystal", "silver"]
NODE_MAX = 112  # 노드 그림의 가장 긴 변 (화면 0.4배 → 약 45px)
PAD = 4
OUT = Path(__file__).resolve().parent.parent / "client/public/assets/ores"


def crop(im: Image.Image) -> Image.Image:
    return im.crop(im.getchannel("A").getbbox())


def fit(im: Image.Image, longest: int) -> Image.Image:
    w, h = im.size
    k = longest / max(w, h)
    return im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)


def pad(im: Image.Image, p: int) -> Image.Image:
    out = Image.new("RGBA", (im.width + p * 2, im.height + p * 2), (0, 0, 0, 0))
    out.alpha_composite(im, (p, p))
    return out


def rim(im: Image.Image, width: int, color=(255, 248, 225), alpha=0.7) -> Image.Image:
    """밤에도 보이게: 그림 바깥에 밝고 아주 얇은 테두리"""
    a = im.getchannel("A").point(lambda v: 255 if v > 40 else 0)
    grown = a.filter(ImageFilter.MaxFilter(width * 2 + 1)).filter(ImageFilter.GaussianBlur(0.6))
    edge = ImageChops.subtract(grown, a.filter(ImageFilter.MaxFilter(1)))
    edge = edge.point(lambda v: int(v * alpha))
    layer = Image.new("RGBA", im.size, color + (0,))
    layer.putalpha(edge)
    out = layer.copy()
    out.alpha_composite(im)
    return out


def cracks(im: Image.Image, level: int, seed: int) -> Image.Image:
    """금 간 모습: 그림 안쪽에만 어두운 갈래 금 (level 1 = 2갈래, 2 = 4갈래 + 조금 어둡게)"""
    rnd = random.Random(seed)
    w, h = im.size
    lines = Image.new("L", im.size, 0)
    d = ImageDraw.Draw(lines)
    cx, cy = w * 0.5, h * 0.45
    n = 2 if level == 1 else 4
    for i in range(n):
        ang = (i / n) * math.tau + rnd.uniform(-0.5, 0.5)
        x, y = cx + rnd.uniform(-6, 6), cy + rnd.uniform(-6, 6)
        length = min(w, h) * (0.32 if level == 1 else 0.42)
        steps = 5
        for _ in range(steps):
            ang += rnd.uniform(-0.6, 0.6)
            nx, ny = x + math.cos(ang) * length / steps, y + math.sin(ang) * length / steps
            d.line([(x, y), (nx, ny)], fill=255, width=4 if level == 2 else 3)
            x, y = nx, ny
    inside = im.getchannel("A").point(lambda v: 255 if v > 200 else 0).filter(ImageFilter.MinFilter(9))
    mask = ImageChops.multiply(lines, inside)
    base = im if level == 1 else ImageEnhance.Brightness(im).enhance(0.9)
    dark = Image.new("RGBA", im.size, (35, 25, 20, 255))
    out = base.copy()
    out.paste(dark, (0, 0), mask)
    # 금 옆 밝은 가장자리 (입체감)
    hi = ImageChops.subtract(mask.filter(ImageFilter.MaxFilter(3)), mask).point(lambda v: v // 3)
    out.paste(Image.new("RGBA", im.size, (255, 255, 255, 255)), (1, 1), ImageChops.multiply(hi, inside))
    return out


def remains(im: Image.Image) -> Image.Image:
    """다 캔 자리: 작게 · 납작하게 · 어둡고 흐리게"""
    w, h = im.size
    small = im.resize((max(1, round(w * 0.5)), max(1, round(h * 0.32))), Image.LANCZOS)
    small = ImageEnhance.Color(small).enhance(0.45)
    small = ImageEnhance.Brightness(small).enhance(0.6)
    a = small.getchannel("A").point(lambda v: int(v * 0.85))
    small.putalpha(a)
    return pad(small, PAD)


def sparkle(im: Image.Image) -> Image.Image:
    """정제 자원: 오른쪽 위 작은 4갈래 반짝임 (흰 별 + 어두운 테두리)"""
    out = im.copy()
    d = ImageDraw.Draw(out)
    cx, cy, r, t = im.width - 11, 11, 11, 3.4
    star = []
    for i in range(8):
        ang = i * math.pi / 4 - math.pi / 2
        rr = r if i % 2 == 0 else t
        star.append((cx + math.cos(ang) * rr, cy + math.sin(ang) * rr))
    d.polygon(star, fill=(255, 255, 255, 255), outline=(40, 30, 20, 255))
    d.ellipse([cx - 1.6, cy - 1.6, cx + 1.6, cy + 1.6], fill=(255, 230, 120, 255))
    return out


def main():
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "assets-src/ores")
    OUT.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(NAMES):
        big = crop(Image.open(src / f"{name}_128.png").convert("RGBA"))
        node = fit(big, NODE_MAX)
        lit = lambda im: rim(pad(im, PAD), 3)
        lit(node).save(OUT / f"node_{name}.png", optimize=True)
        lit(cracks(node, 1, 11 + i)).save(OUT / f"node_{name}_c1.png", optimize=True)
        lit(cracks(node, 2, 11 + i)).save(OUT / f"node_{name}_c2.png", optimize=True)
        remains(node).save(OUT / f"rem_{name}.png", optimize=True)
        icon = Image.open(src / f"{name}_48.png").convert("RGBA")
        icon.save(OUT / f"icon_{name}.png", optimize=True)
        sparkle(icon).save(OUT / f"icon_{name}_bar.png", optimize=True)
    print("ok", sorted(p.name for p in OUT.iterdir()))


if __name__ == "__main__":
    main()
