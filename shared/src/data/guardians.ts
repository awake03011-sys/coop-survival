// 9단계: 네 모서리 수호자 둥지 + 제단 + 끝판왕.
// 위치·범위·보상 숫자는 이 파일에서 조정한다. (수호자 패턴은 data/difficulty.ts 의 BOSSES 표)

import type { MonsterKind } from "./difficulty";
import type { Stock } from "./resources";
import { MAP_TILES } from "./world";

const T = 32;
const MAP = MAP_TILES * T;

export type GuardianKind = "fire_guardian" | "frost_guardian" | "venom_guardian" | "shadow_guardian";

export interface NestDef {
  guardian: GuardianKind;
  /** 둥지 이름 (경고 표시) */
  name: string;
  /** 테마 그림 (HTML 알림용, 윈도우 10 에서도 보이는 이모지만) */
  icon: string;
  /** 미니맵/바닥 무늬 색 */
  color: string;
  /** 둥지 가운데 (px) */
  x: number;
  y: number;
  /** 둥지를 지키는 졸개 종류 (테마별) */
  minions: MonsterKind[];
}

/** 둥지 가운데가 모서리에서 떨어진 거리 (px) */
const CORNER = 15 * T;

// 왼쪽 위 = 불 / 오른쪽 위 = 얼음 / 왼쪽 아래 = 독 / 오른쪽 아래 = 암흑
export const NESTS: NestDef[] = [
  { guardian: "fire_guardian", name: "화염 둥지", icon: "🔥", color: "#ff6a2a", x: CORNER, y: CORNER, minions: ["troll", "wolf", "bomb_bat"] },
  { guardian: "frost_guardian", name: "서리 둥지", icon: "❄️", color: "#7fd0ff", x: MAP - CORNER, y: CORNER, minions: ["shield", "giant_bat", "wolf"] },
  { guardian: "venom_guardian", name: "맹독 둥지", icon: "☠️", color: "#7cff4a", x: CORNER, y: MAP - CORNER, minions: ["spider", "slime", "mole"] },
  { guardian: "shadow_guardian", name: "암흑 둥지", icon: "🌑", color: "#b070ff", x: MAP - CORNER, y: MAP - CORNER, minions: ["skeleton", "shaman", "zombie"] },
];

export const NEST = {
  /** 이 거리 안에 들어오면 "둥지 근처" 경고 (px) */
  warnRadius: 620,
  /** 수호자·졸개가 노리는 범위: 플레이어가 둥지 가운데에서 이 안에 있어야 쫓아옴 */
  aggroRadius: 430,
  /** 둥지 가운데에서 이 이상 멀어지지 않음 (더 멀리 따라오지 않고 돌아감) */
  leashRadius: 470,
  /** 졸개가 쫓아오는 범위 (수호자보다 조금 좁게) */
  minionAggro: 380,
  /** 둥지 가운데 바닥 (자원 없음) 반경 */
  clearRadius: 120,
  /** 졸개 수 / 다시 채워지는 간격 (수호자가 살아있는 동안) */
  minionCount: 5,
  minionRespawnMs: 45_000,
  /** 졸개 체력 배율 (그날 배율 대신 고정) / 엘리트 확률 */
  minionHpMul: 3,
  minionEliteChance: 0.35,
  /** 아무도 없으면 둥지에서 초당 최대 체력의 이만큼 회복 (5초 동안 아무도 없을 때부터) */
  regenPerSec: 0.02,
  regenDelayMs: 5000,
  /** 인원수 보정: 체력 × (1 + perPlayer × (인원 - 1)) */
  hpPerPlayer: 0.6,
};

/**
 * 39-3단계: 보스 구역 (모서리 수호자 · 모험 달님)
 * - 구역 밖에 있는 공격자(플레이어 · 봇 · 포탑 · 그들이 쏜 투사체)의 피해는 0
 * - 봇은 사람이 구역 안에서 싸우는 동안만 이 보스를 공격
 */
export const BOSS_ZONE = {
  /** 둥지 가운데에서 구역 반지름 (px) — 수호자가 따라오는 한계(leashRadius 470)보다 조금 넓게 */
  nestRadius: 560,
  /** 사람이 이 시간 안에 구역 안에서 보스를 때렸으면 "싸우는 중" (ms) */
  fightMs: 6000,
  /** "너무 멀어서 닿지 않아요" 알림 간격 (사람마다, ms) */
  noticeMs: 3000,
  /** 땅 경계 색 (연한 보라 · 금색) */
  color: 0xc9a8ff,
  accent: 0xffe08a,
};

/**
 * 65단계: 보스 구역 자원
 * - 처음에는 보스 구역(둥지 가운데에서 BOSS_ZONE.nestRadius) 안에 자원이 하나도 없음
 * - 그 구역 수호자를 처치하면 그 구역에만 고급 자원 위주로 솟아남 (금·수정·구리 많이, 나무·돌 조금)
 * - 다 캐면 다른 자원보다 천천히 다시 생김 (respawnMul)
 * - bloom: 솟아나는 연출 길이 (ms) · stagger: 하나씩 차례로 솟아나는 간격 (ms)
 */
export const ZONE_LOOT = {
  // 70단계: 고급 자원 위주로 더 많이 (금 9→14 · 수정 7→12 · 구리 9→12 · 나무 3→2 · 돌 3→2)
  counts: { gold_vein: 14, crystal_node: 12, copper_vein: 12, tree: 2, rock: 2 } as Partial<Record<"tree" | "rock" | "ore_vein" | "copper_vein" | "gold_vein" | "crystal_node", number>>,
  /** 가운데 비워 두는 반경 · 바깥 경계에서 안쪽으로 띄우는 거리 (px) */
  innerR: 130,
  edgePad: 40,
  respawnMul: 1.5,
  bloomMs: 900,
  staggerMs: 60,
};

/** 수호자 처치 보상 (팀 창고, 보관 한도 무시) + 모두 처치 수 + 능력 선택 */
export const GUARDIAN_REWARD = {
  stock: { gold: 20, crystal: 10, iron: 30, copper: 25 } as Partial<Stock>,
  bonusKills: 40,
  perks: 2,
};

/** 서리: 느려진 플레이어 이동 속도 배율 */
export const CHILL_MUL = 0.55;

/** 맵 가운데 위쪽 제단 (2×2 칸, 그 위에는 건물을 지을 수 없음) */
export const ALTAR = {
  tx: MAP_TILES / 2 - 1,
  ty: MAP_TILES / 2 - 8,
  /** 가운데 (px) */
  x: (MAP_TILES / 2) * T,
  y: (MAP_TILES / 2 - 7) * T,
  /** 이 거리 안에서 소환 가능 */
  useRange: 110,
};

export const FINAL = {
  /** 소환에 필요한 수호자의 핵 */
  coresNeeded: 4,
  /** 소환 의식 (ms) 뒤 등장 */
  summonDelayMs: 5000,
  /** 페이즈가 바뀔 때 잠깐 무적 (ms) */
  phaseInvulnMs: 2000,
  /** 클리어 보너스 환생 포인트 (생존·처치 포인트에 더함) */
  clearBonus: 80,
  /** 14단계 15일 엔딩: 이 날 밤이 되면 끝판왕이 저절로 등장 (핵 4개로 먼저 부르는 방식도 그대로) */
  autoDay: 15,
  /** 저절로 등장한 끝판왕의 피해량 배율 (제단 소환은 1) */
  autoDamageMul: 3,
  /**
   * 55단계: 끝판왕이 나오는 자리 — 맵 위쪽(12시) AI 컴퓨터 마을 바로 아래 (맵 위에서 이 칸).
   * AI 마을 가운데가 위에서 13칸 · 성벽·함정 띠가 그 둘레 15칸 → 그 바로 밑. 나와서 제단 쪽으로 내려옴
   */
  spawnTyFromTop: 30,
};

/** 55단계: 끝판왕이 나오는 자리 (px) */
export function finalSpawnAt(): { x: number; y: number } {
  return { x: (MAP_TILES / 2) * T, y: (FINAL.spawnTyFromTop + 0.5) * T };
}

/** 끝판왕까지 남은 날 (0 = 오늘 밤) */
export function daysUntilFinal(day: number): number {
  return Math.max(0, FINAL.autoDay - day);
}

/** 제단 칸인지 (건물 금지) */
export function isAltarTile(tx: number, ty: number): boolean {
  return tx >= ALTAR.tx && tx <= ALTAR.tx + 1 && ty >= ALTAR.ty && ty <= ALTAR.ty + 1;
}

export function isGuardianKind(kind: string): kind is GuardianKind {
  return NESTS.some((n) => n.guardian === kind);
}

/** (x, y) 에서 가장 가까운 둥지와 거리 */
export function nearestNest(x: number, y: number): { index: number; nest: NestDef; dist: number } {
  let best = 0;
  let bestDist = Infinity;
  NESTS.forEach((n, i) => {
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  });
  return { index: best, nest: NESTS[best], dist: bestDist };
}

/** 70단계: 수호자 보스 구역(11시·1시·5시·7시) 안이거나 pad(px) 만큼 가까운가 — 12시 AI 는 여기에 짓지 않음 */
export function inBossZone(x: number, y: number, pad = 0): boolean {
  return NESTS.some((n) => Math.hypot(x - n.x, y - n.y) < BOSS_ZONE.nestRadius + pad);
}
