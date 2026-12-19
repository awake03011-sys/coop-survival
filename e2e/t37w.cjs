// 37단계 5: 몬스터가 들어오는 순간 렉 측정 — 혼자 · 악몽 · 생존 7일차
//   재는 때: ① 밤이 시작되는 순간 (첫 무리) ② 대규모 습격이 한꺼번에 들어오는 순간
//   재는 것: 가장 긴 프레임(ms) · 50ms 넘는 프레임 수 · p99 · 그 사이 새로 생긴 몬스터 수 · 한 틱에 가장 많이 들어온 몬스터 수
//   PC 화면 + 폰 화면(아이폰 13, CPU 4배 느리게)
// 사용: node e2e/t37w.cjs [이름표]  → e2e/out/s37/wave_<이름표>.json   (PROFILE=1 이면 습격 순간 함수별 시간도)
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const OUT = E2E.outDir('s37');
const TAG = process.argv[2] || 'now';
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };

/** 프레임 기록 시작 (+ 몬스터가 늘어난 순간 기록) */
const startRec = (p) => p.evaluate(() => {
  window.__frames = [];
  window.__adds = [];
  let last = performance.now();
  let n = window.__game.room.state.monsters.size;
  const loop = (t) => {
    window.__frames.push(t - last);
    last = t;
    const m = window.__game.room.state.monsters.size;
    if (m > n) window.__adds.push(m - n);
    n = m;
    window.__rafId = requestAnimationFrame(loop);
  };
  window.__rafId = requestAnimationFrame(loop);
});
const stopRec = (p) => p.evaluate(() => {
  cancelAnimationFrame(window.__rafId);
  const f = window.__frames.slice(2);
  const s = [...f].sort((a, b) => a - b);
  const r1 = (v) => Math.round(v * 10) / 10;
  return {
    frames: f.length,
    maxMs: r1(s[s.length - 1] ?? 0),
    top3: s.slice(-3).reverse().map(r1),
    over50: f.filter(x => x > 50).length,
    p50: r1(s[Math.floor(s.length / 2)] ?? 0),
    p99: r1(s[Math.floor(s.length * 0.99)] ?? 0),
    added: window.__adds.reduce((a, b) => a + b, 0),
    maxAddFrame: Math.max(0, ...window.__adds),
    monsters: window.__game.room.state.monsters.size,
  };
});

/** 함수별 시간 (자기 시간 · 포함 시간 위 40개) */
async function saveProf(cdp, name) {
  const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map(n => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const self = new Map();
  profile.samples.forEach((id, i) => self.set(id, (self.get(id) || 0) + (profile.timeDeltas[i] || 0)));
  const key = (id) => { const cf = byId.get(id).callFrame; return `${cf.functionName || '(anon)'} ${cf.url.split('/').pop()}:${cf.lineNumber}`; };
  const selfT = new Map(); const total = new Map();
  for (const [id, us] of self) {
    selfT.set(key(id), (selfT.get(key(id)) || 0) + us);
    const seen = new Set();
    for (let c = id; c !== undefined; c = parent.get(c)) { const k = key(c); if (seen.has(k)) continue; seen.add(k); total.set(k, (total.get(k) || 0) + us); }
  }
  const fmt = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, us]) => `${(us / 1000).toFixed(0).padStart(6)}ms ${k}`).join('\n');
  fs.writeFileSync(OUT + `wave_prof_${TAG}_${name}.txt`, '== self ==\n' + fmt(selfT) + '\n== total ==\n' + fmt(total));
}

async function run(browser, screen, port) {
  await E2E.startServer(port, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const opt = screen === 'pc' ? { viewport: { width: 1280, height: 800 } } : { ...devices['iPhone 13'] };
  const ctx = await browser.newContext(opt);
  const A = await ctx.newPage();
  const errors = [];
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  const cdp = await ctx.newCDPSession(A);
  await A.goto(`http://localhost:${port}/?debug=1&quick=1&diff=nightmare`);
  await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await A.evaluate(() => { const r = window.__game.room; r.send('debug', { action: 'safeOff' }); r.send('debug', { action: 'botsOwned', n: 3 }); });
  await sleep(800);
  await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; });
  await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(500); await clean(A);
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'setDay', day: 7 });
  await sleep(1500);
  if (screen !== 'pc') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await sleep(1500);
  // ① 밤 시작 순간 (8초)
  const profN = process.env.PROFILE === 'night';
  if (profN) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 100 }); await cdp.send('Profiler.start'); }
  await startRec(A);
  await dbg(A, { action: 'skipPhase' });
  await sleep(profN ? 2500 : 8000);
  const night = await stopRec(A);
  if (profN) await saveProf(cdp, `night_${screen}`);
  await clean(A);
  // ② 대규모 습격 (경고 6초 → 한꺼번에) — 습격 직전부터 8초
  await dbg(A, { action: 'raid' });
  await sleep(5000);
  if (process.env.PROFILE && !profN) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  await startRec(A);
  await sleep(8000);
  const raid = await stopRec(A);
  if (process.env.PROFILE && !profN) await saveProf(cdp, screen);
  await A.screenshot({ path: OUT + `wave_${TAG}_${screen}.png` });
  await ctx.close();
  return { screen, night, raid, errors: errors.length };
}

(async () => {
  const browser = await chromium.launch();
  const rows = [];
  try {
    rows.push(await run(browser, 'pc', E2E.port(3471)));
    rows.push(await run(browser, 'phone', E2E.port(3472)));
  } finally {
    await browser.close();
  }
  for (const r of rows) console.log(JSON.stringify(r));
  fs.writeFileSync(OUT + `wave_${TAG}.json`, JSON.stringify(rows, null, 2));
  for (const r of rows) {
    check(`${r.screen}: 밤 시작에 몬스터가 들어옴`, r.night.added > 0, `+${r.night.added}`);
    check(`${r.screen}: 습격 몬스터가 들어옴`, r.raid.added > 0, `+${r.raid.added}`);
    check(`${r.screen}: 페이지 오류 없음`, r.errors === 0);
  }
  // 37단계 기준 (고친 뒤): PC 는 습격 순간에도 가장 긴 프레임 100ms 이하
  /* 65단계: 느린 테스트 환경에서는 보통 프레임도 100ms 가 넘어(중간값 약 117ms) 고정 기준을 못 넘음
     → "습격 순간 튀는 프레임이 없음" 을 보통 프레임의 2배(최소 100ms) 이하로 · 한 프레임에 들어오는 몬스터 10마리 이하로 봄 */
  if (TAG !== 'before') {
    const lim = Math.max(100, rows[0].raid.p50 * 2);
    check('PC 습격 순간 가장 긴 프레임 ≤ 보통 프레임의 2배 (최소 100ms)', rows[0].raid.maxMs <= lim, `${rows[0].raid.maxMs}ms (보통 ${rows[0].raid.p50}ms · 기준 ${Math.round(lim)}ms)`);
    check('PC 습격 몬스터를 나눠 내보냄 (한 프레임에 10마리 이하)', rows[0].raid.maxAddFrame <= 10, `최대 ${rows[0].raid.maxAddFrame}마리`);
  }
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
