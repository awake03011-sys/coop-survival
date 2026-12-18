// 36단계 4: 채집봇 강화 측정 — 혼자 할 때 채집봇 1개가 사람 채집가(쉬지 않고 캐는 사람)의 70~80% 를 모으는지
// 같은 시간(MEASURE_S) 동안
//   A) 사람 채집가 혼자 (봇 없음): 가장 가까운 자원으로 걸어가서(WASD) 쿨타임마다 캠
//   B) 사람은 가만히 (건축가 · 무적) + 채집봇 1개
// 팀 창고에 늘어난 자원 합계를 비교한다. 값은 shared/src/data/bots.ts (gatherMs · carryMax · farDrop)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3368), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s36');
const MEASURE_S = Number(process.env.MEASURE_S || 90);
const RES = ['wood', 'stone', 'ore', 'iron', 'copper_ore', 'gold_ore', 'crystal_ore', 'food'];
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const total = (p) => p.evaluate((RES) => { const s = window.__game.room.state; return RES.reduce((a, k) => a + (s[k] || 0), 0); }, RES);
const perType = (p) => p.evaluate((RES) => { const s = window.__game.room.state; const o = {}; for (const k of RES) o[k] = s[k] || 0; return o; }, RES);
const diff = (a, b) => { const o = {}; for (const k in b) if (b[k] - a[k]) o[k] = b[k] - a[k]; return o; };
/** 창고 한도(종류마다 100)에 막히지 않게 두 측정 모두 본진 옆에 창고 4개 */
const storages = async (p) => { const t = await p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { tx: Math.floor(q.x / 32), ty: Math.floor(q.y / 32) }; }); for (const [dx, dy] of [[4, 3], [-5, 3], [4, -5], [-5, -5]]) await dbg(p, { action: 'putBuilding', kind: 'storage', tx: t.tx + dx, ty: t.ty + dy }); await sleep(400); };
const stateInfo = (p) => p.evaluate(() => { const s = window.__game.room.state; return { phase: s.phase, left: s.phaseLeft, cap: s.storageCap, bots: s.bots.list?.size ?? null }; });

async function open(browser, cls) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
  const p = await ctx.newPage();
  await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await p.goto(BASE + '?debug=1&quick=1');
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await send(p, 'chooseClass', { cls }); await sleep(500); await clean(p);
  await dbg(p, { action: 'god' }); await dbg(p, { action: 'safeOff' });
  await storages(p);
  return { p, ctx };
}

/** 사람 채집가: 가장 가까운 자원으로 걸어가서 쿨타임(280ms)마다 캠 */
async function humanGather(p, ms) {
  const keys = new Set();
  const setKeys = async (want) => {
    for (const k of [...keys]) if (!want.has(k)) { await p.keyboard.up(k); keys.delete(k); }
    for (const k of want) if (!keys.has(k)) { await p.keyboard.down(k); keys.add(k); }
  };
  const skip = new Set();
  let target = null, lastD = Infinity, stuckSince = Date.now(), hits = 0;
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const info = await p.evaluate(([skip, target]) => {
      const r = window.__game.room; const q = r.state.players.get(r.sessionId);
      let best = null, bd = Infinity;
      r.state.resources.forEach((n, id) => {
        if (!n.alive || skip.includes(id)) return;
        if (target && id !== target) return;
        const d = Math.hypot(n.x - q.x, n.y - q.y);
        if (d < bd) { bd = d; best = { id, x: n.x, y: n.y }; }
      });
      if (!best && target) return { lost: true };
      return best ? { ...best, d: bd, mx: q.x, my: q.y } : null;
    }, [[...skip], target]);
    if (!info) { await setKeys(new Set()); await sleep(300); continue; }
    if (info.lost) { target = null; continue; }
    if (target !== info.id) { target = info.id; lastD = Infinity; stuckSince = Date.now(); }
    const dx = info.x - info.mx, dy = info.y - info.my;
    if (info.d > 44) {
      const want = new Set();
      if (dx > 8) want.add('d'); else if (dx < -8) want.add('a');
      if (dy > 8) want.add('s'); else if (dy < -8) want.add('w');
      await setKeys(want);
      if (info.d < lastD - 4) { lastD = info.d; stuckSince = Date.now(); }
      else if (Date.now() - stuckSince > 3000) { skip.add(info.id); target = null; }
      await sleep(80);
    } else {
      await setKeys(new Set());
      await p.evaluate(([dx, dy]) => { const d = Math.hypot(dx, dy) || 1; window.__game.room.send('attack', { ax: dx / d, ay: dy / d }); }, [dx, dy]);
      hits++;
      await sleep(290);
    }
  }
  await setKeys(new Set());
  return hits;
}

(async () => {
  const browser = await chromium.launch();
  const result = {};
  try {
    // ── A) 사람 채집가 혼자 ──
    await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
    {
      const { p, ctx } = await open(browser, 'gatherer');
      await dbg(p, { action: 'botUnlock', on: false }); await sleep(500);
      const s0 = await stateInfo(p); const t0 = await total(p); const r0 = await perType(p);
      const hits = await humanGather(p, MEASURE_S * 1000);
      await sleep(400);
      const t1 = await total(p); const s1 = await stateInfo(p); const r1 = await perType(p);
      result.human = { got: t1 - t0, perMin: +((t1 - t0) * 60 / MEASURE_S).toFixed(1), hits, types: diff(r0, r1), phase: [s0.phase, s1.phase], bots: s1.bots, cap: s1.cap };
      await p.screenshot({ path: OUT + '/gather_human.png' });
      await ctx.close();
    }
    
    // ── B) 채집봇 1개 (사람은 가만히) ──
    await E2E.startServer(PORT + 1, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
    {
      const B2 = `http://localhost:${PORT + 1}/`;
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
      const p = await ctx.newPage();
      await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
      await p.goto(B2 + '?debug=1&quick=1');
      await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
      await send(p, 'chooseClass', { cls: 'builder' }); await sleep(500); await clean(p);
      await dbg(p, { action: 'god' }); await dbg(p, { action: 'safeOff' });
      await storages(p);
      await dbg(p, { action: 'botsOwned', n: 1 }); await dbg(p, { action: 'botUnlock' });
      await send(p, 'botRoles', { roles: ['gatherer'] }); await sleep(800);
      await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; });
      const roles = await p.evaluate(() => { const l = []; window.__game.room.state.bots.list.forEach(b => l.push(b.role)); return l; });
      check('채집봇 1개만', roles.length === 1 && roles[0] === 'gatherer', JSON.stringify(roles));
      const s0 = await stateInfo(p); const t0 = await total(p); const r0 = await perType(p);
      let trips = 0, lastCarry = 0, maxCarry = 0;
      const end = Date.now() + MEASURE_S * 1000;
      while (Date.now() < end) {
        const c = await p.evaluate(() => { let c = 0; window.__game.room.state.bots.list.forEach(b => { c = b.carry; }); return c; });
        if (c < lastCarry) trips++;
        maxCarry = Math.max(maxCarry, c); lastCarry = c;
        await sleep(250);
      }
      const t1 = await total(p); const s1 = await stateInfo(p); const r1 = await perType(p);
      result.bot = { got: t1 - t0, perMin: +((t1 - t0) * 60 / MEASURE_S).toFixed(1), trips, maxCarry, types: diff(r0, r1), phase: [s0.phase, s1.phase], cap: s1.cap };
      await p.screenshot({ path: OUT + '/gather_bot.png' });
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  const ratio = result.human.got > 0 ? result.bot.got / result.human.got : 0;
  result.ratio = +ratio.toFixed(2);
  console.log('RESULT', JSON.stringify(result));
  require('fs').writeFileSync(OUT + '/gather.json', JSON.stringify(result, null, 2));
  check('두 측정 모두 낮 동안', result.human.phase.every(x => x === 'day') && result.bot.phase.every(x => x === 'day'), JSON.stringify([result.human.phase, result.bot.phase]));
  check('사람 채집가가 실제로 모음', result.human.got > 30, `${result.human.got}개 (${result.human.perMin}/분)`);
  check('채집봇이 창고에 여러 번 넣음', result.bot.trips >= 2, `${result.bot.trips}번 · 최대 ${result.bot.maxCarry}개 들고 다님`);
  check('채집봇 = 사람 채집가의 55~100% (맵이 매번 달라 흔들림 · 여러 번 평균 목표 70~80%)', ratio >= 0.55 && ratio <= 1.0, `${Math.round(ratio * 100)}% (봇 ${result.bot.got} / 사람 ${result.human.got})`);
  console.log(fails ? `FAILS ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
