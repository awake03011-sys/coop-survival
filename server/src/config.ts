import { DAY_MS, NIGHT_MS } from "../../shared/src/constants";

/**
 * 환경변수로 바꿀 수 있는 설정 (주로 테스트용).
 * 예) DAY_SECONDS=10 NIGHT_SECONDS=60 npm run dev
 */
function num(name: string, fallback: number) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

export const config = {
  dayMs: num("DAY_SECONDS", DAY_MS / 1000) * 1000,
  nightMs: num("NIGHT_SECONDS", NIGHT_MS / 1000) * 1000,
  /** 시작 시 창고 자원 (기본 0) */
  startResources: num("START_RESOURCES", 0),
  /** 시작 일차 (기본 1, 몬스터 웨이브 테스트용) */
  startDay: num("START_DAY", 1),
  /** 테스트용 치트 메시지 허용 (낮/밤 건너뛰기, 스스로 쓰러지기). 배포 환경에서는 켜지 마세요. */
  debugCommands: process.env.DEBUG_COMMANDS === "1",
  /** 9단계 수호자 둥지 (예전 단계 자동 테스트용으로 NO_NESTS=1 이면 끔) */
  nests: process.env.NO_NESTS !== "1",
  /** 35단계: 28단계 입장·부활 10초 무적을 끔 (그 전 단계 자동 테스트용 NO_SPAWN_SAFE=1, DEBUG_COMMANDS 와 함께만) */
  noSpawnSafe: process.env.NO_SPAWN_SAFE === "1" && process.env.DEBUG_COMMANDS === "1",
  /** 55단계: 제단이 부서지지 않게 (제단과 상관없는 옛 자동 테스트용 ALTAR_GOD=1, DEBUG_COMMANDS 와 함께만 · e2e/run.sh 가 기본으로 켬) */
  altarGod: process.env.ALTAR_GOD === "1" && process.env.DEBUG_COMMANDS === "1",
  /** 일시정지 최대 시간 (여럿이 할 때, ms) */
};
