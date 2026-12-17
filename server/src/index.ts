import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import express from "express";
import { Server, matchMaker } from "@colyseus/core";
import { Encoder } from "@colyseus/schema";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { GameRoom } from "./rooms/GameRoom";
import { saves } from "./save/SaveStore";
import { createMarket, marketRoutes } from "./market/routes";
import { endlessLedger } from "./save/EndlessLedger";
import { isPlayerId } from "../../shared/src/save";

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

// 36단계: 이어하기 지우기 (브라우저 목록의 🗑️ · 오래된 것 정리 · 10개 넘으면 자동 정리) — 서버(Upstash/파일) 저장도 같이 지움
// 지금 누가 그 방에서 하고 있으면 지우지 않음
app.options("/api/saves/delete", (_req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.sendStatus(204);
});
app.post("/api/saves/delete", express.json({ limit: "2kb" }), async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const raw = (req.body as { codes?: unknown })?.codes;
  const codes = (Array.isArray(raw) ? raw : []).map((c) => String(c).trim().toUpperCase()).filter(Boolean).slice(0, 20);
  const removed: string[] = [];
  const busy: string[] = [];
  try {
    for (const code of codes) {
      const live = await matchMaker.query({ roomId: code }).catch(() => []);
      if (live.length > 0 && live[0].clients > 0) {
        busy.push(code);
        continue;
      }
      await saves.remove(code).catch(() => undefined);
      removed.push(code);
    }
    res.json({ removed, busy });
  } catch (err) {
    console.error("save delete failed", err);
    res.status(503).json({ error: "저장소에 연결할 수 없어요" });
  }
});

// 31단계: 배치도 장터 API
marketRoutes(app, createMarket());
// 54단계: 무한 생존 최고 기록 (사람 id 로 서버에 저장 — 타이틀에서 보여 줌)
app.get("/api/endless/best", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const pid = String(req.query.pid ?? "");
  if (!isPlayerId(pid)) return void res.status(400).json({ error: "잘못된 플레이어 id" });
  res.json(await endlessLedger.getBest(pid).catch(() => ({ solo: 0, team: 0 })));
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
