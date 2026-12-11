#!/usr/bin/env python3
"""
Ninja Adventure 에셋 팩(pixel-boy, CC0)에서 게임에 실제로 쓰는 그림·소리만 골라
client/public/assets/ 로 옮기는 스크립트.

    python3 scripts/pack-assets.py <팩 폴더>

  <팩 폴더>: 원본 팩 (assets-upload 브랜치의 assets-src/ninja-adventure/)
    git archive origin/assets-upload assets-src/ninja-adventure | tar -x -C /tmp/na
    python3 scripts/pack-assets.py /tmp/na/assets-src/ninja-adventure

- 캐릭터·몬스터·보스 스프라이트 시트와 소리 파일은 그대로 복사 (이름만 게임 키로)
- 타일셋에서 쓰는 조각(나무, 바위, 건물, 바닥)은 잘라서 게임 크기로 키워 저장 (픽셀이 뭉개지지 않게 최근접 확대)
- 원본 팩 폴더는 저장소에 넣지 않는다

필요: Pillow (pip install pillow)
"""
import os
import shutil
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "client", "public", "assets")

# ── 그대로 복사하는 스프라이트 시트 (게임 키 → 팩 경로) ──
# 캐릭터 시트: 16x16 칸, 4열(아래/위/왼/오른쪽) x 7행 (0~3 걷기, 4 공격, 5 점프, 6 기타)
# 몬스터 시트: 16x16 칸, 4열(방향) x 4행(걷기)
SHEETS = {
    # 플레이어 (직업별)
    "sprites/players/none.png": "Actor/Character/Boy/SpriteSheet.png",
    "sprites/players/warrior.png": "Actor/Character/Knight/SpriteSheet.png",
    "sprites/players/hunter.png": "Actor/Character/Hunter/SpriteSheet.png",
    "sprites/players/builder.png": "Actor/Character/Samurai/SpriteSheet.png",
    "sprites/players/gatherer.png": "Actor/Character/NinjaGreen/SpriteSheet.png",
    # 몬스터 (사람형은 캐릭터 시트 → 공격 모션 있음)
    "sprites/monsters/zombie.png": "Actor/Character/DemonGreen/SpriteSheet.png",
    "sprites/monsters/skeleton.png": "Actor/Character/Skeleton/SpriteSheet.png",
    "sprites/monsters/shield.png": "Actor/Character/RedGladiator/SpriteSheet.png",
    "sprites/monsters/shaman.png": "Actor/Character/NinjaMageBlack/SpriteSheet.png",
    "sprites/monsters/wolf.png": "Actor/Monster/Beast/Beast.png",
    "sprites/monsters/troll.png": "Actor/Monster/Bear/SpriteSheet.png",
    "sprites/monsters/bomb_bat.png": "Actor/Monster/YellowsBat/SpriteSheet.png",
    "sprites/monsters/mole.png": "Actor/Monster/Mole/Mole.png",
    "sprites/monsters/spider.png": "Actor/Monster/SpiderRed/SpriteSheet.png",
    "sprites/monsters/slime.png": "Actor/Monster/Slime2/Slime2.png",
    "sprites/monsters/giant_bat.png": "Actor/Monster/BlueBat/SpriteSheet.png",
    # 보스 (가로 한 줄 애니메이션)
    "sprites/bosses/golem_walk.png": "Actor/Boss/DemonCyclop/Walk.png",
    "sprites/bosses/golem_hit.png": "Actor/Boss/DemonCyclop/Hit.png",
    "sprites/bosses/lich_walk.png": "Actor/Boss/GiantSpirit/Idle.png",
    "sprites/bosses/lich_hit.png": "Actor/Boss/GiantSpirit/Hit.png",
    "sprites/bosses/fire_guardian_walk.png": "Actor/Boss/GiantFlam/Idle.png",
    "sprites/bosses/fire_guardian_hit.png": "Actor/Boss/GiantFlam/Hit.png",
    "sprites/bosses/frost_guardian_walk.png": "Actor/Boss/GiantBlueSamurai/Walk.png",
    "sprites/bosses/frost_guardian_hit.png": "Actor/Boss/GiantBlueSamurai/Hit.png",
    "sprites/bosses/venom_guardian_walk.png": "Actor/Boss/GiantBamboo/Walk.png",
    "sprites/bosses/venom_guardian_hit.png": "Actor/Boss/GiantBamboo/Hit.png",
    "sprites/bosses/venom_guardian_attack.png": "Actor/Boss/GiantBamboo/Attack.png",
    "sprites/bosses/shadow_guardian_walk.png": "Actor/Boss/TenguBlue/Walk.png",
    "sprites/bosses/shadow_guardian_hit.png": "Actor/Boss/TenguBlue/Hit.png",
    "sprites/bosses/overlord_walk.png": "Actor/Boss/GiantRedSamurai/Walk.png",
    "sprites/bosses/overlord_hit.png": "Actor/Boss/GiantRedSamurai/Hit.png",
}

# ── 소리 (그대로 복사) ──
SOUNDS = {
    "audio/music/day.ogg": "Audio/Musics/5 - Peaceful.ogg",
    "audio/music/night.ogg": "Audio/Musics/28 - Tension.ogg",
    "audio/sfx/swing.wav": "Audio/Sounds/Whoosh & Slash/Slash.wav",
    "audio/sfx/monster_hit.wav": "Audio/Sounds/Hit & Impact/Hit1.wav",
    "audio/sfx/player_hurt.wav": "Audio/Sounds/Hit & Impact/Hit5.wav",
    "audio/sfx/explosion.wav": "Audio/Sounds/Elemental/Explosion.wav",
    "audio/sfx/heal.wav": "Audio/Sounds/Magic & Skill/Heal.wav",
    "audio/sfx/power_up.wav": "Audio/Sounds/Bonus/PowerUp1.wav",
    "audio/sfx/skill.wav": "Audio/Sounds/Magic & Skill/Magic1.wav",
    "audio/sfx/shoot.wav": "Audio/Sounds/Whoosh & Slash/Whoosh.wav",
}

NATURE = "Backgrounds/Tilesets/TilesetNature.png"
FLOOR = "Backgrounds/Tilesets/TilesetFloor.png"
HOUSE = "Backgrounds/Tilesets/TilesetHouse.png"
ELEMENT = "Backgrounds/Tilesets/TilesetElement.png"
CAMP = "Backgrounds/Tilesets/tileset_camp.png"
TOWERS = "Backgrounds/Tilesets/TilesetTowers.png"


def tower(i):
    """TilesetTowers: 32x32 칸, 12열"""
    c, r = i % 12, i // 12
    return (c * 32, r * 32, c * 32 + 32, r * 32 + 32)


# ── 타일셋에서 잘라 쓰는 조각: 게임 키 → (타일셋, 상자(x0,y0,x1,y1), 배율) ──
# 잘라낸 뒤 투명한 가장자리는 다듬는다 (trim). 배율은 최근접 확대.
PIECES = {
    # 자원
    "tree": (NATURE, (0, 0, 32, 32), 2),
    "tree_2": (NATURE, (32, 0, 64, 32), 2),
    "tree_3": (NATURE, (256, 0, 288, 32), 2),
    "stump": (NATURE, (64, 128, 80, 144), 2),
    "rock": (NATURE, (258, 132, 287, 159), 1.5),
    "rubble": (NATURE, (288, 144, 304, 160), 2),
    "ore_vein": (NATURE, (114, 227, 142, 252), 1.5),
    "ore_vein_remains": (NATURE, (96, 224, 112, 240), 2),
    "copper_vein": (NATURE, (146, 259, 174, 284), 1.5),
    "copper_vein_remains": (NATURE, (96, 272, 112, 288), 2),
    "crystal_node": (NATURE, (114, 259, 142, 284), 1.5),
    "crystal_node_remains": (NATURE, (96, 256, 112, 272), 2),
    # 건물
    "wood_wall": (HOUSE, (176, 80, 192, 96), 2),
    "stone_wall": (HOUSE, (176, 144, 192, 160), 2),
    "door": (HOUSE, (128, 48, 144, 64), 2),
    "workbench": (HOUSE, (466, 132, 494, 155), 1.25),
    "furnace": (HOUSE, (466, 178, 494, 206), 1.25),
    "blacksmith": (HOUSE, (465, 209, 495, 238), 1.25),
    "storage": (ELEMENT, (0, 0, 16, 16), 2),
    "bed": (CAMP, (130, 80, 159, 110), 1),
    "campfire": (CAMP, (193, 80, 224, 111), 1),
    "arrow_turret": (TOWERS, tower(0), 1.25),
    "cannon_turret": (TOWERS, tower(12), 1.25),
    "frost_turret": (TOWERS, tower(15), 1.25),
    "flame_turret": (TOWERS, tower(21), 1.25),
    "magic_turret": (TOWERS, tower(33), 1.25),
    "watchtower": (TOWERS, tower(24), 1.25),
    "lamp_tower": (TOWERS, tower(6), 1.25),
    "heal_totem": (TOWERS, tower(18), 1.25),
}

# 바닥 풀: TilesetFloor 의 밝은 풀 타일 4종 (16x16) → 32x32 로 키워 가로로 이어 붙임
GRASS_TILES = [(0, 192), (48, 176), (32, 192), (64, 192)]


def trim(im):
    box = im.getbbox()
    return im.crop(box) if box else im


def scale(im, k):
    if k == 1:
        return im
    return im.resize((round(im.width * k), round(im.height * k)), Image.NEAREST)


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    src = sys.argv[1]

    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)

    for dst, rel in {**SHEETS, **SOUNDS}.items():
        path = os.path.join(OUT, dst)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        shutil.copyfile(os.path.join(src, rel), path)

    os.makedirs(os.path.join(OUT, "tiles"), exist_ok=True)
    cache = {}
    for key, (sheet, box, k) in PIECES.items():
        if sheet not in cache:
            cache[sheet] = Image.open(os.path.join(src, sheet)).convert("RGBA")
        piece = scale(trim(cache[sheet].crop(box)), k)
        piece.save(os.path.join(OUT, "tiles", key + ".png"), optimize=True)

    floor = Image.open(os.path.join(src, FLOOR)).convert("RGBA")
    grass = Image.new("RGBA", (32 * len(GRASS_TILES), 32))
    for i, (x, y) in enumerate(GRASS_TILES):
        grass.paste(scale(floor.crop((x, y, x + 16, y + 16)), 2), (i * 32, 0))
    grass.save(os.path.join(OUT, "tiles", "grass.png"), optimize=True)

    shutil.copyfile(os.path.join(src, "LICENSE.txt"), os.path.join(OUT, "LICENSE-ninja-adventure.txt"))

    total = 0
    count = 0
    for d, _, files in os.walk(OUT):
        for f in files:
            total += os.path.getsize(os.path.join(d, f))
            count += 1
    print(f"{count} files, {total / 1024:.0f} KB -> {OUT}")


if __name__ == "__main__":
    main()
