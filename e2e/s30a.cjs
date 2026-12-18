// 27단계 1부: AI 습격 없음 (생존·모험, 모든 난이도) · 영토 안에서만 · 전초기지 지키기 · 우리 마을 근처에 전초기지 없음
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3191), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s30');
const SAVES = OUT + 'saves_a';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const hook = (p) => p.evaluate(() => {
  const r = window.__game.room; window.__ev = { raid: [], reb: [], ri: null, oi: null, other: [] };
  r.onMessage('rivalRaid', (e) => window.__ev.raid.push(e)); r.onMessage('rebirthReward', (e) => window.__ev.reb.push(e));
  r.onMessage('rivalInfo', (e) => (window.__ev.ri = e)); r.onMessage('outpostInfo', (e) => (window.__ev.oi = e));
  for (const t of ['outpostBuilt', 'outpostDown', 'outpostLost', 'rivalWar', 'outpostGuard']) r.onMessage(t, (e) => window.__ev.other.push({ t, e }));
});
const info = async (p) => { await p.evaluate(() => (window.__ev.ri = null)); await dbg(p, { action: 'rivalInfo' }); await p.waitForFunction(() => window.__ev.ri, null, { timeout: 5000 }); return p.evaluate(() => window.__ev.ri); };
const oinfo = async (p) => { await p.evaluate(() => (window.__ev.oi = null)); await dbg(p, { action: 'outpostInfo' }); await p.waitForFunction(() => window.__ev.oi, null, { timeout: 5000 }); return p.evaluate(() => window.__ev.oi); };
const ev = (p, t) => p.evaluate((t) => window.__ev.other.filter(e => e.t === t), t);
const outposts = (p) => p.evaluate(() => { const o = []; window.__game.room.state.outposts.forEach((v, k) => o.push({ k, key: v.key, x: v.x, y: v.y, r: v.r, core: v.core, war: v.war })); return o; });
const phase = (p) => p.evaluate(() => { const s = window.__game.room.state; return { phase: s.phase, left: s.phaseLeft, dur: s.phaseDuration, day: s.day }; });


const countKind = (p, team) => p.evaluate((team) => { let wild = 0, ai = 0; window.__game.room.state.monsters.forEach((m) => { if (m.team === 0 && !m.kind.startsWith('rv_')) wild++; if (m.team === team && m.kind === 'rv_ai') ai++; }); return { wild, ai }; }, team);
(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const open = async (url, ls) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((ls) => { localStorage.setItem('coop-survival.tutorialDone', '1'); if (ls) for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
    await p.goto(BASE + url); await inGame(p); await hook(p);
    return { ctx, p };
  };
  try {
    // ───────── 생존 악몽: 낮·밤 내내 AI 가 오지 않음 ─────────
    let { ctx, p: A } = await open('?debug=1&quick=1&diff=nightmare');
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await dbg(A, { action: 'god' }); await clean(A);
    const W = await A.evaluate(() => { const w = window.__game.room.state.mapWidth; return w > 1000 ? w : w * 32; });
    await dbg(A, { action: 'rivalGrow', ms: 40 * 60_000 }); await sleep(500);
    let ph = await phase(A);
    // 낮의 경고 시점(30%)을 지나 끝까지
    await dbg(A, { action: 'skipPhase', ms: Math.round(ph.dur * 0.4) }); await sleep(6000);
    let ri = (await info(A))[0];
    check('생존 낮: 경고·습격 없음 (AI 4명 모두 집)', (await A.evaluate(() => window.__ev.raid.length)) === 0 && ri.raiders === 0 && ri.members.every(m => !m.away), `raiders ${ri.raiders}`);
    // AI 는 자기 땅(12시) 안에만
    const near = await A.evaluate(([cx, cy]) => { let far = 0, n = 0; window.__game.room.state.monsters.forEach((m) => { if (m.kind === 'rv_ai') { n++; if (Math.hypot(m.x - cx, m.y - cy) > 30 * 32) far++; } }); return { n, far }; }, [ri.cx, ri.cy]);
    check('생존: AI 4명은 본진 둘레에만', near.n === 4 && near.far === 0, JSON.stringify(near));
    await dbg(A, { action: 'skipPhase' }); await sleep(4000);
    ph = await phase(A); ri = (await info(A))[0];
    check('생존 밤: 습격 없음', ph.phase === 'night' && (await A.evaluate(() => window.__ev.raid.length)) === 0 && ri.raiders === 0);
    await dbg(A, { action: 'skipPhase' }); await sleep(800);
    // 전초기지: 우리 기지 · 건물에서 멀리
    await dbg(A, { action: 'outpostGrow', key: 'dragon', n: 5 }); await sleep(800);
    let oi = (await oinfo(A))[0];
    const blds = await A.evaluate(() => { const o = []; window.__game.room.state.buildings.forEach((b) => o.push([b.tx, b.ty])); return o; });
    const far = oi.outposts.every(o => Math.hypot(o.x - W / 2, o.y - W / 2) >= 40 * 32 && blds.every(([tx, ty]) => Math.hypot(o.tx - tx, o.ty - ty) >= 16));
    check('생존 악몽: 전초기지는 우리 기지·건물에서 멀리', oi.outposts.length >= 1 && far, JSON.stringify(oi.outposts.map(o => [o.tx, o.ty, Math.round(Math.hypot(o.x - W / 2, o.y - W / 2) / 32), Math.min(...blds.map(([tx, ty]) => Math.round(Math.hypot(o.tx - tx, o.ty - ty))))])) + ' W ' + W);
    // 전초기지를 공격하면 AI 가 지키러 옴
    const op = oi.outposts[0];
    await dbg(A, { action: 'tp', x: Math.round(op.x), y: Math.round(op.y + 6 * 32) }); await sleep(1500); await clean(A);
    oi = (await oinfo(A))[0];
    const flag = oi.outposts[0].flag;
    await dbg(A, { action: 'nuke', amount: 5, id: flag }); await sleep(1200);
    let guard = await ev(A, 'outpostGuard');
    ri = (await info(A))[0];
    check('전초기지를 때리면 AI 2명이 지키러 감', guard.length === 2 && ri.members.filter(m => m.away).length === 2, `${guard.length} / ${ri.members.filter(m => m.away).length}`);
    let gd = 1e9;
    for (let i = 0; i < 40; i++) {
      await dbg(A, { action: 'nuke', amount: 1, id: flag }); await sleep(1000);
      gd = await A.evaluate(([x, y]) => { let d = 1e9; window.__game.room.state.monsters.forEach((m) => { if (m.kind === 'rv_ai') d = Math.min(d, Math.hypot(m.x - x, m.y - y)); }); return d; }, [op.x, op.y]);
      if (gd < 12 * 32) break;
    }
    check('지키는 AI 가 전초기지에 도착', gd < 12 * 32, `${Math.round(gd / 32)}칸`);
    await A.screenshot({ path: OUT + 'outpost_guard.png' });
    // 조용해지면 본진으로 (stayMs 15초)
    await dbg(A, { action: 'tp', x: Math.round(W / 2), y: Math.round(W / 2) }); await sleep(18000);
    ri = (await info(A))[0];
    check('조용해지면 본진으로 돌아감', ri.members.every(m => !m.away), JSON.stringify(ri.members.map(m => m.away)));
    await ctx.close();

    // ───────── 모험 쉬움 · 어려움: 습격도 몬스터 무리도 없음 ─────────
    for (const diff of ['easy', 'hard']) {
      ({ ctx, p: A } = await open(`?debug=1&quick=1&adv=1&diff=${diff}`));
      await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(500);
      await dbg(A, { action: 'god' }); await clean(A);
      await dbg(A, { action: 'rivalGrow', ms: 60 * 60_000 }); await sleep(800);
      const before = await countKind(A, 1);
      // 마을에서 낮을 오래 (예전엔 8분 뒤 첫 습격) — 시간 빨리 감기 대신 낮·밤 몇 번
      for (let i = 0; i < 4; i++) { await dbg(A, { action: 'skipPhase', ms: 3000 }); await sleep(3500); }
      ri = await info(A);
      const raiders = ri.reduce((a, v) => a + v.raiders, 0);
      check(`모험 ${diff}: 경고·습격·몬스터 무리 없음`, (await A.evaluate(() => window.__ev.raid.length)) === 0 && raiders === 0, `raiders ${raiders}`);
      // 전초기지: 마을 건설 구역(48칸) + 영토(16)에서 떨어짐
      for (const v of ri) await dbg(A, { action: 'outpostGrow', key: v.key, n: 3 });
      await sleep(1000);
      oi = await oinfo(A);
      const vill = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const s = window.__game.room.state; return { x: s.villageX ?? 0, y: s.villageY ?? 0 }; });
      const all = oi.flatMap(v => v.outposts);
      const minD = Math.min(...all.map(o => Math.hypot(o.x - vill.x, o.y - vill.y) / 32));
      check(`모험 ${diff}: 전초기지 영토가 우리 마을 건설 구역에 닿지 않음`, all.length > 6 && minD >= 48 + 16, `${all.length}개, 가장 가까운 ${Math.round(minD)}칸`);
      await ctx.close();
    }
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('ERROR', e); fails++;
  } finally {
    await browser.close(); server.kill();
    console.log(fails === 0 ? 'ALL PASS' : `${fails} FAIL`);
  }
})();
