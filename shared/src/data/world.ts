// 맵 크기와 지형(자원 배치) 설정. 숫자만 바꿔서 조정한다.

/** 맵 한 변의 타일 수 (타일 하나 32px) */
export const MAP_TILES = 100;

/** 시작 지점(맵 중앙) 주변: 이 반경 안에는 자원이 전혀 없음 (px) */
export const START_CLEAR_RADIUS = 150;
/** 시작 지점 주변: 이 반경 안은 자원이 드물게 생김 (px) */
export const START_SPARSE_RADIUS = 640;
/** 드문 구역의 가장 안쪽 밀도 (0~1). 바깥으로 갈수록 1 까지 자연스럽게 늘어남 */
export const START_SPARSE_DENSITY = 0.1;
/** 맵 가장자리에서 자원을 비워 둘 폭 (px) */
export const EDGE_MARGIN = 64;

/** 중앙에서의 거리에 따른 자원 밀도 (0~1) */
export function resourceDensityAt(distFromCenter: number): number {
  if (distFromCenter < START_CLEAR_RADIUS) return 0;
  if (distFromCenter >= START_SPARSE_RADIUS) return 1;
  const t = (distFromCenter - START_CLEAR_RADIUS) / (START_SPARSE_RADIUS - START_CLEAR_RADIUS);
  return START_SPARSE_DENSITY + (1 - START_SPARSE_DENSITY) * t * t;
}
