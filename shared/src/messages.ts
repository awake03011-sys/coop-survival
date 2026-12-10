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
}
export interface BuildErrorEvent {
  reason: string;
}
export interface MonsterHitEvent {
  id: string;
  by: string;
  damage: number;
}
export interface MonsterAttackEvent {
  id: string;
  /** 공격 대상 위치 (모션 방향) */
  x: number;
  y: number;
}
