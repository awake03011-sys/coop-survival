import { MapSchema, Schema, type } from "@colyseus/schema";

export class Player extends Schema {
  @type("number") x = 0;
  @type("number") y = 0;
  /** 0~3: 플레이어 색상 슬롯 */
  @type("uint8") color = 0;
  @type("string") name = "";
}

export class GameState extends Schema {
  @type("uint16") mapWidth = 0;
  @type("uint16") mapHeight = 0;
  @type({ map: Player }) players = new MapSchema<Player>();
}
