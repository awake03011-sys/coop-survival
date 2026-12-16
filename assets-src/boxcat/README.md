# 히든 캐릭터 2: 상자 고양이 (boxcat) — 2D 세상에 잘못 들어온 3D 친구

- **3D 렌더 그림** (픽셀 아트가 아님). 부드러운 빛·그림자가 들어가 있어서 일부러 다른 캐릭터와 달라 보이게 함
- `boxcat_walk.png` (4), `boxcat_attack.png` (3), `boxcat_hit.png` (2): **112×112 프레임** 가로 띠, 왼쪽을 봄
  - 게임에서는 **0.5배(56px)로, LINEAR(부드럽게) 필터**로 그릴 것. 다른 캐릭터처럼 NEAREST 로 그리면 안 됨
- `boxcat_reveal_x2.png` (224×224): 해금 연출용 큰 그림
- `stomp_paw.png` (256×256): 스킬 "차원 발 내려찍기"의 거대한 3D 고양이 발 (위에서 내려옴, 발바닥 젤리가 보이는 그림 + 바닥 그림자 포함)
- 생성 코드: `src/` (numpy SDF 레이마처, `python3 boxcat.py`, `python3 paw.py`)
