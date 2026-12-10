import { nextCost, RebirthReward, StatId, StatLevels } from "../../../shared/src/rebirth";
import { Progress, ProgressStore } from "./ProgressStore";

/** 진행 상황을 들고 있으면서 포인트 획득/능력치 구매를 처리하고 저장소에 저장한다. */
export class Progression {
  private listeners = new Set<() => void>();

  private constructor(
    private store: ProgressStore,
    private data: Progress,
  ) {}

  static async load(store: ProgressStore): Promise<Progression> {
    return new Progression(store, await store.load());
  }

  get points() {
    return this.data.points;
  }

  get levels(): StatLevels {
    return { ...this.data.levels };
  }

  get totalEarned() {
    return this.data.totalEarned;
  }

  /** 게임 오버 보상 받기. 이미 받은 보상이면 false */
  addReward(reward: RebirthReward): boolean {
    if (this.data.claimed.includes(reward.rewardId) || reward.total <= 0) return false;
    this.data.points += reward.total;
    this.data.totalEarned += reward.total;
    this.data.claimed = [...this.data.claimed, reward.rewardId].slice(-50);
    this.commit();
    return true;
  }

  /** 능력치 한 단계 올리기. 성공하면 true */
  buy(stat: StatId): boolean {
    const cost = nextCost(stat, this.data.levels[stat]);
    if (cost === null || cost > this.data.points) return false;
    this.data.points -= cost;
    this.data.levels[stat]++;
    this.commit();
    return true;
  }

  onChange(cb: () => void) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private commit() {
    void this.store.save(this.data);
    this.listeners.forEach((cb) => cb());
  }
}
