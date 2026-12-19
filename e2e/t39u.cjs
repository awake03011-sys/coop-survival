// 39단계 3: 유니콘 밤 무지개빛
//   유니콘 본인 · 빛 안 아군은 "빛 밖 패널티"(공격력·이동 속도 -50%) 없음 · 빛 밖 아군은 그대로 패널티
//   봇이 쓰는 밝기 판정(litAt)도 같은 빛 · 화면: 어둠이 지워지고 무지개빛 (건물 빛과 같은 빛 붓)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3392), OUT = E2E.outDir('s39');
const N = require(E2E.ROOT + '/server/dist/shared/src/data/night.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);

(async () => {
  const R = N.UNICORN_LIGHT.radius;
  check('빛 반경은 데이터 파일(night.ts UNICORN_LIGHT)에서 · 작은 횃불 정도', R >= 100 && R <= 200, `${R}px`);
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    const code = await A.evaluate(() => window.__game.room.roomId);
    await send(A, 'chooseClass', { cls: 'unicorn' }); await sleep(500);
    // 68단계: 같은 창 묶음(context)은 사람 id 가 같아 먼저 사람을 밀어냄 → 두 번째 사람은 새 묶음
    const B = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    B.on('pageerror', e => errors.push(e.message));
    await B.addInitScript(() => localStorage.setItem("coop-survival.tutorialDone", "1"));
    await B.goto(`http://localhost:${PORT}/?room=${code}&debug=1&quick=1`);
    await B.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(B, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    for (const p of [A, B]) { await dbg(p, { action: 'god' }); await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; }); }

    const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y, dark: q.dark }; });
    const lit = (p, x, y) => p.evaluate(([x, y]) => new Promise(res => { const r = window.__game.room; const off = r.onMessage('lit', (e) => { off(); res(e.lit); }); r.send('debug', { action: 'lit', x, y }); }), [x, y]);
    const a0 = await me(A);
    // 본진(모닥불·조명) 빛에서 멀리
    const fx = a0.x + 1400, fy = a0.y + 200;
    await dbg(A, { action: 'tp', x: fx, y: fy });
    await dbg(B, { action: 'tp', x: fx + 60, y: fy });
    await sleep(600);
    await dbg(A, { action: 'skipPhase' });
    await A.waitForFunction(() => window.__game.room.state.phase === 'night', null, { timeout: 8000 });
    await sleep(800);
    let a = await me(A), b = await me(B);
    check('밤: 유니콘 본인은 빛 밖 패널티 없음', a.dark === false, JSON.stringify(a));
    check('유니콘 빛 안(60px) 아군도 패널티 없음', b.dark === false && Math.hypot(a.x - b.x, a.y - b.y) <= R, `${Math.round(Math.hypot(a.x - b.x, a.y - b.y))}px dark=${b.dark}`);
    check('봇이 쓰는 밝기 판정: 유니콘 옆은 밝음', await lit(A, a.x + R * 0.7, a.y));
    check('봇이 쓰는 밝기 판정: 빛 밖은 어두움', !(await lit(A, a.x + R + 120, a.y)));
    await A.screenshot({ path: OUT + 'unicorn_light_night.png' });
    const glow = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = [...g.rainbowGlows.values()][0]; return v ? { n: g.rainbowGlows.size, vis: v.every(i => i.visible), a: v[0].alpha, tints: new Set(v.map(i => i.tintTopLeft)).size } : null; });
    check('화면: 무지개빛 (유니콘 몸 주변)', !!glow && glow.vis && glow.a > 0.05 && glow.tints === 3, JSON.stringify(glow));
    // 아군이 빛 밖으로
    await dbg(B, { action: 'tp', x: fx + R + 260, y: fy });
    await sleep(800);
    b = await me(B);
    check('빛 밖 아군은 그대로 패널티 (dark)', b.dark === true, JSON.stringify(b));
    // 다시 빛 안으로
    await dbg(B, { action: 'tp', x: fx - 70, y: fy + 30 });
    await sleep(800);
    b = await me(B);
    check('다시 빛 안으로 오면 패널티 풀림', b.dark === false, JSON.stringify(b));
    await B.screenshot({ path: OUT + 'unicorn_light_ally.png' });
    // 낮이면 빛 없음 (밤에만)
    await dbg(A, { action: 'skipPhase' });
    await A.waitForFunction(() => window.__game.room.state.phase === 'day', null, { timeout: 8000 }).catch(() => {});
    await sleep(2500);
    const dayGlow = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return [...g.rainbowGlows.values()].some(v => v.some(i => i.visible)); });
    check('낮에는 무지개빛 안 보임 (밤에만)', !dayGlow);
  } catch (e) {
    fails++; console.log('❌ 예외', e);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
  }
  console.log(fails ? `\n❌ 실패 ${fails}` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
