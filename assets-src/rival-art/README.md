# AI 라이벌 마을 6곳 그림 (게임 전용 오리지널 아트)

| key | 위치 | 세기 | 이름 | 색 |
|---|---|---|---|---|
| penguin | 6시 | ×2 | 펭귄 마을 | 하늘색 |
| redpanda | 3시 | ×4 | 레서판다 마을 | 빨강 |
| otter | 7시 | ×6 | 수달 마을 | 청록 |
| sheep | 1시 | ×8 | 양 마을 | 크림 |
| hippo | 9시 | ×10 | 하마 마을 | 보라 |
| dragon | 12시 | ×12 | 꼬마용 마을 | 금색 |

- `<key>_{walk,attack,hit}.png` — 마을 주민, 칸 56x56, walk 4 / attack 3 / hit 2, 왼쪽을 봄
- `<key>_hall.png` — 촌장 집 64x64 (2x2 타일), 지붕 색과 문양이 마을마다 다름
- `<key>_hall_ruined.png` — 촌장 집이 무너진 뒤 (흰 깃발 = 항복)
- `<key>_flag.png` — 마을 깃발 24x32 (영역 경계·지도 표시용)
- AI 마을의 벽·포탑 등 방어 건물은 기존 건물 그림에 `manifest.json` 의 tint 색을 살짝 입혀서 구분
- `preview_rivals.png` — 확인용, `src/` — 생성 코드
