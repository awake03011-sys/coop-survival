# 모험 모드 2단계 그림 (게임 전용 오리지널 아트)

지역 id 는 shared/src/data/adventure.ts 의 REGIONS 와 같음: meadow, forest, hills, swamp, ashland, shadow

- `ground/<region>.png` — 바닥 타일 32x32 × 4가지 (가로 한 줄). 칸마다 위치 기반 랜덤으로 골라 깔기
- `props/<region>_prop.png` — 32x32 작은 장식 (꽃·버섯·자갈·연잎·불씨·수정), 지나갈 수 있음, 바닥에 드문드문
- `trees/<region>_tree.png` — 32x48 지역별 나무 그림 (그 지역의 나무 자원 겉모습으로 사용, 아래쪽 가운데가 칸 중심)
- `landmarks/waystone.png` — 순간이동 돌 32x64 × 4칸: [0] 꺼짐, [1~3] 켜짐 반복 애니메이션
- `landmarks/monster_camp.png` — 몬스터 진지 96x96 × 3칸: [0,1] 진지 반복 애니메이션, [2] 정복 후 (꽃 피크닉)
- `preview_adventure.png` — 확인용, `src/regions.py` — 생성 코드
