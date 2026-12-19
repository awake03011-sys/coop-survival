// 67단계 1: 세로 화면 안내 — 세로 폰이면 "📱 가로로 돌려 주세요" (게임은 안 멈춤 · [그래도 계속] · 가로면 사라짐 · PC 는 안 뜸 · 운영자 버튼)
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3671), OUT = E2E.outDir('t67a');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const errors = [];
const hint = (p) => p.evaluate(() => { const e = document.getElementById('rotate-hint'); if (!e || e.hidden) return { shown: false }; const c = e.querySelector('.rh-card').getBoundingClientRect(); const t = e.querySelector('.rh-title')?.textContent; return { shown: true, title: t, cx: c.left + c.width / 2, cy: c.top + c.height / 2, vw: innerWidth, vh: innerHeight }; });

async function open(browser, opt, q) {
  const ctx = await browser.newContext(opt);
  await ctx.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '세로'); });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(`http://localhost:${PORT}/?debug=1&quick=1${q}`);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await sleep(600);
  return p;
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  try {
    // ① 세로 폰: 안내가 화면 가운데
    const P = await open(browser, { ...devices['iPhone 13'] }, '&rotate=1');
    let h = await hint(P);
    check('① 세로 폰: "가로로 돌려 주세요" 안내', h.shown && h.title.includes('가로로 돌려'), JSON.stringify(h));
    check('① 화면 가운데', h.shown && Math.abs(h.cx - h.vw / 2) < 10 && Math.abs(h.cy - h.vh / 2) < 40, JSON.stringify(h));
    await P.screenshot({ path: OUT + 'portrait_hint.png' });
    // ② 게임은 멈추지 않음 (서버 시간이 그대로 흐르고 화면도 계속 그림)
    const t0 = await P.evaluate(() => ({ left: window.__game.room.state.phaseLeft, frame: window.__game.game.loop.frame }));
    await sleep(2200);
    const t1 = await P.evaluate(() => ({ left: window.__game.room.state.phaseLeft, frame: window.__game.game.loop.frame }));
    check('② 안내가 떠 있어도 게임은 계속 (시간 · 화면)', t1.left < t0.left && t1.frame > t0.frame + 20, `${JSON.stringify(t0)} → ${JSON.stringify(t1)}`);
    check('② 빨간색 없음', await P.evaluate(() => { const e = document.querySelector('#rotate-hint .rh-card'); const cs = [getComputedStyle(e).backgroundColor, getComputedStyle(e).borderColor, getComputedStyle(e.querySelector('.rh-title')).color]; return cs.every(c => { const m = c.match(/\d+/g).map(Number); return !(m[0] > 180 && m[1] < 90 && m[2] < 90); }); }));
    // ③ [그래도 계속] → 닫힘 · 가로 → 세로로 돌려도 이번에는 다시 안 뜸
    await P.click('#rotate-hint .rh-go'); await sleep(300);
    check('③ [그래도 계속] 누르면 닫힘', !(await hint(P)).shown);
    await P.setViewportSize({ width: 844, height: 390 }); await sleep(500);
    await P.setViewportSize({ width: 390, height: 844 }); await sleep(600);
    check('③ 닫은 뒤에는 다시 세로로 들어도 안 뜸 (새로고침 전까지)', !(await hint(P)).shown);
    await P.context().close();

    // ④ 세로로 열었다가 가로로 돌리면 저절로 사라짐 · 다시 세로면 다시 뜸
    const Q = await open(browser, { ...devices['iPhone 13'] }, '&rotate=1');
    check('④ 세로: 뜸', (await hint(Q)).shown);
    await Q.setViewportSize({ width: 844, height: 390 }); await sleep(600);
    check('④ 가로로 돌리면 사라짐', !(await hint(Q)).shown);
    await Q.screenshot({ path: OUT + 'landscape_no_hint.png' });
    await Q.setViewportSize({ width: 390, height: 844 }); await sleep(600);
    check('④ 다시 세로면 다시 뜸', (await hint(Q)).shown);
    await Q.context().close();

    // ⑤ 자동 테스트용 바로 시작(?quick=1)은 안 뜸 · 가로 폰 · 아이패드 가로도 안 뜸 · 세로 아이패드는 뜸
    const R = await open(browser, { ...devices['iPhone 13'] }, '');
    check('⑤ ?quick=1 (테스트용) 이면 안 뜸', !(await hint(R)).shown);
    await R.context().close();
    const L = await open(browser, { ...devices['iPhone 13 landscape'] }, '&rotate=1');
    check('⑤ 가로 폰: 안 뜸', !(await hint(L)).shown);
    await L.context().close();
    const I = await open(browser, { ...devices['iPad (gen 7)'] }, '&rotate=1');
    check('⑤ 세로 아이패드: 뜸', (await hint(I)).shown);
    await I.context().close();

    // ⑥ PC (마우스) 는 창이 세로로 길어도 안 뜸 · 운영자 [나] 탭 버튼으로 바로 보기
    const C = await open(browser, { viewport: { width: 700, height: 1000 } }, '&rotate=1');
    check('⑥ PC: 세로로 긴 창이어도 안 뜸', !(await hint(C)).shown);
    await C.evaluate(() => { window.__ar = []; window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e)); });
    await C.setViewportSize({ width: 1366, height: 768 });
    await C.evaluate(() => { document.getElementById('settings-modal').hidden = false; });
    await C.fill('#set-admin-key', KEY);
    await C.click('#set-admin-go'); await sleep(700);
    await C.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    await C.click('#admin-btn'); await sleep(300);
    await C.click('#admin-panel [data-tab="me"]'); await sleep(200);
    const used0 = await C.evaluate(() => window.__game.room.state.adminUsed);
    await C.click('#admin-panel [data-local="rotateHint"]'); await sleep(400);
    h = await hint(C);
    check('⑥ 운영자 [나] → [📱 세로 화면 안내 보기]: PC 에서도 뜸', h.shown, JSON.stringify(h));
    await C.screenshot({ path: OUT + 'admin_hint_pc.png' });
    check('⑥ 이 버튼은 판에 손대지 않음 (운영자 사용 아님)', (await C.evaluate(() => window.__game.room.state.adminUsed)) === used0);
    await C.click('#rotate-hint .rh-go'); await sleep(300);
    check('⑥ [그래도 계속] 으로 닫힘', !(await hint(C)).shown);
    await C.context().close();

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
    console.log(fails ? `❌ 실패 ${fails}` : 'ALL PASS');
    process.exit(fails ? 1 : 0);
  }
})();
