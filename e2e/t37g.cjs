// 37단계 1: 채집봇이 길이 막히면 1.5초 뒤 건물 통과 (60% 투명) → 빠져나와 캐고 창고로
//   성벽(돌 벽) 고리 안에 채집봇을 가둠 → 통과 상태가 켜짐 → 고리 밖으로 나옴 → 통과 상태가 꺼짐 → 캐서 창고에 넣음
//   나무·돌은 통과하지 않음 (지나는 동안 나무·돌 안으로 들어가지 않는지 봄)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3374), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s37');
const T = 32;
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const { RESOURCES } = require(D + 'resources.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1');
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await dbg(A, { action: 'safeOff' }); await dbg(A, { action: 'botsOwned', n: 3 }); await dbg(A, { action: 'god' });
    await sleep(800);
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    const base = await A.evaluate(() => ({ bx: window.__game.room.state.bots.bx, by: window.__game.room.state.bots.by }));
    // 자원이 없는 자리에 7×7 돌 벽 고리 (본진에서 오른쪽으로)
    const nodes = await A.evaluate(() => { const o = []; window.__game.room.state.resources.forEach((n) => o.push({ x: n.x, y: n.y, kind: n.kind, alive: n.alive })); return o; });
    const clear = (cx, cy) => { for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = (cx + dx + 0.5) * T, y = (cy + dy + 0.5) * T; if (nodes.some(n => Math.hypot(n.x - x, n.y - y) < 28)) return false; } return true; };
    let c = null;
    for (let r = 9; r < 30 && !c; r++) for (const [sx, sy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { if (clear(base.bx + sx * r, base.by + sy * r)) { c = { x: base.bx + sx * r, y: base.by + sy * r }; break; } }
    check('자원 없는 자리 찾음', !!c, JSON.stringify(c));
    for (let d = -3; d <= 3; d++) for (const [tx, ty] of [[c.x + d, c.y - 3], [c.x + d, c.y + 3], [c.x - 3, c.y + d], [c.x + 3, c.y + d]]) await dbg(A, { action: 'putBuilding', kind: 'stone_wall', tx, ty });
    // 본진 옆 창고
    await dbg(A, { action: 'putBuilding', kind: 'storage', tx: base.bx + 2, ty: base.by + 2 });
    await sleep(500);
    const ring = await A.evaluate(([cx, cy]) => { let n = 0; window.__game.room.state.buildings.forEach((b) => { if (b.kind === 'stone_wall' && Math.abs(b.tx - cx) <= 3 && Math.abs(b.ty - cy) <= 3) n++; }); return n; }, [c.x, c.y]);
    check('성벽 고리 24칸', ring === 24, String(ring));
    const wood0 = await A.evaluate(() => window.__game.room.state.wood);
    // 채집봇을 고리 한가운데로
    await dbg(A, { action: 'botGoto', role: 'gatherer', x: (c.x + 0.5) * T, y: (c.y + 0.5) * T, holdMs: 200, tp: true });
    await sleep(400);
    const inRing = (b) => Math.abs(b.x / T - (c.x + 0.5)) < 3 && Math.abs(b.y / T - (c.y + 0.5)) < 3;
    let ghostSeen = false, ghostAt = 0, outAt = 0, ghostOffAfterOut = false, alphaSeen = 1, minTreeGap = Infinity, depositAt = 0, maxCarry = 0;
    const t0 = Date.now();
    let shot = false;
    while (Date.now() - t0 < 45000) {
      const s = await A.evaluate(() => {
        const st = window.__game.room.state;
        let g = null; st.bots.list.forEach((b, id) => { if (b.role === 'gatherer') g = { id, x: b.x, y: b.y, ghost: b.ghost, carry: b.carry, task: b.task }; });
        const v = g && window.__game.game.scene.getScene('game').botViews?.get(g.id);
        return { g, alpha: v ? v.container.alpha : 1, wood: st.wood };
      });
      const g = s.g;
      if (!g) break;
      const t = Date.now() - t0;
      if (g.ghost && !ghostSeen) { ghostSeen = true; ghostAt = t; }
      if (g.ghost) {
        alphaSeen = Math.min(alphaSeen, s.alpha);
        if (!shot && s.alpha < 0.9) { shot = true; await A.evaluate(([x, y]) => window.__game.room.send('debug', { action: 'tp', x, y }), [g.x, g.y + 60]); await sleep(300); await A.screenshot({ path: OUT + 'gatherer_ghost.png' }); }
        for (const n of nodes) if (n.alive && (n.kind === 'tree' || n.kind === 'rock')) minTreeGap = Math.min(minTreeGap, Math.hypot(n.x - g.x, n.y - g.y) - RESOURCES[n.kind].radius);
      }
      if (ghostSeen && !inRing(g) && !outAt) outAt = t;
      if (outAt && !g.ghost) ghostOffAfterOut = true;
      maxCarry = Math.max(maxCarry, g.carry);
      if (s.wood > wood0 && !depositAt) depositAt = t;
      if (depositAt && ghostOffAfterOut) break;
      await sleep(150);
    }
    check('1.5초쯤 막히면 건물 통과 상태가 됨', ghostSeen && ghostAt >= 1200 && ghostAt < 6000, `${ghostAt}ms`);
    check('통과 중 건물과 겹치면 60% 투명 (alpha 0.4)', alphaSeen < 0.5, String(alphaSeen));
    check('성벽 고리 밖으로 빠져나옴', outAt > 0, `${outAt}ms`);
    check('밖으로 나오면 원래대로 (통과 꺼짐)', ghostOffAfterOut);
    check('나무·돌 안으로는 들어가지 않음', minTreeGap > -6, `가장 가까이 ${Math.round(minTreeGap)}px`);
    check('캐서 창고에 넣음 (목재 늘어남)', depositAt > 0, `${depositAt}ms · 들고 있던 최대 ${maxCarry}`);
    // 나무에 막혀서는 통과하지 않음: 통과 역할 계산 (서버 공용)
    const BOTS = require(D + 'bots.js');
    check('채집봇 통과 대기 1.5초 (데이터)', BOTS.BOTS.ghostAfterMs === 1500);
  } catch (e) {
    console.log('ERROR', e); fails++;
  } finally {
    await browser.close();
  }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
