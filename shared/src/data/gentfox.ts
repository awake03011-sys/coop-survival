// ───────────────────────── 43단계: 여우신사 (안내 마스코트 + 네 번째 숨은 친구) ─────────────────────────
// 사용자가 직접 그린 캐릭터. 숫자 · 대사 · 팁은 모두 여기 한곳.
// 스킬 반경 · 시간 · 쿨타임은 classes.ts 의 gentfox 항목 (다른 직업과 같은 자리).

/** 기본 공격 "지목": 원거리 약한 피해 + 👉 표시 (그동안 모두가 주는 피해 ×markMul) */
export const FOX_POINT = {
  range: 290,
  damage: 6,
  markMs: 5000,
  /** 43-2단계: 1.25 → 1.4 */
  markMul: 1.4,
  /** 여우신사 한 명이 동시에 표시해 둘 수 있는 적 수 (넘으면 가장 오래된 표시가 사라짐) · 43-2단계: 3 → 5 */
  maxMarks: 5,
} as const;

/** 스킬1 "신사의 품격": 공격 속도 +aspd (봇은 공격 간격이 그만큼 짧아짐) · 받는 피해는 classes.ts takenMul */
export const FOX_GRACE = {
  aspd: 0.2,
} as const;

/** 스킬2 "반짝 인사": 끝판왕은 멈추지 않고 대사만 한 번 */
export const FOX_WAVE = {
  finalLine: "…흠?",
} as const;

/** 43-2단계 반짝 인사 "팬": 멈춘 몬스터 중 1마리(보스 제외)가 lifeMs 동안 우리 편으로 싸움 (끝나면 하트 · 경험치는 줌) */
export const FOX_FAN = {
  lifeMs: 10000,
  /** 원래 몬스터 대비 강함 (체력 · 피해) */
  power: 1,
  label: "🎩 팬",
  heart: "💕",
} as const;

/** 43-2단계 스킬3 "티타임": 차를 따르는 연출(pourMs) 뒤 반경 안 아군 · 봇 invulnMs 무적 + 최대 체력의 healPct 회복 */
export const FOX_TEA = {
  radius: 240,
  pourMs: 900,
  invulnMs: 3000,
  healPct: 0.5,
} as const;

/** 43-2단계 "🤵 집사 봇": 봇을 사지 않았어도 여우신사를 따라다니는 호위봇 1개 (방 전체 봇 상한에 포함) */
export const FOX_BUTLER = {
  count: 1,
  name: "🤵 집사 봇",
  role: "guard",
} as const;

/** 43-2단계 "지휘": 여우신사 반경 안의 아군 봇 공격력 · 체력 배율 */
export const FOX_COMMAND = {
  radius: 260,
  dmgMul: 1.5,
  hpMul: 1.5,
} as const;

/** 43-2단계 "신사의 안목": 상점 할인 · 그림 복권 좋은 상품 확률 +goodBonus (0.1 = 10%p) */
export const FOX_EYE = {
  shopDiscount: 0.2,
  goodBonus: 0.1,
} as const;

/** 맞으면 가끔 "푸~" 말풍선 */
export const FOX_POO = {
  chance: 0.3,
  cooldownMs: 4000,
  text: "푸~",
} as const;

/** 해금 · 연출 대사 */
export const FOX_LINES = {
  invite: "흠~ 자네, 나와 함께 가겠나?",
  thanks: "흠~ 잘 부탁하네",
} as const;

/**
 * 로딩 화면 · 도움말의 "🎩 여우신사의 한마디" (게임 요령만 — 숨은 친구 찾는 방법은 절대 넣지 않음)
 */
export const FOX_TIPS: string[] = [
  "흠~ 밤이 오기 전에 모닥불을 벽으로 빙 둘러싸 두게나. 불빛 안이 가장 안전하다네.",
  "나무와 돌은 가까이 가서 공격 버튼으로 캐는 거라네. 목재는 언제나 많이 필요하지.",
  "배가 고프면 힘이 빠진다네. 🍙 배고픔 바를 보고 미리미리 먹어 두게나.",
  "대시는 위험할 때 휙 피하는 데 쓰게나. 충전이 다 차면 다시 쓸 수 있다네.",
  "스킬은 쿨타임이 있다네. 몬스터가 몰려올 때 아껴 두었다가 쓰면 멋지지.",
  "흠~ 친구와 함께라면 무섭지 않다네. 건물은 모두가 같이 쓰는 거라네.",
  "포탑은 벽 안쪽에 지어야 오래 버틴다네. 몬스터는 벽부터 부수거든.",
  "밤에 불빛 밖으로 나가면 힘이 약해진다네. 멀리 가려면 낮에 가게나.",
  "보스는 패턴이 있다네. 바닥에 그림자가 생기면 얼른 비켜서게나.",
  "건축가 친구는 벽을 싸게 짓고 고칠 수도 있다네. 부탁해 보게나.",
  "채집가 친구는 요리를 잘한다네. 회복식이 있으면 밤이 훨씬 편하지.",
  "Tab(폰은 ☰) 메뉴에서 가방 · 장비 · 펫 · 도감을 볼 수 있다네.",
  "좋은 장비가 떨어지면 빛기둥이 올라온다네. 놓치지 말고 주워 가게나.",
  "레벨이 오르면 능력을 하나 고를 수 있다네. 천천히 골라도 괜찮다네.",
  "흠~ 펫은 밥을 주고 쓰다듬으면 점점 자란다네. 다정하게 대해 주게나.",
  "E(폰은 ✋)를 누르면 가까운 것과 이야기하거나 쓸 수 있다네.",
  "배치도(K)를 정해 두면 도우미 봇이 그대로 지어 준다네. 참 편하지.",
  "다친 동료가 있으면 가까이 가 주게나. 함께 있으면 서로 지켜 줄 수 있다네.",
  "모험 모드에서는 순간이동 돌을 켜 두면 먼 곳도 금방 다녀올 수 있다네.",
  "흠~ 지면 다시 하면 된다네. 조금씩 더 잘하게 될 테니 걱정 말게나.",
];

/** 팁 하나 고르기 (같은 것이 연달아 나오지 않게 직전 번호를 받을 수 있음) */
export function foxTip(prev = -1): { i: number; text: string } {
  let i = Math.floor(Math.random() * FOX_TIPS.length);
  if (i === prev) i = (i + 1) % FOX_TIPS.length;
  return { i, text: FOX_TIPS[i] };
}

/** 43-2단계 "신사의 안목": 여우신사가 사면 상점 값 할인 (예쁨 할인 뒤에 한 번 더 · 최소 1) */
export function foxPrice(price: number, cls: string | undefined): number {
  return cls === "gentfox" ? Math.max(1, Math.round(price * (1 - FOX_EYE.shopDiscount))) : price;
}
