// 70단계 7: 게임 속도 ×1 · ×2 · ×3
//  - 설정(⚙️ 게임 속도) · 단축키(=) — 서버 state.run.speed
//  - 낮밤 시계 · 내 이동이 같은 배율로 빨라짐 (화면 예측과 서버가 같음)
//  - 여럿이면 방장만 바꿈 (다른 사람은 거절 · 설정이 회색)
//  - 3배속 서버 틱 · 몹 수 재기 (몹 250마리) → 렉이 심하면 2배속까지만
//  - 운영자 [게임 속도 ×1 · ×2 · ×3]
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3706), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t70f');
const GS = require(E2E.ROOT + '/server/dist/shared/src/data/gameSpeed.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 8000 });
  return p.evaluate(() => window.__ar);
}
const speed = (p) => p.evaluate(() => window.__game.room.state.run.speed);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y }; });
const errors = [];
async function open(ctx, url) {
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); sessionStorage.setItem('coop-survival.rotateHintOff', '1'); });
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  return p;
}
/** 오른쪽으로 ms 동안 걷기 → 입력 한 번에 움직인 거리 (서버 위치 ÷ 서버가 처리한 입력 수) */
async function walk(p, ms) {
  await dbg(p, { action: 'tp', x: 1500, y: 1500 }); await sleep(500);
  const pos = () => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y, seq: m.lastSeq }; });
  const a = await pos();
  await p.keyboard.down('KeyD'); await sleep(ms); await p.keyboard.up('KeyD'); await sleep(400);
  const b = await pos();
  return Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, b.seq - a.seq);
}

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '600', NIGHT_SECONDS: '600' });
  const browser = await chromium.launch();
  try {
    check('데이터: ×1 · ×2 · ×3 · 최대', GS.GAME_SPEED.options.join() === '1,2,3' && GS.GAME_SPEED.max >= 2, `max ${GS.GAME_SPEED.max}`);
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const A = await open(ctxA, BASE + '?debug=1&quick=1');
    await A.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(300);
    await A.click('#class-cards .class-card[data-cls="hunter"]'); await E2E.confirmPick(A); await sleep(800);
    await dbg(A, { action: 'bots', on: false });
    await dbg(A, { action: 'god', on: true });
    await A.evaluate(() => { window.__ar = null; window.__game.room.onMessage('adminResult', (e) => (window.__ar = e)); });
    check('처음엔 ×1 · 속도 표시 없음', (await speed(A)) === 1 && !(await A.evaluate(() => document.getElementById('speed-badge'))));
    // 걷기 ×1
    await walk(A, 300); // 키 입력 길들이기
    const d1 = await walk(A, 1000);
    // ── 설정 창: ×3 ──
    await A.evaluate(() => { const s = document.getElementById('set-gamespeed'); s.value = '3'; s.dispatchEvent(new Event('change')); });
    await A.waitForFunction(() => window.__game.room.state.run.speed === 3, null, { timeout: 4000 }).catch(() => {});
    check('설정 창 [게임 속도 ×3] → 서버 ×3', (await speed(A)) === 3);
    await sleep(300);
    const badge = await A.evaluate(() => document.getElementById('speed-badge')?.textContent);
    check('낮/밤 시계 옆에 ⏩ ×3', badge === '⏩ ×3', badge);
    // 낮밤 시계가 3배로
    const t0 = await A.evaluate(() => window.__game.room.state.phaseLeft);
    await sleep(2000);
    const t1 = await A.evaluate(() => window.__game.room.state.phaseLeft);
    check('낮밤 시계 3배로 (2초에 약 6초)', t0 - t1 >= 5000 && t0 - t1 <= 7200, `${t0 - t1}ms`);
    // 이동 3배 (예측 · 서버 같은 배율)
    const d3 = await walk(A, 1000);
    check('내 이동도 3배 (입력 한 번에 움직이는 거리)', d3 / d1 > 2.7 && d3 / d1 < 3.3, `${d1.toFixed(1)} → ${d3.toFixed(1)}px (×${(d3 / d1).toFixed(2)})`);
    const gap = await A.evaluate(() => { const s = window.__game.game.scene.getScene('game'); const r = window.__game.room; const m = r.state.players.get(r.sessionId); const v = s.prediction.current; return Math.hypot(v.x - m.x, v.y - m.y); });
    check('화면 예측과 서버 위치가 맞음 (멈춘 뒤)', gap < 6, `${gap.toFixed(1)}px`);
    await A.screenshot({ path: OUT + 'speed3.png' });
    // ── 단축키 = : ×3 → ×1 → ×2 ──
    await A.keyboard.press('Equal'); await sleep(500);
    const k1 = await speed(A);
    await A.keyboard.press('Equal'); await sleep(500);
    const k2 = await speed(A);
    check('단축키 = : ×3 → ×1 → ×2', k1 === 1 && k2 === 2, `${k1} ${k2}`);
    // ── 3배속 렉 재기: 밤 · 몹 250마리 ──
    await send(A, 'adminLogin', { key: KEY }); await sleep(400);
    await admin(A, 'phase'); await sleep(500);
    await dbg(A, { action: 'spawn', kind: 'zombie', n: 250 }); await sleep(400);
    const r1 = await admin(A, 'gameSpeed', { x: 1 }); await sleep(6000);
    const m1 = await admin(A, 'gameSpeed', { x: 1 });
    await admin(A, 'gameSpeed', { x: 3 }); await sleep(6000);
    const m3 = await admin(A, 'gameSpeed', { x: 3 });
    console.log(`   측정: ×1 틱 평균 ${m1.avg.toFixed(1)}ms 최대 ${m1.max.toFixed(1)}ms 몹 ${m1.mobs} · ×3 틱 평균 ${m3.avg.toFixed(1)}ms 최대 ${m3.max.toFixed(1)}ms 몹 ${m3.mobs}`);
    require('fs').writeFileSync(OUT + 'perf.json', JSON.stringify({ x1: m1, x3: m3 }, null, 1));
    check('운영자 [게임 속도] 결과에 틱 · 몹 수', r1.ok && /틱/.test(m3.text) && m3.mobs > 100, m3.text);
    const lagOk = m3.avg < 25 && m3.max < 50;
    check(`3배속 판정: ${lagOk ? '렉 없음 → ×3 열어 둠' : '렉 심함 → ×2 까지만'} (데이터 max = ${GS.GAME_SPEED.max})`, lagOk ? GS.GAME_SPEED.max === 3 : GS.GAME_SPEED.max === 2);
    await dbg(A, { action: 'nuke' });
    await admin(A, 'gameSpeed', { x: 1 });
    // ── 여럿: 방장만 ──
    const code = await A.evaluate(() => window.__game.room.roomId);
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const B = await open(ctxB, `${BASE}?debug=1&quick=1&room=${code}`);
    await B.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(300);
    await B.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(B); await sleep(800);
    await B.evaluate(() => { window.__se = []; window.__game.room.onMessage('gameSpeedError', (e) => window.__se.push(e)); });
    await send(B, 'gameSpeed', { x: 2 }); await sleep(500);
    const se = await B.evaluate(() => window.__se);
    check('방장이 아닌 사람: 거절 (속도 그대로)', (await speed(A)) === 1 && se.length === 1 && /방장/.test(se[0].reason), JSON.stringify(se));
    const dis = await B.evaluate(() => document.getElementById('set-gamespeed').disabled);
    check('방장이 아닌 사람의 설정 칸은 회색', dis === true);
    await send(A, 'gameSpeed', { x: 2 }); await sleep(500);
    check('방장은 바꿀 수 있음 (모두 ×2)', (await speed(A)) === 2 && (await speed(B)) === 2);
    check('운영자 창에 [게임 속도] 버튼 3개', await A.evaluate(() => document.querySelectorAll('[data-op="gameSpeed"]').length === 3));
    check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e);
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(fails ? `\n실패 ${fails}` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
