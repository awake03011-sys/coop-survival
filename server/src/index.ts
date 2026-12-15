import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import express from "express";
import { Server } from "@colyseus/core";
import { Encoder } from "@colyseus/schema";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { GameRoom } from "./rooms/GameRoom";
import { saves } from "./save/SaveStore";
import { createMarket, marketRoutes } from "./market/routes";

// 맵이 커서(자원 ~500개) 처음 접속할 때 보내는 전체 상태가 기본 버퍼(8KB)보다 크다.
// 넉넉히 잡아 두면 매번 버퍼를 다시 만들지 않는다.
Encoder.BUFFER_SIZE = 128 * 1024;

const PORT = Number(process.env.PORT) || 2567;

const app = express();

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

// 이어하기 목록: 브라우저가 기억하는 방 코드 중 저장이 남아 있는 것만 (다른 사람 방 목록은 안 보여줌)
app.get("/api/saves", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*"); // 개발 서버(Vite)에서도 읽을 수 있게
  const codes = String(req.query.codes ?? "")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 20);
  try {
    res.json({ saves: await saves.list(codes) });
  } catch (err) {
    console.error("save list failed", err);
    res.status(503).json({ error: "저장소에 연결할 수 없어요" });
  }
});

// 31단계: 배치도 장터 API
marketRoutes(app, createMarket());

// 프로덕션: 빌드된 클라이언트(client/dist)를 같은 서버에서 서빙
// (tsx 로 src 에서 실행할 때와, 빌드된 dist/server/src 에서 실행할 때 위치가 다름)
const clientDist = [
  path.resolve(__dirname, "../../client/dist"),
  path.resolve(__dirname, "../../../../client/dist"),
].find((dir) => fs.existsSync(path.join(dir, "index.html")));
if (clientDist) {
  app.use(express.static(clientDist));
  console.log(`Serving client from ${clientDist}`);
}

const gameServer = new Server({
  transport: new WebSocketTransport({ server: http.createServer(app) }),
});

gameServer.define("game", GameRoom);

gameServer.listen(PORT).then(() => {
  console.log(`🎮 Game server listening on http://localhost:${PORT}`);
});
