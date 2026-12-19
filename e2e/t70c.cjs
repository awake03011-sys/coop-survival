// 70단계 4: 수호자 보스 버그 · 보상 자원
//  - 11시 불새: 보스가 살아 있는 동안 화로 3개는 낮·밤과 상관없이 남음 (아침에 사라지던 문제)
//  - 수호자를 잡으면 생기는 자원: 금 14 · 수정 12 · 구리 12 · 나무 2 · 돌 2
//  - 12시 AI 는 11시·1시·5시·7시 보스 구역 안에 짓지 않음
//  - 운영자 [AI 전초기지 자리 시험]
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3703), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t70c');
const G = require(E2E.ROOT + '/server/dist/shared/src/data/guardians.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 8000 });
  return p.evaluate(() => window.__ar);
}
const braziers = (p) => p.evaluate(() => [...window.__game.room.state.monsters.values()].filter(m => m.kind === 'fire_brazier').length);
const fireAlive = (p) => p.evaluate(() => [...window.__game.room.state.monsters.values()].some(m => m.kind === 'fire_guardian'));
const phase = (p) => p.evaluate(() => window.__game.room.state.phase);

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const c = G.ZONE_LOOT.counts;
    check('데이터: 보상 자원 금 14 · 수정 12 · 구리 12 · 나무 2 · 돌 2', c.gold_vein === 14 && c.crystal_node === 12 && c.copper_vein === 12 && c.tree === 2 && c.rock === 2, JSON.stringify(c));
    check('데이터: inBossZone (11시 둥지 가운데 O · 맵 가운데 X)', G.inBossZone(G.NESTS[0].x, G.NESTS[0].y) && !G.inBossZone(G.NESTS[0].x * 3, G.NESTS[0].y * 3));
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p.goto(BASE + '?debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(700);
    await dbg(p, { action: 'bots', on: false });
    await dbg(p, { action: 'god', on: true });
    await p.evaluate(() => { window.__ar = null; window.__game.room.onMessage('adminResult', (e) => (window.__ar = e)); });
    await send(p, 'adminLogin', { key: KEY }); await sleep(400);

    // ── 불새 화로 ──
    // 불새 둥지 가까이 가야 화로가 켜짐 (싸움 시작) → 둥지 옆으로
    const n0 = G.NESTS[0];
    await dbg(p, { action: 'tp', x: n0.x + 300, y: n0.y + 300 });
    await p.waitForFunction(() => [...window.__game.room.state.monsters.values()].filter(m => m.kind === 'fire_brazier').length >= 3, null, { timeout: 15000 }).catch(() => {});
    const b0 = await braziers(p);
    check('불새 둥지: 화로 3개', b0 === 3, `${b0}`);
    // 낮 → 밤 → 아침 (두 번 바꾸기)
    const ph0 = await phase(p);
    await admin(p, 'phase'); await sleep(600);
    if ((await phase(p)) === ph0) await sleep(1000);
    const ph1 = await phase(p);
    await admin(p, 'phase'); await sleep(900);
    const ph2 = await phase(p);
    const b1 = await braziers(p);
    check(`아침이 와도 (${ph0}→${ph1}→${ph2}) 불새가 살아 있으면 화로 3개 그대로`, ph2 === 'day' && b1 === 3 && await fireAlive(p), `${b0} → ${b1}`);
    await admin(p, 'phase'); await sleep(900);
    check('밤에도 화로 그대로', (await braziers(p)) === 3, `${await phase(p)} · ${await braziers(p)}`);
    await p.screenshot({ path: OUT + 'braziers.png' });
    await dbg(p, { action: 'tp', x: G.NESTS[0].x * 6, y: G.NESTS[0].y * 6 }); await sleep(300);

    // ── 12시 AI 는 보스 구역에 짓지 않음 (악몽) ──
    const sd = await admin(p, 'setDiff', { d: 'nightmare' });
    check('(악몽으로 바꿈 → 12시 AI 마을)', sd.ok, sd.text);
    await sleep(800);
    const rs = await admin(p, 'rivalSpots');
    check('AI 전초기지 자리 200번: 보스 구역에 닿는 자리 0', rs.ok && rs.picked > 0 && rs.inZone === 0, rs.text);
    check('AI 본진도 보스 구역 밖 · 새로 지은 전초기지도 밖', rs.ok && !rs.village && !rs.builtInZone, rs.text);
    check('운영자 창에 [AI 전초기지 자리 시험]', await p.evaluate(() => !!document.querySelector('[data-op="rivalSpots"]')));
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
