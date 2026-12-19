// 70단계 6: 내 건설과 건설 봇 건설은 따로
//  - 내가 짓는 곳은 동시에 1곳(⏳ 차례), 건설 봇이 짓는 곳은 내 차례와 상관없이 따로 진행 (서로 기다리지 않음)
//  - 운영자 [마을] 내 건설 · 봇 건설 따로 시험
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3705), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t70e');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 5000 });
  return p.evaluate(() => window.__ar);
}
const info = (p, ids) => p.evaluate((ids) => ids.map(id => { const b = window.__game.room.state.buildings.get(id); return b ? { p: b.progress, wait: ((b.fx ?? 0) & 1) === 1, owner: b.owner } : null; }), ids);

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p.goto(BASE + '?debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(p, 'chooseClass', { cls: 'hunter' }); await sleep(700);
    await dbg(p, { action: 'bots', on: false });
    await p.evaluate(() => { window.__ar = null; window.__game.room.onMessage('adminResult', (e) => (window.__ar = e)); });
    await send(p, 'adminLogin', { key: KEY }); await sleep(400);
    const r = await admin(p, 'buildLanes');
    check('운영자 [내 건설 · 봇 건설 따로 시험]: 내 자리 2 · 봇 자리 2', r.ok && r.mine.length === 2 && r.bot.length === 2, r.text || r.reason);
    await sleep(1500);
    const a = await info(p, [...r.mine, ...r.bot]);
    const [m1, m2, b1, b2] = a;
    check('내 자리: 1곳만 지어지고 다른 1곳은 ⏳ 차례', m1.p > 0 && !m1.wait && m2.p === 0 && m2.wait, JSON.stringify([m1, m2]));
    check('봇 자리 2곳: 내 차례와 상관없이 동시에 지어짐 (⏳ 없음)', b1.p > 0 && b2.p > 0 && !b1.wait && !b2.wait && b1.owner === 'bot', JSON.stringify([b1, b2]));
    check('봇 자리 진행이 내 자리만큼 빠름 (서로 늦추지 않음)', Math.abs(b1.p - m1.p) <= 3 && Math.abs(b2.p - m1.p) <= 3, `${m1.p} / ${b1.p} / ${b2.p}`);
    // 내 첫 자리가 다 지어지면 둘째 자리 차례 · 봇 자리는 그동안 이미 다 지어짐
    await p.waitForFunction((id) => window.__game.room.state.buildings.get(id)?.progress >= 100, r.mine[0], { timeout: 20000 }).catch(() => {});
    await sleep(800);
    const c = await info(p, [...r.mine, ...r.bot]);
    check('내 첫 자리 완성 → 둘째 자리 차례 (진행 시작)', c[0].p === 100 && c[1].p > 0 && !c[1].wait, JSON.stringify(c.slice(0, 2)));
    check('봇 자리는 이미 둘 다 완성', c[2].p === 100 && c[3].p === 100, JSON.stringify(c.slice(2)));
    await p.screenshot({ path: OUT + 'lanes.png' });
    check('운영자 창 [마을]에 버튼', await p.evaluate(() => !!document.querySelector('[data-op="buildLanes"]')));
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
