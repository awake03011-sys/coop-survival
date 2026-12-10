/** 플레이어 색상 (서버의 color 슬롯 0~3 과 대응) */
export const PLAYER_COLORS = [0xe74c3c, 0x3498db, 0xf1c40f, 0x9b59b6];

export const TILE_SIZE = 32;
export const PLAYER_RADIUS = 14;

/** 원격 플레이어는 이만큼 과거 시점을 렌더링해 스냅샷 사이를 보간한다 */
export const INTERPOLATION_DELAY_MS = 100;

/**
 * 게임 서버 주소.
 * - VITE_SERVER_URL 이 있으면 그것을 사용
 * - Vite 개발 서버(5173)에서 실행 중이면 같은 호스트의 2567 포트
 * - 그 외(프로덕션)에는 페이지와 같은 주소 (서버가 클라이언트를 함께 서빙)
 */
export function getServerUrl(): string {
  const fromEnv = import.meta.env.VITE_SERVER_URL as string | undefined;
  if (fromEnv) return fromEnv;

  const { protocol, hostname, host } = window.location;
  const wsProtocol = protocol === "https:" ? "wss:" : "ws:";
  if (import.meta.env.DEV) return `${wsProtocol}//${hostname}:2567`;
  return `${wsProtocol}//${host}`;
}
