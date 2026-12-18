// 46단계: 서버 렉 측정 — 실제 기록과 같은 상황 (생존 · 악몽 · 4일차 밤 · 혼자 · 건물 약 150 · 봇 4 · 몬스터 약 290)
// 재는 것: 서버 틱 평균·최대·p95·p99 · 50ms 넘은 틱 · 틱 사이 간격 · GC · 부분별(몬스터 AI·이동·길찾기·충돌·포탑·봇·건물·보스·상태 보내기·저장)
// 사용: node e2e/t46p.cjs [이름표] [초=30]  → e2e/out/s46/perf_<이름표>.json
//      (e2e/run.sh t46p 로 돌리면 검사: 평균 < 10ms · 최대 < 50ms — 이 컴퓨터 기준)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const OUT = E2E.outDir('s46');
const TAG = process.argv[2] || 'now';
const SECS = Number(process.argv[3]) || 30;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const parts = async (p) => { await p.evaluate(() => (window.__pp = null)); await dbg(p, { action: 'perfParts' }); await p.waitForFunction(() => window.__pp, null, { timeout: 5000 }); return p.evaluate(() => window.__pp); };

(async () => {
  const port = E2E.port(3462);
  const srv = await E2E.startServer(port, { DEBUG_COMMANDS: '1' });
  // CPU_LIMIT=30 → 서버를 코어 30% 로 묶어 느린 무료 서버(Render)를 흉내 (cpulimit 필요)
  if (process.env.CPU_LIMIT) {
    const lim = require('child_process').spawn('cpulimit', ['-p', String(srv.pid), '-l', process.env.CPU_LIMIT, '-z'], { stdio: 'ignore' });
    lim.on('error', () => console.log('cpulimit 없음 → 제한 없이 잰다'));
    process.on('exit', () => { try { lim.kill(); } catch {} });
  }
  const browser = await chromium.launch();
  let result = null;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const A = await ctx.newPage();
    const errors = [];
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    // 받은 데이터 (상태 패치 = 첫 바이트 15)
    const cdp = await ctx.newCDPSession(A);
    await cdp.send('Network.enable');
    var net = { bytes: 0, patchBytes: 0, patches: 0, on: false };
    cdp.on('Network.webSocketFrameReceived', (e) => {
      if (!net.on) return;
      const f = e.response;
      const n = f.opcode === 2 ? Math.floor(f.payloadData.length * 3 / 4) : f.payloadData.length;
      net.bytes += n;
      if (f.opcode === 2 && Buffer.from(f.payloadData.slice(0, 4), 'base64')[0] === 15) { net.patchBytes += n; net.patches++; }
    });
    await A.goto(`http://localhost:${port}/?debug=1&quick=1&diff=nightmare`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await A.evaluate(() => {
      const r = window.__game.room;
      r.onMessage('perfParts', (e) => (window.__pp = e));
      window.__pings = [];
      r.onMessage('pong', (e) => window.__pings.push(performance.now() - e.t));
      r.send('debug', { action: 'safeOff' }); r.send('debug', { action: 'botsOwned', n: 2 }); r.send('debug', { action: 'botUnlock' });
    });
    await sleep(800);
    await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; });
    await send(A, 'chooseClass', { cls: 'unicorn' }); await sleep(500); await clean(A);
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'bldGod' });
    const diff = await A.evaluate(() => window.__game.room.state.difficulty);
    // 본진 둘레: 성벽 두 겹 · 포탑 24 · 조명 8 · 작업 건물
    const base = await A.evaluate(() => ({ bx: window.__game.room.state.bots.bx, by: window.__game.room.state.bots.by }));
    const puts = [];
    const ring = (r, step, kindOf) => { const seen = new Set(); for (let a = 0; a < 360; a += step) { const tx = Math.round(base.bx + Math.cos(a * Math.PI / 180) * r), ty = Math.round(base.by + Math.sin(a * Math.PI / 180) * r); const k = `${tx},${ty}`; if (seen.has(k)) continue; seen.add(k); puts.push({ kind: kindOf(a), tx, ty }); } };
    ring(9, 5, (a) => a % 30 === 0 ? 'stone_wall' : 'wood_wall');
    ring(12, 5.5, () => 'stone_wall');
    const tur = ['arrow_turret', 'cannon_turret', 'magic_turret', 'flame_turret', 'frost_turret'];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; puts.push({ kind: tur[i % tur.length], tx: Math.round(base.bx + Math.cos(a) * 6.5), ty: Math.round(base.by + Math.sin(a) * 6.5) }); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; puts.push({ kind: i % 2 ? 'campfire' : 'lamp_tower', tx: Math.round(base.bx + Math.cos(a) * 3.5), ty: Math.round(base.by + Math.sin(a) * 3.5) }); }
    for (const [k, dx, dy] of [['workbench', 2, -2], ['furnace', -2, 2], ['storage', 2, 2], ['farm', -3, -3], ['storage', -2, -1], ['bed', 1, 0]]) puts.push({ kind: k, tx: base.bx + dx, ty: base.by + dy });
    for (const p of puts) await dbg(A, { action: 'putBuilding', ...p });
    await sleep(500);
    const nb = await A.evaluate(() => window.__game.room.state.buildings.size);
    await dbg(A, { action: 'tp', x: (base.bx + 0.5) * 32, y: (base.by + 1.5) * 32 });
    await dbg(A, { action: 'setDay', day: 4 });
    await dbg(A, { action: 'skipPhase' });
    // 밤 몬스터가 나오는 동안 20초 · 그다음 290마리까지 채움 (멀리 화면 밖 링) + 보스 둘
    await sleep(20000);
    const have = await A.evaluate(() => window.__game.room.state.monsters.size);
    const kinds = ['zombie', 'wolf', 'skeleton', 'spider', 'troll', 'slime'];
    let need = Math.max(0, 270 - have);
    for (const k of kinds) { const n = Math.ceil(need / kinds.length); if (n > 1) await dbg(A, { action: 'spawn', kind: k, n }); }
    await dbg(A, { action: 'spawn', kind: 'fire_guardian', dx: 1400, dy: 200 });
    await dbg(A, { action: 'spawn', kind: 'golem', dx: -1300, dy: -300 });
    await sleep(3000);
    // ── 재기 ──
    await dbg(A, { action: 'perfParts', reset: true });
    const pinger = setInterval(() => A.evaluate(() => window.__game.room.send('ping', { t: performance.now() })).catch(() => {}), 1000);
    const samples = [];
    net.on = true;
    for (let s = 0; s < SECS; s += 5) { await sleep(5000); samples.push(await A.evaluate(() => ({ m: window.__game.room.state.monsters.size }))); }
    clearInterval(pinger);
    net.on = false;
    const pp = await parts(A);
    // 저장 한 번 (틱 밖 · 따로 잼)
    await dbg(A, { action: 'saveNow' }); await sleep(2500);
    const pp2 = await parts(A);
    const save = Object.fromEntries(pp2.parts.filter(p => p.k.startsWith('save')).map(p => [p.k, p.max]));
    const pings = await A.evaluate(() => window.__pings);
    const st = await A.evaluate(() => { const s = window.__game.room.state; return { phase: s.phase, day: s.day, m: s.monsters.size, bots: s.bots.list.size }; });
    result = { tag: TAG, diff, ...st, buildingsAtStart: nb, monstersDuring: samples.map(x => x.m), ...pp, save, gapAfterSave: pp2.gapMax, netKBps: Math.round(net.bytes / SECS / 102.4) / 10, patchAvgB: Math.round(net.patchBytes / Math.max(1, net.patches)), pingAvg: Math.round(pings.reduce((a, b) => a + b, 0) / Math.max(1, pings.length)), pingMax: Math.round(Math.max(0, ...pings)), errors: errors.length };
    fs.writeFileSync(OUT + `perf_${TAG}.json`, JSON.stringify(result, null, 1));
    console.log('RESULT', JSON.stringify({ ...result, parts: undefined }));
    console.log('부분별 (틱마다 평균 ms / 최대 ms / 부른 수)');
    for (const p of result.parts) console.log(`  ${p.k.padEnd(16)} ${String(p.avg).padStart(7)} ${String(p.max).padStart(8)} ${String(p.calls).padStart(8)}`);
    check(`재현: 악몽 ${st.day}일차 ${st.phase} · 건물 ${nb} · 봇 ${st.bots} · 몬스터 ${Math.min(...samples.map(x => x.m))}~${Math.max(...samples.map(x => x.m))}`, diff === 'nightmare' && st.phase === 'night' && st.day === 4 && st.bots === 4 && nb >= 140 && Math.min(...samples.map(x => x.m)) >= 250);
    check('서버 틱 평균 10ms 이하 (이 컴퓨터)', pp.tickAvg <= 10, `${pp.tickAvg}ms`);
    check('서버 틱 최대 50ms 이하 (이 컴퓨터)', pp.tickMax <= 50, `${pp.tickMax}ms`);
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e.message);
  } finally {
    await browser.close();
    console.log(fails === 0 ? '✅ 모두 통과' : `❌ ${fails}개 실패`);
    process.exit(fails ? 1 : 0);
  }
})();
