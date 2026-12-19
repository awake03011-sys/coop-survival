// 34단계 3: 건축봇은 건물 통과 (성벽으로 둘러싼 곳 안팎 자유) · 겹친 동안 60% 투명 · 채집봇/호위봇은 막힘 · 맵 가장자리는 막힘
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3403), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s34');
const SAVES = OUT + 'saves_c';
fs.rmSync(SAVES, { recursive: true, force: true });
const T = 32;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 40000 });
const bots = (p) => p.evaluate(() => { const out = {}; window.__game.room.state.bots.list.forEach((b, id) => (out[b.role] = { id, x: b.x, y: b.y, dead: b.dead })); return out; });
(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(600);
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'botsOwned', n: 3 }); await sleep(1500);
    let B = await bots(A);
    check('봇 셋: 건축·채집·호위', B.builder && B.gatherer && B.guard, JSON.stringify(Object.keys(B)));
    const me = await A.evaluate(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { x: p.x, y: p.y }; });
    // 성벽 고리 (안쪽 7×7) — 나와 봇들 동쪽
    const cx = Math.floor(me.x / T) + 14, cy = Math.floor(me.y / T);
    const R = 4;
    const ring = [];
    for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === R) ring.push([cx + dx, cy + dy]);
    for (const [tx, ty] of ring) await dbg(A, { action: 'putBuilding', kind: 'stone_wall', tx, ty });
    await sleep(800);
    const walled = await A.evaluate((ring) => { const occ = new Set(); window.__game.room.state.buildings.forEach((b) => occ.add(`${b.tx},${b.ty}`)); return ring.filter(([x, y]) => occ.has(`${x},${y}`)).length; }, ring);
    check(`성벽 고리 완성 (${ring.length}칸, 빈틈 없음)`, walled === ring.length, `${walled}/${ring.length}`);
    const center = { x: (cx + 0.5) * T, y: (cy + 0.5) * T };
    const inside = (b) => b && Math.abs(b.x - center.x) < (R - 0.5) * T && Math.abs(b.y - center.y) < (R - 0.5) * T;
    await A.evaluate(([x, y]) => { const g = window.__game.game.scene.getScene('game'); g.cameras.main.stopFollow?.(); g.cameras.main.centerOn(x, y); }, [center.x - 3 * T, center.y]);

    // 1) 건축봇: 밖 → 안 (투명도 기록)
    await A.evaluate(() => { window.__alpha = []; const g = window.__game.game.scene.getScene('game'); const t = setInterval(() => { g.room.state.bots.list.forEach((b, id) => { if (b.role !== 'builder') return; const v = g.botViews.get(id); window.__alpha.push({ a: v.container.alpha, x: v.container.x, y: v.container.y }); }); }, 50); window.__alphaT = t; });
    await dbg(A, { action: 'botGoto', role: 'builder', x: center.x, y: center.y });
    let ok = false, t0 = Date.now();
    for (let i = 0; i < 60 && !ok; i++) { await sleep(250); B = await bots(A); ok = inside(B.builder); }
    check('건축봇: 성벽을 지나 안으로 들어감', ok, `${((Date.now() - t0) / 1000).toFixed(1)}초 ${JSON.stringify(B.builder)}`);
    await sleep(800);
    await A.screenshot({ path: OUT + 'builder_inside.png' });
    // 2) 안 → 밖 (반대쪽, 동쪽 밖)
    const outside = { x: center.x + (R + 4) * T, y: center.y };
    await dbg(A, { action: 'botGoto', role: 'builder', x: outside.x, y: outside.y });
    let out = false;
    let mid = null;
    for (let i = 0; i < 60 && !out; i++) {
      await sleep(100); B = await bots(A);
      if (!mid && Math.abs(B.builder.x - (cx + R + 0.5) * T) < 10) { mid = await A.evaluate(() => window.__alpha[window.__alpha.length - 1]); await A.screenshot({ path: OUT + 'builder_in_wall.png' }); }
      out = Math.hypot(B.builder.x - outside.x, B.builder.y - outside.y) < 20;
    }
    check('건축봇: 다시 성벽을 지나 밖으로 나옴', out, JSON.stringify(B.builder));
    await sleep(400);
    const al = await A.evaluate(() => { clearInterval(window.__alphaT); return window.__alpha; });
    const overlapA = al.filter(s => s.a < 0.99);
    const minA = Math.min(...al.map(s => s.a));
    check('건물과 겹친 동안 60% 투명 (alpha 0.4)', Math.abs(minA - 0.4) < 0.001 && overlapA.length > 0, `min ${minA}, 겹친 표본 ${overlapA.length}/${al.length} · 벽 위 ${JSON.stringify(mid)}`);
    check('벽을 벗어나면 다시 불투명', al[al.length - 1].a === 1, String(al[al.length - 1].a));
    // 겹치지 않은 안쪽에선 불투명이었는지 (가운데 근처 표본)
    const centerSamples = al.filter(s => Math.abs(s.x - center.x) < 2 * T && Math.abs(s.y - center.y) < 2 * T);
    check('성벽 안 빈터에선 불투명', centerSamples.length > 0 && centerSamples.every(s => s.a === 1), `${centerSamples.length}개`);
    // 3) 맵 가장자리는 못 넘음
    await dbg(A, { action: 'botGoto', role: 'builder', x: -400, y: center.y });
    await sleep(500);
    for (let i = 0; i < 80; i++) { await sleep(250); B = await bots(A); if (B.builder.x < 30) break; }
    await sleep(600); B = await bots(A);
    check('건축봇: 맵 가장자리는 못 넘음 (x ≥ 반지름)', B.builder.x >= 10 && B.builder.x < 40, `x=${B.builder.x}`);

    // 4) 호위봇: 성벽에 막혀 못 들어감 · 채집봇: 37단계부터 1.5초 막히면 건물을 지나감 (끼임 방지 — t37b 가 검사)
    for (const role of ['gatherer', 'guard']) {
      await dbg(A, { action: 'botGoto', role, x: center.x, y: center.y });
    }
    await sleep(9000);
    B = await bots(A);
    check('채집봇: 37단계 — 막히면 성벽을 지나 안으로 들어감', B.gatherer && inside(B.gatherer), JSON.stringify(B.gatherer));
    check('호위봇: 성벽에 막혀 안으로 못 들어감', B.guard && !inside(B.guard), JSON.stringify(B.guard));
    const walls = await A.evaluate((ring) => { const g = window.__game.game.scene.getScene('game'); const hit = []; g.room.state.bots.list.forEach((b) => { if (b.role === 'builder') return; for (const [x, y] of ring) { const bx = x * 32, by = y * 32; const qx = Math.max(bx, Math.min(b.x, bx + 32)), qy = Math.max(by, Math.min(b.y, by + 32)); if (Math.hypot(b.x - qx, b.y - qy) < 10) hit.push(b.role); } }); return hit; }, ring);
    check('채집봇·호위봇: 벽 속에 박히지 않음', walls.length === 0, JSON.stringify(walls));

    // 5) 플레이어도 막힘: 고리 안쪽을 향해 계속 걸음
    await dbg(A, { action: 'tp', x: center.x - (R + 2) * T, y: center.y }); await sleep(500);
    await A.keyboard.down('d'); await sleep(2500); await A.keyboard.up('d'); await sleep(300);
    const pm = await A.evaluate(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { x: p.x, y: p.y }; });
    check('플레이어: 성벽에 막힘', pm.x < (cx - R) * T, JSON.stringify(pm));

    // 6) 역할이 바뀌어 건물 속에 남으면 빈자리로 빠져나옴 — 건축봇을 벽 위로 보낸 뒤 역할 바꾸기
    await dbg(A, { action: 'botGoto', role: 'builder', x: (cx - R + 0.5) * T, y: (cy + 0.5) * T });
    for (let i = 0; i < 60; i++) { await sleep(250); B = await bots(A); if (Math.hypot(B.builder.x - (cx - R + 0.5) * T, B.builder.y - (cy + 0.5) * T) < 8) break; }
    const before = B.builder;
    const ingrid = (b) => { const tx = Math.floor(b.x / T), ty = Math.floor(b.y / T); return ring.some(([x, y]) => x === tx && y === ty); };
    check('(준비) 건축봇이 벽 칸 위에 서 있음', ingrid(before), JSON.stringify(before));
    await send(A, 'botRoles', { roles: ['gatherer', 'gatherer', 'guard'] });
    await sleep(1200);
    const after = await A.evaluate(() => [...window.__game.room.state.bots.list.values()].map(b => ({ role: b.role, x: b.x, y: b.y })));
    const stuck = after.filter(b => b.role !== 'builder' && ingrid(b));
    check('역할이 바뀐 봇은 벽 속에 남지 않음 (빈자리로)', !after.some(b => b.role === 'builder') && stuck.length === 0, JSON.stringify(after));
  } catch (e) { fails++; console.log('❌ 예외', e.stack); }
  finally { await browser.close(); server.kill(); }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
})();
