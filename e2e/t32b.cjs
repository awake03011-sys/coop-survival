// 32단계: 건물 200개 성능 — 편집기 그리기·미리보기 그림·순서 바꾸기 · 장터 카드 20장(각 200개) · 게임 안 유령 건물 1200개(6장×200) · 서버 틱 · 대기열 크기 · 봇이 200개짜리를 지음
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3361), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s32');
const C = require(E2E.ROOT + '/server/dist/shared/src/data/customBlueprints.js');
const M = require(E2E.ROOT + '/server/dist/shared/src/data/market.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const queue = (p) => p.evaluate(() => JSON.parse(window.__game.room.state.bots.queue || '[]'));

function layout(n, variant = -1) {
  const out = [];
  for (let dy = -12; dy <= 12 && out.length < n; dy++) for (let dx = -12; dx <= 12 && out.length < n; dx++) {
    if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) continue;
    out.push({ kind: out.length === variant ? 'stone_wall' : 'wood_wall', dx, dy });
  }
  return out;
}
const frames = (p, n = 90) => p.evaluate((n) => new Promise((res) => { const t = []; let last = performance.now(); const f = (now) => { t.push(now - last); last = now; if (t.length < n) requestAnimationFrame(f); else { t.sort((a, b) => a - b); res({ mean: t.reduce((a, b) => a + b, 0) / t.length, p95: t[Math.floor(t.length * 0.95)] }); } }; requestAnimationFrame(f); }), n);

(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_b', MARKET_STORE: 'memory', MARKET_UPLOAD_MS: '0', MARKET_BUY_MS: '0', MARKET_CACHE_MS: '0', UPSTASH_REDIS_REST_URL: '', UPSTASH_REDIS_REST_TOKEN: '' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 60; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const base200 = { v: 1, name: '큰 요새', mode: 'survival', parts: layout(200) };
    // ── 1. 편집기
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE);
    await A.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await A.click('[data-open-bp-editor]'); await sleep(400);
    await A.fill('.bpe-code', C.encodeCustom(base200)); await A.click('#bp-editor [data-act="paste"]'); await sleep(500);
    check('편집기에 200개', (await A.evaluate(() => window.__bpe.parts().length)) === 200);
    const draw = await A.evaluate(() => window.__bpe.bench(60));
    check(`격자 다시 그리기 200개: 평균 ${draw.toFixed(2)}ms (< 8ms)`, draw < 8, String(draw));
    const prev = await A.evaluate(() => window.__bpe.previewMs());
    check(`미리보기 그림 만들기 200개: ${prev.toFixed(1)}ms (< 40ms)`, prev < 40, String(prev));
    const ord = await A.evaluate(() => { const b = document.querySelector('.bpe-orow[data-i="100"] [data-o="up"]'); const t = performance.now(); b.click(); return performance.now() - t; });
    check(`▲ 한 번 누르기(순서 바꾸고 목록·격자 다시 그림) 200개: ${ord.toFixed(1)}ms (< 60ms)`, ord < 60, String(ord));
    const rows = await A.evaluate(() => { const t = performance.now(); document.querySelector('.bpe-nums').click(); document.querySelector('.bpe-nums').click(); return (performance.now() - t) / 2; });
    check(`번호 켜고 끄기 200개: ${rows.toFixed(1)}ms (< 60ms)`, rows < 60, String(rows));
    const f1 = await frames(A, 60);
    console.log(`   (편집기가 열려 있을 때 화면 프레임 평균 ${f1.mean.toFixed(1)}ms)`);

    // ── 2. 장터: 200개짜리 20장
    const post = async (p, b) => { const r = await fetch(`${BASE}api/market${p}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json()) }; };
    let ok = 0;
    // 돌리기·뒤집기로 같아지지 않는 20가지 (돌 벽 하나의 자리만 다르게)
    const seen = new Set(), variants = [];
    for (let v = 3; variants.length < 20 && v < 200; v += 3) { const h = M.shapeHash(layout(200, v)); if (!seen.has(h)) { seen.add(h); variants.push(v); } }
    for (let i = 0; i < 20; i++) {
      const r = await post('/upload', { pid: `perfseller${i}`.padEnd(10, 'x'), key: `perfkey${i}-perfkey${i}-perf`, nick: `상인${i}`, bp: { v: 1, name: `큰 가게 ${i}`, mode: 'survival', parts: layout(200, variants[i]) }, price: 0 });
      if (r.status === 200) ok++;
    }
    check('장터에 200개짜리 20장 올림', ok === 20, String(ok));
    const t0 = Date.now();
    const res = await fetch(`${BASE}api/market/list?sort=new`);
    const body = await res.text();
    const ms = Date.now() - t0;
    console.log(`   (장터 목록 한 쪽: ${(body.length / 1024).toFixed(0)}KB, ${ms}ms)`);
    check('장터 목록 한 쪽(200개짜리 20장)이 받아짐', JSON.parse(body).items.length === 20 && ms < 1500, `${ms}ms`);
    await A.click('[data-tab="market"]');
    const tm = await A.evaluate(async () => { const t = performance.now(); while (document.querySelectorAll('.bpe-market .mk-card').length < 20 && performance.now() - t < 8000) await new Promise(r => setTimeout(r, 20)); return { n: document.querySelectorAll('.bpe-market .mk-card').length, ms: performance.now() - t }; });
    check(`장터 화면: 카드 20장(미리보기 그림 포함)이 ${tm.ms.toFixed(0)}ms 만에 나옴 (< 2500ms)`, tm.n === 20 && tm.ms < 2500, JSON.stringify(tm));
    await A.screenshot({ path: OUT + 'market_200.png' });

    // ── 3. 게임 안: 유령 건물 1200개 + 봇
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const G = await ctx2.newPage();
    G.on('pageerror', e => errors.push(e.message));
    await G.addInitScript(() => {
      localStorage.setItem('coop-survival.tutorialDone', '1');
      localStorage.setItem('coop-survival.progress.v1', JSON.stringify({ version: 1, points: 0, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots: 3 }));
    });
    await G.goto(BASE + '?debug=1&quick=1');
    await G.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(G, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(G);
    await dbg(G, { action: 'god' });
    await dbg(G, { action: 'botsOwned', n: 3 }); await dbg(G, { action: 'botUnlock' }); await sleep(800);
    await G.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; window.__be = []; window.__game.room.onMessage('buildError', (x) => window.__be.push(x.reason)); window.__perf = null; window.__game.room.onMessage('perf', (x) => (window.__perf = x)); });
    const perf = async () => { await G.evaluate(() => (window.__perf = null)); await dbg(G, { action: 'perf' }); await sleep(600); return G.evaluate(() => window.__perf); };
    await sleep(2500);
    const p0 = await perf();
    const f0 = await frames(G, 90);
    // 200개짜리를 쌓음 (일부러 자원은 안 줌 → 봇이 자원 기다리며 계획만 계산)
    await send(G, 'bpBuy', { id: 'custom', bp: { ...base200, name: '큰 요새 1', parts: layout(200, 3) } }); await sleep(2500);
    const f1job = await frames(G, 90);
    const g1 = await G.evaluate(() => window.__game.game.scene.getScene('game').bpGhostActive);
    console.log(`   (200개짜리 1장: 유령 ${g1}개, 프레임 평균 ${f0.mean.toFixed(1)}ms → ${f1job.mean.toFixed(1)}ms)`);
    for (let i = 1; i < 6; i++) { await send(G, 'bpBuy', { id: 'custom', bp: { ...base200, name: `큰 요새 ${i + 1}`, parts: layout(200, 3 + i) } }); await sleep(150); }
    await send(G, 'bpBuy', { id: 'custom', bp: { ...base200, name: '일곱째' } }); await sleep(300);
    const q = await queue(G);
    const be = await G.evaluate(() => window.__be);
    check('200개짜리 6장이 대기열에 (7번째는 6장 제한으로 거절)', q.length === 6 && be.some(m => m.includes('6장')), `${q.length} ${be.join('|')}`);
    check('서버가 받은 배치도가 200개 그대로', q.every(j => C.decodeCustom(j.c)?.parts.length === 200 && j.d.length === 200));
    const qlen = await G.evaluate(() => window.__game.room.state.bots.queue.length);
    console.log(`   (대기열 6장×200개 = 상태 글자 ${(qlen / 1024).toFixed(1)}KB)`);
    await sleep(2500);
    const gh = await G.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); return { active: sc.bpGhostActive, shown: sc.bpGhosts.filter(g => g.visible).length }; });
    check(`유령 건물 1200개를 만듦 (화면 안에 보이는 것 ${gh.shown}개만 그림)`, gh.active >= 1100 && gh.active <= 1200 && gh.shown > 0 && gh.shown <= 1200, JSON.stringify(gh));
    const f1g = await frames(G, 90);
    const p1 = await perf();
    console.log(`   (프레임 ${f0.mean.toFixed(1)}ms → ${f1g.mean.toFixed(1)}ms, p95 ${f0.p95.toFixed(1)} → ${f1g.p95.toFixed(1)} · 서버 틱 평균 ${p0?.avgMs} → ${p1?.avgMs}ms, 최대 ${p0?.maxMs} → ${p1?.maxMs}ms)`);
    check('유령 건물 200개(1장): 프레임이 거의 안 느려짐 (평균 +8ms 이내)', f1job.mean - f0.mean < 8, JSON.stringify({ f0, f1job }));
    check('유령 건물 1200개(6장×200, 같은 자리에 겹친 최악): 프레임 평균 +40ms 이내 (그래픽 카드 없는 테스트 환경 기준)', f1g.mean - f0.mean < 40, JSON.stringify({ f0, f1g }));
    check('서버 틱: 대기열 1200개에서도 평균 < 5ms', !!p1 && p1.avgMs < 5, JSON.stringify(p1));
    await G.screenshot({ path: OUT + 'ghosts_1200.png' });
    // 봇이 200개짜리를 짓기 시작함
    await send(G, 'bpCtl', { op: 'cancel', u: q[1].u }); await send(G, 'bpCtl', { op: 'cancel', u: q[2].u }); await send(G, 'bpCtl', { op: 'cancel', u: q[3].u }); await send(G, 'bpCtl', { op: 'cancel', u: q[4].u }); await send(G, 'bpCtl', { op: 'cancel', u: q[5].u }); await sleep(500);
    await dbg(G, { action: 'give', res: { wood: 3000, stone: 3000 } });
    const built = await (async () => { const t = Date.now(); while (Date.now() - t < 90000) { const qq = await queue(G); const n = (qq[0]?.d.match(/1/g) || []).length; if (n >= 5) return n; await sleep(1000); } return 0; })();
    check('봇이 200개짜리 배치도를 짓기 시작함 (5칸 이상)', built >= 5, String(built));
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ ERROR', e);
  } finally {
    await browser.close();
    server.kill();
    console.log(fails ? `FAIL ${fails}` : '모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
