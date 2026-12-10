import Phaser from "phaser";
import { getStateCallbacks, Room } from "colyseus.js";
import {
  ATTACK_COOLDOWN_MS,
  ATTACK_REACH,
  BUILD_RANGE,
  BUILDING_KINDS,
  BuildingKind,
  PLAYER_RADIUS,
  RESOURCE_LABEL,
  RESOURCES,
  ResourceKind,
  TICK_MS,
  TILE_SIZE,
} from "../../../shared/src/constants";
import type { BuildErrorEvent, HarvestEvent, SwingEvent } from "../../../shared/src/messages";
import { CollisionWorld, Vec2 } from "../../../shared/src/movement";
import { validatePlacement } from "../../../shared/src/placement";
import { Prediction } from "../net/Prediction";
import { createTextures, GRASS_VARIANTS } from "../textures";
import { Controls } from "../ui/controls";
import { showToast } from "../ui/hud";
import { VirtualJoystick } from "../ui/VirtualJoystick";
import { BuildingView } from "./BuildingView";
import { PlayerView } from "./PlayerView";
import { ResourceView } from "./ResourceView";

type KeyName = "up" | "down" | "left" | "right" | "w" | "a" | "s" | "d" | "space" | "b" | "esc" | "one" | "two" | "three";
type Keys = Record<KeyName, Phaser.Input.Keyboard.Key>;
type Tile = { tx: number; ty: number };

export class GameScene extends Phaser.Scene {
  private players = new Map<string, PlayerView>();
  private resources = new Map<string, ResourceView>();
  private buildings = new Map<string, BuildingView>();
  /** "tx,ty" 가 있으면 통과 불가 */
  private solidTiles = new Set<string>();

  private keys?: Keys;
  private joystick!: VirtualJoystick;
  private controls!: Controls;

  // 내 캐릭터 예측
  private prediction?: Prediction;
  private localView?: PlayerView;
  private accumulator = 0;
  private lastInput: Vec2 = { x: 0, y: 0 };

  // 채집
  private lastAttackAt = 0;
  private highlighted?: ResourceView;

  // 건설
  private buildMode = false;
  private selectedKind: BuildingKind = "wood_wall";
  private mouseTile?: Tile;
  private mouseActive = false;
  private touchTarget?: Tile;
  private preview!: Phaser.GameObjects.Rectangle;
  private previewGhost!: Phaser.GameObjects.Image;
  private previewText!: Phaser.GameObjects.Text;
  private rangeCircle!: Phaser.GameObjects.Arc;

  private world: CollisionWorld = {
    isSolidTile: (tx, ty) => this.solidTiles.has(`${tx},${ty}`),
    forEachObstacle: (cb) => {
      this.room.state.resources.forEach((n: any) => {
        if (n.alive) cb(n.x, n.y, RESOURCES[n.kind as ResourceKind].radius);
      });
    },
  };

  constructor(private readonly room: Room) {
    super("game");
  }

  create() {
    const { mapWidth, mapHeight } = this.room.state;

    createTextures(this);
    this.createMap(mapWidth, mapHeight);
    this.createBuildPreview();

    this.cameras.main.setBounds(0, 0, mapWidth, mapHeight);
    this.cameras.main.setRoundPixels(true);

    this.setupInput();
    this.listenToState();
    this.listenToMessages();
  }

  update(_time: number, delta: number) {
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

    // ── 행동 ──
    const actionHeld = (this.keys?.space.isDown ?? false) || this.controls.actionHeld;
    if (!this.buildMode && actionHeld) this.tryAttack();

    this.updateHighlight();
    this.updateBuildPreview();
    this.controls.updateAffordable({ wood: this.room.state.wood, stone: this.room.state.stone });
  }

  // ───────────────────────── 입력 ─────────────────────────

  private setupInput() {
    const K = Phaser.Input.Keyboard.KeyCodes;
    if (this.input.keyboard) {
      this.keys = this.input.keyboard.addKeys(
        {
          up: K.UP, down: K.DOWN, left: K.LEFT, right: K.RIGHT,
          w: K.W, a: K.A, s: K.S, d: K.D,
          space: K.SPACE, b: K.B, esc: K.ESC,
          one: K.ONE, two: K.TWO, three: K.THREE,
        },
        true, // 스페이스로 페이지가 스크롤되지 않게
      ) as Keys;

      this.keys.b.on("down", () => this.setBuildMode(!this.buildMode));
      this.keys.esc.on("down", () => this.setBuildMode(false));
      this.keys.space.on("down", () => {
        if (this.buildMode) this.tryPlace();
      });
      ([this.keys.one, this.keys.two, this.keys.three] as const).forEach((key, i) =>
        key.on("down", () => this.selectKind(BUILDING_KINDS[i])),
      );
    }

    this.joystick = new VirtualJoystick(this);
    this.controls = new Controls({
      onToggleBuild: () => this.setBuildMode(!this.buildMode),
      onSelectKind: (kind) => this.selectKind(kind),
      onActionPress: () => {
        if (this.buildMode) this.tryPlace();
        else this.tryAttack();
      },
    });

    // 마우스: 가리킨 타일에 미리보기, 클릭으로 설치
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (p.wasTouch) return;
      this.mouseActive = true;
      this.mouseTile = this.worldToTile(p.worldX, p.worldY);
    });
    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      if (!this.buildMode) return;
      if (p.wasTouch) {
        // 터치: 화면 오른쪽을 탭하면 그 타일을 설치 위치로 지정 (왼쪽은 조이스틱)
        this.mouseActive = false;
        if (p.x > this.scale.width / 2) this.touchTarget = this.worldToTile(p.worldX, p.worldY);
        return;
      }
      if (p.leftButtonDown()) {
        this.mouseTile = this.worldToTile(p.worldX, p.worldY);
        this.tryPlace();
      }
    });
    this.input.on("gameout", () => (this.mouseActive = false));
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

    $(this.room.state).players.onAdd((player: any, sessionId: string) => {
      const isLocal = sessionId === this.room.sessionId;
      const view = new PlayerView(this, player.x, player.y, player.color, player.name, isLocal);
      this.players.set(sessionId, view);

      if (isLocal) {
        this.localView = view;
        this.prediction = new Prediction(player.x, player.y, this.world);
        this.cameras.main.startFollow(view.container, true, 0.2, 0.2);
        $(player).onChange(() => this.prediction!.reconcile(player.x, player.y, player.lastSeq));
      } else {
        $(player).onChange(() => view.pushSnapshot(player.x, player.y));
      }
    });

    $(this.room.state).players.onRemove((_player: any, sessionId: string) => {
      this.players.get(sessionId)?.destroy();
      this.players.delete(sessionId);
    });

    $(this.room.state).resources.onAdd((node: any, id: string) => {
      const view = new ResourceView(this, node.kind, node.x, node.y, node.alive);
      this.resources.set(id, view);
      $(node).listen("alive", (alive: boolean, prev: boolean | undefined) => {
        if (prev !== undefined) view.setAlive(alive);
      });
    });

    $(this.room.state).buildings.onAdd((b: any, id: string) => {
      this.buildings.set(id, new BuildingView(this, b.kind, b.tx, b.ty));
      this.solidTiles.add(`${b.tx},${b.ty}`);
    });

    $(this.room.state).buildings.onRemove((b: any, id: string) => {
      this.buildings.get(id)?.destroy();
      this.buildings.delete(id);
      this.solidTiles.delete(`${b.tx},${b.ty}`);
    });
  }

  private listenToMessages() {
    this.room.onMessage("swing", (e: SwingEvent) => this.players.get(e.id)?.swing());

    this.room.onMessage("harvest", (e: HarvestEvent) => {
      const view = this.resources.get(e.nodeId);
      if (!view) return;
      view.hit();
      this.floatText(view.x, view.y - 30, `+${e.amount} ${RESOURCE_LABEL[e.resource]}`, e.by === this.room.sessionId);
    });

    this.room.onMessage("buildError", (e: BuildErrorEvent) => showToast(e.reason));
  }

  // ───────────────────────── 채집 ─────────────────────────

  private tryAttack() {
    const now = performance.now();
    if (now - this.lastAttackAt < ATTACK_COOLDOWN_MS) return;
    this.lastAttackAt = now;

    // 근처 자원이 있으면 그쪽을 바라보고 휘두름 (판정은 서버가 함)
    const target = this.findHarvestTarget();
    if (target && this.localView) {
      this.localView.setFacing(target.x - this.localView.container.x, target.y - this.localView.container.y);
    }
    this.localView?.swing();
    this.room.send("attack");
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
    const target = this.buildMode ? undefined : this.findHarvestTarget();
    if (target === this.highlighted) return;
    this.highlighted?.setHighlight(false);
    target?.setHighlight(true);
    this.highlighted = target;
  }

  // ───────────────────────── 건설 ─────────────────────────

  private setBuildMode(on: boolean) {
    this.buildMode = on;
    this.touchTarget = undefined;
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
      isOccupied: (x, y) => this.solidTiles.has(`${x},${y}`),
      resources: state.resources.values(),
      players: state.players.values(),
      builder: this.prediction!.position,
      stock: { wood: state.wood, stone: state.stone },
    });
  }

  private tryPlace() {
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
    const error = this.validate(tile);
    const color = error ? 0xff4d4d : 0x5cff5c;

    this.rangeCircle.setPosition(this.localView.container.x, this.localView.container.y);
    this.preview.setPosition(x, y).setFillStyle(color, 0.3).setStrokeStyle(2, color, 0.9);

    if (this.selectedKind === "campfire") {
      this.previewGhost.setTexture("campfire").setOrigin(0.5).setPosition(x + TILE_SIZE / 2, y + TILE_SIZE / 2);
    } else {
      this.previewGhost.setTexture(this.selectedKind).setOrigin(0, 1).setPosition(x, y + TILE_SIZE);
    }
    this.previewGhost.setTint(error ? 0xff8080 : 0xffffff);
    this.previewText.setPosition(x + TILE_SIZE / 2, y + TILE_SIZE + 2).setText(error ?? "");
  }

  // ───────────────────────── 기타 ─────────────────────────

  private worldToTile(x: number, y: number): Tile {
    return { tx: Math.floor(x / TILE_SIZE), ty: Math.floor(y / TILE_SIZE) };
  }

  private floatText(x: number, y: number, text: string, mine: boolean) {
    const t = this.add
      .text(x, y, text, {
        fontSize: mine ? "15px" : "12px",
        fontStyle: "bold",
        color: mine ? "#ffe066" : "#ffffff",
        stroke: "#000000",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(50);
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
