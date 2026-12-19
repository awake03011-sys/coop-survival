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
import { createJsonKv, endlessLedger } from "./save/EndlessLedger";
import { cleanBpOrder } from "../../shared/src/data/bpOrder";
import { isPlayerId } from "../../shared/src/save";
import { progressCloud, transferCodes, xferTries } from "./save/IdLink";
import { formatXferCode, normalizeXferCode, XFER } from "../../shared/src/data/transfer";
import { HIDDEN_KEYS } from "../../shared/src/data/classes";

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
// ── 55-15단계: 이어받기 코드 · 진행 상황 맡기기 ──
const cors = (res: express.Response) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
};
for (const p of ["/api/xfer/code", "/api/xfer/check", "/api/xfer/redeem", "/api/progress", "/api/bporder"]) {
  app.options(p, (_req, res) => {
    cors(res);
    res.sendStatus(204);
  });
}
/** 접속 주소: 앞단 프록시가 마지막에 붙인 값 (맨 앞은 사람이 꾸며 보낼 수 있음) */
const clientIp = (req: express.Request) => {
  const xf = String(req.headers["x-forwarded-for"] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return xf.at(-1) || req.socket.remoteAddress || "";
};
/** 이어받을 기록 요약 (확인 창: 환생 포인트 · 숨은 친구) */
async function xferSummary(pid: string) {
  const blob = await progressCloud.get(pid).catch(() => null);
  const pr = (blob?.progress ?? {}) as { points?: unknown; totalEarned?: unknown };
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const ach = await endlessLedger.getAch(pid).catch(() => null);
  return { points: n(pr.points), totalEarned: n(pr.totalEarned), unlocked: ach?.unlocked.length ?? 0 };
}
// 내 코드 만들기 (renew: 새로 만들기 → 예전 코드 못 씀)
app.post("/api/xfer/code", express.json({ limit: "2kb" }), async (req, res) => {
  cors(res);
  const { pid, renew } = (req.body ?? {}) as { pid?: unknown; renew?: unknown };
  if (!isPlayerId(pid)) return void res.status(400).json({ error: "잘못된 플레이어 id" });
  try {
    const r = await transferCodes.issue(pid, renew === true);
    res.json(r.code ? { code: formatXferCode(r.code) } : { exists: !!r.exists });
  } catch (err) {
    console.error("xfer code failed", err);
    res.status(503).json({ error: "저장소에 연결할 수 없어요" });
  }
});
// 코드 확인 + 요약 / 이어받기 (틀린 코드는 1분에 5번까지)
async function xferResolve(req: express.Request, res: express.Response): Promise<string | null> {
  const { code, from } = (req.body ?? {}) as { code?: unknown; from?: unknown };
  const keys = [`ip:${clientIp(req)}`, ...(isPlayerId(from) ? [`pid:${from}`] : [])];
  const wait = xferTries.blocked(keys);
  if (wait > 0) {
    res.status(429).json({ error: `잠시 뒤에 다시 해 주세요 (틀린 코드는 1분에 ${XFER.wrongMax}번까지 · ${wait}초)` });
    return null;
  }
  const pid = await transferCodes.resolve(code).catch(() => null);
  if (!pid) {
    xferTries.wrong(keys);
    res.status(404).json({ error: normalizeXferCode(code) ? "맞는 코드가 없어요 (새로 만든 코드인지 확인해 주세요)" : "코드는 12글자예요 (예: ABCD-EFGH-JKLM)" });
    return null;
  }
  return pid;
}
app.post("/api/xfer/check", express.json({ limit: "2kb" }), async (req, res) => {
  cors(res);
  const pid = await xferResolve(req, res);
  if (!pid) return;
  const from = (req.body as { from?: unknown }).from;
  const mine = isPlayerId(from) && from !== pid ? await xferSummary(from) : undefined;
  res.json({ ok: true, same: from === pid, summary: await xferSummary(pid), mine });
});
app.post("/api/xfer/redeem", express.json({ limit: "2kb" }), async (req, res) => {
  cors(res);
  const pid = await xferResolve(req, res);
  if (!pid) return;
  const { from, merge } = req.body as { from?: unknown; merge?: unknown };
  try {
    // 합치기: 이 기기 사람 id 의 업적(숨은 친구) 기록을 큰 값으로 합침
    if (merge === true && isPlayerId(from) && from !== pid) {
      const [a, b] = await Promise.all([endlessLedger.getAch(from), endlessLedger.getAch(pid)]);
      const gather = { ...b.gather };
      for (const k of Object.keys(gather) as (keyof typeof gather)[]) gather[k] = Math.max(a.gather[k], b.gather[k]);
      await endlessLedger.putAch(pid, {
        skills: Math.max(a.skills, b.skills), kills: Math.max(a.kills, b.kills), endlessDays: Math.max(a.endlessDays, b.endlessDays), gather,
        unlocked: HIDDEN_KEYS.filter((k) => a.unlocked.includes(k) || b.unlocked.includes(k)),
      });
    }
    console.log(`xfer redeem ok${merge === true ? " (merge)" : ""}`);
    res.json({ ok: true, pid, blob: await progressCloud.get(pid) });
  } catch (err) {
    console.error("xfer redeem failed", err);
    res.status(503).json({ error: "저장소에 연결할 수 없어요" });
  }
});
// 진행 상황 맡기기 (환생 포인트·꾸미기 · 도감·업적) — 다른 기기에서 이어받을 때 씀
app.get("/api/progress", async (req, res) => {
  cors(res);
  const pid = String(req.query.pid ?? "");
  if (!isPlayerId(pid)) return void res.status(400).json({ error: "잘못된 플레이어 id" });
  res.json({ blob: await progressCloud.get(pid).catch(() => null) });
});
app.post("/api/progress", express.json({ limit: "80kb" }), async (req, res) => {
  cors(res);
  const { pid, progress, collection } = (req.body ?? {}) as { pid?: unknown; progress?: unknown; collection?: unknown };
  if (!isPlayerId(pid)) return void res.status(400).json({ error: "잘못된 플레이어 id" });
  try {
    const ok = await progressCloud.put(pid, { progress, collection });
    res.status(ok ? 200 : 413).json({ ok });
  } catch (err) {
    console.error("progress save failed", err);
    res.status(503).json({ error: "저장소에 연결할 수 없어요" });
  }
});

// 71단계: 내 배치도 순서 (1번·2번…) — 배치도는 브라우저에, 순서(열쇠 목록)만 사람 id 별로 서버에
const bpOrderKv = createJsonKv("bporder");
app.get("/api/bporder", async (req, res) => {
  cors(res);
  const pid = String(req.query.pid ?? "");
  if (!isPlayerId(pid)) return void res.status(400).json({ error: "잘못된 플레이어 id" });
  const v = (await bpOrderKv.get(`o:${pid}`).catch(() => null)) as { order?: unknown; at?: number } | null;
  res.json({ order: cleanBpOrder(v?.order) ?? [], at: v?.at ?? 0 });
});
app.post("/api/bporder", express.json({ limit: "24kb" }), async (req, res) => {
  cors(res);
  const { pid, order } = (req.body ?? {}) as { pid?: unknown; order?: unknown };
  if (!isPlayerId(pid)) return void res.status(400).json({ error: "잘못된 플레이어 id" });
  const clean = cleanBpOrder(order);
  if (!clean) return void res.status(400).json({ error: "순서가 올바르지 않아요" });
  try {
    await bpOrderKv.set(`o:${pid}`, { order: clean, at: Date.now() }, 365);
    res.json({ ok: true, n: clean.length });
  } catch (err) {
    console.error("bporder save failed", err);
    res.status(503).json({ error: "저장소에 연결할 수 없어요" });
  }
});

// 54단계: 무한 생존 최고 기록 (사람 id 로 서버에 저장 — 타이틀에서 보여 줌)
app.get("/api/endless/best", async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const pid = String(req.query.pid ?? "");
  if (!isPlayerId(pid)) return void res.status(400).json({ error: "잘못된 플레이어 id" });
  const best = await endlessLedger.getBest(pid).catch(() => ({ solo: 0, team: 0 }));
  // 56단계: 히든 보스 기록 (타이틀에 보여 줌)
  const sky = await endlessLedger.getSky(pid).catch(() => null);
  // 71단계: 이름 색 칭호
  const rank = await endlessLedger.getRank(pid).catch(() => 0);
  res.json({ ...best, sky, rank });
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
