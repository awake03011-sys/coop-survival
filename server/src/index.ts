import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import express from "express";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { GameRoom } from "./rooms/GameRoom";

const PORT = Number(process.env.PORT) || 2567;

const app = express();

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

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
