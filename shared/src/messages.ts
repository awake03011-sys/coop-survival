import type { BuildingKind, ResourceType } from "./constants";

// 클라이언트 → 서버
export interface InputMessage {
  seq: number;
  x: number;
  y: number;
}
export interface BuildMessage {
  kind: BuildingKind;
  tx: number;
  ty: number;
}

// 서버 → 클라이언트
export interface SwingEvent {
  id: string;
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
