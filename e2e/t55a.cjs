// 55단계 (1·2): 제단 불꽃 빛 안 밤 패널티 버그 · 제단 체력과 몹이 노리는 순서
//   ① 제단 불꽃 가장자리 안쪽은 패널티 없음 · 바깥쪽은 패널티 (서버 dark 값, 1일차 · 15일차)
//   ② 제단 체력 · 막대(초록→노랑) · 몹은 제단 1순위, 가까운 사람 먼저 · 맞으면 노란 알림 + 화살표 · 아침에 가득 · 0 이면 패배
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3455), OUT = E2E.outDir('t55a');
const C = require(E2E.ROOT + '/server/dist/shared/src/constants.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const waitFor = async (fn, ms = 10000, step = 200) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } };

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', ALTAR_GOD: '0', NO_NESTS: '1', DAY_SECONDS: '1200', NIGHT_SECONDS: '1200' });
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

    const AL = C.ALTAR;
    const run = () => g(() => { const r = window.__game.room.state.run; return { hp: r.altarHp, max: r.altarMax, lost: r.lost }; });
    const monIds = () => g(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, x: m.x, y: m.y })); return out; });
    const targetOf = async (ids) => { await g(() => (window.__tg = null)); await dbg(A, { action: 'targetOf', ids }); return waitFor(() => g(() => window.__tg), 3000, 100); };
    await g(() => { window.__hits = 0; const r = window.__game.room; r.onMessage('targetOf', (e) => (window.__tg = e)); r.onMessage('altarHit', () => window.__hits++); });

    // ══ ② 제단 체력 (낮에 — 밤 웨이브 없이) ══
    const diff = await g(() => window.__game.room.state.difficulty);
    const r0 = await run();
    check('제단 체력: 1일차 최대 = 데이터 값 · 가득', r0.max === C.altarMaxHp(1, diff) && r0.hp === r0.max && r0.max > 0, JSON.stringify(r0));
    check('날이 갈수록 · 쉬움일수록 최대 체력이 큼', C.altarMaxHp(10, 'normal') > C.altarMaxHp(1, 'normal') && C.altarMaxHp(1, 'easy') > C.altarMaxHp(1, 'nightmare'));
    const bar = await g(() => { const s = window.__game.game.scene.getScene('game'); return { vis: !!s.altarBar?.visible, r: s.altarBarRatio }; });
    check('제단 위 체력 막대', bar.vis && bar.r === 1, JSON.stringify(bar));
    const red = (c) => ((c >> 16) & 255) > 200 && ((c >> 8) & 255) < 120;
    check('막대 색: 초록 → 노랑 (빨강 없음)', !red(C.ALTAR_HP.barFull) && !red(C.ALTAR_HP.barLow) && ((C.ALTAR_HP.barLow >> 8) & 255) > 180);

    // 몹이 노리는 순서: 사람에게서 먼 몹 → 제단 / 사람 바로 옆 몹 → 사람
    await dbg(A, { action: 'altar', god: true });
    const P = { x: AL.x + 900, y: AL.y + 40 };
    await dbg(A, { action: 'tp', x: P.x, y: P.y }); await sleep(400);
    const before = new Set((await monIds()).map(m => m.id));
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: -450, dy: 0 });
    await sleep(200);
    const far = (await monIds()).find(m => !before.has(m.id));
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: 90, dy: 0 });
    await sleep(200);
    const near = (await monIds()).find(m => !before.has(m.id) && m.id !== far?.id);
    const tg = await targetOf([far?.id, near?.id]);
    const sid = await g(() => window.__game.room.sessionId);
    check('사람에게서 먼 몹은 제단을 노림 · 사람 바로 옆 몹은 사람 먼저', tg?.[far?.id] === C.ALTAR_TARGET_ID && tg?.[near?.id] === sid, JSON.stringify({ tg, sid, far, near }));
    await sleep(2500);
    const farNow = (await monIds()).find(m => m.id === far?.id);
    check('먼 몹은 제단 쪽으로 걸어감', !!farNow && Math.hypot(farNow.x - AL.x, farNow.y - AL.y) < Math.hypot(far.x - AL.x, far.y - AL.y) - 40, JSON.stringify({ far, farNow }));
    await dbg(A, { action: 'nuke' }); await sleep(300);

    // 몹이 제단을 때림 → 체력 줄고 노란 알림 · 제단이 화면 밖이면 화살표
    await dbg(A, { action: 'altar', god: false });
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: AL.x + 50 - P.x, dy: AL.y - P.y, n: 1 });
    const hit = await waitFor(async () => { const r = await run(); return r.hp < r.max ? r : null; }, 8000);
    check('몹이 제단을 때리면 체력이 줆', !!hit, JSON.stringify(await run()));
    await sleep(300);
    const al = await g(() => { const a = document.getElementById('altar-alert'), w = document.getElementById('altar-arrow'); const cs = getComputedStyle(a); return { show: a.classList.contains('show'), arrow: w.classList.contains('show'), color: cs.color, text: a.textContent, hits: window.__hits, anim: cs.animationName }; });
    check('제단이 맞으면 화면 위쪽 노란 알림 (깜빡임 없음)', al.show && al.hits > 0 && /제단/.test(al.text) && (al.anim === 'none' || !al.anim) && !/rgb\(2[0-9]{2}, [0-9]{1,2}, /.test(al.color), JSON.stringify(al));
    check('제단이 화면 밖이면 가장자리에 제단 쪽 화살표', al.arrow, JSON.stringify(al));
    await A.screenshot({ path: OUT + 'altar_alert.png' });
    const bar2 = await g(() => window.__game.game.scene.getScene('game').altarBarRatio);
    check('막대가 줄어듦', bar2 < 1, `${bar2}`);
    await dbg(A, { action: 'nuke' });
    await dbg(A, { action: 'tp', x: AL.x, y: AL.y + 90 }); await sleep(3200);
    check('알림은 맞지 않으면 천천히 사라짐', !(await g(() => document.getElementById('altar-alert').classList.contains('show'))));

    // 아침이면 가득
    await dbg(A, { action: 'altar', hp: 100 }); await sleep(200);
    for (let i = 0; i < 4 && (await g(() => window.__game.room.state.phase)) !== 'night'; i++) { await dbg(A, { action: 'skipPhase' }); await sleep(600); }
    await dbg(A, { action: 'skipPhase' }); await sleep(800);
    const r2 = await run();
    check('아침이 되면 제단 체력이 다시 가득 (최대 체력도 하루치 늘어남)', r2.hp === r2.max && r2.max === C.altarMaxHp(await g(() => window.__game.room.state.day), diff), JSON.stringify(r2));
    await dbg(A, { action: 'nuke' });

    // ══ ① 제단 불꽃 빛 안 밤 패널티 ══
    for (let i = 0; i < 5 && (await g(() => window.__game.room.state.phase)) !== 'night'; i++) { await dbg(A, { action: 'skipPhase' }); await sleep(700); }
    await dbg(A, { action: 'nuke' });
    // 위쪽 비스듬히 (다른 불빛이 닿지 않는 쪽)
    const at = (d) => ({ x: AL.x + d * 0.6, y: AL.y - d * 0.8 });
    const darkAt = async (d) => { const p = at(d); await dbg(A, { action: 'tp', x: p.x, y: p.y }); await sleep(600); return (await me()).dark; };
    for (const day of [1, 15]) {
      await dbg(A, { action: 'setDay', day }); await sleep(300);
      const r = C.altarFlameRadius(day) * C.DARKNESS.lightMul;
      const inside = await darkAt(r - 12), outside = await darkAt(r + 30), center = await darkAt(40);
      check(`${day}일차 밤 (빛 ${r}px): 가장자리 안쪽·가운데는 패널티 없음 · 바깥쪽은 패널티`, inside === false && center === false && outside === true, JSON.stringify({ inside, center, outside, phase: await g(() => window.__game.room.state.phase) }));
    }

    // ══ ② 제단이 부서지면 패배 ══
    await dbg(A, { action: 'altar', hit: 999999 }); await sleep(800);
    const over = await g(() => ({ over: window.__game.room.state.gameOver, lost: window.__game.room.state.run.lost, title: document.getElementById('gameover-title')?.textContent, vis: !document.getElementById('gameover')?.hidden }));
    check('제단 체력 0 → 패배 (제단이 부서졌어요)', over.over && over.lost === 'altar' && over.vis && /제단/.test(over.title), JSON.stringify(over));

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack);
  } finally {
    await browser.close();
    console.log(`fails=${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
