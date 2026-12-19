// 70단계 3: 수호자 보스 세기
//  - 맵 난이도별 수호자 피해 배율 (보통 ×1 · 어려움 ×1.4 · 악몽 ×1.9 · 헬 ×2.6 — 맵 배율에 곱함)
//  - 지속 피해(불 고리 · 독 웅덩이)는 0.5초마다 난이도별 고정값 (쉬움 2 · 보통 4 · 어려움 7 · 악몽 11 · 헬 15) · 방어력에 줄지 않음
//  - 운영자 [수호자 독 웅덩이 밟기]
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3702), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t70b');
const D = E2E.ROOT + '/server/dist/shared/src/';
const DF = require(D + 'data/difficulty.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 5000 });
  return p.evaluate(() => window.__ar);
}
async function bossDive(p) {
  await dbg(p, { action: 'nuke' }); await sleep(300);
  await dbg(p, { action: 'spawn', kind: 'fire_guardian', dx: 500, dy: 0 }); await sleep(400);
  await p.evaluate(() => (window.__bi = null));
  await dbg(p, { action: 'bossInfo' });
  await p.waitForFunction(() => window.__bi, null, { timeout: 4000 });
  const bi = await p.evaluate(() => window.__bi.find(b => b.kind === 'fire_guardian'));
  await dbg(p, { action: 'nuke' }); await sleep(200);
  return bi;
}
/** 독 웅덩이를 밟고 2초 동안 체력이 줄어든 크기들 */
async function dotTicks(p) {
  await dbg(p, { action: 'heal' }); await sleep(150);
  await p.evaluate(() => {
    const r = window.__game.room; const me = r.state.players.get(r.sessionId);
    window.__drops = []; let last = me.hp;
    window.__iv = setInterval(() => { if (me.hp < last) window.__drops.push(last - me.hp); last = me.hp; }, 30);
  });
  const ar = await admin(p, 'guardDot');
  await sleep(2300);
  const drops = await p.evaluate(() => { clearInterval(window.__iv); return window.__drops; });
  return { ar, drops };
}

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const GD = DF.GUARDIAN_DIFF, DOT = DF.GUARDIAN_DOT;
    check('데이터: 수호자 피해 배율 보통 1 · 어려움 1.4 · 악몽 1.9 · 헬 2.6', GD.normal.damageMul === 1 && GD.hard.damageMul === 1.4 && GD.nightmare.damageMul === 1.9 && GD.hell.damageMul === 2.6);
    check('데이터: 지속 피해 쉬움 2 · 보통 4 · 어려움 7 · 악몽 11 · 헬 15', DOT.easy === 2 && DOT.normal === 4 && DOT.hard === 7 && DOT.nightmare === 11 && DOT.hell >= 15, JSON.stringify(DOT));
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p.goto(BASE + '?debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(700);
    await dbg(p, { action: 'bots', on: false });
    await p.evaluate(() => {
      window.__ar = null; window.__bi = null;
      const r = window.__game.room;
      r.onMessage('adminResult', (e) => (window.__ar = e));
      r.onMessage('bossInfo', (e) => (window.__bi = e));
    });
    await send(p, 'adminLogin', { key: KEY }); await sleep(400);
    await dbg(p, { action: 'safeOff' });
    // 방어력 크게: 강철 피부 4 (-40%) + 레벨 (전사 고정 방어력)
    await dbg(p, { action: 'setPerk', id: 'iron_skin', n: 4 });
    await dbg(p, { action: 'xp', n: 20000 }); await sleep(600);
    // ── 보통 ──
    const bn = await bossDive(p);
    const tn = await dotTicks(p);
    check('보통: 독 웅덩이 0.5초마다 4 (방어력이 있어도 · 같은 순간 자연 회복 1 은 빼고 봄)', tn.drops.length >= 3 && Math.max(...tn.drops) === DOT.normal && Math.min(...tn.drops) >= DOT.normal - 1, `${JSON.stringify(tn.drops)} · ${tn.ar.text}`);
    await p.screenshot({ path: OUT + 'dot_normal.png' });
    // ── 헬 ──
    const r = await admin(p, 'setDiff', { d: 'hell' });
    check('(헬로 바꿈)', r.ok, r.text);
    await dbg(p, { action: 'safeOff' });
    const bh = await bossDive(p);
    const want = DF.GAME_DIFFICULTIES.hell.damageMul * GD.hell.damageMul;
    const ratio = bh.patterns[0] / bn.patterns[0];
    check(`헬 수호자 기술 피해 = 보통 × ${want.toFixed(2)} (맵 2.1 × 수호자 2.6)`, Math.abs(ratio - want) < 0.05, `보통 ${bn.patterns[0]} → 헬 ${bh.patterns[0]} (×${ratio.toFixed(2)})`);
    check('헬 몸통 피해도 같은 배율', Math.abs(bh.damage / bn.damage - want) < 0.1, `${bn.damage} → ${bh.damage}`);
    const th = await dotTicks(p);
    check('헬: 독 웅덩이 0.5초마다 15', th.drops.length >= 3 && Math.max(...th.drops) === DOT.hell && Math.min(...th.drops) >= DOT.hell - 1, `${JSON.stringify(th.drops)} · ${th.ar.text}`);
    check('운영자 결과에 난이도 · 피해 배율', /헬/.test(th.ar.text) && Math.abs(th.ar.mul - want) < 0.01, th.ar.text);
    // ── 수호자가 아닌 보스 웅덩이는 예전 그대로 (dps) — 데이터로만 확인
    check('운영자 창에 [수호자 독 웅덩이 밟기]', await p.evaluate(() => !!document.querySelector('[data-op="guardDot"]')));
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
