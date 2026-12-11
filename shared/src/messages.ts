import type { BuildingKind, ResourceType } from "./constants";

// 클라이언트 → 서버
export interface InputMessage {
  seq: number;
  x: number;
  y: number;
}
export interface AttackMessage {
  /** 조준 방향 (정규화된 벡터) */
  ax: number;
  ay: number;
}
export interface BuildMessage {
  kind: BuildingKind;
  tx: number;
  ty: number;
}

// 서버 → 클라이언트
export interface SwingEvent {
  id: string;
  ax: number;
  ay: number;
}
export interface HarvestEvent {
  nodeId: string;
  by: string;
  resource: ResourceType;
  amount: number;
  /** 창고가 가득 차서 일부/전부 버려짐 */
  full?: boolean;
  /** 건설 자리라서 남은 자원을 한 번에 캐고 치움 (노드가 사라짐) */
  cleared?: boolean;
}
export interface BuildErrorEvent {
  reason: string;
}
export interface MonsterHitEvent {
  id: string;
  by: string;
  damage: number;
  /** 이 공격으로 죽었는지 (사망 효과음/파티클) */
  killed?: boolean;
}
export interface MonsterAttackEvent {
  id: string;
  /** 공격 대상 위치 (모션 방향) */
  x: number;
  y: number;
}

/** 화살 (사냥꾼/포탑): 시각 효과용. 피해는 monsterHit 로 따로 옴 */
export interface ShotEvent {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** 쏜 사람 sessionId 또는 포탑 건물 id */
  by: string;
}
/** 스킬 사용 (모두에게) */
export interface SkillEvent {
  id: string;
  skill: string;
  x: number;
  y: number;
  ax: number;
  ay: number;
  cooldownMs: number;
}
/** 수리/치료 같은 숫자 띄우기 */
export interface FloatEvent {
  x: number;
  y: number;
  text: string;
  color: string;
  by?: string;
}
