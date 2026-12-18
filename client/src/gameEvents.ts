/**
 * 게임 화면(GameScene)에서 일어난 일을 UI(튜토리얼 등)에 알리는 작은 이벤트 버스.
 * GameScene 은 emit 만 하고, 누가 듣는지는 모른다.
 */
export interface GameEventMap {
  /** 내 캐릭터가 움직인 거리 (px, 틱마다) */
  moved: { distance: number };
  /** 내가 채집함 */
  harvest: { resource: string; amount: number };
  buildMode: { on: boolean };
  /** 내가 건물을 설치함 (짓기 시작) */
  built: { kind: string };
  /** 내가 스킬을 씀 */
  skill: { skill: string };
  dash: Record<string, never>;
  /** 20단계: 큰 메뉴 열림 (Tab · ☰) */
  menu: { open: boolean };
  /** 20단계: 상호작용 함 (G · ✋) */
  interact: { kind: string };
}

type Handler<K extends keyof GameEventMap> = (e: GameEventMap[K]) => void;
const handlers = new Map<keyof GameEventMap, Set<Handler<any>>>();

export const gameEvents = {
  on<K extends keyof GameEventMap>(type: K, fn: Handler<K>) {
    if (!handlers.has(type)) handlers.set(type, new Set());
    handlers.get(type)!.add(fn);
    return () => handlers.get(type)!.delete(fn);
  },
  emit<K extends keyof GameEventMap>(type: K, e: GameEventMap[K]) {
    handlers.get(type)?.forEach((fn) => fn(e));
  },
};
