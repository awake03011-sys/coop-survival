# 펫 성장 · 펫 마당 · 꾸미기 추가 그림 (게임 전용 오리지널 아트)

- `pets/<pet>_<stage>_{walk,attack,hit}.png` — 펫 6종 × 단계 3개 (baby 아기 / child 어린이 / adult 어른), 칸 56x56, walk 4 / attack 3 / hit 2, 왼쪽을 봄
  - 단계가 오를수록 크기가 커지고 장식이 붙어요 (젤리 왕관, 다람쥐 도토리 가방, 박쥐 목도리, 버섯 빛나는 점, 구름 무지개, 털실 목도리)
  - baby 는 기존 cute-extras 의 펫과 같은 그림
- `yard/pet_house.png` — 펫 집 48x48
- `yard/fence_{h,v,gate}.png` — 펫 마당 울타리 32x32 (가로 / 세로 / 문)
- `yard/bowl_food.png`, `yard/bowl_water.png` — 밥그릇·물그릇 16x16
- `decor/<id>.png` — 꾸미기 건물 8종 48x48 × 2칸 반복
  - deco_bench 분홍 쿠션 벤치, deco_swing 그네, deco_picnic 피크닉 돗자리, deco_mailbox 우체통(편지 깃발),
    deco_lamp 가로등(밤 빛 효과는 게임에서 추가), deco_flower_arch 꽃 아치, deco_duck_pond 오리 연못, deco_rainbow 무지개 구름
- `preview_petgrow.png` — 확인용, `src/` — 생성 코드
