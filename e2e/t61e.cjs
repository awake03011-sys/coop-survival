// 61단계 ⑤: 전사
//   Q 가시 함성 강화: 끌어오기 + 받는 피해 -50% + 5초 동안 이동 속도 +30% · 쿨 15초
//   E 회오리 베기 강화: 조금 넓게 · 빠르게 두 번 (2타) · 쿨 3.5초 · 연속으로 맞히면 쿨타임이 조금씩 줄어듦
//   R 거인의 분노: 20초 · 몸이 커짐 · 최대 체력 +50% · 주변 계속 피해 · 근접 ×1.5 · 쿨 2분
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3614), OUT = E2E.outDir('t61e');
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

const mon = (p, kind) => p.evaluate((kind) => [...window.__game.room.state.monsters.values()].filter(m => m.kind === kind).map(m => ({ hp: m.hp, maxHp: m.maxHp })), kind);
const pl = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { hp: m.hp, maxHp: m.maxHp, paint: m.paint, giant: m.giant }; });

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  try {
    const w = C.CLASSES.warrior;
    check('데이터: Q 가시 함성 (피해 -50% · 속도 +30% · 쿨 15초)', w.skill.id === 'thorn_roar' && w.skill.takenMul === 0.5 && w.skill.speedMul === 1.3 && w.skill.cooldownMs === 15000);
    check('데이터: E 회오리 베기 (2타 · 쿨 3.5초 · 넓게)', w.skill2?.id === 'whirlwind' && w.skill2.hits === 2 && w.skill2.cooldownMs === 3500 && w.skill2.radius > 80 && w.skill2.cdCut > 0);
    check('데이터: R 거인의 분노 (20초 · 체력 ×1.5 · 근접 ×1.5 · 쿨 2분)', w.ult?.id === 'giant_rage' && w.ult.durationMs === 20000 && w.ult.hpMul === 1.5 && w.ult.meleeMul === 1.5 && w.ult.cooldownMs === 120000 && w.ult.auraDamage > 0);

    const url = `http://localhost:${PORT}/?debug=1&quick=1`;
    const A = await open(browser, '전사', url, 'warrior');

    // ── Q 가시 함성: 질주 비트(128)로 속도 +30%
    await send(A, 'skill', { ax: 1, ay: 0 }); await sleep(300);
    const qe = (await ev(A, 'skill')).find(e => e.skill === 'thorn_roar');
    let me = await pl(A);
    check('Q 가시 함성: Q 칸 · 이동 속도 +30% (질주)', !!qe && qe.slot === 1 && (me.paint & 128) !== 0, JSON.stringify({ slot: qe?.slot, paint: me.paint }));
    await sleep(5300);
    me = await pl(A);
    check('5초 뒤 속도 원래대로', (me.paint & 128) === 0, `${me.paint}`);

    // ── E 회오리 베기: 2타 · 연속 명중이면 쿨타임 줄어듦
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'spawn', kind: 'troll', dx: 45, dy: 0 });
    await dbg(A, { action: 'spawn', kind: 'troll', dx: -45, dy: 10 });
    await sleep(400);
    const t0 = await mon(A, 'troll');
    await send(A, 'skill2', { ax: 1, ay: 0 }); await sleep(500);
    const t1 = await mon(A, 'troll');
    const dmg1 = t0.reduce((a, m) => a + m.hp, 0) - t1.reduce((a, m) => a + m.hp, 0);
    const x1 = (await ev(A, 'skill')).filter(e => e.skill === 'whirlwind');
    check('E 회오리 베기: E 칸 · 두 번 베기 (두 마리 × 2타)', x1.length === 1 && x1[0].slot === 2 && dmg1 >= 4 * w.skill2.damage, `${dmg1} · ${JSON.stringify(t1)}`);
    await A.screenshot({ path: OUT + 'whirlwind.png' });
    const cds = [x1[0].cooldownMs];
    for (let i = 0; i < 2; i++) {
      await A.waitForFunction(() => window.__game.game.scene.getScene('game').skill2ReadyAt <= performance.now(), null, { timeout: 6000, polling: 50 }).catch(() => {});
      await sleep(250);
      await send(A, 'skill2', { ax: 1, ay: 0 }); await sleep(300);
      const xs = (await ev(A, 'skill')).filter(e => e.skill === 'whirlwind');
      cds.push(xs[xs.length - 1].cooldownMs);
    }
    check('연속으로 맞히면 쿨타임이 조금씩 줄어듦', cds[0] === 3500 && cds[1] < cds[0] && cds[2] < cds[1], JSON.stringify(cds));
    await dbg(A, { action: 'nuke', amount: 99999 }); await sleep(300);

    // ── R 거인의 분노
    const before = await pl(A);
    await dbg(A, { action: 'spawn', kind: 'troll', dx: 60, dy: 0 }); await sleep(300);
    const a0 = await mon(A, 'troll');
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(400);
    const ue = (await ev(A, 'skill')).find(e => e.skill === 'giant_rage');
    me = await pl(A);
    check('R 거인의 분노: 최대 체력 +50% · 늘어난 만큼 채움 · 커짐', !!ue && ue.cooldownMs === 120000 && me.maxHp === Math.round(before.maxHp * 1.5) && me.hp >= before.hp + (me.maxHp - before.maxHp) - 1 && me.giant, JSON.stringify({ before, me }));
    const look = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = g.players.get(window.__game.room.sessionId); return v ? { s: v.body.scale, base: v.spec.scale } : null; });
    await sleep(600);
    const look2 = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = g.players.get(window.__game.room.sessionId); return v ? v.body.scale / v.spec.scale : 0; });
    check('화면: 몸이 커짐 (×1.3 이상)', look2 >= 1.3, `${JSON.stringify(look)} → ${look2}`);
    // 64단계: 켜져 있는 동안 피해 범위 오라 (주황·금빛)
    const aura = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = g.players.get(window.__game.room.sessionId); return v ? v.giantAuraOn : null; });
    check('화면: 거인의 분노 피해 범위 오라가 보임', aura === true, `${aura}`);
    await A.screenshot({ path: OUT + 'giant.png' });
    await sleep(1200);
    const a1 = await mon(A, 'troll');
    check('주변 적에게 계속 피해 (가만히 있어도)', a1[0] && a1[0].hp <= a0[0].hp - 2 * w.ult.auraDamage, JSON.stringify({ a0, a1 }));
    await sleep(20000 - 2200 + 600);
    me = await pl(A);
    check('20초 뒤 원래대로 (최대 체력 · 크기)', !me.giant && me.maxHp === before.maxHp && me.hp <= me.maxHp, JSON.stringify(me));
    await sleep(600);
    const look3 = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = g.players.get(window.__game.room.sessionId); return v ? v.body.scale / v.spec.scale : 0; });
    check('화면: 몸 크기 원래대로', Math.abs(look3 - 1) < 0.05, `${look3}`);
    const aura2 = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = g.players.get(window.__game.room.sessionId); return v ? v.giantAuraOn : null; });
    check('화면: 끝나면 오라도 사라짐', aura2 === false, `${aura2}`);
    const nE = (await ev(A, 'skillError')).length;
    await send(A, 'ult', { ax: 1, ay: 0 }); await sleep(300);
    check('쿨타임 2분 중 거절', (await ev(A, 'skillError')).length > nE);
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
