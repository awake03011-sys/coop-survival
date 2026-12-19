// 71단계: [🧹 배치도 취소] — 놓은 배치도 중 아직 안 지은 유령을 한꺼번에 지움 · 이미 지은 건물은 그대로 · 운영자 시험 버튼
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3713), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t71c');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 5000 });
  return p.evaluate(() => window.__ar);
}
const queue = (p) => p.evaluate(() => JSON.parse(window.__game.room.state.bots.queue || '[]'));
const ghosts = (p) => p.evaluate(() => window.__game.game.scene.getScene('game').bpGhostActive);
const builtCount = (p) => p.evaluate(() => { let n = 0; window.__game.room.state.buildings.forEach(() => n++); return n; });

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    const dialogs = [];
    p.on('dialog', d => { dialogs.push(d.message()); d.accept(); });
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p.goto(BASE + '?debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(p, 'chooseClass', { cls: 'hunter' }); await sleep(700);
    await send(p, 'debug', { action: 'safeOff' });
    await p.evaluate(() => { window.__ar = null; window.__game.room.onMessage('adminResult', (e) => (window.__ar = e)); });
    await send(p, 'adminLogin', { key: KEY }); await sleep(400);
    await admin(p, 'fillRes');
    // 유령만 있는 배치도 1장 (봇 없음) → 취소하면 전부 사라짐
    let r = await admin(p, 'bpGhosts');
    check('운영자 [👻 배치도 1장 놓기]', r.ok && r.parts > 0, r.text || r.reason);
    await sleep(600);
    let q = await queue(p);
    let g = await ghosts(p);
    check('대기열 1장 · 화면 유령 = 배치도 칸 수', q.length === 1 && g === r.parts, `q=${q.length} g=${g} parts=${r.parts}`);
    // 봇을 불러 몇 칸 짓게 함
    r = await admin(p, 'bots', { n: 3 });
    check('봇 3대', r.ok, r.text || r.reason);
    await p.waitForFunction(() => { const q = JSON.parse(window.__game.room.state.bots.queue || '[]'); return q[0] && /1/.test(q[0].d) && /0/.test(q[0].d); }, null, { timeout: 60000 }).catch(() => {});
    q = await queue(p);
    const d = q[0]?.d ?? '';
    const built = [...d].filter(c => c === '1').length;
    check('봇이 일부만 지음 (지은 칸 · 안 지은 칸 둘 다)', built > 0 && /0/.test(d), d);
    await send(p, 'debug', { action: 'bots', on: false });
    await sleep(400);
    q = await queue(p);
    const before = await builtCount(p);
    // 📐 창 → 🧹 배치도 취소
    await p.click('.party-bp'); await sleep(500);
    const label = await p.textContent('.bp-cancel-all').catch(() => '');
    const gNow = await ghosts(p);
    check('📐 창 대기열에 🧹 배치도 취소 버튼 (유령 칸 수)', label.includes('배치도 취소') && label.includes(`${gNow}칸`), `${label} / 화면 유령 ${gNow}`);
    await p.screenshot({ path: OUT + 'before.png' });
    await p.click('.bp-cancel-all'); await sleep(800);
    check('확인 창: 지은 건물은 그대로', dialogs.some(m => m.includes('그대로')), dialogs.join(' | '));
    q = await queue(p);
    g = await ghosts(p);
    const after = await builtCount(p);
    check('취소 후: 대기열 비고 화면 유령 0', q.length === 0 && g === 0, `q=${q.length} g=${g}`);
    check('이미 지은(짓는 중 포함) 건물은 그대로', after === before && after >= built, `${before} → ${after} (지은 칸 ${built})`);
    const toast = await p.evaluate(() => [...document.querySelectorAll('.toast, #toast, .toast-item')].map(e => e.textContent).join(' | '));
    check('알림: 배치도 1장의 유령을 지웠어요', /배치도 1장의 유령/.test(toast), toast);
    check('유령이 없으면 버튼 없음', !(await p.$('.bp-cancel-all')));
    await p.screenshot({ path: OUT + 'after.png' });
    // 같은 자리에 다시 놓으면 이미 지은 칸은 유령이 아님 → 운영자 버튼으로 취소해도 화면 유령 수만큼만
    await p.keyboard.press('Escape');
    r = await admin(p, 'bpGhosts');
    await sleep(600);
    const g2 = await ghosts(p);
    await p.evaluate(() => (window.__bc = null));
    await p.evaluate(() => window.__game.room.onMessage('bpCancelled', (e) => (window.__bc = e)));
    await p.click('[data-admin-open], #admin-open, .admin-open').catch(() => {});
    await p.evaluate(() => document.querySelector('[data-local="bpCancelAll"]')?.click());
    await p.waitForFunction(() => window.__bc, null, { timeout: 4000 }).catch(() => {});
    const bc = await p.evaluate(() => window.__bc);
    check('운영자 [🧹 배치도 취소] 버튼도 같은 일 (서버가 다시 셈)', bc && bc.removed === 1 && bc.ghosts === g2 && bc.kept === 0, JSON.stringify(bc) + ' 화면 유령 ' + g2);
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
