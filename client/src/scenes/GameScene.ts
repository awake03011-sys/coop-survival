import Phaser from "phaser";
import { getStateCallbacks, Room } from "colyseus.js";
import { TILE_SIZE } from "../config";
import { VirtualJoystick } from "../ui/VirtualJoystick";
import { PlayerView } from "./PlayerView";

type Keys = Record<"up" | "down" | "left" | "right" | "w" | "a" | "s" | "d", Phaser.Input.Keyboard.Key>;

const GRASS_VARIANTS = 4;

export class GameScene extends Phaser.Scene {
  private players = new Map<string, PlayerView>();
  private keys?: Keys;
  private joystick!: VirtualJoystick;
  private lastSent = { x: 0, y: 0 };

  constructor(private readonly room: Room) {
    super("game");
  }

  create() {
    const { mapWidth, mapHeight } = this.room.state;

    this.createGrassTileset();
    this.createMap(mapWidth, mapHeight);

    this.cameras.main.setBounds(0, 0, mapWidth, mapHeight);
    this.cameras.main.setRoundPixels(true);

    if (this.input.keyboard) {
      this.keys = this.input.keyboard.addKeys({
        up: Phaser.Input.Keyboard.KeyCodes.UP,
        down: Phaser.Input.Keyboard.KeyCodes.DOWN,
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        w: Phaser.Input.Keyboard.KeyCodes.W,
        a: Phaser.Input.Keyboard.KeyCodes.A,
        s: Phaser.Input.Keyboard.KeyCodes.S,
        d: Phaser.Input.Keyboard.KeyCodes.D,
      }) as Keys;
    }
    this.joystick = new VirtualJoystick(this);

    this.listenToState();
  }

  update(_time: number, delta: number) {
    this.sendInput();
    this.players.forEach((view) => view.update(delta));
  }

  private listenToState() {
    const $ = getStateCallbacks(this.room);

    $(this.room.state).players.onAdd((player: any, sessionId: string) => {
      const isLocal = sessionId === this.room.sessionId;
      const view = new PlayerView(this, player.x, player.y, player.color, player.name, isLocal);
      this.players.set(sessionId, view);

      $(player).onChange(() => view.pushSnapshot(player.x, player.y));

      if (isLocal) {
        this.cameras.main.startFollow(view.container, true, 0.2, 0.2);
      }
    });

    $(this.room.state).players.onRemove((_player: any, sessionId: string) => {
      this.players.get(sessionId)?.destroy();
      this.players.delete(sessionId);
    });
  }

  /** 키보드/조이스틱 입력을 방향 벡터로 만들어, 바뀌었을 때만 서버로 보낸다. */
  private sendInput() {
    let x = 0;
    let y = 0;

    if (this.joystick.active) {
      x = this.joystick.vector.x;
      y = this.joystick.vector.y;
    } else if (this.keys) {
      const k = this.keys;
      x = (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0);
      y = (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0);
      if (x !== 0 && y !== 0) {
        x *= Math.SQRT1_2;
        y *= Math.SQRT1_2;
      }
    }

    x = Math.round(x * 100) / 100;
    y = Math.round(y * 100) / 100;
    if (x === this.lastSent.x && y === this.lastSent.y) return;

    this.lastSent = { x, y };
    this.room.send("input", { x, y });
  }

  /** 잔디 타일 4종을 코드로 그려서 타일셋 텍스처로 만든다 (외부 이미지 불필요). */
  private createGrassTileset() {
    const canvasTex = this.textures.createCanvas("grass", TILE_SIZE * GRASS_VARIANTS, TILE_SIZE)!;
    const ctx = canvasTex.getContext();
    const rnd = new Phaser.Math.RandomDataGenerator(["grass"]);
    const bases = ["#4c9a3f", "#4a963d", "#4f9e42", "#4b983e"];

    for (let v = 0; v < GRASS_VARIANTS; v++) {
      const ox = v * TILE_SIZE;
      ctx.fillStyle = bases[v];
      ctx.fillRect(ox, 0, TILE_SIZE, TILE_SIZE);

      // 잔디 결
      for (let i = 0; i < 14; i++) {
        const x = ox + rnd.between(1, TILE_SIZE - 2);
        const y = rnd.between(3, TILE_SIZE - 1);
        ctx.fillStyle = rnd.pick(["#3f8534", "#5bb04b", "#448d38", "#62b852"]);
        ctx.fillRect(x, y - 3, 1, 3);
      }
      // 가끔 작은 꽃
      if (v === 3) {
        ctx.fillStyle = "#f4e04d";
        ctx.fillRect(ox + 10, 12, 2, 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(ox + 22, 22, 2, 2);
      }
    }
    canvasTex.refresh();
  }

  private createMap(mapWidth: number, mapHeight: number) {
    const cols = Math.ceil(mapWidth / TILE_SIZE);
    const rows = Math.ceil(mapHeight / TILE_SIZE);
    const rnd = new Phaser.Math.RandomDataGenerator(["map"]);

    const data: number[][] = [];
    for (let r = 0; r < rows; r++) {
      const row: number[] = [];
      for (let c = 0; c < cols; c++) {
        // 대부분 기본 잔디, 가끔 변형 타일
        const roll = rnd.frac();
        row.push(roll < 0.6 ? 0 : roll < 0.8 ? 1 : roll < 0.95 ? 2 : 3);
      }
      data.push(row);
    }

    const map = this.make.tilemap({ data, tileWidth: TILE_SIZE, tileHeight: TILE_SIZE });
    const tileset = map.addTilesetImage("grass", "grass", TILE_SIZE, TILE_SIZE, 0, 0)!;
    map.createLayer(0, tileset, 0, 0)!.setDepth(0);

    // 맵 경계 표시
    this.add
      .rectangle(0, 0, mapWidth, mapHeight)
      .setOrigin(0)
      .setStrokeStyle(4, 0x2d5a27)
      .setDepth(1);
  }
}
