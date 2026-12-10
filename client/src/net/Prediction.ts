import { TICK_DT } from "../../../shared/src/constants";
import { CollisionWorld, moveStep, Vec2 } from "../../../shared/src/movement";

type PendingInput = { seq: number; x: number; y: number };

/** 보정 오차가 이보다 크면 부드럽게 말고 바로 맞춘다 (순간이동 등) */
const SNAP_DISTANCE = 96;
/** 보정 오차가 사라지는 속도 (클수록 빠름) */
const CORRECTION_RATE = 10;

/**
 * 내 캐릭터의 클라이언트 측 예측 + 서버 보정 (reconciliation).
 *
 * 1. 매 틱 입력에 번호(seq)를 붙여 서버로 보내고, 같은 moveStep 으로 즉시 내 위치를 움직인다.
 * 2. 서버 상태가 오면 "서버가 처리한 마지막 seq" 이후의 입력을 서버 위치 위에 다시 적용한다.
 * 3. 다시 계산한 위치와 화면 위치가 다르면 그 차이를 offset 으로 두고 서서히 0 으로 줄인다.
 */
export class Prediction {
  private current: Vec2;
  private previous: Vec2;
  private offset: Vec2 = { x: 0, y: 0 };
  private pending: PendingInput[] = [];
  private seq = 0;

  /** isGhost: 유령이면 벽을 통과하는 이동 (서버와 같은 규칙) */
  /** getSpeed: 서버가 적용한 내 이동속도 (환생 능력치) */
  constructor(
    x: number,
    y: number,
    private world: CollisionWorld,
    private isGhost: () => boolean,
    private getSpeed: () => number,
  ) {
    this.current = { x, y };
    this.previous = { x, y };
  }

  /** 고정 틱 한 번. 움직였으면 서버로 보낼 입력을 돌려준다. */
  step(input: Vec2): PendingInput | null {
    this.previous = { ...this.current };
    if (input.x === 0 && input.y === 0) return null;

    const msg = { seq: ++this.seq, x: input.x, y: input.y };
    this.pending.push(msg);
    this.current = moveStep(this.current.x, this.current.y, msg, TICK_DT, this.world, this.isGhost(), this.getSpeed());
    return msg;
  }

  /** 서버에서 내 플레이어 상태가 왔을 때 */
  reconcile(serverX: number, serverY: number, lastSeq: number) {
    this.pending = this.pending.filter((p) => p.seq > lastSeq);

    let pos: Vec2 = { x: serverX, y: serverY };
    const ghost = this.isGhost();
    const speed = this.getSpeed();
    for (const p of this.pending) pos = moveStep(pos.x, pos.y, p, TICK_DT, this.world, ghost, speed);

    const dx = this.current.x - pos.x;
    const dy = this.current.y - pos.y;
    if (dx === 0 && dy === 0) return;

    if (Math.hypot(dx, dy) > SNAP_DISTANCE) {
      this.offset = { x: 0, y: 0 };
      this.previous = { ...pos };
    } else {
      // 화면 위치는 그대로 두고, 차이를 offset 으로 옮겨서 서서히 줄인다
      this.offset.x += dx;
      this.offset.y += dy;
      this.previous.x -= dx;
      this.previous.y -= dy;
    }
    this.current = pos;
  }

  /** 틱 사이 보간 + 보정 offset 을 반영한 화면 표시 위치 */
  displayPosition(alpha: number, deltaMs: number): Vec2 {
    const decay = Math.exp((-CORRECTION_RATE * deltaMs) / 1000);
    this.offset.x *= decay;
    this.offset.y *= decay;
    if (Math.abs(this.offset.x) < 0.01) this.offset.x = 0;
    if (Math.abs(this.offset.y) < 0.01) this.offset.y = 0;

    return {
      x: this.previous.x + (this.current.x - this.previous.x) * alpha + this.offset.x,
      y: this.previous.y + (this.current.y - this.previous.y) * alpha + this.offset.y,
    };
  }

  /** 로직상 위치 (건설 거리 판정 등) */
  get position(): Vec2 {
    return this.current;
  }
}
