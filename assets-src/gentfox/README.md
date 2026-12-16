# 나비넥타이 여우 (gentfox) — 사용자가 직접 그린 원화 (크레용 그림체)

- 사용자가 그린 9칸 그림을 배경만 지우고 그대로 씀 (`original_sheet.png` 이 원본)
- `gentfox_walk.png` (4칸) · `gentfox_attack.png` (3칸) · `gentfox_hit.png` (2칸): **128×128 프레임**, 왼쪽을 봄
  - walk: 서 있기 · 나비넥타이 만지기 · 손 흔들기 · 서 있기
  - attack: 손가락으로 가리키기 · 반짝 손 흔들기 · 입가에 손
  - hit: 눈 감고 "푸" · 서 있기
- 게임에서는 **0.48배, LINEAR(부드럽게) 필터**로 그릴 것 (크레용 느낌이 살게). NEAREST 로 그리지 말 것
- `gentfox_reveal_x2.png` (256×256): 큰 그림
