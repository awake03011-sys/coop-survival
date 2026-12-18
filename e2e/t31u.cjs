// 31단계: Upstash 저장소 경로 — 가짜 Upstash REST 서버(메모리)로 명령·파이프라인·multi-exec·접두어·토큰 확인
const E2E = require('./lib.cjs');
const http = require('http');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${ok ? '' : extra}`); };
const { MemoryKv } = require(E2E.ROOT + '/server/dist/server/src/market/kv.js');

const store = new MemoryKv();
const seen = { calls: 0, pipeline: 0, multi: 0, badAuth: 0, keys: new Set(), nonString: 0 };
const KEYED = (a) => (['MGET', 'DEL', 'EXISTS'].includes(String(a[0]).toUpperCase()) ? a.slice(1) : [a[1]]);
const mock = http.createServer(async (req, res) => {
  let body = '';
  for await (const c of req) body += c;
  if (req.headers.authorization !== 'Bearer test-token') { seen.badAuth++; res.writeHead(401); return res.end('{}'); }
  const data = JSON.parse(body || 'null');
  const note = (cmd) => { seen.calls++; for (const k of KEYED(cmd)) seen.keys.add(k); if (cmd.some(v => typeof v !== 'string')) seen.nonString++; };
  let out;
  if (req.url === '/pipeline' || req.url === '/multi-exec') {
    if (req.url === '/pipeline') seen.pipeline++; else seen.multi++;
    data.forEach(note);
    const r = await store.pipeline(data);
    out = r.map(result => ({ result }));
  } else {
    note(data);
    out = { result: await store.cmd(data) };
  }
  res.writeHead(200, { 'content-type': 'application/json' });
  res.end(JSON.stringify(out));
});

(async () => {
  await new Promise(r => mock.listen(E2E.port(3320), r));
  const PORT = E2E.port(3321);
  const srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, PORT: String(PORT), UPSTASH_REDIS_REST_URL: `http://localhost:${E2E.port(3320)}`, UPSTASH_REDIS_REST_TOKEN: 'test-token', SAVE_PREFIX: 'tst', MARKET_UPLOAD_MS: '0', MARKET_BUY_MS: '0', MARKET_LIKE_MS: '0', MARKET_REPORT_MS: '0', MARKET_CACHE_MS: '0' }, stdio: ['ignore', 'pipe', 'inherit'] });
  let log = '';
  srv.stdout.on('data', d => (log += d));
  for (let i = 0; i < 60; i++) { try { await fetch(`http://localhost:${PORT}/health`); break; } catch { await sleep(200); } }
  const B = `http://localhost:${PORT}/api/market`;
  const post = async (p, b) => { const r = await fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
  const get = async (p) => { const r = await fetch(B + p); return { status: r.status, ...(await r.json()) }; };
  const user = (n) => ({ pid: `upst${n}`.padEnd(10, 'x'), key: `key${n}`.padEnd(24, 'k') });
  try {
    check('Upstash 설정이 있으면 장터 켜짐 (kind=upstash)', (await get('/status')).kind === 'upstash' && log.includes('장터: upstash'), log.split('\n').find(l => l.includes('장터')));
    const A = user(1), Bu = user(2);
    const parts = [0, 1, 2, 3, 4].map(i => ({ kind: 'stone_wall', dx: -2 + i, dy: -5 })).concat([{ kind: 'farm', dx: 5, dy: 5 }]);
    const up = await post('/upload', { ...A, nick: '철수', bp: { v: 1, name: '업스태시 성', mode: 'survival', parts }, price: 30 });
    check('올리기', up.status === 200, JSON.stringify(up));
    const dup = await post('/upload', { ...Bu, nick: '영희', bp: { v: 1, name: '베낌', mode: 'survival', parts: parts.map(p => ({ ...p, dx: -p.dx })) }, price: 0 });
    check('베끼기 차단 (뒤집기)', dup.status === 409, JSON.stringify(dup));
    const l = await get(`/list?pid=${Bu.pid}`);
    check('목록 (HGETALL 배열 → 숫자)', l.items.length === 1 && l.items[0].likes === 0 && l.items[0].sales === 0 && l.items[0].price === 30, JSON.stringify(l));
    const many = await Promise.all(Array.from({ length: 6 }, () => post('/buy', { ...Bu, id: up.id, have: 30 })));
    check('동시에 6번 사도 결제 한 번', many.reduce((a, m) => a + (m.charged || 0), 0) === 30, JSON.stringify(many.map(m => m.charged ?? m.error)));
    const lk = await post('/like', { ...Bu, id: up.id });
    check('👍', lk.likes === 1, JSON.stringify(lk));
    const mine = await post('/mine', A);
    check('내 장터: 판매 1 · 받은 30 · 👍 1 · 받을 30', mine.items[0]?.sales === 1 && mine.items[0]?.earned === 30 && mine.items[0]?.likes === 1 && mine.pending === 30, JSON.stringify(mine));
    const cl = await post('/claim', A);
    const cl2 = await post('/claim', A);
    check('받기 +30, 다시 0 (GETDEL)', cl.points === 30 && cl2.points === 0, JSON.stringify([cl, cl2]));
    for (const n of [3, 4, 5]) await post('/report', { ...user(n), id: up.id, reason: 'name' });
    check('신고 3번 → 숨김', !(await get('/list')).items.length);
    const ul = await post('/unlist', { ...A, id: up.id });
    check('내리기', ul.status === 200, JSON.stringify(ul));
    check('모든 키가 접두어 "tst:" 로 시작', [...seen.keys].every(k => k.startsWith('tst:')), [...seen.keys].filter(k => !k.startsWith('tst:')).join(','));
    check('토큰을 Bearer 로 보냄 (거절 0번)', seen.badAuth === 0);
    check('인자를 모두 문자열로 보냄', seen.nonString === 0, String(seen.nonString));
    check('파이프라인·multi-exec 사용', seen.pipeline > 0 && seen.multi > 0, JSON.stringify(seen));
  } catch (e) {
    fails++;
    console.log('❌ ERROR', e);
  } finally {
    srv.kill();
    mock.close();
    console.log(fails ? `FAIL ${fails}` : '모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
