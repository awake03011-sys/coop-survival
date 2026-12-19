// 36단계 1: 렉 측정 — 혼자 · 악몽 · 생존 7일차 밤 (봇 3 · 포탑 20 · 성벽 다수 · 밤 몬스터)
// 재는 것: PC FPS · 폰 FPS(아이폰 13 화면, CPU 4배 느리게) · 서버 틱(ms) · 받은 데이터(KB/s · 패치 크기) · 그리는 것 수
// 사용: node e2e/t36p.cjs [이름표]  → e2e/out/s36/perf_<이름표>.json 에 저장
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const OUT = E2E.outDir('s36');
const TAG = process.argv[2] || 'now';
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const T = 32;

/** 한 장면 재기 (새 서버 · 새 방) */
async function run(browser, screen, port) {
  await E2E.startServer(port, { DEBUG_COMMANDS: '1' });
  const BASE = `http://localhost:${port}/`;
  const opt = screen === 'pc' ? { viewport: { width: 1280, height: 800 } } : { ...devices['iPhone 13'] };
  const ctx = await browser.newContext(opt);
  const A = await ctx.newPage();
  const errors = [];
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  // 그리기 호출 수 (프레임당)
  await A.addInitScript(() => {
    window.__dc = 0;
    for (const P of [WebGLRenderingContext.prototype, window.WebGL2RenderingContext?.prototype].filter(Boolean)) {
      for (const fn of ['drawArrays', 'drawElements']) { const o = P[fn]; P[fn] = function (...a) { window.__dc++; return o.apply(this, a); }; }
    }
  });
  const cdp = await ctx.newCDPSession(A);
  await cdp.send('Network.enable');
  await cdp.send('Performance.enable');
  const net = { bytes: 0, msgs: 0, big: 0, patchBytes: 0, patches: 0 };
  let counting = false;
  cdp.on('Network.webSocketFrameReceived', (e) => {
    if (!counting) return;
    const f = e.response;
    const n = f.opcode === 2 ? Math.floor(f.payloadData.length * 3 / 4) : f.payloadData.length;
    net.bytes += n; net.msgs++;
    if (n > net.big) net.big = n;
    // Colyseus 상태 패치 = 첫 바이트 15 (ROOM_STATE_PATCH)
    if (f.opcode === 2) {
      const b0 = Buffer.from(f.payloadData.slice(0, 4), 'base64')[0];
      if (b0 === 15) { net.patchBytes += n; net.patches++; }
    }
  });
  await A.goto(BASE + '?debug=1&quick=1&diff=nightmare');
  await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await A.evaluate(() => { const r = window.__game.room; window.__perf = null; r.onMessage('perf', (e) => (window.__perf = e)); r.send('debug', { action: 'safeOff' }); r.send('debug', { action: 'botsOwned', n: 3 }); r.send('debug', { action: 'botUnlock' }); });
  await sleep(800);
  await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; });
  await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(500); await clean(A);
  await dbg(A, { action: 'god' });
  const diff = await A.evaluate(() => window.__game.room.state.difficulty);
  // 본진 둘레: 성벽 고리(반지름 9칸) · 포탑 20 · 조명 8 · 창고·작업대 등
  const base = await A.evaluate(() => ({ bx: window.__game.room.state.bots.bx, by: window.__game.room.state.bots.by }));
  const puts = [];
  for (let a = 0; a < 360; a += 5) {
    const tx = Math.round(base.bx + Math.cos(a * Math.PI / 180) * 9), ty = Math.round(base.by + Math.sin(a * Math.PI / 180) * 9);
    puts.push({ kind: a % 30 === 0 ? 'stone_wall' : 'wood_wall', tx, ty });
  }
  const tur = ['arrow_turret', 'cannon_turret', 'magic_turret', 'flame_turret', 'frost_turret'];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    puts.push({ kind: tur[i % tur.length], tx: Math.round(base.bx + Math.cos(a) * 6), ty: Math.round(base.by + Math.sin(a) * 6) });
  }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; puts.push({ kind: i % 2 ? 'campfire' : 'lamp_tower', tx: Math.round(base.bx + Math.cos(a) * 3.5), ty: Math.round(base.by + Math.sin(a) * 3.5) }); }
  for (const [k, dx, dy] of [['workbench', 2, -2], ['furnace', -2, 2], ['storage', 2, 2], ['farm', -3, -3]]) puts.push({ kind: k, tx: base.bx + dx, ty: base.by + dy });
  for (const p of puts) await dbg(A, { action: 'putBuilding', ...p });
  await sleep(500);
  const nb = await A.evaluate(() => window.__game.room.state.buildings.size);
  // 7일차 밤으로
  await dbg(A, { action: 'tp', x: (base.bx + 0.5) * T, y: (base.by + 1.5) * T });
  await dbg(A, { action: 'setDay', day: 7 });
  await dbg(A, { action: 'skipPhase' });
  await sleep(1500);
  const phase = await A.evaluate(() => window.__game.room.state.phase);
  if (screen !== 'pc') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  // 밤 몬스터가 몰려올 때까지 25초
  await sleep(25000);
  // ── 10초 재기 ──
  const m0 = await cdp.send('Performance.getMetrics');
  if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  counting = true;
  await A.evaluate(() => {
    window.__dc0 = window.__dc;
    window.__frames = [];
    let last = performance.now();
    const loop = (t) => { window.__frames.push(t - last); last = t; if (window.__frames.length < 100000) window.__rafId = requestAnimationFrame(loop); };
    window.__rafId = requestAnimationFrame(loop);
  });
  await sleep(10000);
  counting = false;
  const m1 = await cdp.send('Performance.getMetrics');
  if (process.env.PROFILE) {
    // 함수별 자기 시간 (가장 무거운 30개)
    const { profile } = await cdp.send('Profiler.stop');
    const dt = new Map();
    const ts = profile.timeDeltas; const byId = new Map(profile.nodes.map(n => [n.id, n]));
    const self = new Map();
    profile.samples.forEach((id, i) => self.set(id, (self.get(id) || 0) + (ts[i] || 0)));
    for (const [id, us] of self) { const n = byId.get(id); const cf = n.callFrame; const k = `${cf.functionName || '(anon)'} ${cf.url.split('/').pop()}:${cf.lineNumber}`; dt.set(k, (dt.get(k) || 0) + us); }
    const top = [...dt].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, us]) => `${(us / 1000).toFixed(0).padStart(6)}ms ${k}`);
    fs.writeFileSync(OUT + `prof_${TAG}_${screen}.txt`, top.join('\n'));
  }
  await dbg(A, { action: 'perf' }); await sleep(400);
  const r = await A.evaluate(() => {
    cancelAnimationFrame(window.__rafId);
    const f = window.__frames.slice(1).sort((a, b) => a - b);
    const g = window.__game.game.scene.getScene('game');
    const s = window.__game.room.state;
    let vis = 0, all = 0, texts = 0, visTexts = 0;
    const walk = (list) => { for (const o of list) { all++; const v = o.visible !== false && (o.alpha ?? 1) > 0; if (v) vis++; if (o.type === 'Text') { texts++; if (v) visTexts++; } if (o.list) walk(o.list); } };
    walk(g.children.list);
    // 무엇을 그리나 (보이는 것: 종류별 · 화면 안/밖)
    const v = g.cameras.main.worldView;
    const kinds = {};
    const walk2 = (list, px, py) => { for (const o of list) { if (o.visible === false || (o.alpha ?? 1) <= 0) continue; const x = (o.x ?? 0) + px, y = (o.y ?? 0) + py; if (o.list) { walk2(o.list, x, y); continue; } const k = (o.type || '?') + ':' + (o.texture?.key ?? ''); const inV = o.scrollFactorX === 0 || (x > v.x - 64 && x < v.right + 64 && y > v.y - 64 && y < v.bottom + 64); const e = (kinds[k] ||= [0, 0]); e[inV ? 0 : 1]++; } };
    walk2(g.children.list, 0, 0);
    const tx = []; const walk3 = (list) => { for (const o of list) { if (o.visible === false) continue; if (o.list) walk3(o.list); else if (o.type === 'Text' || o.type === 'BitmapText') tx.push(o.text); } }; walk3(g.children.list);
    window.__texts = tx;
    window.__kinds = Object.entries(kinds).sort((a, b) => (b[1][0] + b[1][1]) - (a[1][0] + a[1][1])).slice(0, 40);
    return { lod: g.lodStats, far: null, dcPerFrame: Math.round((window.__dc - window.__dc0) / Math.max(1, window.__frames.length)), kinds: window.__kinds, frames: f.length, p50: f[Math.floor(f.length / 2)], p95: f[Math.floor(f.length * 0.95)], perf: window.__perf, monsters: s.monsters.size, bots: s.bots.list.size, objs: all, visObjs: vis, texts, visTexts, phase: s.phase, day: s.day };
  });
  if (process.env.KINDS) console.log(screen, 'KINDS', JSON.stringify(r.kinds), 'TEXTS', JSON.stringify(await A.evaluate(() => window.__texts)));
  const met = (m, n) => m.metrics.find(x => x.name === n)?.value ?? 0;
  const row = {
    screen, diff, phase, day: r.day, buildings: nb, monsters: r.monsters, bots: r.bots,
    fps: Math.round(r.frames / 10 * 10) / 10, p50: Math.round(r.p50 * 10) / 10, p95: Math.round(r.p95 * 10) / 10,
    scriptMsPerS: Math.round((met(m1, 'ScriptDuration') - met(m0, 'ScriptDuration')) * 100),
    tickAvg: r.perf?.avgMs, tickMax: r.perf?.maxMs,
    netKBps: Math.round(net.bytes / 10 / 102.4) / 10, msgsPerS: Math.round(net.msgs / 10), patchAvgB: Math.round(net.patchBytes / Math.max(1, net.patches)), patchesPerS: Math.round(net.patches / 10), bigMsgB: net.big,
    drawCalls: r.dcPerFrame, lod: r.lod, objs: r.objs, visObjs: r.visObjs, texts: r.texts, visTexts: r.visTexts, errors: errors.length,
  };
  await A.screenshot({ path: OUT + `perf_${TAG}_${screen}.png` });
  await ctx.close();
  return row;
}

(async () => {
  const browser = await chromium.launch();
  const rows = [];
  try {
    rows.push(await run(browser, 'pc', E2E.port(3366)));
    rows.push(await run(browser, 'phone', E2E.port(3367)));
    for (const r of rows) console.log('ROW', JSON.stringify(r));
    fs.writeFileSync(OUT + `perf_${TAG}.json`, JSON.stringify(rows, null, 1));
    for (const r of rows) {
      check(`${r.screen}: 악몽 7일차 밤 재현 (몬스터 ${r.monsters} · 건물 ${r.buildings} · 봇 ${r.bots})`, r.diff === 'nightmare' && r.phase === 'night' && r.day === 7 && r.bots === 3 && r.monsters > 30, JSON.stringify({ phase: r.phase, day: r.day }));
      check(`${r.screen}: 서버 틱 여유 (평균 < 25ms)`, r.tickAvg !== undefined && r.tickAvg < 25, `${r.tickAvg}ms / 최대 ${r.tickMax}ms`);
      check(`${r.screen}: 페이지 오류 없음`, r.errors === 0);
    }
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e.message);
  } finally {
    await browser.close();
    console.log(fails === 0 ? 'ALL PASS' : `FAILS=${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
