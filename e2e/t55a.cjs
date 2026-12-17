// 55단계 (1·2): 제단 불꽃 빛 안 밤 패널티 버그 · 제단 체력과 몹이 노리는 순서
//   ① 제단 불꽃 가장자리 안쪽은 패널티 없음 · 바깥쪽은 패널티 (서버 dark 값, 1일차 · 15일차)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3455, OUT = E2E.outDir('t55a');
const C = require(E2E.ROOT + '/server/dist/shared/src/constants.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const waitFor = async (fn, ms = 10000, step = 200) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } };

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1200', NIGHT_SECONDS: '1200' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(A);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'safeOff' }); await dbg(A, { action: 'bots', on: false });
    const g = (fn, arg) => A.evaluate(fn, arg);
    const me = () => g(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y, dark: q.dark }; });

    // ══ ① 제단 불꽃 빛 안 밤 패널티 ══
    for (let i = 0; i < 5 && (await g(() => window.__game.room.state.phase)) !== 'night'; i++) { await dbg(A, { action: 'skipPhase' }); await sleep(700); }
    await dbg(A, { action: 'nuke' });
    const AL = C.ALTAR;
    // 위쪽 비스듬히 (다른 불빛이 닿지 않는 쪽)
    const at = (d) => ({ x: AL.x + d * 0.6, y: AL.y - d * 0.8 });
    const darkAt = async (d) => { const p = at(d); await dbg(A, { action: 'tp', x: p.x, y: p.y }); await sleep(600); return (await me()).dark; };
    for (const day of [1, 15]) {
      await dbg(A, { action: 'setDay', day }); await sleep(300);
      const r = C.altarFlameRadius(day) * C.DARKNESS.lightMul;
      const inside = await darkAt(r - 12), outside = await darkAt(r + 30), center = await darkAt(40);
      check(`${day}일차 밤 (빛 ${r}px): 가장자리 안쪽·가운데는 패널티 없음 · 바깥쪽은 패널티`, inside === false && center === false && outside === true, JSON.stringify({ inside, center, outside, phase: await g(() => window.__game.room.state.phase) }));
    }

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack);
  } finally {
    await browser.close();
    console.log(`fails=${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
