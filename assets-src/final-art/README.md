# 최종 보스 · AI 요새 그림 (게임 전용 오리지널 아트)

## moon/ — 모험 모드 최종 보스 "잠꾸러기 달님"
- `moon_p{1,2,3}_{walk,attack,hit}.png` — 페이즈별 시트, 칸 224x224, walk 4(둥실둥실) / attack 3(아래 뿔 끝에 빛 모음) / hit 2, 왼쪽을 봄
  - p1 쿨쿨: 잠든 얼굴 + Zzz / p2 뒤척뒤척: 반쯤 뜬 눈 / p3 버럭: 빨간 눈, 이빨, 주위에 별이 돎
- 기술 그림 24x24: `proj_star` 별 탄막, `proj_zzz` 졸음 방울, `proj_crescent` 초승달 칼날, `proj_pillow` 베개 폭탄, `proj_meteor` 별똥별
- `proj_moonbeam.png` — 달빛 광선 32x16 조각 (가로로 이어 붙여 길게)

## fortress/ — AI 요새 4단계 (흰 깃발·방패 부분에 마을 색을 입혀서 사용)
- `t{1..4}_wall.png` 32x32 성벽, `t{1..4}_tower.png` 32x48 탑(포탑 받침), `t{1..4}_gate.png` 64x48 성문, `t{1..4}_hall.png` 촌장 집 (1·2단계 64x64, 3·4단계 96x96)
- 1 나무 울타리 → 2 돌 성벽 → 3 탑 성벽 → 4 금빛 요새
- `preview_*.png` — 확인용, `src/` — 생성 코드
