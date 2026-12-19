import { ArraySchema, MapSchema, Schema, type } from "@colyseus/schema";

export class Player extends Schema {
  @type("number") x = 0;
  @type("number") y = 0;
  /** 0~3: 플레이어 색상 슬롯 */
  @type("uint8") color = 0;
  @type("string") name = "";
  /** 56단계: 칭호 (이름 위, 서버가 기록을 보고 붙임) */
  @type("string") title = "";
  /** 62단계: 30일 히든 보스 첫 승리 보상 (영구) — 1 별빛 망토 · 2 아기 별빛 용 */
  @type("uint8") starGift = 0;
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
  /** 14단계: 판 안 레벨 (환생 level 과 별개, 판이 끝나면 1) / 지금 레벨에서 모은 경험치 */
  @type("uint8") lv = 1;
  /** 15단계: 꾸미기 모자 (HATS 이름, "" = 없음) — 모두에게 보임 */
  @type("string") hat = "";
  /** 21단계: 환생 꾸미기 — 이름표 색 · 펫 장식 (능력 없음) */
  @type("string") nameColor = "";
  @type("string") petDeco = "";
  /** 71단계: 기록 이름 색 칭호 (0 없음 · 1 노랑 · 2 하늘 · 3 보라 · 4 반짝이 · 5 무지개) — 서버 장부에서 */
  @type("uint8") nameRank = 0;
  @type("uint16") xp = 0;
  /** 42단계: 오늘의 영감 상태 비트 (PAINT_BIT: 신나는 발걸음·꼬마·미끌·낮잠) */
  @type("uint8") paint = 0;
  /** 게임 오버 화면에서 "바로 시작" 을 눌렀는지 */
  @type("boolean") ready = false;
  /** 53단계: 최종 보스 뒤 "계속 살아남아 볼까요?" 를 고르는 사람 (방장 · 고르는 동안만 true) */
  @type("boolean") endlessPick = false;
  /** 직업 (shared/src/data/classes.ts) */
  @type("string") cls = "warrior";
  /** 접속 직후 아직 직업을 고르는 중 (이때는 직업을 바꿀 수 있음) */
  @type("boolean") picking = true;
  /** 64단계: 보조 직업 ("" = 없음) · 혼자일 때 [직업 바꾸기]로 cls 와 맞바꿈 */
  @type("string") cls2 = "";
  /** 64단계: 지금 보조 직업으로 바꿔 쓰는 중 (cls 가 원래 보조 직업) */
  @type("boolean") onSub = false;
  /** 70단계: 혼자 시작해서 보조 직업을 골랐음 → 나중에 사람이 들어와도 계속 바꿀 수 있음 */
  @type("boolean") subKeep = false;
  /** 64단계: 직업 바꾸는 동작 중 (싸우는 중이면 3초) */
  @type("boolean") swapping = false;
  /** 45단계: 결투에 져서 어질어질 (5초 기절, 💫) */
  @type("boolean") dazed = false;
  /** 낮에 "준비 완료" (전원이 누르면 바로 밤) */
  @type("boolean") nightReady = false;
  /** 능력(레벨업 보상): 고른 횟수 (shared/src/data/perks.ts 의 PERK_IDS 순서). 이번 판 한정 */
  @type(["uint8"]) perks = new ArraySchema<number>();
  /** 지금 고를 수 있는 능력 선택지 (비어 있으면 고를 것 없음) */
  @type(["string"]) perkOptions = new ArraySchema<string>();
  /** 이번 선택 뒤에 더 남은 선택 횟수 */
  @type("uint8") perkPending = 0;
  /** 36단계: 배고픔 (0~100) */
  @type("uint8") hunger = 100;
  /** 환생 "밤의 보호막": 남은 보호막 (피해를 먼저 흡수) */
  @type("uint16") shield = 0;
  /** 버프 깃발 범위 안 (공격력 증가) */
  @type("boolean") buffed = false;
  /** 독 장판 위 */
  @type("boolean") poisoned = false;
  /** 환생 "불굴": 이번 판에 아직 쓸 수 있음 */
  @type("boolean") secondLife = false;
  /** 9단계: 서리 수호자에게 맞아 느려짐 */
  @type("boolean") chilled = false;
  /** 65단계: 얼음 거북의 얼음 바닥 위 (이동 속도 × GUARDIAN_GIMMICK.frost.iceSpeedMul) */
  @type("boolean") onIce = false;
  /** 18단계: 개인 가방 (물건 id 또는 "free:<꾸미기 건물>" → 개수) */
  @type({ map: "uint16" }) bag = new MapSchema<number>();
  /** 27단계: 장착한 장비 (다른 사람도 봄) — [[종류, 등급, [[능력치, 값]...], 특별 효과?] ...] JSON */
  @type("string") gear = "";
  /** 27단계: 장비 이동 속도 + % (클라이언트 이동 예측과 맞춤) */
  @type("uint8") gearSpd = 0;
  /** 59-2단계: 운영자 [나] 빠른 이동 (화면 예측도 같은 배율) */
  @type("boolean") fast = false;
  /** 18단계: 번개 물약(빨라짐) / 별 물약(강해짐) 남은 초 */
  @type("uint16") speedSec = 0;
  @type("uint16") powerSec = 0;
  /** 21단계 대시: 남은 충전 / 최대 충전 / 다음 충전이 찬 정도 0~100 */
  @type("uint8") dashCharges = 1;
  @type("uint8") dashMax = 1;
  @type("uint8") dashFill = 100;
  /** 28단계: 새로 들어옴·부활 직후 무적 (몸이 반짝임) */
  @type("boolean") safe = false;
  /** 28단계: 생존 밤에 빛(모닥불·조명탑) 밖 → 능력치 하락 */
  @type("boolean") dark = false;
  /** 55-8단계: 이 사람이 업적으로 해금한 숨은 친구 (HIDDEN_BIT 비트 · 서버 영구 기록에서) */
  @type("uint8") unlocked = 0;
  /** 60단계: 든 별가루 (30일 히든 보스가 있을 때만 · 최대 SKY.dust.carryMax) */
  @type("uint8") starDust = 0;
  /** 61단계 채집가 풍요의 손: 채집 게이지 (가득 = 궁극기 gauge) */
  @type("uint16") ultGauge = 0;
  /** 61단계 전사 거인의 분노: 몸이 커짐 (화면 표시) */
  @type("boolean") giant = false;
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
  /** 9단계: 업그레이드 레벨 (1~5) */
  @type("uint8") level = 1;
  /** 18단계 농장: 심은 농작물 ("" = 없음) / 자란 정도 0~100 (100 = 수확 가능) */
  @type("string") crop = "";
  @type("uint8") grow = 0;
  /** 19단계 꾸미기: 좌우 돌림 (0 / 1) · 우체통 편지 도착 · 밥그릇 남은 시간(초) */
  @type("uint8") rot = 0;
  @type("boolean") letter = false;
  @type("uint16") fill = 0;
  /** 21단계: 화로가 녹일 광석 ("" = 있는 것 번갈아) · 합친 단계 (0 = 안 합침, 1 = ×10 …) */
  @type("string") ore = "";
  @type("uint8") merged = 0;
  /** 29-2단계: "봇이 건드리지 않기" (수리·업그레이드·합치기에서 빼기) */
  @type("boolean") botLock = false;
  /** 61단계 표시 비트: 1 짓기 차례 기다림 · 2 보호막 · 4 장인의 손길(금빛 망치) · 8 긴급 시공 */
  @type("uint8") fx = 0;
}

/** 18단계: 땅에 떨어진 별사탕 코인 */
export class CoinDrop extends Schema {
  @type("uint16") x = 0;
  @type("uint16") y = 0;
  @type("uint16") v = 1;
}

/** 25단계 모험 스릴: 쓰러지면서 떨어뜨린 코인 가방 (주인 이름 · 다시 가서 주워야 함) */
export class LostBag extends Schema {
  @type("uint16") x = 0;
  @type("uint16") y = 0;
  @type("uint32") v = 0;
  @type("string") owner = "";
}

/** 26단계: 포탈 두루마리 — 연 자리(파랑) ↔ 마을(주황). 연 사람 sessionId 가 키 */
export class PortalState extends Schema {
  @type("string") name = "";
  @type("uint16") bx = 0;
  @type("uint16") by = 0;
  @type("uint16") ox = 0;
  @type("uint16") oy = 0;
}

/**
 * 26단계: 필드 이벤트 (몰이 · 별똥별 · 미스터리 상자 · 보물상자).
 * type: swarm / meteor / mystery / loot · phase: warn(예고) / on(진행) / idle(잠김) · left: 남은 초 · n: 남은 몬스터
 */
export class FieldEvent extends Schema {
  @type("string") type = "";
  @type("string") phase = "";
  @type("uint16") x = 0;
  @type("uint16") y = 0;
  @type("uint16") r = 0;
  @type("uint16") left = 0;
  @type("uint16") n = 0;
  @type("uint8") region = 0;
  /** loot: 상자 종류 (swarm / meteor / mystery) */
  @type("string") loot = "";
}

/** 25단계: 최종 보스 잠꾸러기 달님 (진짜 체력 1억은 float64 로 — 몬스터 schema 의 hp 는 비율만) */
export class MoonState extends Schema {
  @type("number") hp = 0;
  @type("number") max = 0;
  @type("uint8") phase = 0;
  /** 깨어 있음 (둥지 근처에 플레이어) · 쓰러뜨림 */
  @type("boolean") awake = false;
  @type("boolean") down = false;
  /** 몸 (몬스터 id, 깨어 있을 때만) */
  @type("string") body = "";
}

/** 56단계: 무한 생존 히든 보스 (진짜 체력은 float64 — 몸 몬스터 schema 의 hp 는 비율만) */
export class SkyState extends Schema {
  /** 0 = 없음 · 1 = 등장 연출 중 · 2 = 싸우는 중 */
  @type("uint8") stage = 0;
  @type("uint16") cycle = 0;
  @type("number") hp = 0;
  @type("number") max = 0;
  @type("uint8") phase = 0;
  /** 몸 (몬스터 id) */
  @type("string") head = "";
  @type("string") pawL = "";
  @type("string") pawR = "";
  /** 앞발 체력 비율 (0~1, 0 = 쓰러짐) · 땅에 있음 (내려친 뒤) */
  @type("number") pawLHp = 1;
  @type("number") pawRHp = 1;
  @type("boolean") pawLDown = false;
  @type("boolean") pawRDown = false;
  /** 두 앞발이 쓰러져 머리가 내려와 약해짐 */
  @type("boolean") weak = false;
  /** 62단계 우주 차원: 0 없음 · 1 빨려 들어가는 중 · 2 차원에서 싸움 · 3 돌아가는 중 · 무대 가운데 · 반지름 */
  @type("uint8") dim = 0;
  @type("number") dimX = 0;
  @type("number") dimY = 0;
  @type("uint16") dimR = 0;
}

/** 17단계 모험 모드: 몬스터 진지 · 순간이동 돌 (자리는 세계 씨앗으로 정해짐) */
export class AdvSite extends Schema {
  /** "camp" | "stone" */
  @type("string") type = "camp";
  @type("uint16") x = 0;
  @type("uint16") y = 0;
  /** REGIONS 번호 */
  @type("uint8") region = 0;
  /** 진지: 정복함 / 돌: 켜짐 */
  @type("boolean") on = false;
}

/** 22단계: AI 라이벌 마을 (지도 · 경쟁 표시 · 무너진 촌장 집 · 영역 깃발) */
export class RivalSite extends Schema {
  @type("uint16") x = 0;
  @type("uint16") y = 0;
  /** 세기 ×10 (생존 모드는 날마다 오름) */
  @type("uint8") mult10 = 0;
  @type("boolean") surrendered = false;
  /** 지은 건물 수 · 업그레이드 단계 */
  @type("uint16") built = 0;
  @type("uint8") level = 1;
  /** 끝판왕 경쟁: 성장 정도 0~100 */
  @type("uint8") progress = 0;
  /** "rival" (쉬움·보통: 라이벌) | "enemy" (어려움·악몽: 적) */
  @type("string") relation = "rival";
  /** 23단계: 생존 악몽 — 촌장 집이 부서진 동안 다시 살아나는 날 (0 = 없음) */
  @type("uint16") reviveDay = 0;
  /** 25단계: 요새 영역 반지름 (칸) · 요새 겉모습 단계 1~4 · 포탑 수 */
  @type("uint8") territory = 11;
  @type("uint8") tier = 1;
  @type("uint8") turrets = 0;
}

/** 26단계: AI 전초기지 (지도 · 영토) */
export class OutpostSite extends Schema {
  @type("string") key = "";
  @type("uint16") x = 0;
  @type("uint16") y = 0;
  /** 영역 반지름 (칸) */
  @type("uint8") r = 16;
  /** 깃발 체력 % */
  @type("uint8") core = 100;
  /** 맞닿아 싸우는 마을 ("" = 없음) */
  @type("string") war = "";
}

export class Monster extends Schema {
  @type("string") kind = "zombie";
  /** 네트워크 절약을 위해 정수 좌표만 동기화 (서버 내부는 실수). 16단계: 모험 맵(최대 65535px)을 위해 부호 없는 16비트 */
  @type("uint16") x = 0;
  @type("uint16") y = 0;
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
  /** 9단계: 끝판왕 페이즈 (0~2) */
  @type("uint8") phase = 0;
  /** 9단계: 페이즈 전환 중 무적 */
  @type("boolean") invuln = false;
  /** 9단계: 둥지 몬스터 (NESTS 순서, -1 = 아님) */
  @type("int8") nest = -1;
  /** 22단계 AI 라이벌 마을: 마을 번호 (RIVAL_KEYS 순서 + 1, 0 = 아님) · 건물 레벨 · 건물 그림 (기존 건물 kind 또는 "hall"/"ruined") */
  @type("uint8") team = 0;
  @type("uint8") lv = 0;
  @type("string") look = "";
  /** 26단계: 정예 특성 ("fast,explode") · 보호막 켜짐 */
  @type("string") affix = "";
  @type("boolean") shield = false;
  /** 42단계: 숨은 화가의 "그림" — 우리 편 보스 (무지개 테두리) */
  @type("boolean") ally = false;
  /** 43-2단계 여우신사 반짝 인사 "팬" (1: 잠깐 우리 편 — 💕 · 이름표 "🎩 팬 …") */
  @type("uint8") fan = 0;
  /** 45단계 신사의 결투: 남은 결투 횟수 (-1 = 결투 보스 아님) · 다음 결투까지 기다리는 초 */
  @type("int8") gloves = -1;
  @type("uint8") gloveWait = 0;
  /** 62단계 수호자 기믹 상태: 불새 = 타는 화로 수 · 거북 = 등껍질 얼음 % · 마법사 = 1 어둠 속(맞지 않음) / 2 빛 안 */
  @type("uint8") gim = 0;
  /** 62단계 불새 급강하: 하늘에 떠 있음 (맞지 않음 · 그림자만) */
  @type("boolean") air = false;
}

/** 15단계: 펫 (주인 sessionId 로 저장) */
export class Pet extends Schema {
  @type("string") kind = "pet_jelly";
  @type("string") owner = "";
  @type("uint16") x = 0;
  @type("uint16") y = 0;
  /** 18단계: 펫 쿠키로 기분 좋음 (능력 세짐) / 말랑 젤리로 모은 펫 경험치 */
  @type("boolean") happy = false;
  @type("uint16") xp = 0;
  /** 19단계: 펫 레벨(경험치로 정해짐) · 지은 이름 · 기분 (0~100, 하트 = 20) */
  @type("uint8") lv = 1;
  @type("string") name = "";
  @type("uint8") mood = 70;
  /** 19단계 펫 마당: 쉬는 펫이면 true (주인을 따라다니지 않고 펫 집 근처에서 놂) */
  @type("boolean") resting = false;
  /** 44단계: 주인이 숨긴 펫 (모두의 화면에서 안 그림 · 능력은 그대로 · 위치 갱신은 드물게) */
  @type("boolean") hidden = false;
}

/** 29단계: 도우미 봇 (사람이 아님 — players 와 따로) */
export class Bot extends Schema {
  /** builder | gatherer | guard */
  @type("string") role = "builder";
  @type("string") name = "";
  /** 그림에 쓰는 직업 */
  @type("string") cls = "builder";
  @type("uint16") x = 0;
  @type("uint16") y = 0;
  @type("uint16") hp = 100;
  @type("uint16") maxHp = 100;
  @type("uint8") lv = 1;
  @type("boolean") dead = false;
  /** 부활까지 남은 초 */
  @type("uint8") respawn = 0;
  /** 지금 하는 일 ("건축 중 3/20", "나무 캐는 중" …) */
  @type("string") task = "";
  /** 머리 위 말풍선 ("자원 부족: 목재 12") — "" 이면 없음 */
  @type("string") say = "";
  /** 들고 있는 자원 양 (채집봇) */
  @type("uint8") carry = 0;
  /** 공격·채집할 때마다 1씩 (화면 휘두르기) / 바라보는 방향 (0~255) */
  @type("uint8") act = 0;
  @type("uint8") face = 0;
  /** 37단계: 길이 막혀 건물을 통과하는 중 (채집봇 · 화면 60% 투명) */
  @type("boolean") ghost = false;
  /** 38단계: 유니콘 개인 봇의 주인 (sessionId) — "" 이면 팀 봇 */
  @type("string") owner = "";
}

/** 29단계: 봇 팀 + 배치도 대기열 */
export class BotTeam extends Schema {
  @type({ map: Bot }) list = new MapSchema<Bot>();
  /** 본진 칸 (배치도 기준) */
  @type("int16") bx = 0;
  @type("int16") by = 0;
  /** 배치도 대기열 JSON: [{u, id, d: "0101…"(부분마다 지음), p: 멈춤, s: 건너뛴 부분들}] */
  @type("string") queue = "[]";
  /** 채집봇 우선 자원 ("" = 자동) */
  @type("string") pref = "";
  /** 29-2단계: 접속한 사람들이 산 봇 수의 합 · 도착했는가 (생존 6일 아침 / 모험 본진 3단계·레벨 10) */
  @type("uint8") owned = 0;
  @type("boolean") unlocked = true; // 33단계: 판 시작부터 열림
  /** 고른 역할 ("builder,gatherer,guard" 앞에서부터, "" = 자동) */
  @type("string") roles = "";
  /** 봇 설정: 업그레이드 허용 · 합치기 허용 · 자원 보존 비율 (%) */
  @type("boolean") allowUp = true;
  @type("boolean") allowMerge = true;
  @type("uint8") reserve = 30;
  /** 30단계: 막힌 자리의 건물 철거 허용 */
  @type("boolean") allowClear = true;
  /** 50단계: 자동 합치기 (같은 종류·같은 단계 10개가 모이면 바로) */
  @type("boolean") autoMerge = true;
  /** 50단계: 빈자리 다시 짓기 대기 칸 수 (화면 표시용) */
  @type("uint16") rebuildN = 0;
}

/** 55단계: 판 정보 (GameState 가 칸 한도 64개라 새 값은 여기에) */
export class RunInfo extends Schema {
  /** 끝난 뒤 새 판까지 남은 초 (예전 GameState.restartIn) — 55단계부터 자동 새 판이 없어 늘 0 */
  @type("uint8") restartIn = 0;
  /** 55단계: 제단 체력 (생존 모드만, 0 = 모험 모드) */
  @type("uint32") altarHp = 0;
  @type("uint32") altarMax = 0;
  /** 55단계: 진 까닭 ("dead" 모두 쓰러짐 · "altar" 제단이 부서짐 · 62단계 "sky" 우주 차원에서 모두 쓰러짐 · "" 아직/이김) */
  @type("string") lost = "";
  /** 55단계: 방장 (세션 id) — 끝난 뒤 [다시 시작]/[타이틀로] 고르기 · 강퇴. 방장이 나가면 다음 사람 */
  @type("string") host = "";
  /** 70단계: 게임 속도 (1 · 2 · 3) — 여럿이면 방장만 바꿈 */
  @type("uint8") speed = 1;
  /** 71단계: 이 판을 한 시간 (초, 실제 시간 · 멈춤·끝난 뒤는 안 셈 · 저장·이어하기에 이어짐) */
  @type("uint32") playSec = 0;
  /** 56단계: 무한 생존 히든 보스 */
  @type(SkyState) sky = new SkyState();
}

export class GameState extends Schema {
  /** 16단계: 게임 모드 (survival / adventure) — 방 만들 때 정함 */
  @type("string") mode = "survival";
  /** 16단계 모험 모드: 마을 이름 · 마을 가운데 (px, 표지판 자리) */
  @type("string") villageName = "";
  @type("uint32") villageX = 0;
  @type("uint32") villageY = 0;
  @type("uint32") mapWidth = 0;
  /** 15단계: 난이도 (easy / normal / hard) — 방 만들 때 정함 */
  @type("string") difficulty = "normal";
  /** 21단계: 게임이 끝난 뒤 다음 판 난이도 (비어 있으면 그대로) */
  @type("string") nextDifficulty = "";
  /** 21단계: 이 방은 환생 능력 없이 (방 만들 때 고름, 이어하기는 그대로) */
  @type("boolean") noRebirth = false;
  /** 55-12단계: 운영자 모드를 쓴 판 (환생 점수·업적·기록 없음, "운영자 사용" 표시) */
  @type("boolean") adminUsed = false;
  @type("uint32") mapHeight = 0;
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
  /** 18단계: 농작물 */
  @type("uint32") carrot = 0;
  @type("uint32") berry = 0;
  @type("uint32") sunflower = 0;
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

  /** 9단계: 둥지 밖 몬스터 수 (밤 몬스터 · 끝판왕). 0 이면 아침 투표 가능 */
  @type("uint16") hostiles = 0;
  /** 9단계: 밤 정리 후 아침 투표를 할 수 있음 (몬스터 0 + 습격·보스 끝) */
  @type("boolean") dawnVote = false;
  /** 9단계: 쓰러뜨린 수호자 (비트: NESTS 순서) / 모은 핵 */
  @type("uint8") guardiansDown = 0;
  @type("uint8") cores = 0;
  /** 9단계: 끝판왕 0 = 아직, 1 = 소환 중, 2 = 싸우는 중 */
  @type("uint8") finalState = 0;
  /** 9단계: 일시정지 (누가, 자동 재개까지 남은 ms. 0 = 제한 없음) */
  @type("boolean") paused = false;
  @type("string") pausedBy = "";

  /** 전멸 */
  @type("boolean") gameOver = false;
  /** 9단계: 끝판왕 처치로 끝남 (gameOver 와 함께 켜짐) */
  @type("boolean") victory = false;
  @type("uint16") survivedDays = 0;
  /** 55단계: 판 정보 (GameState 칸이 64개로 가득 차서 따로 묶음 — 끝난 뒤 남은 시간 · 제단 체력 등) */
  @type(RunInfo) run = new RunInfo();
  /** 53단계: 무한 생존 — 최종 보스를 이긴 날 (0 = 무한 모드 아님). 무한 n일째 = day - endlessFrom */
  @type("uint16") endlessFrom = 0;

  @type({ map: Player }) players = new MapSchema<Player>();
  @type({ map: ResourceNode }) resources = new MapSchema<ResourceNode>();
  @type({ map: Building }) buildings = new MapSchema<Building>();
  @type({ map: Monster }) monsters = new MapSchema<Monster>();
  @type({ map: Pet }) pets = new MapSchema<Pet>();
  /** 17단계 모험 모드: 진지 · 순간이동 돌 */
  @type({ map: AdvSite }) sites = new MapSchema<AdvSite>();
  /** 22단계: AI 라이벌 마을 (키 = RivalKey) */
  @type({ map: RivalSite }) rivals = new MapSchema<RivalSite>();
  /** 26단계: AI 전초기지 ("마을키:번호") */
  @type({ map: OutpostSite }) outposts = new MapSchema<OutpostSite>();
  /** 17단계: 팀이 가 본 지역 id (쉼표로 구분) */
  @type("string") regionsFound = "";
  /** 18단계: 별사탕 코인 (팀 공용) · 땅에 떨어진 코인 · 오늘의 특가 (쉼표로 구분된 물건 id) */
  @type("uint32") coins = 0;
  @type({ map: CoinDrop }) drops = new MapSchema<CoinDrop>();
  /** 25단계: 떨어뜨린 코인 가방 (플레이어 이름 → 가방, 한 사람당 하나) */
  @type({ map: LostBag }) bags = new MapSchema<LostBag>();
  /** 26단계: 열린 포탈 */
  @type({ map: PortalState }) portals = new MapSchema<PortalState>();
  /** 26단계: 필드 이벤트 */
  @type({ map: FieldEvent }) events = new MapSchema<FieldEvent>();
  /** 25단계: 모험 모드 최종 보스 */
  @type(MoonState) moon = new MoonState();
  @type("string") deals = "";
  /** 19단계: 마을 예쁨 점수 (꾸미기 건물) */
  @type("uint16") beauty = 0;
  /** 29단계: 도우미 봇 · 배치도 */
  @type(BotTeam) bots = new BotTeam();
}
