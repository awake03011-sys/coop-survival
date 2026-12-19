/**
 * 71단계: 내 배치도 순서를 서버에 맡기기 (/api/bporder).
 * - 열 때 서버 순서를 받아 브라우저 목록에 맞춤 (서버가 안 되면 브라우저 순서 그대로)
 * - 끌어서 옮기면 브라우저에 바로 쓰고, 잠깐 뒤 서버에 보냄
 */
import { getServerUrl } from "../config";
import { getPlayerId } from "../settings";
import { BP_ORDER } from "../../../shared/src/data/bpOrder";
import { entryKey, loadMyBlueprints, setMyBlueprintOrder } from "../ui/myBlueprints";

const base = () => getServerUrl().replace(/^ws/, "http");

let saveTimer = 0;
let saving: Promise<boolean> | null = null;
/** 마지막으로 서버에 맞춘(받은·보낸) 순서 — 시험용 */
export let lastServerOrder: string[] | null = null;

/** 서버 순서를 받아 브라우저 목록에 맞춤. 바뀌었으면 true */
export async function pullBpOrder(): Promise<boolean> {
  try {
    if (saving) await saving;
    const r = await fetch(`${base()}/api/bporder?pid=${encodeURIComponent(getPlayerId())}`);
    if (!r.ok) return false;
    const j = (await r.json()) as { order?: unknown };
    if (!Array.isArray(j.order) || !j.order.length) return false;
    lastServerOrder = j.order.filter((k): k is string => typeof k === "string");
    return setMyBlueprintOrder(lastServerOrder);
  } catch {
    return false;
  }
}

/** 지금 브라우저 순서를 서버에 보냄 (바로) */
export function pushBpOrderNow(): Promise<boolean> {
  window.clearTimeout(saveTimer);
  const order = loadMyBlueprints().map(entryKey);
  saving = fetch(`${base()}/api/bporder`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pid: getPlayerId(), order }) })
    .then((r) => {
      if (r.ok) lastServerOrder = order;
      return r.ok;
    })
    .catch(() => false)
    .finally(() => (saving = null));
  return saving;
}

/** 순서를 바꾼 뒤: 브라우저에 쓰고, 잠깐 뒤 서버에 */
export function saveBpOrder(order: readonly string[]) {
  setMyBlueprintOrder(order);
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => void pushBpOrderNow(), BP_ORDER.saveDelayMs);
}
