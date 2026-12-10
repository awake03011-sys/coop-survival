import { MapSchema, Schema, type } from "@colyseus/schema";

export class Player extends Schema {
  @type("number") x = 0;
  @type("number") y = 0;
  /** 0~3: 플레이어 색상 슬롯 */
  @type("uint8") color = 0;
  @type("string") name = "";
  /** 서버가 마지막으로 처리한 입력 번호 (클라이언트 예측 보정용) */
  @type("uint32") lastSeq = 0;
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
}

export class GameState extends Schema {
  @type("uint16") mapWidth = 0;
  @type("uint16") mapHeight = 0;
  /** 팀 공용 창고 */
  @type("uint32") wood = 0;
  @type("uint32") stone = 0;
  @type({ map: Player }) players = new MapSchema<Player>();
  @type({ map: ResourceNode }) resources = new MapSchema<ResourceNode>();
  @type({ map: Building }) buildings = new MapSchema<Building>();
}
