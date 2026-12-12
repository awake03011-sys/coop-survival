# 추가 귀여운 그림: 펫, 꾸미기 모자, 꾸미기 건물, 이모티콘 (게임 전용 오리지널 아트)

- `pets/<id>_{walk,attack,hit}.png` — 펫 6종, 칸 56x56, walk 4 / attack 3 / hit 2, 왼쪽을 봄 (오른쪽 이동 시 뒤집기). 플레이어보다 작게 그려져 있음
  - pet_jelly 아기 젤리, pet_squirrel 아기 다람쥐, pet_bat 아기 박쥐, pet_shroom 아기 버섯, pet_cloud 아기 구름, pet_yarn 아기 털실
- `hats/<id>.png` — 32x24 모자. 아래쪽 가운데를 캐릭터 머리 꼭대기에 맞춰 얹기 (직업마다 머리 위치가 달라서 직업별 오프셋 필요, preview_extras.png의 착용 예시 참고)
  - hat_flower 꽃 화관, hat_party 파티 모자, hat_crown 보석 왕관, hat_ribbon 분홍 리본, hat_witch 마법 모자, hat_chef 요리사 모자, hat_sunglasses 선글라스(눈 높이), hat_bear_ears 곰돌이 귀
- `decor/<id>.png` — 48x48 꾸미기 건물, 가로 2칸 반복 애니메이션
  - deco_flowerbed 꽃밭, deco_fountain 분수, deco_flag 분홍 깃발, deco_lanterns 등불 줄
- `emotes/<id>.png` — 24x24 말풍선 이모티콘: heart 하트, help 도와줘, gather 여기 모여, good 좋아, laugh 하하, sleepy 졸려
- `manifest.json` — 이름·크기, `src/` — 생성 코드
