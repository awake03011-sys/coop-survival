/**
 * 31단계: 장터 HTTP API (/api/market/...)
 * 저장소: UPSTASH_REDIS_REST_URL·TOKEN 이 있으면 Upstash, MARKET_STORE=memory 면 메모리(테스트·개발), 둘 다 없으면 장터 꺼짐.
 */
import express, { type Express, type Request, type Response } from "express";
import { MARKET_CACHE_MS, MARKET_RATE } from "../../../shared/src/data/market";
import { MemoryKv, UpstashKv, type Kv } from "./kv";
import { Market, MarketError } from "./Market";

function num(name: string, fallback: number) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= 0 && process.env[name] !== undefined && process.env[name] !== "" ? v : fallback;
}

export function createMarket(): Market | null {
  let kv: Kv | null = null;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (process.env.MARKET_STORE === "off") kv = null;
  else if (url && token) kv = new UpstashKv(url, token, `${process.env.SAVE_PREFIX || "coop"}:`);
  else if (process.env.MARKET_STORE === "memory") kv = new MemoryKv();
  if (!kv) {
    console.log("🛒 배치도 장터: 꺼짐 (Upstash Redis 설정 없음)");
    return null;
  }
  console.log(`🛒 배치도 장터: ${kv.kind}`);
  return new Market(kv, {
    cacheMs: num("MARKET_CACHE_MS", MARKET_CACHE_MS),
    // 테스트에서만 줄여 씀 (MARKET_UPLOAD_MS 등)
    rate: {
      upload: num("MARKET_UPLOAD_MS", MARKET_RATE.upload),
      buy: num("MARKET_BUY_MS", MARKET_RATE.buy),
      like: num("MARKET_LIKE_MS", MARKET_RATE.like),
      report: num("MARKET_REPORT_MS", MARKET_RATE.report),
    },
  });
}

export function marketRoutes(app: Express, market: Market | null) {
  const r = express.Router();
  r.use((req, res, next) => {
    // 개발 서버(Vite)에서도 부를 수 있게
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    if (req.method === "OPTIONS") return void res.sendStatus(204);
    next();
  });
  r.use(express.json({ limit: "32kb" }));
  r.get("/status", (_req, res) => {
    res.json({ enabled: !!market, kind: market?.kind ?? "" });
  });
  const handle = (fn: (m: Market, req: Request) => Promise<unknown>) => async (req: Request, res: Response) => {
    if (!market) return void res.status(503).json({ error: "장터를 쓸 수 없어요" });
    try {
      res.json(await fn(market, req));
    } catch (err) {
      if (err instanceof MarketError) return void res.status(err.status).json({ error: err.message });
      console.error("market error", err);
      res.status(500).json({ error: "장터 서버에 문제가 생겼어요. 잠시 뒤에 다시 해 주세요" });
    }
  };
  r.get("/list", handle((m, req) => m.list(req.query)));
  r.post("/upload", handle((m, req) => m.upload(req.body ?? {})));
  r.post("/buy", handle((m, req) => m.buy(req.body ?? {})));
  r.post("/like", handle((m, req) => m.like(req.body ?? {})));
  r.post("/report", handle((m, req) => m.report(req.body ?? {})));
  r.post("/mine", handle((m, req) => m.mine(req.body ?? {})));
  r.post("/unlist", handle((m, req) => m.unlist(req.body ?? {})));
  r.post("/claim", handle((m, req) => m.claim(req.body ?? {})));
  app.use("/api/market", r);
}
