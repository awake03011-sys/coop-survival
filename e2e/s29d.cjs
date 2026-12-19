// 29단계 4부: 저장 — 배치도 대기열(진행·멈춤)·우선 자원·봇 상태·생존 코인 · 새벽 코인
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const zlib = require('zlib');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3184), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s29');
const SAVES = OUT + 'saves_d';
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }); await p.evaluate(() => { const r = window.__game.room; r.send('debug', { action: 'safeOff' }); r.send('debug', { action: 'botsOwned', n: 3 }); r.send('debug', { action: 'botUnlock' }); }); await new Promise(r => setTimeout(r, 700)); await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; }); };
const snap = (p) => p.evaluate(() => { const s = window.__game.room.state; const bots = []; s.bots.list.forEach((b) => bots.push({ role: b.role, hp: b.hp, maxHp: b.maxHp, dead: b.dead, x: b.x, y: b.y })); return { coins: s.coins, queue: JSON.parse(s.bots.queue || '[]'), pref: s.bots.pref, bots, day: s.day, phase: s.phase }; });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    let ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    let A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.progress.v1', JSON.stringify({ version: 1, points: 0, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots: 3 })); });
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(A);
    await dbg(A, { action: 'god' });
    // 36단계: 전사 혼자면 자동은 화살봇 → 호위봇 저장을 보려고 역할을 정해 줌 (고른 역할도 저장됨)
    await send(A, 'botRoles', { roles: ['builder', 'gatherer', 'guard'] }); await sleep(500);
    // 새벽 코인 (생존): 1일째 밤 → 2일째 아침
    await A.evaluate(() => { window.__dc = null; window.__game.room.onMessage('dawnCoins', (e) => (window.__dc = e)); });
    await dbg(A, { action: 'coins', n: 0 });
    for (let i = 0; i < 4; i++) { const s = await snap(A); if (s.day >= 2 && s.phase === 'day') break; await dbg(A, { action: 'skipPhase' }); await sleep(500); }
    const dc = await A.evaluate(() => window.__dc);
    const s1 = await snap(A);
    check('생존 2일째 아침 별사탕 코인', dc && dc.coins === 30 + 6 * 2 && s1.coins === dc.coins, JSON.stringify(dc) + ' coins ' + s1.coins + ' day ' + s1.day);
    await dbg(A, { action: 'nuke' }).catch(() => {});
    // 상태 만들기
    await dbg(A, { action: 'coins', n: 400 });
    await send(A, 'bpBuy', { id: 'ring_wall' }); await send(A, 'bpBuy', { id: 'light_village' }); await sleep(400);
    let q = (await snap(A)).queue;
    await send(A, 'bpCtl', { op: 'pause', u: q[1].u });
    await send(A, 'botPref', { res: 'ore' });
    await dbg(A, { action: 'botKill', role: 'guard' }); await sleep(800);
    const before = await snap(A);
    console.log('before', JSON.stringify(before));
    const code = await A.evaluate(() => window.__game.room.roomId);
    await dbg(A, { action: 'saveNow' }); await sleep(1200);
    const file = `${SAVES}/${code}.save.json`;
    const raw = fs.readFileSync(file, 'utf8');
    const data = raw.startsWith('z1:') ? JSON.parse(zlib.inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8')) : JSON.parse(raw);
    check('저장 파일에 봇·배치도', data.bots && data.bots.queue.length === 2 && data.bots.bots.length === 3 && data.bots.pref === 'ore', JSON.stringify(data.bots).slice(0, 300));
    check('저장 파일에 생존 코인', data.coins === before.coins, `${data.coins}`);
    await ctx.close(); await sleep(2500);
    // 이어 하기
    ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.progress.v1', JSON.stringify({ version: 1, points: 0, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots: 3 })); });
    await A.goto(BASE + '?debug=1&quick=1&room=' + code); await inGame(A); await sleep(1000);
    const after = await snap(A);
    console.log('after', JSON.stringify(after));
    check('대기열 이어짐 (순서·멈춤)', after.queue.length === 2 && after.queue[0].id === 'ring_wall' && after.queue[1].id === 'light_village' && after.queue[1].p === true, JSON.stringify(after.queue.map(e => [e.id, e.p])));
    check('우선 자원 이어짐', after.pref === 'ore');
    check('코인 이어짐', after.coins === before.coins, `${after.coins} vs ${before.coins}`);
    const g = after.bots.find(b => b.role === 'guard');
    check('봇 3개 + 쓰러진 호위봇은 쓰러진 채로', after.bots.length === 3 && g && g.dead, JSON.stringify(after.bots));
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) { console.log('ERR', e); fails++; }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
