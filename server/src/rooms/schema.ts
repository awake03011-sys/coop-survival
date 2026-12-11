import { ArraySchema, MapSchema, Schema, type } from "@colyseus/schema";

export class Player extends Schema {
  @type("number") x = 0;
  @type("number") y = 0;
  /** 0~3: 플레이어 색상 슬롯 */
  @type("uint8") color = 0;
  @type("string") name = "";
  /** 서버가 마지막으로 처리한 입력 번호 (클라이언트 예측 보정용) */
  @type("uint32") lastSeq = 0;
  @type("uint16") hp = 100;
  @type("uint16") maxHp = 100;
  /** 쓰러져서 유령 상태 */
  @type("boolean") dead = false;
  /** 환생 능력치 레벨 (shared/src/rebirth.ts 의 STAT_IDS 순서). 서버가 검증해서 적용한 값 */
  @type(["uint8"]) levels = new ArraySchema<number>();
  /** 능력치 레벨 합계 (이름 옆 표시) */
  @type("uint16") level = 0;
  /** 이번 판 몬스터 처치 수 */
  @type("uint16") kills = 0;
  /** 게임 오버 화면에서 "바로 시작" 을 눌렀는지 */
  @type("boolean") ready = false;
  /** 직업 (shared/src/data/classes.ts) */
  @type("string") cls = "warrior";
  /** 접속 직후 아직 직업을 고르는 중 (이때는 직업을 바꿀 수 있음) */
  @type("boolean") picking = true;
  /** 낮에 "준비 완료" (전원이 누르면 바로 밤) */
  @type("boolean") nightReady = false;
  /** 하루 생존 보상: 고른 횟수 (shared/src/data/perks.ts 의 PERK_IDS 순서). 이번 판 한정 */
  @type(["uint8"]) perks = new ArraySchema<number>();
  /** 지금 고를 수 있는 능력 선택지 (비어 있으면 고를 것 없음) */
  @type(["string"]) perkOptions = new ArraySchema<string>();
  /** 이번 선택 뒤에 더 남은 선택 횟수 */
  @type("uint8") perkPending = 0;
  /** 환생 "밤의 보호막": 남은 보호막 (피해를 먼저 흡수) */
  @type("uint16") shield = 0;
  /** 버프 깃발 범위 안 (공격력 증가) */
  @type("boolean") buffed = false;
  /** 독 장판 위 */
  @type("boolean") poisoned = false;
  /** 환생 "불굴": 이번 판에 아직 쓸 수 있음 */
  @type("boolean") secondLife = false;
}

export class ResourceNode extends Schema {
  @type("string") kind = "tree";
  @type("number") x = 0;
  @type("number") y = 0;
  @type("uint8") hp = 0;
  @type("boolean") alive = true;
}

export class Building extends Schema {
  @type("string") kind = "wood_wall";
  @type("uint16") tx = 0;
  @type("uint16") ty = 0;
  @type("uint16") hp = 0;
  @type("uint16") maxHp = 0;
  /** 지은 사람 sessionId (철거 권한) */
  @type("string") owner = "";
  /** 건설 진행도 0~100 (100 이면 완성, 기능 작동) */
  @type("uint8") progress = 100;
  /** 텔레포트 패드: 연결된 짝 패드 id (없으면 "") */
  @type("string") link = "";
}

export class Monster extends Schema {
  @type("string") kind = "zombie";
  /** 네트워크 절약을 위해 정수 좌표만 동기화 (서버 내부는 실수) */
  @type("int16") x = 0;
  @type("int16") y = 0;
  @type("uint16") hp = 0;
  @type("uint16") maxHp = 0;
  /** 감속 함정에 걸려 느려진 상태 (파랗게 표시) */
  @type("boolean") slowed = false;
  /** 엘리트 변종 (크고 빛나는 강화판) */
  @type("boolean") elite = false;
  /** 땅굴 두더지: 땅속 (공격 불가, 흙더미로 표시) */
  @type("boolean") burrowed = false;
  /** 방패병: 바라보는 방향 (0~255 = 0~360°) */
  @type("uint8") face = 0;
}

export class GameState extends Schema {
  @type("uint16") mapWidth = 0;
  @type("uint16") mapHeight = 0;
  /** 팀 공용 창고 (shared/src/data/resources.ts 의 자원 종류) */
  @type("uint32") wood = 0;
  @type("uint32") stone = 0;
  @type("uint32") ore = 0;
  @type("uint32") iron = 0;
  @type("uint32") food = 0;
  @type("uint32") meal = 0;
  @type("uint32") copper_ore = 0;
  @type("uint32") copper = 0;
  @type("uint32") gold_ore = 0;
  @type("uint32") gold = 0;
  @type("uint32") crystal_ore = 0;
  @type("uint32") crystal = 0;
  /** 자원 종류별 최대 보관량 (창고로 늘어남) */
  @type("uint32") storageCap = 0;

  /** 낮/밤 */
  @type("uint16") day = 1;
  @type("string") phase = "day";
  @type("uint32") phaseLeft = 0; // ms
  @type("uint32") phaseDuration = 0; // ms
  /** 낮 건너뛰기: 준비 완료를 누른 사람 / 눌러야 하는 사람 (살아있고 직업을 고른 플레이어) */
  @type("uint8") readyCount = 0;
  @type("uint8") readyNeeded = 0;

  /** 오늘 밤 많이 나오는 몹 (쉼표로 구분된 MonsterKind) */
  @type("string") featured = "";

  /** 대장간 무기 강화 단계 (팀 공용, 이번 판 한정) */
  @type("uint8") weaponLevel = 0;

  /** 전멸 */
  @type("boolean") gameOver = false;
  @type("uint16") survivedDays = 0;
  @type("uint8") restartIn = 0; // s

  @type({ map: Player }) players = new MapSchema<Player>();
  @type({ map: ResourceNode }) resources = new MapSchema<ResourceNode>();
  @type({ map: Building }) buildings = new MapSchema<Building>();
  @type({ map: Monster }) monsters = new MapSchema<Monster>();
}
