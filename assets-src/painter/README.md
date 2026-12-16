# 히든 캐릭터 3: 숨은 화가 (painter) — 숨은 관리자(운영자)

- `painter_walk.png` (4), `painter_attack.png` (3, 붓 휘두르기 · 2번째 칸에 무지개 붓 자국), `painter_hit.png` (2): 56×56, 왼쪽을 봄, NEAREST
- 분홍 베레모, 곱슬 머리, 노란 멜빵바지(물감 자국), 팔레트, 붓
- `painter_reveal_x4.png` (224×224): 해금 연출용
- `easel_lottery.png` (64×64): 그림 복권 이젤 — 물감 덮인 캔버스 + 가운데 은색 긁는 칸
- `easel_lottery_open.png` (64×64): 긁은 뒤 (별 그림). 상품마다 그림은 코드로 아이콘을 얹어도 됨
- `brush_stroke.png` (96×48): 그림을 그려 보스를 불러낼 때 쓰는 무지개 붓 자국
- 생성 코드: `src/painter.py` (cute-art 의 ckit 사용)
