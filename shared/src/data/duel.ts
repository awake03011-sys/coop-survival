// 45단계: 여우신사 "신사의 결투" — 옆에서 보는 1대1 격투 화면.
//   피해 · 시간 · 기술 세기 · 게이지 · 커맨드 입력 시간 · 보스 AI 세기는 모두 이 파일에서 고친다.
//   결투 계산(shared/src/duel.ts)은 서버가 돌리고, 모든 사람 화면은 서버가 보낸 결과를 그린다.
//   무서운 효과 · 빨간색은 쓰지 않는다 (색은 분홍 · 파랑 · 주황 · 노랑 · 초록 · 보라).

/** 결투를 걸 수 있는 보스 (모서리 수호자 4 · 생존 끝판왕 · 모험 끝판왕 달님) */
export const DUEL_BOSSES = ["fire_guardian", "frost_guardian", "venom_guardian", "shadow_guardian", "overlord", "moon"] as const;
export type DuelBossKind = (typeof DUEL_BOSSES)[number];
export const isDuelBoss = (k: string): k is DuelBossKind => (DUEL_BOSSES as readonly string[]).includes(k);
/** 끝판왕 (결과 피해가 다름) */
export const DUEL_FINAL = new Set<string>(["overlord", "moon"]);

export const DUEL = {
  /** 이 거리 안(px)에 보스가 있으면 🧤 결투 버튼 */
  range: 300,
  /** 보스마다 한 판에 몇 번 */
  perBoss: 2,
  /** 첫 결투가 끝나고 두 번째까지 (ms, 바깥 세상 시간) */
  againMs: 30_000,
  /** 장갑 던지기 → 번쩍 → "신사의 결투! FIGHT!" (ms, 이동 · 공격 없음) */
  introMs: 2600,
  /** 결투 시간 (ms) */
  fightMs: 60_000,
  /** K.O. / TIME! 뒤 원래 화면으로 돌아가기까지 (ms) */
  outroMs: 2600,
  /** 시작할 때 커맨드 표를 작게 보여 주는 시간 (ms) */
  helpMs: 3000,

  // ── 무대 (옆에서 본 달밤 들판) ──
  stageW: 960,
  /** 양쪽 끝에서 이 안으로는 못 감 */
  wall: 40,
  /** 시작 자리 (왼쪽 여우 · 오른쪽 보스) */
  startFox: 300,
  startBoss: 660,
  gravity: 2400,

  // ── 결과 ──
  /** 이기면 보스 최대 체력의 이만큼 피해 (모서리 수호자 / 끝판왕) */
  winGuardian: 0.5,
  winFinal: 0.25,
  /** 같은 보스에게 두 번 다 이기면: 모서리 수호자는 쓰러짐 · 끝판왕은 최대 체력의 이 비율까지 깎임 */
  doubleWinFinalCap: 0.5,
  /** 지면 원래 화면에서 여우신사 기절 (ms) */
  loseStunMs: 5000,

  // ── 막기 · 게이지 · 맞음 ──
  /** 막으면 피해의 이만큼만 */
  chipMul: 0.2,
  /** 게이지 한 칸 · 최대 칸 */
  gaugeBar: 100,
  gaugeBars: 3,
  /** 때리면 · 막히면 · 맞으면 · 막으면 차는 양 */
  gaugeHit: 9,
  gaugeBlocked: 4,
  gaugeHurt: 7,
  gaugeBlock: 3,
  /** 넘어진 뒤 일어나며 잠깐 무적 (ms) */
  wakeInvulnMs: 400,
  /** 막고 있을 때 밀려나는 속도 · 막기 경직 (ms) */
  blockPush: 220,
  blockStunMs: 180,
  /** 누른 버튼을 이 시간 동안 기억했다가 할 수 있을 때 씀 (ms) */
  bufferMs: 160,

  // ── 커맨드 입력 ──
  /** 커맨드 전체를 이 시간 안에 (ms) — 첫 방향부터 버튼까지 */
  cmdWindowMs: 500,
  /** 3연타: 앞 타가 끝나고 이 시간 안에 같은 커맨드를 다시 넣으면 다음 타 (ms) */
  ribbonChainMs: 700,

  // ── 응원 ──
  /** 응원은 사람마다 이 간격에 한 번 (ms) */
  cheerEveryMs: 500,
  /** 응원 한 번 · 봇 응원 한 번이 채우는 양 (가득 = 100) */
  cheerGain: 10,
  botCheerGain: 5,
  /** 봇이 응원하는 간격 (ms, 이 사이 아무 때나) */
  botCheerMs: [1500, 3200] as [number, number],
  /** 응원 게이지가 가득 차면 "관중의 함성!" */
  roarMs: 5000,
  roarAtkMul: 1.3,
};

/** 결투 키 (결투 화면에서만, 평소 키와 별도 — 키 설정 "결투" 묶음에서 바꿈) */
export type DuelButton = "lp" | "hp" | "dash" | "super";

/** 커맨드 기술 */
export type FoxTech = "butterfly" | "uppercut" | "ribbon" | "handshake" | "super";
/** 폰 기술 버튼 5개 순서 */
export const FOX_TECHS: FoxTech[] = ["butterfly", "uppercut", "ribbon", "handshake", "super"];

/**
 * 커맨드 (오른쪽을 볼 때 기준 숫자판 방향: 1↙ 2↓ 3↘ 4← 6→ 7↖ 8↑ 9↗, 왼쪽을 보면 좌우 반대)
 *   steps 의 "?" 는 빠져도 되는 칸 (예: 대각선 ↘ — "↓ →" 만 넣어도 "↓ ↘ →" 로 인정)
 *   마지막 칸은 꼭 마지막으로 넣은 방향이어야 함 (앞으로 걷다가 장풍을 쏴도 올려치기로 바뀌지 않게)
 *   위에서부터 먼저 확인 (필살 → 악수 → 올려치기 → 땅장풍 → 3연타)
 */
export const FOX_COMMANDS: { tech: FoxTech; steps: string[]; buttons: DuelButton[]; arrows: string }[] = [
  { tech: "super", steps: ["2", "3?", "6", "3?", "2", "1?", "4"], buttons: ["super"], arrows: "↓ ↘ → ↘ ↓ ↙ ←" },
  { tech: "handshake", steps: ["6", "3?", "2", "1?", "4"], buttons: ["hp"], arrows: "→ ↘ ↓ ↙ ←" },
  { tech: "uppercut", steps: ["6", "2", "3"], buttons: ["lp", "hp"], arrows: "→ ↓ ↘" },
  { tech: "butterfly", steps: ["2", "3?", "6"], buttons: ["lp"], arrows: "↓ ↘ →" },
  { tech: "ribbon", steps: ["2", "1?", "4"], buttons: ["lp"], arrows: "↓ ↙ ←" },
];

/** 커맨드 표 (결투 시작 3초 · 일시정지 메뉴) */
export const FOX_TECH_INFO: Record<FoxTech, { icon: string; name: string; desc: string; key: string }> = {
  butterfly: { icon: "🦋", name: "나비 땅장풍", desc: "땅을 기어가는 분홍 나비 무리 · 장풍끼리 부딪히면 둘 다 사라져요", key: "J" },
  uppercut: { icon: "🎩", name: "모자 올려치기", desc: "솟구치는 대공기 · 시작할 때 잠깐 무적 · K 는 더 높고 세게", key: "J/K" },
  ribbon: { icon: "🎀", name: "리본 3연타", desc: "같은 커맨드를 다시 넣으면 2타 · 3타 (3타는 넘어뜨림)", key: "J" },
  handshake: { icon: "🤝", name: "신사의 악수", desc: "가까이서 잡아 빙글 던지기 · 막기로 못 막아요", key: "K" },
  super: { icon: "💥", name: "나비넥타이 난무", desc: "게이지 1칸 · 돌진해서 맞으면 연속 난무 · 빗나가면 틈", key: "I" },
};

/** 한 동작 (ms) — 히트 판정은 몸 가운데에서 앞쪽(x0~x1) · 땅에서 높이(y0~y1) */
export interface DuelMoveDef {
  startup: number;
  active: number;
  recovery: number;
  damage: number;
  /** 맞은 쪽 경직 (ms) · 밀려나는 속도 */
  stun: number;
  push: number;
  box: [number, number, number, number];
  /** 넘어뜨림 (ms) */
  down?: number;
  /** 몸이 움직임: 앞으로 · 위로 (px/s) */
  vx?: number;
  vy?: number;
  /** 시작 뒤 이 시간까지 무적 (ms) */
  inv?: number;
  /** 잡기 (막기로 못 막음, 이 거리 안에서만) */
  grab?: number;
  /** 장풍을 낳음 (active 시작에) */
  proj?: DuelProjDef;
  /** 화면 연출 이름 (화면이 효과를 그릴 때 씀) */
  fx?: string;
  /** 그림 칸 (여우신사: attack 0 가리키기 · 1 반짝 손 · 2 넥타이 만지기 / 보스: attack) */
  frame?: number;
}

export interface DuelProjDef {
  speed: number;
  damage: number;
  /** 크기 (반쪽 너비 · 높이) · 땅에서 높이 */
  w: number;
  h: number;
  y: number;
  /** 몇 ms 뒤 사라짐 */
  life: number;
  stun: number;
  push: number;
  /** 낮게 기어감 (점프로 넘을 수 있음) */
  low?: boolean;
  /** 위에서 떨어짐 (vy px/s, 떨어지는 x 는 상대 근처) */
  fall?: number;
  /** 땅에서 솟음: 이 ms 동안 예고 뒤 솟음 (x 는 상대 자리) */
  rise?: number;
  /** 화면을 가로지르는 큰 파동 (다른 장풍과 부딪혀도 안 사라짐) */
  wave?: boolean;
  down?: number;
  /** 그림: 이름 · 색 */
  kind: string;
  color: number;
}

/** 여우신사 체력 · 움직임 · 기술 */
export const FOX_DUEL = {
  hp: 1000,
  w: 26,
  h: 92,
  crouchH: 58,
  walk: 270,
  back: 210,
  jumpVy: 820,
  jumpVx: 250,
  dash: { ms: 220, speed: 560, back: 420, recovery: 90 },
  moves: {
    // 기본기: J 찌르기 (가리키기) · K 반짝 손등치기
    lp: { startup: 70, active: 90, recovery: 150, damage: 38, stun: 260, push: 160, box: [10, 78, 40, 86], frame: 0, fx: "poke" },
    hp: { startup: 150, active: 110, recovery: 270, damage: 72, stun: 380, push: 260, box: [10, 92, 30, 96], frame: 1, fx: "sparkle" },
    // 🦋 나비 땅장풍
    butterfly: {
      startup: 210, active: 50, recovery: 360, damage: 0, stun: 0, push: 0, box: [0, 0, 0, 0], frame: 0, fx: "butterflyCast",
      proj: { speed: 430, damage: 70, w: 30, h: 26, y: 0, life: 2600, stun: 420, push: 240, low: true, kind: "butterfly", color: 0xff8fd0 },
    },
    // 🎩 모자 올려치기 (J · K)
    uppercut: { startup: 60, active: 300, recovery: 360, damage: 88, stun: 500, push: 180, box: [-6, 64, 20, 170], down: 700, vx: 120, vy: 840, inv: 160, frame: 1, fx: "hatSpin" },
    uppercutK: { startup: 80, active: 360, recovery: 420, damage: 124, stun: 560, push: 220, box: [-6, 70, 20, 210], down: 800, vx: 150, vy: 1040, inv: 200, frame: 1, fx: "hatSpin" },
    // 🎀 리본 3연타 (1 · 2 · 3타)
    ribbon1: { startup: 110, active: 140, recovery: 260, damage: 50, stun: 520, push: 120, box: [0, 84, 20, 88], vx: 420, frame: 0, fx: "ribbon" },
    ribbon2: { startup: 90, active: 140, recovery: 260, damage: 56, stun: 540, push: 140, box: [0, 88, 20, 88], vx: 440, frame: 1, fx: "ribbon" },
    ribbon3: { startup: 90, active: 160, recovery: 420, damage: 84, stun: 600, push: 420, box: [0, 96, 20, 96], vx: 480, down: 900, frame: 2, fx: "ribbonBig" },
    // 🤝 신사의 악수 (잡기)
    handshake: { startup: 90, active: 60, recovery: 520, damage: 130, stun: 0, push: 520, box: [0, 70, 0, 96], grab: 92, down: 1000, frame: 1, fx: "handshake" },
    // 💥 나비넥타이 난무 (돌진 → 맞으면 연속 난무)
    super: { startup: 420, active: 420, recovery: 720, damage: 0, stun: 0, push: 0, box: [0, 70, 0, 96], vx: 900, inv: 420, frame: 2, fx: "superRush" },
  } satisfies Record<string, DuelMoveDef>,
  /** 필살기가 맞았을 때: 난무 횟수 · 한 대 피해 · 간격 (ms) · 마지막 "흠~" 펑 피해 */
  superRush: { hits: 9, damage: 24, everyMs: 120, finish: 110, finishDelayMs: 450, down: 1200 },
};

export type FoxMoveId = keyof typeof FOX_DUEL.moves;

/** 보스 기술 종류 (모양은 data 의 kind · 색) */
export interface DuelBossDef {
  name: string;
  hp: number;
  w: number;
  h: number;
  walk: number;
  jumpVy: number;
  jumpVx: number;
  /** 그림 (기존 보스 그림, 옆모습) — 칸 크기 · 화면 배율 */
  art: string;
  frame: number;
  scale: number;
  /** 결투 소개 대사 */
  line: string;
  moves: Record<"lp" | "hp" | "proj" | "skill1" | "skill2" | "superMove", DuelMoveDef | undefined>;
  /** 기술 이름 (화면 표시) */
  names: { proj: string; skill1?: string; skill2?: string; superMove?: string };
  /** AI 세기: 생각 간격 (ms) · 막기 · 장풍 · 기술 · 점프 · 공격 확률 · 장풍 쿨타임 (ms) · 기술 쿨타임 (ms) */
  ai: { thinkMs: number; block: number; shoot: number; skill: number; jump: number; attack: number; projCd: number; skillCd: number };
}

const base = (o: Partial<DuelMoveDef> & Pick<DuelMoveDef, "damage">): DuelMoveDef => ({
  startup: 160, active: 110, recovery: 300, stun: 360, push: 220, box: [10, 110, 20, 120], frame: 1, ...o,
});
const proj = (o: Partial<DuelProjDef> & Pick<DuelProjDef, "kind" | "color" | "damage">): DuelProjDef => ({
  speed: 380, w: 28, h: 30, y: 40, life: 2800, stun: 420, push: 240, ...o,
});
const shot = (p: DuelProjDef, o: Partial<DuelMoveDef> = {}): DuelMoveDef => base({ damage: 0, startup: 260, active: 50, recovery: 420, box: [0, 0, 0, 0], frame: 1, proj: p, fx: "bossCast", ...o });

/** 보스마다 장풍 1개 + 기술 1~2개 (끝판왕 달님은 필살 "자장가 파동") */
export const BOSS_DUEL: Record<DuelBossKind, DuelBossDef> = {
  fire_guardian: {
    name: "불꽃 불새", hp: 1100, w: 40, h: 120, walk: 200, jumpVy: 760, jumpVx: 220, art: "fire_guardian", frame: 112, scale: 1.25,
    line: "삐요오! 하늘은 내 거야~",
    moves: {
      lp: base({ damage: 44, startup: 110, recovery: 220, box: [10, 96, 30, 110] }),
      hp: base({ damage: 82, box: [10, 118, 20, 120] }),
      proj: shot(proj({ kind: "flame", color: 0xffa23a, damage: 66, speed: 400 })),
      skill1: base({ damage: 96, startup: 280, active: 520, recovery: 480, vx: 720, box: [0, 70, 0, 120], down: 800, fx: "rush" }),
      skill2: undefined,
      superMove: undefined,
    },
    names: { proj: "주황 불꽃 장풍", skill1: "불새 돌진" },
    ai: { thinkMs: 380, block: 0.35, shoot: 0.32, skill: 0.22, jump: 0.08, attack: 0.55, projCd: 2200, skillCd: 4200 },
  },
  frost_guardian: {
    name: "얼음 거북 대장", hp: 1150, w: 44, h: 120, walk: 170, jumpVy: 700, jumpVx: 200, art: "frost_guardian", frame: 112, scale: 1.25,
    line: "차갑게 식혀 주지!",
    moves: {
      lp: base({ damage: 42, startup: 120, recovery: 230, box: [10, 96, 30, 110] }),
      hp: base({ damage: 80, box: [10, 118, 20, 120] }),
      proj: shot(proj({ kind: "snowball", color: 0xbfe8ff, damage: 64, speed: 360, w: 24, h: 24, y: 50 })),
      skill1: base({ damage: 92, startup: 320, active: 640, recovery: 460, vx: 620, box: [0, 64, 0, 90], down: 800, fx: "roll" }),
      skill2: undefined,
      superMove: undefined,
    },
    names: { proj: "눈덩이 장풍", skill1: "데굴데굴 굴러오기" },
    ai: { thinkMs: 420, block: 0.4, shoot: 0.35, skill: 0.2, jump: 0.05, attack: 0.5, projCd: 2200, skillCd: 4400 },
  },
  venom_guardian: {
    name: "가시덩굴 여왕", hp: 1050, w: 40, h: 118, walk: 190, jumpVy: 760, jumpVx: 220, art: "venom_guardian", frame: 112, scale: 1.25,
    line: "덩굴 파티에 초대할게요~",
    moves: {
      lp: base({ damage: 40, startup: 110, recovery: 220, box: [10, 94, 30, 110] }),
      hp: base({ damage: 78, box: [10, 116, 20, 120] }),
      proj: shot(proj({ kind: "spore", color: 0x9be36a, damage: 62, speed: 340, w: 30, h: 30, y: 46 })),
      skill1: shot(proj({ kind: "shroom", color: 0xc28aff, damage: 90, speed: 0, w: 34, h: 110, y: 0, life: 520, rise: 520, down: 700, stun: 500 }), { startup: 220, recovery: 380, fx: "bossCast" }),
      skill2: undefined,
      superMove: undefined,
    },
    names: { proj: "가시 장풍", skill1: "덩굴 솟기" },
    ai: { thinkMs: 380, block: 0.35, shoot: 0.38, skill: 0.25, jump: 0.08, attack: 0.5, projCd: 2000, skillCd: 3800 },
  },
  shadow_guardian: {
    name: "그림자 마법사", hp: 1050, w: 38, h: 116, walk: 220, jumpVy: 880, jumpVx: 260, art: "shadow_guardian", frame: 112, scale: 1.25,
    line: "후후… 어둠은 내 시간이야!",
    moves: {
      lp: base({ damage: 40, startup: 100, recovery: 210, box: [10, 94, 30, 110] }),
      hp: base({ damage: 76, box: [10, 116, 20, 120] }),
      proj: shot(proj({ kind: "feather", color: 0xb9a3ff, damage: 60, speed: 460, w: 26, h: 16, y: 60 })),
      skill1: base({ damage: 94, startup: 260, active: 620, recovery: 420, vx: 520, vy: 900, box: [-20, 70, -40, 100], down: 800, fx: "dive" }),
      skill2: undefined,
      superMove: undefined,
    },
    names: { proj: "암흑 구슬", skill1: "그림자 덮치기" },
    ai: { thinkMs: 340, block: 0.38, shoot: 0.34, skill: 0.26, jump: 0.16, attack: 0.55, projCd: 2000, skillCd: 3600 },
  },
  overlord: {
    name: "천둥 먹구름 왕", hp: 1300, w: 46, h: 126, walk: 180, jumpVy: 720, jumpVx: 200, art: "overlord", frame: 112, scale: 1.3,
    line: "우르릉~ 비를 뿌려 주마!",
    moves: {
      lp: base({ damage: 48, startup: 110, recovery: 220, box: [10, 100, 30, 120] }),
      hp: base({ damage: 88, box: [10, 124, 20, 126] }),
      proj: shot(proj({ kind: "cloud", color: 0xa9b8d6, damage: 68, speed: 360, w: 34, h: 26, y: 56 })),
      skill1: shot(proj({ kind: "bolt", color: 0xffe066, damage: 92, speed: 0, w: 30, h: 220, y: 0, life: 360, rise: 560, down: 700, stun: 500 }), { startup: 220, recovery: 360, fx: "bossCast" }),
      skill2: undefined,
      superMove: undefined,
    },
    names: { proj: "먹구름 장풍", skill1: "번개 내리기" },
    ai: { thinkMs: 360, block: 0.4, shoot: 0.36, skill: 0.25, jump: 0.06, attack: 0.55, projCd: 2000, skillCd: 3800 },
  },
  moon: {
    name: "잠꾸러기 달님", hp: 1500, w: 54, h: 140, walk: 160, jumpVy: 700, jumpVx: 200, art: "moon_p1", frame: 224, scale: 0.72,
    line: "하암~ 자장자장 해 줄게…",
    moves: {
      lp: base({ damage: 46, startup: 120, recovery: 230, box: [10, 104, 30, 130] }),
      hp: base({ damage: 86, box: [10, 128, 20, 140] }),
      proj: shot(proj({ kind: "pillow", color: 0xf3e6ff, damage: 66, speed: 360, w: 30, h: 24, y: 52 })),
      skill1: shot(proj({ kind: "star", color: 0xffe066, damage: 60, speed: 0, w: 20, h: 20, y: 420, life: 1600, fall: 620 }), { startup: 240, recovery: 420, fx: "bossCast" }),
      skill2: undefined,
      superMove: shot(proj({ kind: "lullaby", color: 0x9fd8ff, damage: 210, speed: 300, w: 46, h: 200, y: 0, life: 3600, wave: true, down: 900, stun: 600 }), { startup: 700, recovery: 700, fx: "lullaby" }),
    },
    names: { proj: "베개 장풍", skill1: "별 떨어뜨리기", superMove: "자장가 파동" },
    ai: { thinkMs: 380, block: 0.4, shoot: 0.36, skill: 0.24, jump: 0.04, attack: 0.5, projCd: 2000, skillCd: 3800 },
  },
};
/** 달님 필살: 게이지가 이만큼 차면 쓸 수 있음 (보스도 맞고 때리며 게이지가 참) */
export const BOSS_SUPER_COST = 100;

/** 결투 결과 피해 비율 (승리 한 번) */
export const duelWinFrac = (kind: string) => (DUEL_FINAL.has(kind) ? DUEL.winFinal : DUEL.winGuardian);

// ───────────────────────── 48단계: 무대 기술 (위에서 떨어지는 것) ─────────────────────────
//   떨어지기 warnMs 전에 바닥에 그림자 → 피할 수 있음. 막기로는 못 막음 (초승달 칼날만 막기 가능).
//   보스 체력이 줄수록 더 자주 (everyFull → everyLow), 방 난이도에 따라 양 · 간격이 다름.
//   색: 빨간색 없음 (주황 · 노랑 · 하늘 · 초록 · 보라).

export type StageDropKind = "flame" | "ice" | "spore" | "feather" | "star" | "bolt";

export interface StageHazardDef {
  name: string;
  icon: string;
  /** 떨어지는 것: 종류 · 색 · 피해 · 반쪽 너비 · 한 번에 몇 개 */
  drop: { kind: StageDropKind; color: number; damage: number; w: number; count: number };
  /** 체력 가득일 때 · 거의 없을 때 다음 무대 기술까지 (ms) */
  everyFull: number;
  everyLow: number;
  /** 얼음: 맞으면 이 ms 동안 미끄러짐 (조작 안 됨 · 미끄러지는 속도) */
  slip?: { ms: number; speed: number };
  /** 포자: 떨어진 자리에 독 웅덩이 (ms · 반쪽 너비 · tickMs 마다 피해) */
  puddle?: { ms: number; w: number; damage: number; tickMs: number; colors: [number, number] };
  /** 그림자 마법사: 화면 가장자리가 어두워지는 시간 (ms) */
  darkMs?: number;
  /** 달님: 옆에서 날아오는 초승달 칼날 (낮게 = 점프로 · 높게 = 앉아서 피함, 막기 가능) */
  blades?: { count: number; speed: number; damage: number; w: number; h: number };
  /** 달님: 단계(체력 3등분)마다 별 +perStage 개 · 칼날 +bladePerStage 개 · 칼날 속도 +bladeSpeedPerStage */
  stage?: { perStage: number; bladePerStage: number; bladeSpeedPerStage: number };
}

export const DUEL_STAGE = {
  /** 그림자 예고 (ms) — 이 시간 뒤 땅에 닿음 */
  warnMs: 1000,
  /** 떨어지기 시작하는 높이 (px) · 보이며 떨어지는 시간 (ms, 예고 마지막 부분) */
  fallFrom: 520,
  fallMs: 420,
  /** 한 번에 여러 개면 이 간격으로 차례로 (ms) · 서로 떨어진 거리 최소 (px) */
  staggerMs: 200,
  minGap: 110,
  /** FIGHT! 뒤 첫 무대 기술까지 (ms) */
  firstMs: 3500,
  /** 초승달 칼날 예고 (무대 끝에서 반짝, ms) */
  bladeWarnMs: 1000,
  /**
   * 방 난이도별: 개수 배율 · 간격 배율 · 보스 AI 생각 간격 배율 · 공격적 (확률 배율) · 보스 피해 배율
   * 쉬움은 적게 · 느리게, 어려움 · 악몽은 많이 · 자주
   */
  diff: {
    easy: { count: 0.5, every: 1.5, think: 1.3, aggr: 0.8, dmg: 0.75 },
    normal: { count: 1, every: 1, think: 0.85, aggr: 1.2, dmg: 1.1 },
    hard: { count: 1.35, every: 0.8, think: 0.75, aggr: 1.35, dmg: 1.25 },
    nightmare: { count: 1.6, every: 0.7, think: 0.65, aggr: 1.5, dmg: 1.4 },
    hell: { count: 1.8, every: 0.62, think: 0.58, aggr: 1.7, dmg: 1.6 },
  } as Record<string, { count: number; every: number; think: number; aggr: number; dmg: number }>,
};

export const STAGE_HAZARDS: Record<DuelBossKind, StageHazardDef> = {
  fire_guardian: {
    name: "불꽃 비", icon: "🔥",
    drop: { kind: "flame", color: 0xffa23a, damage: 66, w: 26, count: 5 },
    everyFull: 5500, everyLow: 2600,
  },
  frost_guardian: {
    name: "얼음 비", icon: "❄️",
    drop: { kind: "ice", color: 0xbfe8ff, damage: 52, w: 24, count: 5 },
    everyFull: 5600, everyLow: 2700,
    slip: { ms: 1000, speed: 300 },
  },
  venom_guardian: {
    name: "독가시 비", icon: "🌿",
    drop: { kind: "spore", color: 0x9be36a, damage: 36, w: 24, count: 3 },
    everyFull: 7000, everyLow: 3600,
    puddle: { ms: 5000, w: 40, damage: 5, tickMs: 400, colors: [0x7fd65a, 0xb07cff] },
  },
  shadow_guardian: {
    name: "어둠 조각 비", icon: "🌑",
    drop: { kind: "feather", color: 0xb9a3ff, damage: 40, w: 18, count: 7 },
    everyFull: 5500, everyLow: 2600,
    darkMs: 2000,
  },
  overlord: {
    name: "번개 비", icon: "⚡",
    drop: { kind: "bolt", color: 0xffe066, damage: 62, w: 24, count: 4 },
    everyFull: 6000, everyLow: 3000,
  },
  moon: {
    name: "별똥별 비 · 초승달 칼날", icon: "🌠",
    drop: { kind: "star", color: 0xffe066, damage: 44, w: 22, count: 2 },
    everyFull: 6500, everyLow: 3600,
    blades: { count: 1, speed: 380, damage: 44, w: 30, h: 30 },
    stage: { perStage: 1, bladePerStage: 0.5, bladeSpeedPerStage: 80 },
  },
};
