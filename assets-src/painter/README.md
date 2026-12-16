# 히든 캐릭터 3: 숨은 화가 (painter) — 숨은 관리자

- 사용자가 다듬은 원화(`original_sheet.png`, 부드러운 그림체)를 배경만 지우고 씀. 분홍 베레모 버전 두 자세로 동작을 만듦
- `painter_walk.png` (4) · `painter_attack.png` (3, 2~3번째 칸이 붓 들고 "와!") · `painter_hit.png` (2): **128×128 프레임**
  - 게임에서는 **0.48배, LINEAR(부드럽게) 필터**로 그릴 것 (여우신사·상자 고양이처럼). NEAREST 로 그리지 말 것
  - 정면을 보는 그림이라 좌우 뒤집기는 해도 되고 안 해도 됨
- `painter_reveal.png`: 해금 연출용 큰 그림
- `easel_lottery.png` / `easel_lottery_open.png` (**128×128**, 사용자 원화 `original_easel.png` 에서 배경만 지움): 그림 복권 이젤 (긁기 전: 물감 + 은색 긁는 칸 / 긁은 뒤: 별 그림). 발밑에 풀·꽃 포함
  - 맵에서는 **0.5배(64px)**, LINEAR 로 그릴 것. 상품 아이콘은 긁은 뒤 그림의 별 자리에 얹음
- `brush_stroke.png` (96×48): 그림 소환 때 무지개 붓 자국
