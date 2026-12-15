import { allMaxed, nextCost, RebirthReward, starTier, StatId, StatLevels } from "../../../shared/src/rebirth";
import { cosmeticCost, isNameColorId, isPetDecoId, nextBotPrice } from "../../../shared/src/constants";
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

  /** 21단계: 열린 별빛 등급 */
  get star(): number {
    return starTier(this.data.levels);
  }

  /** 21단계: 지금 등급에서 모두 다 찍었는지 */
  get allMaxed(): boolean {
    return allMaxed(this.data.levels);
  }

  get cosmetics(): readonly string[] {
    return this.data.cosmetics;
  }

  get nameColor(): string {
    return this.data.nameColor;
  }

  get petDeco(): string {
    return this.data.petDeco;
  }

  owns(id: string): boolean {
    return this.data.cosmetics.includes(id);
  }

  /** 21단계: 꾸미기 사기 (환생 포인트). 성공하면 true */
  buyCosmetic(id: string): boolean {
    const cost = cosmeticCost(id);
    if (cost === null || this.owns(id) || cost > this.data.points) return false;
    this.data.points -= cost;
    this.data.cosmetics = [...this.data.cosmetics, id];
    // 사면 바로 씀 (모자는 모자 창에서)
    if (isNameColorId(id)) this.data.nameColor = id;
    if (isPetDecoId(id)) this.data.petDeco = id;
    this.commit();
    return true;
  }

  /** 29-2단계: 산 도우미 봇 수 */
  get bots(): number {
    return this.data.bots;
  }

  /** 29-2단계: 다음 도우미 봇 사기. 성공하면 true */
  buyBot(): boolean {
    const cost = nextBotPrice(this.data.bots);
    if (cost === null || cost > this.data.points) return false;
    this.data.points -= cost;
    this.data.bots++;
    this.commit();
    return true;
  }

  /** 이름표 색 / 펫 장식 바꾸기 ("" = 빼기) */
  wear(kind: "name" | "pet", id: string) {
    if (id && !this.owns(id)) return;
    if (kind === "name") this.data.nameColor = id && isNameColorId(id) ? id : "";
    else this.data.petDeco = id && isPetDecoId(id) ? id : "";
    this.commit();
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
    const cost = nextCost(stat, this.data.levels[stat], starTier(this.data.levels));
    if (cost === null || cost > this.data.points) return false;
    this.data.points -= cost;
    this.data.levels[stat]++;
    this.commit();
    return true;
  }

  /** 31단계: 장터 판매 수익 받기 (서버에 쌓여 있던 "받을 포인트") */
  addPoints(n: number) {
    if (!Number.isFinite(n) || n <= 0) return;
    this.data.points += Math.floor(n);
    this.commit();
  }

  /** 31단계: 장터에서 배치도 사기 — 서버가 실제로 받은 값만큼만 뺀다 */
  spendPoints(n: number): boolean {
    if (!Number.isFinite(n) || n <= 0) return true;
    if (n > this.data.points) return false;
    this.data.points -= Math.floor(n);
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
