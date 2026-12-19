// 61단계 ④: 사냥꾼
//   Q 화살 세례 (그대로)
//   X 화살비: 조준한 곳 둘레에 3초 동안 화살 (범위 피해 + 살짝 느려짐) · 쿨 12초
//   R 하늘 사냥: 조준 방향 화면 끝까지 넓은 화살 물결 (큰 피해 + 2초 느려짐, 보스도) · R 다시 눌러 3번까지 (1초 간격) · 쿨 90초
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3613), OUT = E2E.outDir('t61d');
const C = require(E2E.ROOT + '/server/dist/shared/src/data/classes.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];
const meP = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y, dashCharges: m.dashCharges, dashMax: m.dashMax, ultGauge: m.ultGauge, hp: m.hp, maxHp: m.maxHp }; });
const ev = (p, k) => p.evaluate((k) => window.__ev[k] || [], k);

async function open(browser, name, url, cls) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript((name) => {
    if (sessionStorage.getItem('__init')) return;
    sessionStorage.setItem('__init', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
  }, name);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__ev = {};
    const r = window.__game.room;
    for (const t of ['skill', 'skillError', 'shot']) { window.__ev[t] = []; r.onMessage(t, (e) => window.__ev[t].push(e)); }
  });
  await send(p, 'chooseClass', { cls }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await dbg(p, { action: 'bots', on: false });
  return p;
}

const mon = (p, kind) => p.evaluate((kind) => [...window.__game.room.state.monsters.values()].filter(m => m.kind === kind).map(m => ({ hp: m.hp, maxHp: m.maxHp, slowed: m.slowed, x: m.x, y: m.y })), kind);

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  try {
    const h = C.CLASSES.hunter;
    check('데이터: Q 화살 세례 그대로', h.skill.id === 'volley' && h.skill.arrows === 7);
    check('데이터: X 화살비 (3초 · 쿨 12초 · 느려짐)', h.skill2?.id === 'arrow_rain' && h.skill2.durationMs === 3000 && h.skill2.cooldownMs === 12000 && h.skill2.slowMul < 1);
    check('데이터: R 하늘 사냥 (3발 · 1초 · 쿨 90초 · 2초 느려짐)', h.ult?.id === 'sky_hunt' && h.ult.shots === 3 && h.ult.everyMs === 1000 && h.ult.cooldownMs === 90000 && h.ult.slowMs === 2000);

    const url = `http://localhost:${PORT}/?debug=1&quick=1`;
    const A = await open(browser, '사냥이', url, 'hunter');
    await dbg(A, { action: 'god' });

    // ── X 화살비: 내 자리(d=0)에 — 몬스터가 나에게 다가와 둘레 안에 머묾
    await dbg(A, { action: 'spawn', kind: 'slime', dx: 50, dy: 0 });
    await dbg(A, { action: 'spawn', kind: 'slime', dx: -50, dy: 20 });
    await sleep(500);
    const s0 = await mon(A, 'slime');
    await send(A, 'skill2', { ax: 1, ay: 0, d: 0 }); await sleep(700);
    const xe = (await ev(A, 'skill')).find(e => e.skill === 'arrow_rain');
    const s1 = await mon(A, 'slime');
    check('X 화살비: 씀 · 3초 · 자리', !!xe && xe.dur === 3000 && xe.r === 110, JSON.stringify(xe && { dur: xe.dur, r: xe.r }));
    check('화살비 둘레 몬스터 느려짐', s1.length > 0 && s1.every(m => m.slowed), JSON.stringify(s1));
    await A.screenshot({ path: OUT + 'arrow_rain.png' });
    await sleep(2800);
    const s2 = await mon(A, 'slime');
    const lost = s0.reduce((a, m) => a + m.hp, 0) - s2.reduce((a, m) => a + m.hp, 0);
    check('3초 동안 여러 번 범위 피해 (두 마리 합쳐 ≥ 4번치)', lost >= 4 * 9, `${lost} · ${JSON.stringify(s2.map(m => m.hp))}`);
    const nE = (await ev(A, 'skillError')).length;
    await send(A, 'skill2', { ax: 1, ay: 0, d: 0 }); await sleep(300);
    check('화살비 쿨타임 중 거절', (await ev(A, 'skillError')).length > nE);
    await dbg(A, { action: 'nuke', amount: 99999 }); await sleep(300); await dbg(A, { action: 'nuke', amount: 99999 }); await sleep(300);

    // ── R 하늘 사냥: 오른쪽으로 먼 곳까지 (보스 포함)
    await dbg(A, { action: 'spawn', kind: 'troll', dx: 420, dy: 30 });
    await dbg(A, { action: 'spawn', kind: 'golem', dx: 700, dy: -20 });
    await dbg(A, { action: 'spawn', kind: 'slime', dx: 0, dy: 400 }); // 옆쪽은 안 맞음
    await sleep(300);
    const t0 = await mon(A, 'troll'), g0 = await mon(A, 'golem'), side0 = await mon(A, 'slime');
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(150);
    // 바로 다시 누르면 아직 (1초 간격)
    const nE2 = (await ev(A, 'skillError')).length;
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(200);
    const early = (await ev(A, 'skillError')).slice(nE2);
    check('1초 안에 다시 누르면 아직 (메기는 중)', early.length > 0 && /메기는/.test(early[0].reason) && (await ev(A, 'skill')).filter(e => e.skill === 'sky_hunt').length === 1, JSON.stringify(early));
    let ue = (await ev(A, 'skill')).filter(e => e.skill === 'sky_hunt');
    const t1 = await mon(A, 'troll'), g1 = await mon(A, 'golem'), side1 = await mon(A, 'slime');
    check('R 하늘 사냥 첫 발: 남은 2발', ue.length === 1 && ue[0].left === 2 && ue[0].cooldownMs === 90000, JSON.stringify(ue.map(e => [e.left, e.cooldownMs])));
    check('멀리 있는 몹 큰 피해 + 느려짐', t1[0] && t1[0].hp <= t0[0].hp - 50 && t1[0].slowed, JSON.stringify({ t0: t0[0]?.hp, t1: t1[0] }));
    check('보스에게도 피해 + 느려짐', g1[0] && g1[0].hp < g0[0].hp && g1[0].slowed, JSON.stringify({ g0: g0[0]?.hp, g1: g1[0] }));
    check('옆쪽 몹은 안 맞음', side1[0] && side1[0].hp === side0[0].hp, JSON.stringify({ side0: side0[0]?.hp, side1: side1[0]?.hp }));
    await sleep(600);
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(150);
    await A.screenshot({ path: OUT + 'sky_hunt.png' });
    await sleep(900);
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(300);
    ue = (await ev(A, 'skill')).filter(e => e.skill === 'sky_hunt');
    check('R 을 다시 눌러 3발까지', ue.length === 3 && ue[1].left === 1 && ue[2].left === 0 && ue[2].cooldownMs > 85000, JSON.stringify(ue.map(e => [e.left, e.cooldownMs])));
    const shots = (await ev(A, 'shot')).filter(s => s.kind === 'sky');
    check('화살 물결 3번 (sky)', shots.length === 3 && shots.every(s => Math.hypot(s.x2 - s.x1, s.y2 - s.y1) >= 880), `${shots.length}`);
    const nE3 = (await ev(A, 'skillError')).length;
    await sleep(1000);
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(300);
    const er = (await ev(A, 'skillError')).slice(nE3);
    check('3발 다 쏘면 쿨타임 (90초)', er.length === 1 && /초 뒤/.test(er[0].reason), JSON.stringify(er));
    const btn = await A.evaluate(() => document.getElementById('btn-ult')?.textContent || '');
    check('궁극기 버튼', btn.includes('🦅'), btn);
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
