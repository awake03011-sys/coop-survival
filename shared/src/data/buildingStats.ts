/**
 * 68단계: 짓기 목록 · 짓기 미리보기의 건물 설명 수치.
 * 모두 BUILDINGS 데이터에서 자동으로 계산 (숫자를 따로 적지 않음 → 데이터를 바꾸면 설명도 바뀜).
 * 건물에는 따로 방어력 수치가 없어서 체력만 보여 준다.
 */
import { TILE_SIZE } from "../constants";
import { BUILDINGS, buildTimeOf, type BuildingKind } from "./buildings";
import { RESOURCE_TYPES, type ResourceType } from "./resources";

export interface StatRow {
  /** 어떤 수치인지 (시험용 · 꾸미기용) */
  key: "hp" | "attack" | "speed" | "range" | "effect" | "time";
  label: string;
  value: string;
}

const n1 = (v: number) => (Math.round(v * 10) / 10).toLocaleString();
const sec = (ms: number) => `${n1(ms / 1000)}초`;
const tiles = (px: number) => `${n1(px / TILE_SIZE)}칸`;
const pct = (mul: number) => `${Math.round(mul * 100)}%`;
const res = (r: Partial<Record<ResourceType, number>>) =>
  Object.entries(r)
    .map(([k, v]) => `${RESOURCE_TYPES[k as ResourceType]?.icon ?? k}${v}`)
    .join(" ");
/** 1초에 몇 번 */
const perSec = (ms: number) => `초당 ${n1(1000 / ms)}번 (${sec(ms)}마다)`;

/** 건물 한 종류의 수치 줄 (비용은 할인·재고 표시 때문에 화면이 따로 그림) */
export function buildingStats(kind: BuildingKind, difficulty?: string): StatRow[] {
  const d = BUILDINGS[kind];
  const rows: StatRow[] = [{ key: "hp", label: "체력", value: d.maxHp.toLocaleString() }];
  const effect = (value: string) => rows.push({ key: "effect", label: "효과", value });
  if (d.turret) {
    const t = d.turret;
    rows.push({ key: "attack", label: "공격력", value: n1(t.damage) });
    rows.push({ key: "speed", label: "공격 속도", value: perSec(t.cooldownMs) });
    rows.push({ key: "range", label: "사거리", value: tiles(t.range) });
    if (t.splash) effect(`맞은 자리 둘레 ${tiles(t.splash)} 모두 피해`);
    if (t.chain) effect(`번개가 ${t.chain.count}마리에게 튐 (${tiles(t.chain.range)} 안)`);
    if (t.slow) effect(`맞으면 ${sec(t.slow.ms)} 동안 속도 ${pct(t.slow.mul)}`);
  }
  if (d.aura) {
    rows.push({ key: "attack", label: "공격력", value: `${n1(d.aura.damage)} (둘레 모두)` });
    rows.push({ key: "speed", label: "공격 속도", value: perSec(d.aura.intervalMs) });
    rows.push({ key: "range", label: "사거리", value: tiles(d.aura.range) });
  }
  if (d.thorns) {
    rows.push({ key: "attack", label: "공격력", value: `${n1(d.thorns.damage)} (닿은 몬스터)` });
    rows.push({ key: "speed", label: "공격 속도", value: perSec(d.thorns.intervalMs) });
  }
  if (d.trap) {
    const t = d.trap;
    rows.push({ key: "attack", label: "공격력", value: `${n1(t.damage)} (밟으면)` });
    if (!t.explode) rows.push({ key: "speed", label: "공격 속도", value: perSec(t.cooldownMs) });
    if (t.explode) effect(`밟으면 터짐: 둘레 ${tiles(t.explode.radius)} 모두 · 한 번 쓰고 사라짐`);
    if (t.slow) effect(`밟은 몬스터 ${sec(t.slow.ms)} 동안 속도 ${pct(t.slow.mul)}`);
    if (!t.explode && t.wear) effect(`한 번 쓸 때마다 체력 ${t.wear} 닳음`);
  }
  if (d.heal) effect(`둘레 ${tiles(d.heal.radius)} 친구 체력 초당 ${n1(d.heal.perSec)} 회복`);
  if (d.cleanse) effect("독 막기 · 걸린 독 풀기");
  if (d.buff) effect(`둘레 ${tiles(d.buff.radius)} 친구 공격 피해 ×${n1(d.buff.damageMul)}`);
  if (d.repairer) effect(`${sec(d.repairer.intervalMs)}마다 둘레 ${tiles(d.repairer.radius)} 건물 ${d.repairer.amount} 수리`);
  if (d.boost) effect(`둘레 ${tiles(d.boost.radius)} 농장 생산 ×${n1(d.boost.mul)}${d.boost.night ? " · 밤에도 생산" : ""}`);
  if (d.production) {
    const p = d.production;
    effect(`${sec(p.intervalMs)}마다 ${res(p.gives)}${p.consumes ? ` (${res(p.consumes)} 씀)` : ""}${p.dayOnly ? " · 낮에만" : ""}`);
  }
  if (d.harvester) effect(`${sec(d.harvester.intervalMs)}마다 둘레 ${tiles(d.harvester.radius)}에서 ${d.harvester.amount}개 캠`);
  if (d.storage) effect(`창고 +${d.storage}`);
  if (d.vision) effect(`시야 ${tiles(d.vision.radius)}`);
  if (d.light) effect(`불빛 ${tiles(d.light)}`);
  if (d.teleport) effect(`순간 이동 (다시 쓰기 ${sec(d.teleport.cooldownMs)})`);
  rows.push({ key: "time", label: "건설 시간", value: `${n1(buildTimeOf(kind, difficulty))}초` });
  return rows;
}
