# 커스텀 몬스터 그림 (직접 그린 픽셀 아트)

게임 전용으로 새로 그린 몬스터 18종 (일반 11 + 보스·수호자 7). 외부 에셋 아님, 라이선스 걱정 없음.

## 파일
- `monsters/<kind>_{walk,attack,hit}.png` — 일반 몬스터, 칸 64x64
- `bosses/<kind>_{walk,attack,hit}.png` — 보스·수호자, 칸 128x128
- 가로 한 줄 시트: walk 4칸, attack 3칸(준비·타격·회복), hit 2칸(첫 칸은 밝게 번쩍)
- **모든 그림은 왼쪽을 봄** → 오른쪽으로 갈 땐 좌우 뒤집기
- `slime_small` 은 `slime` 그림을 작게 써요
- `manifest.json` — 종류별 칸 크기·프레임 수·눈 픽셀 위치(walk 0번 칸 기준, 빨간 눈 #ff2828)
- 눈/빛 색: 빨강 #ff2828, 보라 #be5aff (리치·암흑), 초록 #78ff78 (주술사), 독 #8ce63c, 불 #ff9628/#ffdc6e, 얼음 #96dcff/#dcf5ff
- `preview_*.png`, `showcase_night.png` — 확인용
- `src/` — 그림을 만든 파이썬 코드 (`python3 src/build.py` 로 다시 생성)
