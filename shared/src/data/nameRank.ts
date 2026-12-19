/**
 * 71단계: 기록에 따른 이름 색 칭호 (서버에 사람 id 별로 영구 저장 · 가장 높은 것 하나만).
 * 환생 상점 이름표 색보다 위 (칭호가 있으면 칭호 색).
 * 빨강 계열은 쓰지 않고, 반짝이·무지개는 느리게 (부드러운 화면이면 멈춘 색).
 */
export const NAME_RANKS = [
  { id: 0, key: "", name: "", how: "", color: "" },
  { id: 1, key: "hell15", name: "노란 이름", how: "헬 난이도 15일 버티기", color: "#ffe14d" },
  { id: 2, key: "endless", name: "하늘색 이름", how: "무한 모드 들어가기 (30일 이후)", color: "#8fd8ff" },
  { id: 3, key: "endless10", name: "보라 이름", how: "무한 10일 넘기기", color: "#c49bff" },
  { id: 4, key: "endless100", name: "반짝이 이름", how: "무한 100일 넘기기", color: "#f2f0ff" },
  { id: 5, key: "endless200", name: "무지개빛 이름", how: "무한 200일 넘기기", color: "#ffe14d" },
] as const;
export type NameRank = 0 | 1 | 2 | 3 | 4 | 5;
export const NAME_RANK_MAX: NameRank = 5;

export const NAME_RANK_RULE = {
  /** 헬에서 이만큼 밤을 버티면 (그다음 아침) */
  hellDays: 15,
  /** 무한 n일 넘기기 (무한 n일째 아침) */
  endless10: 10,
  endless100: 100,
  endless200: 200,
} as const;

/** 반짝이: 두 색 사이를 천천히 오감 (한 번 오가는 데 ms — 1초에 2번보다 훨씬 느림) */
export const NAME_SHIMMER = { from: "#f2f0ff", to: "#fff6c2", periodMs: 2800 } as const;
/** 무지개: 빨강 없이 노랑 → 연두 → 민트 → 하늘 → 보라 → 노랑, 천천히 흐름 */
export const NAME_RAINBOW = { colors: ["#ffe14d", "#c8ff8f", "#8fffc8", "#8fd8ff", "#c49bff", "#ffe14d"], periodMs: 4000 } as const;

export function isNameRank(v: unknown): v is NameRank {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= NAME_RANK_MAX;
}

/** 무한 n일째 아침에 받을 칭호 (없으면 0) */
export function endlessRankFor(days: number): NameRank {
  if (days >= NAME_RANK_RULE.endless200) return 5;
  if (days >= NAME_RANK_RULE.endless100) return 4;
  if (days >= NAME_RANK_RULE.endless10) return 3;
  return 0;
}

/** 이름 색 (칭호가 우선, 없으면 상점 이름표 색) — 반짝이·무지개는 기본 색 */
export function nameColorWith(rank: number, shopColor: string): string {
  return isNameRank(rank) && rank > 0 ? NAME_RANKS[rank].color : shopColor;
}
