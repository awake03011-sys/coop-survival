#!/usr/bin/env python3
"""
귀여운 오리지널 캐릭터 그림(게임 전용)을 게임에서 쓰는 위치로 옮기는 스크립트.

    git archive origin/cute-art assets-src/cute-art | tar -x -C /tmp/cute
    python3 scripts/copy-cute-art.py /tmp/cute/assets-src/cute-art

    # 15단계 추가 그림 (펫·모자·꾸미기 건물·이모티콘)
    git archive origin/cute-extras assets-src/cute-extras | tar -x -C /tmp/cute
    python3 scripts/copy-cute-art.py /tmp/cute/assets-src/cute-extras

  client/public/assets/sprites/ 로 복사한다 (미리보기 그림·그림 생성 코드는 저장소에 넣지 않음).
- 원본 폴더(assets-src/)는 저장소에 넣지 않는다.
"""
import glob
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "client", "public", "assets", "sprites")


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src = sys.argv[1]
    n = 0
    # 원본에 있는 그룹 폴더만 새로 덮어쓴다 (다른 그룹은 그대로)
    for group in ("players", "monsters", "bosses", "pets", "hats", "decor", "emotes"):
        if not os.path.isdir(os.path.join(src, group)):
            continue
        shutil.rmtree(os.path.join(OUT, group), ignore_errors=True)
        os.makedirs(os.path.join(OUT, group))
        for f in sorted(glob.glob(os.path.join(src, group, "*.png"))):
            shutil.copyfile(f, os.path.join(OUT, group, os.path.basename(f)))
            n += 1
    print(f"{n} sheets -> {OUT}")


if __name__ == "__main__":
    main()
