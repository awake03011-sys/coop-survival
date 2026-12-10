import Phaser from "phaser";
import { getStateCallbacks, Room } from "colyseus.js";
import {
  ATTACK_COOLDOWN_MS,
  ATTACK_REACH,
  BUILD_RANGE,
  BuildingKind,
  BUILDINGS,
  blocksMover,
  classOf,
  formatStock,
  MONSTERS,
  MonsterKind,
  PLAYER_LIGHT_RADIUS,
  PLAYER_RADIUS,
  RESOURCE_TYPE_IDS,
  RESOURCE_TYPES,
  RESOURCES,
  ResourceKind,
  refundFor,
  Stock,
  TICK_MS,
  TILE_SIZE,
} from "../../../shared/src/constants";
import type {
  BuildErrorEvent,
  FloatEvent,
  HarvestEvent,
  MonsterAttackEvent,
  MonsterHitEvent,
  ShotEvent,
  SkillEvent,
  SwingEvent,
} from "../../../shared/src/messages";
import { CollisionWorld, Vec2 } from "../../../shared/src/movement";
import { validatePlacement } from "../../../shared/src/placement";
import { levelsFromArray, speedFor } from "../../../shared/src/rebirth";
import { Prediction } from "../net/Prediction";
import { createTextures, GRASS_VARIANTS } from "../textures";
import { Controls } from "../ui/controls";
import { showToast } from "../ui/hud";
import { VirtualJoystick } from "../ui/VirtualJoystick";
import { BuildingView, FLAT_BUILDINGS } from "./BuildingView";
import { Effects } from "./Effects";
import { MonsterView } from "./MonsterView";
import { Light, NightOverlay } from "./NightOverlay";
import { PlayerView } from "./PlayerView";
import { ResourceView } from "./ResourceView";

type KeyName =
  | "up" | "down" | "left" | "right" | "w" | "a" | "s" | "d"
  | "space" | "b" | "esc" | "q" | "e" | "c" | "tab"
  | "one" | "two" | "three" | "four" | "five" | "six" | "seven" | "eight" | "nine";
type Keys = Record<KeyName, Phaser.Input.Keyboard.Key>;
type Tile = { tx: number; ty: number };

export class GameScene extends Phaser.Scene {
  private players = new Map<string, PlayerView>();
  private resources = new Map<string, ResourceView>();
  private buildings = new Map<string, BuildingView>();
  private monsters = new Map<string, MonsterView>();
  /** "tx,ty" → 그 칸의 건물 (충돌/설치/철거 판정용) */
  private tileBuildings = new Map<string, { id: string; kind: string; owner: string }>();
  private effects!: Effects;
  /** 내 스킬 쿨타임 (서버 skill 이벤트 기준) */
  private skillReadyAt = 0;
  private skillTotalMs = 0;

  private keys?: Keys;
  private joystick!: VirtualJoystick;
  private controls!: Controls;
  private night!: NightOverlay;

  // 내 캐릭터 예측
  private prediction?: Prediction;
  private localView?: PlayerView;
  private localPlayer?: any;
  private accumulator = 0;
  private lastInput: Vec2 = { x: 0, y: 0 };

  // 공격/채집
  private lastAttackAt = 0;
  private highlighted?: ResourceView;

  // 건설
  private buildMode = false;
  private selectedKind: BuildingKind = "wood_wall";
  private mouseTile?: Tile;
  private mouseActive = false;
  private touchTarget?: Tile;
  /** 모바일 철거: 같은 건물을 3초 안에 한 번 더 탭하면 철거 */
  private pendingDemolish?: { tile: Tile; until: number };
  private preview!: Phaser.GameObjects.Rectangle;
  private previewGhost!: Phaser.GameObjects.Image;
  private previewText!: Phaser.GameObjects.Text;
  private rangeCircle!: Phaser.GameObjects.Arc;

  private world: CollisionWorld = {
    isSolidTile: (tx, ty, mover) => {
      const b = this.tileBuildings.get(`${tx},${ty}`);
      return !!b && blocksMover(b.kind, mover);
    },
    forEachObstacleNear: (x, y, range, cb) => {
      this.room.state.resources.forEach((n: any) => {
        if (!n.alive) return;
        const r = RESOURCES[n.kind as ResourceKind].radius;
        if (Math.abs(n.x - x) <= range + r && Math.abs(n.y - y) <= range + r) cb(n.x, n.y, r);
      });
    },
  };

  constructor(private readonly room: Room) {
    super("game");
  }

  /** 내가 지금 행동(공격/건설)할 수 있는가 */
  private get canAct() {
    return !!this.localPlayer && !this.localPlayer.dead && !this.room.state.gameOver;
  }

  create() {
    const { mapWidth, mapHeight } = this.room.state;

    createTextures(this);
    this.createMap(mapWidth, mapHeight);
    this.createBuildPreview();
    this.night = new NightOverlay(this);
    this.effects = new Effects(this);

    this.cameras.main.setBounds(0, 0, mapWidth, mapHeight);
    this.cameras.main.setRoundPixels(true);

    this.setupInput();
    this.listenToState();
    this.listenToMessages();
  }

  update(time: number, delta: number) {
    // ── 고정 틱(20Hz)마다 입력 전송 + 예측 이동 ──
    this.accumulator = Math.min(this.accumulator + delta, 250);
    while (this.accumulator >= TICK_MS) {
      this.accumulator -= TICK_MS;
      this.fixedTick();
    }

    if (this.prediction && this.localView) {
      const pos = this.prediction.displayPosition(this.accumulator / TICK_MS, delta);
      this.localView.setDisplayPosition(pos.x, pos.y);
      if (this.lastInput.x !== 0 || this.lastInput.y !== 0) {
        this.localView.setFacing(this.lastInput.x, this.lastInput.y);
      }
    }

    this.players.forEach((view) => {
      if (!view.isLocal) view.updateRemote();
    });
    const now = performance.now();
    const s = this.room.state;
    const darkness = NightOverlay.darkness(s.phase, s.phaseLeft, s.phaseDuration);
    this.monsters.forEach((m) => m.update(now, darkness));
    this.updateDoors();

    // ── 행동: Space / 모바일 버튼 / 마우스 왼쪽 버튼 누르고 있기 ──
    if (!this.buildMode && this.canAct) {
      const pointer = this.input.activePointer;
      if (!pointer.wasTouch && pointer.leftButtonDown() && this.mouseActive) {
        this.tryAttack(this.aimAtPointer(pointer));
      } else if ((this.keys?.space.isDown ?? false) || this.controls.actionHeld) {
        this.tryAttack();
      }
    }

    this.updateHighlight();
    this.updateBuildPreview();
    this.updateNight(time, darkness);
    this.updateControls();
  }

  /** 건설 바 비용/잠금, 스킬 쿨타임, 회복식 버튼 */
  private updateControls() {
    const cls = classOf(this.localPlayer?.cls);
    this.controls.updateBuildInfo({
      stock: this.stock(),
      discountLevel: this.myLevels().discount,
      classCostMul: cls.buildCostMul,
      completed: this.completedKinds(),
    });
    this.controls.setSkill(cls.skill.icon, cls.skill.name, this.skillReadyAt - performance.now(), this.skillTotalMs || cls.skill.cooldownMs);
    this.controls.setMeals(this.room.state.meal ?? 0, !!cls.canCook);
  }

  private stock(): Stock {
    const s = {} as Stock;
    for (const id of RESOURCE_TYPE_IDS) s[id] = this.room.state[id] ?? 0;
    return s;
  }

  /** 완성된 건물 종류 (기술 단계) */
  private completedKinds(): Set<string> {
    const set = new Set<string>();
    this.room.state.buildings.forEach((b: any) => {
      if (b.progress >= 100) set.add(b.kind);
    });
    return set;
  }

  /** 서버가 적용한 내 환생 능력치 */
  private myLevels() {
    return levelsFromArray(this.localPlayer?.levels);
  }

  // ───────────────────────── 입력 ─────────────────────────

  private setupInput() {
    const K = Phaser.Input.Keyboard.KeyCodes;
    if (this.input.keyboard) {
      this.keys = this.input.keyboard.addKeys(
        {
          up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT,
          w: K.W, a: K.A, s: K.S, d: K.D,
          space: K.SPACE, b: K.B, esc: K.ESC, q: K.Q, e: K.E, c: K.C, tab: K.TAB,
          one: K.ONE, two: K.TWO, three: K.THREE, four: K.FOUR, five: K.FIVE,
          six: K.SIX, seven: K.SEVEN, eight: K.EIGHT, nine: K.NINE,
        },
        true, // 스페이스로 페이지가 스크롤되지 않게
      ) as Keys;

      this.keys.b.on("down", () => this.setBuildMode(!this.buildMode));
      this.keys.esc.on("down", () => this.setBuildMode(false));
      this.keys.space.on("down", () => {
        if (this.buildMode) this.tryPlace();
      });
      // 숫자키: 지금 카테고리 안에서 선택, Tab: 다음 카테고리
      const k = this.keys;
      [k.one, k.two, k.three, k.four, k.five, k.six, k.seven, k.eight, k.nine].forEach((key, i) =>
        key.on("down", () => {
          const kind = this.controls.kindsInCategory[i];
          if (kind) this.selectKind(kind);
        }),
      );
      k.tab.on("down", () => {
        if (!this.buildMode) this.setBuildMode(true);
        this.controls.nextCategory();
      });
      k.q.on("down", () => this.trySkill());
      k.e.on("down", () => this.room.send("eat"));
      k.c.on("down", () => this.room.send("cook"));
    }

    this.joystick = new VirtualJoystick(this);
    this.controls = new Controls({
      onToggleBuild: () => this.setBuildMode(!this.buildMode),
      onSelectKind: (kind) => this.selectKind(kind),
      onActionPress: () => {
        if (this.buildMode) this.tryPlace();
        else this.tryAttack();
      },
      onSkill: () => this.trySkill(),
      onEat: () => this.room.send("eat"),
      onCook: () => this.room.send("cook"),
    });

    // 우클릭은 철거에 쓰므로 브라우저 메뉴를 끈다
    this.input.mouse?.disableContextMenu();

    // 마우스: 건설 모드면 가리킨 칸에 미리보기/클릭 설치/우클릭 철거, 아니면 클릭한 방향으로 공격
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) return;
      this.mouseActive = true;
      this.mouseTile = this.worldToTile(p.worldX, p.worldY);
    });
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) {
        // 터치: 건설 모드에서 화면 오른쪽을 탭하면 그 칸을 설치 위치로 지정 (왼쪽은 조이스틱)
        //       내 건물을 탭하면 철거 준비, 한 번 더 탭하면 철거
        this.mouseActive = false;
        if (this.buildMode && p.x > this.scale.width / 2) this.onBuildTap(this.worldToTile(p.worldX, p.worldY));
        return;
      }
      this.mouseActive = true;
      if (p.rightButtonDown()) {
        if (this.buildMode) this.tryDemolish(this.worldToTile(p.worldX, p.worldY));
        return;
      }
      if (!p.leftButtonDown()) return;
      if (this.buildMode) {
        this.mouseTile = this.worldToTile(p.worldX, p.worldY);
        this.tryPlace();
      } else {
        this.tryAttack(this.aimAtPointer(p));
      }
    });
    this.input.on("gameout", () => (this.mouseActive = false));
  }

  private aimAtPointer(p: Phaser.Input.Pointer): Vec2 | undefined {
    if (!this.localView) return;
    p.updateWorldPoint(this.cameras.main);
    const dx = p.worldX - this.localView.container.x;
    const dy = p.worldY - this.localView.container.y;
    const d = Math.hypot(dx, dy);
    return d > 1 ? { x: dx / d, y: dy / d } : undefined;
  }

  private readMoveInput(): Vec2 {
    if (this.joystick.active) {
      return { x: round2(this.joystick.vector.x), y: round2(this.joystick.vector.y) };
    }
    if (!this.keys) return { x: 0, y: 0 };
    const k = this.keys;
    let x = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
    let y = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }

  private fixedTick() {
    if (!this.prediction) return;
    const input = this.readMoveInput();
    this.lastInput = input;
    const msg = this.prediction.step(input);
    if (msg) this.room.send("input", msg);
  }

  // ───────────────────────── 상태 동기화 ─────────────────────────

  private listenToState() {
    const $ = getStateCallbacks(this.room);
    const state = this.room.state;

    $(state).players.onAdd((player: any, sessionId: string) => {
      const isLocal = sessionId === this.room.sessionId;
      const view = new PlayerView(this, player.x, player.y, player.color, player.name, isLocal);
      this.players.set(sessionId, view);

      if (isLocal) {
        this.localView = view;
        this.localPlayer = player;
        this.prediction = new Prediction(player.x, player.y, this.world, () => !!player.dead, () => speedFor(this.myLevels().speed));
        this.cameras.main.startFollow(view.container, true, 0.2, 0.2);
        $(player).onChange(() => this.prediction!.reconcile(player.x, player.y, player.lastSeq));
      } else {
        $(player).onChange(() => view.pushSnapshot(player.x, player.y));
      }
      $(player).listen("maxHp", (maxHp: number) => view.setMaxHp(maxHp));
      $(player).listen("hp", (hp: number, prev: number | undefined) => view.setHp(hp, prev));
      $(player).listen("level", (level: number) => view.setLevel(level));
      $(player).listen("cls", (cls: string) => view.setClass(classOf(cls).icon));
      $(player).listen("dead", (dead: boolean) => {
        view.setGhost(dead);
        if (isLocal && dead) this.setBuildMode(false);
      });
    });

    $(state).players.onRemove((_player: any, sessionId: string) => {
      this.players.get(sessionId)?.destroy();
      this.players.delete(sessionId);
    });

    $(state).resources.onAdd((node: any, id: string) => {
      const view = new ResourceView(this, node.kind, node.x, node.y, node.alive);
      this.resources.set(id, view);
      $(node).listen("alive", (alive: boolean, prev: boolean | undefined) => {
        if (prev !== undefined) view.setAlive(alive);
      });
    });

    $(state).resources.onRemove((_node: any, id: string) => {
      if (this.highlighted === this.resources.get(id)) this.highlighted = undefined;
      this.resources.get(id)?.destroy();
      this.resources.delete(id);
    });

    $(state).buildings.onAdd((b: any, id: string) => {
      const view = new BuildingView(this, b.kind, b.tx, b.ty);
      this.buildings.set(id, view);
      this.tileBuildings.set(`${b.tx},${b.ty}`, { id, kind: b.kind, owner: b.owner });
      $(b).listen("hp", (hp: number, prev: number | undefined) => view.setHp(hp, b.maxHp || hp, prev));
      $(b).listen("progress", (progress: number) => view.setProgress(progress));
    });

    $(state).buildings.onRemove((b: any, id: string) => {
      this.buildings.get(id)?.destroy();
      this.buildings.delete(id);
      this.tileBuildings.delete(`${b.tx},${b.ty}`);
    });

    $(state).monsters.onAdd((m: any, id: string) => {
      const view = new MonsterView(this, m.kind as MonsterKind, m.x, m.y);
      this.monsters.set(id, view);
      $(m).onChange(() => {
        view.pushSnapshot(m.x, m.y);
        view.setHp(m.hp, m.maxHp);
      });
    });

    $(state).monsters.onRemove((_m: any, id: string) => {
      this.monsters.get(id)?.destroy();
      this.monsters.delete(id);
    });

    $(state).listen("gameOver", (over: boolean) => {
      if (over) this.setBuildMode(false);
    });
  }

  private listenToMessages() {
    this.room.onMessage("swing", (e: SwingEvent) => this.players.get(e.id)?.swing(e.ax, e.ay));

    this.room.onMessage("harvest", (e: HarvestEvent) => {
      const view = this.resources.get(e.nodeId);
      if (!view) return;
      view.hit();
      const mine = e.by === this.room.sessionId;
      const label = RESOURCE_TYPES[e.resource].label;
      this.floatText(view.x, view.y - 30, e.full ? `창고 가득! (${label})` : `+${e.amount} ${label}`, mine, e.full ? "#ffb347" : undefined);
    });

    this.room.onMessage("shot", (e: ShotEvent) => {
      this.effects.arrow(e.x1, e.y1, e.x2, e.y2);
      this.buildings.get(e.by)?.recoil();
    });

    this.room.onMessage("skill", (e: SkillEvent) => {
      const mine = e.id === this.room.sessionId;
      if (mine) {
        this.skillReadyAt = performance.now() + e.cooldownMs;
        this.skillTotalMs = e.cooldownMs;
      }
      const cls = classOf(this.room.state.players.get(e.id)?.cls);
      this.effects.skill(e.skill, e.x, e.y, cls.skill.radius ?? 0);
      const p = this.players.get(e.id);
      if (p) this.floatText(p.container.x, p.container.y - 40, `${cls.skill.icon} ${cls.skill.name}!`, mine, "#9ad0ff");
    });

    this.room.onMessage("skillError", (e: BuildErrorEvent) => showToast(e.reason));

    this.room.onMessage("float", (e: FloatEvent) => this.floatText(e.x, e.y, e.text, e.by === this.room.sessionId, e.color));

    this.room.onMessage("monsterHit", (e: MonsterHitEvent) => {
      const view = this.monsters.get(e.id);
      if (!view) return;
      view.hit();
      this.floatText(view.x, view.y - 22, `-${e.damage}`, e.by === this.room.sessionId, "#ff6b6b");
    });

    this.room.onMessage("monsterAttack", (e: MonsterAttackEvent) => this.monsters.get(e.id)?.attack(e.x, e.y));

    this.room.onMessage("buildError", (e: BuildErrorEvent) => showToast(e.reason));
  }

  // ───────────────────────── 공격 / 채집 ─────────────────────────

  /**
   * 공격. aim 이 없으면 (키보드/모바일) 사거리 안 몬스터 → 자원 → 바라보는 방향 순으로 자동 조준.
   * 실제 판정은 서버가 한다.
   */
  private tryAttack(aim?: Vec2) {
    if (!this.canAct || !this.localView) return;
    const now = performance.now();
    if (now - this.lastAttackAt < ATTACK_COOLDOWN_MS) return;
    this.lastAttackAt = now;

    if (!aim) {
      const me = this.localView.container;
      const target = this.findMonsterTarget() ?? this.findHarvestTarget();
      if (target) {
        const dx = target.x - me.x;
        const dy = target.y - me.y;
        const d = Math.hypot(dx, dy) || 1;
        aim = { x: dx / d, y: dy / d };
      } else {
        aim = { x: this.localView.facing.x, y: this.localView.facing.y };
      }
    }

    this.localView.swing(aim.x, aim.y);
    this.room.send("attack", { ax: round2(aim.x), ay: round2(aim.y) });
  }

  /** 직업 스킬 (Q / 모바일 버튼). 조준: 마우스 → 가까운 몬스터 → 바라보는 방향 */
  private trySkill() {
    if (!this.canAct || !this.localView) return;
    const left = this.skillReadyAt - performance.now();
    if (left > 0) {
      showToast(`${Math.ceil(left / 1000)}초 뒤에 쓸 수 있어요`);
      return;
    }
    const pointer = this.input.activePointer;
    let aim = this.mouseActive && !pointer.wasTouch ? this.aimAtPointer(pointer) : undefined;
    if (!aim) {
      const me = this.localView.container;
      const target = this.findMonsterTarget(400);
      if (target) {
        const d = Math.hypot(target.x - me.x, target.y - me.y) || 1;
        aim = { x: (target.x - me.x) / d, y: (target.y - me.y) / d };
      } else aim = { x: this.localView.facing.x, y: this.localView.facing.y };
    }
    this.room.send("skill", { ax: round2(aim.x), ay: round2(aim.y) });
  }

  private findMonsterTarget(maxRange?: number): MonsterView | undefined {
    if (!this.prediction) return;
    const me = this.prediction.position;
    let best: MonsterView | undefined;
    let bestDist = Infinity;
    this.monsters.forEach((m) => {
      const d = Math.hypot(m.x - me.x, m.y - me.y);
      const bow = classOf(this.localPlayer?.cls).bow;
      const range = maxRange ?? (bow ? bow.range : PLAYER_RADIUS + MONSTERS[m.kind].radius + ATTACK_REACH);
      if (d <= range && d < bestDist) {
        bestDist = d;
        best = m;
      }
    });
    return best;
  }

  /** 서버와 같은 규칙으로 사거리 안 가장 가까운 자원 */
  private findHarvestTarget(): ResourceView | undefined {
    if (!this.prediction) return;
    const me = this.prediction.position;
    let best: ResourceView | undefined;
    let bestDist = Infinity;
    this.room.state.resources.forEach((n: any, id: string) => {
      if (!n.alive) return;
      const d = Math.hypot(n.x - me.x, n.y - me.y);
      if (d <= PLAYER_RADIUS + RESOURCES[n.kind as ResourceKind].radius + ATTACK_REACH && d < bestDist) {
        bestDist = d;
        best = this.resources.get(id);
      }
    });
    return best;
  }

  private updateHighlight() {
    const target = this.buildMode || !this.canAct ? undefined : this.findHarvestTarget();
    if (target === this.highlighted) return;
    this.highlighted?.setHighlight(false);
    target?.setHighlight(true);
    this.highlighted = target;
  }

  // ───────────────────────── 밤 ─────────────────────────

  private updateNight(time: number, darkness: number) {
    if (darkness <= 0.01) {
      this.night.update(0, [], time);
      return;
    }
    const lights: Light[] = [];
    this.buildings.forEach((b) => {
      const light = BUILDINGS[b.kind]?.light;
      if (light && b.complete) lights.push({ x: b.cx, y: b.cy, radius: light, flicker: true, bright: light >= 200 });
    });
    this.players.forEach((p) => {
      const c = p.container;
      if (!p.isGhost) lights.push({ x: c.x, y: c.y, radius: PLAYER_LIGHT_RADIUS });
      else if (p.isLocal) lights.push({ x: c.x, y: c.y, radius: PLAYER_LIGHT_RADIUS * 0.6 });
    });
    this.night.update(darkness, lights, time);
  }

  /** 문 위에 플레이어가 있으면 열린 모습 */
  private updateDoors() {
    this.buildings.forEach((b) => {
      if (b.kind !== "door") return;
      let open = false;
      this.players.forEach((p) => {
        const c = p.container;
        if (Math.abs(c.x - b.cx) < TILE_SIZE / 2 + PLAYER_RADIUS && Math.abs(c.y - b.cy) < TILE_SIZE / 2 + PLAYER_RADIUS) open = true;
      });
      b.setOpen(open);
    });
  }

  // ───────────────────────── 건설 ─────────────────────────

  /** 철거 가능하면 null, 아니면 이유 */
  private demolishError(tile: Tile): string | null {
    const b = this.tileBuildings.get(`${tile.tx},${tile.ty}`);
    if (!b) return "철거할 건물이 없어요";
    if (b.owner !== this.room.sessionId && this.room.state.players.has(b.owner)) return "다른 사람이 지은 건물이에요";
    const me = this.prediction!.position;
    const d = Math.hypot(me.x - (tile.tx + 0.5) * TILE_SIZE, me.y - (tile.ty + 0.5) * TILE_SIZE);
    if (d > BUILD_RANGE) return "너무 멀어요";
    return null;
  }

  private refundText(tile: Tile) {
    const b = this.tileBuildings.get(`${tile.tx},${tile.ty}`);
    if (!b) return "";
    return formatStock(refundFor(b.kind as BuildingKind), "+") || "환불 없음";
  }

  private tryDemolish(tile: Tile) {
    if (!this.canAct || !this.prediction) return;
    const error = this.demolishError(tile);
    if (error) {
      showToast(error);
      return;
    }
    this.room.send("demolish", { tx: tile.tx, ty: tile.ty });
    this.pendingDemolish = undefined;
  }

  /** 모바일 건설 모드 탭: 빈칸이면 설치 위치 지정, 내 건물이면 두 번 탭해서 철거 */
  private onBuildTap(tile: Tile) {
    const key = `${tile.tx},${tile.ty}`;
    if (!this.tileBuildings.has(key)) {
      this.touchTarget = tile;
      this.pendingDemolish = undefined;
      return;
    }
    const p = this.pendingDemolish;
    if (p && p.tile.tx === tile.tx && p.tile.ty === tile.ty && performance.now() < p.until) {
      this.tryDemolish(tile);
      return;
    }
    const error = this.demolishError(tile);
    if (error) {
      showToast(error);
      return;
    }
    this.pendingDemolish = { tile, until: performance.now() + 3000 };
    showToast(`한 번 더 탭하면 철거 (${this.refundText(tile)})`);
  }

  private setBuildMode(on: boolean) {
    if (on && !this.canAct) return;
    this.buildMode = on;
    this.touchTarget = undefined;
    this.pendingDemolish = undefined;
    this.controls.setBuildMode(on, this.selectedKind);
  }

  private selectKind(kind: BuildingKind) {
    this.selectedKind = kind;
    if (!this.buildMode) this.setBuildMode(true);
    this.controls.setSelected(kind);
  }

  /** 미리보기 위치: 마우스 → 터치로 지정한 타일 → 캐릭터 앞 타일 순 */
  private getTargetTile(): Tile | undefined {
    if (!this.prediction || !this.localView) return;
    if (this.mouseActive && this.mouseTile) return this.mouseTile;
    if (this.touchTarget) return this.touchTarget;

    const me = this.prediction.position;
    const f = this.localView.facing;
    return this.worldToTile(me.x + f.x * TILE_SIZE, me.y + f.y * TILE_SIZE);
  }

  private validate(tile: Tile): string | null {
    const state = this.room.state;
    return validatePlacement(this.selectedKind, tile.tx, tile.ty, {
      isOccupied: (x, y) => this.tileBuildings.has(`${x},${y}`),
      resources: state.resources.values(),
      players: [...state.players.values()].filter((p: any) => !p.dead),
      builder: this.prediction!.position,
      stock: this.stock(),
      discountLevel: this.myLevels().discount,
      classCostMul: classOf(this.localPlayer?.cls).buildCostMul,
      completed: this.completedKinds(),
    });
  }

  private tryPlace() {
    if (!this.canAct) return;
    const tile = this.getTargetTile();
    if (!tile) return;
    const error = this.validate(tile);
    if (error) {
      showToast(error);
      return;
    }
    this.room.send("build", { kind: this.selectedKind, tx: tile.tx, ty: tile.ty });
    this.touchTarget = undefined;
  }

  private createBuildPreview() {
    this.rangeCircle = this.add
      .circle(0, 0, BUILD_RANGE)
      .setStrokeStyle(2, 0xffffff, 0.25)
      .setDepth(4)
      .setVisible(false);
    this.preview = this.add.rectangle(0, 0, TILE_SIZE, TILE_SIZE).setOrigin(0).setDepth(9).setVisible(false);
    this.previewGhost = this.add.image(0, 0, "wood_wall").setAlpha(0.55).setDepth(20).setVisible(false);
    this.previewText = this.add
      .text(0, 0, "", { fontSize: "11px", color: "#ffffff", stroke: "#000000", strokeThickness: 3 })
      .setOrigin(0.5, 0)
      .setDepth(21)
      .setVisible(false);
  }

  private updateBuildPreview() {
    const tile = this.buildMode ? this.getTargetTile() : undefined;
    const visible = !!tile;
    this.preview.setVisible(visible);
    this.previewGhost.setVisible(visible);
    this.previewText.setVisible(visible);
    this.rangeCircle.setVisible(visible);
    if (!tile || !this.localView) return;

    const x = tile.tx * TILE_SIZE;
    const y = tile.ty * TILE_SIZE;
    this.rangeCircle.setPosition(this.localView.container.x, this.localView.container.y);

    // 건물 위를 가리키면 철거 안내
    const pending = this.pendingDemolish && performance.now() < this.pendingDemolish.until ? this.pendingDemolish.tile : undefined;
    const demolishTile = pending ?? (this.mouseActive && this.tileBuildings.has(`${tile.tx},${tile.ty}`) ? tile : undefined);
    if (demolishTile) {
      const dx = demolishTile.tx * TILE_SIZE;
      const dy = demolishTile.ty * TILE_SIZE;
      const err = this.demolishError(demolishTile);
      this.previewGhost.setVisible(false);
      this.preview.setPosition(dx, dy).setFillStyle(0xff8800, 0.25).setStrokeStyle(2, 0xff8800, 0.9);
      const hint = pending ? "한 번 더 탭: 철거" : "우클릭: 철거";
      this.previewText
        .setPosition(dx + TILE_SIZE / 2, dy + TILE_SIZE + 2)
        .setText(err ?? `${hint} (${this.refundText(demolishTile)})`);
      return;
    }

    const error = this.validate(tile);
    const color = error ? 0xff4d4d : 0x5cff5c;

    this.preview.setPosition(x, y).setFillStyle(color, 0.3).setStrokeStyle(2, color, 0.9);

    const texture = this.textures.exists(this.selectedKind) ? this.selectedKind : "building_default";
    if (FLAT_BUILDINGS.has(this.selectedKind)) {
      this.previewGhost.setTexture(texture).setOrigin(0.5).setPosition(x + TILE_SIZE / 2, y + TILE_SIZE / 2);
    } else {
      this.previewGhost.setTexture(texture).setOrigin(0, 1).setPosition(x, y + TILE_SIZE);
    }
    this.previewGhost.setTint(error ? 0xff8080 : 0xffffff);
    this.previewText.setPosition(x + TILE_SIZE / 2, y + TILE_SIZE + 2).setText(error ?? "");
  }

  // ───────────────────────── 기타 ─────────────────────────

  private worldToTile(x: number, y: number): Tile {
    return { tx: Math.floor(x / TILE_SIZE), ty: Math.floor(y / TILE_SIZE) };
  }

  private floatText(x: number, y: number, text: string, mine: boolean, color?: string) {
    const t = this.add
      .text(x, y, text, {
        fontSize: mine ? "15px" : "12px",
        fontStyle: "bold",
        color: color ?? (mine ? "#ffe066" : "#ffffff"),
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(960); // 밤에도 보이게 어둠 위
    this.tweens.add({ targets: t, y: y - 28, alpha: 0, duration: 800, ease: "Cubic.Out", onComplete: () => t.destroy() });
  }

  private createMap(mapWidth: number, mapHeight: number) {
    const cols = Math.ceil(mapWidth / TILE_SIZE);
    const rows = Math.ceil(mapHeight / TILE_SIZE);
    const rnd = new Phaser.Math.RandomDataGenerator(["map"]);

    const data: number[][] = [];
    for (let r = 0; r < rows; r++) {
      const row: number[] = [];
      for (let c = 0; c < cols; c++) {
        const roll = rnd.frac();
        row.push(roll < 0.6 ? 0 : roll < 0.8 ? 1 : roll < 0.95 ? 2 : Math.min(3, GRASS_VARIANTS - 1));
      }
      data.push(row);
    }

    const map = this.make.tilemap({ data, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
    const tileset = map.addTilesetImage("grass", "grass", TILE_SIZE, TILE_SIZE, 0, 0)!;
    map.createLayer(0, tileset, 0, 0)!.setDepth(0);

    this.add.rectangle(0, 0, mapWidth, mapHeight).setOrigin(0).setStrokeStyle(4, 0x2d5a27).setDepth(1);
  }
}

function round2(v: number) {
  return Math.round(v * 100) / 100;
}
