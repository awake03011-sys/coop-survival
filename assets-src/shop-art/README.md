# 상점 그림 (게임 전용 오리지널 아트)

- `shop_building.png` — 상점 건물 64x64 × 2칸 (간판 흔들림 반복). 2x2 타일 크기
- `merchant_{walk,attack,hit}.png` — 알파카 상인, 칸 56x56, walk 4 / attack 3 (손 흔들어 인사) / hit 2, 왼쪽을 봄
- `coin16.png`, `coin24.png` — 별사탕 코인 16x16 / 24x24 × 4칸 회전 (HUD·떨어진 코인·상점 가격 표시)
- `items/<id>.png` — 24x24 물건 아이콘 (manifest.json 에 한국어 이름)
  - seed_carrot 당근 씨앗, seed_berry 딸기 씨앗, seed_sunflower 해바라기 씨앗
  - potion_heal 하트 물약(회복), potion_speed 번개 물약(빨라짐), potion_power 별 물약(강해짐)
  - pet_cookie 펫 쿠키(펫 기분), pet_jelly 말랑 젤리(펫 성장)
  - gift_hat 깜짝 선물(랜덤 모자), deco_box 꾸미기 상자(랜덤 꾸미기), teleport_scroll 귀환 두루마리(마을로)
- `preview_shop.png` — 확인용, `src/` — 생성 코드
