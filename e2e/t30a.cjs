// 30단계 1부: 폰 UI — 기본 70% · 창은 위/옆으로 (가운데를 가리지 않음) · 알림 3초 뒤 사라짐/탭하면 닫힘 · 설정 "UI 크기" 50~120% 저장 · PC는 100%
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3190), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s30');
const scale = (p) => p.evaluate(() => ({ s: getComputedStyle(document.documentElement).getPropertyValue('--ui-scale').trim() || getComputedStyle(document.body).getPropertyValue('--ui-scale').trim(), narrow: document.body.classList.contains('narrow') }));
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const toastVis = (p) => p.evaluate(() => { const t = document.getElementById('toast'); return !!t && !t.hidden && getComputedStyle(t).display !== 'none' && getComputedStyle(t).visibility !== 'hidden' && parseFloat(getComputedStyle(t).opacity) > 0.05 && t.textContent.trim().length > 0; });

async function game(ctx, errors) {
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await p.goto(BASE + '?debug=1&quick=1');
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(500);
  return p;
}

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_a' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ───── PC ─────
    const dctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const D = await game(dctx, errors);
    let sc = await scale(D);
    check('PC는 100% (좁은 화면 아님)', sc.s === '1' && !sc.narrow, JSON.stringify(sc));
    await dctx.close();

    // ───── 폰 ─────
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const P = await game(ctx, errors);
    sc = await scale(P);
    check('폰은 기본 70%', sc.s === '0.7' && sc.narrow, JSON.stringify(sc));
    // 알림: 3초 뒤 자동으로 사라짐
    await send(P, 'bpBuy', { id: 'ring_wall' }); // 봇이 오기 전 → buildError 알림
    await P.waitForFunction(() => document.getElementById('toast')?.textContent.includes('봇'), null, { timeout: 4000 }).catch(() => {});
    const t0 = Date.now();
    check('알림이 뜸', await toastVis(P), await P.evaluate(() => document.getElementById('toast').textContent));
    const box = await P.evaluate(() => { const r = document.getElementById('toast').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; });
    check('폰: 알림은 위쪽 (가운데를 가리지 않음)', box.bottom < box.h * 0.35, JSON.stringify(box));
    let gone = false;
    while (Date.now() - t0 < 5000) { if (!(await toastVis(P))) { gone = true; break; } await sleep(100); }
    const el = Date.now() - t0;
    check('알림은 3초 안에 자동으로 사라짐', gone && el <= 3400, `${el}ms`);
    // 탭하면 바로 닫힘
    await send(P, 'bpBuy', { id: 'ring_wall' });
    await P.waitForFunction(() => { const t = document.getElementById('toast'); return t && !t.hidden && t.textContent.includes('봇'); }, null, { timeout: 4000 }).catch(() => {});
    await sleep(300);
    const tb = await P.evaluate(() => { const r = document.getElementById('toast').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await P.touchscreen.tap(tb.x, tb.y);
    await sleep(350);
    check('알림을 탭하면 바로 닫힘', !(await toastVis(P)));
    // 역할 선택 창: 위쪽
    await send(P, 'debug', { action: 'botsOwned', n: 3 }); await send(P, 'debug', { action: 'botUnlock' });
    // 33단계: 봇이 처음부터 있어서 도착 때 창이 저절로 뜨지 않음 → K 창의 "역할 바꾸기"로 엶
    await sleep(800);
    await P.evaluate(() => document.querySelector('#party-list .party-bp').click()); await sleep(500);
    await P.evaluate(() => document.querySelector('#bp-panel .bp-roles-btn').click()); await sleep(300);
    await P.evaluate(() => { document.getElementById('bp-panel').hidden = true; });
    await P.waitForFunction(() => { const e = document.getElementById('bot-roles'); return e && !e.hidden; }, null, { timeout: 5000 }).catch(() => {});
    const rb = await P.evaluate(() => { const b = document.querySelector('#bot-roles .br-box')?.getBoundingClientRect(); return b ? { top: b.top, bottom: b.bottom, h: innerHeight } : null; });
    check('폰: 역할 선택 창은 위쪽 · 화면 가운데 아래는 비어 있음', rb && rb.top < 80 && rb.bottom < rb.h * 0.62, JSON.stringify(rb));
    await P.screenshot({ path: OUT + 'phone_roles.png' });
    await P.evaluate(() => { document.getElementById('bot-roles').hidden = true; });
    // 배치도 창(K): 위쪽 절반 안
    await P.evaluate(() => document.querySelector('#party-list .party-bp').click()); await sleep(600);
    const bp = await P.evaluate(() => { const r = document.getElementById('bp-panel').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: innerWidth, h: innerHeight }; });
    check('폰: 배치도 창은 위쪽 (아래 절반은 게임 화면)', bp.top < 60 && bp.bottom <= bp.h * 0.5 && bp.right <= bp.w + 1, JSON.stringify(bp));
    await P.screenshot({ path: OUT + 'phone_bp.png' });
    await P.evaluate(() => document.querySelector('#bp-panel .bag-close').click()); await sleep(200);
    // 설정: UI 크기 슬라이더
    await P.evaluate(() => document.querySelector('[data-open-settings]').click()); await sleep(400);
    const row = await P.evaluate(() => { const i = document.getElementById('set-uiscale'); return i ? { min: i.min, max: i.max, val: i.value, txt: document.getElementById('set-uiscale-val').textContent } : null; });
    check('설정에 "UI 크기" 슬라이더 (50~120%)', row && row.min === '50' && row.max === '120' && row.txt.includes('70%'), JSON.stringify(row));
    await P.evaluate(() => { const i = document.getElementById('set-uiscale'); i.value = '100'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(200);
    sc = await scale(P);
    const saved = await P.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.settings') || '{}').uiScale);
    check('슬라이더 100% → 바로 적용 · 저장', sc.s === '1' && saved === 1, JSON.stringify(sc) + ' saved=' + saved);
    await P.evaluate(() => { const i = document.getElementById('set-uiscale'); i.value = '50'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }); await sleep(200);
    check('최소 50%', (await scale(P)).s === '0.5');
    await P.screenshot({ path: OUT + 'phone_settings.png' });
    await P.reload();
    await P.waitForFunction(() => document.documentElement && getComputedStyle(document.documentElement).getPropertyValue('--ui-scale').trim() !== '', null, { timeout: 15000 }).catch(() => {});
    await sleep(800);
    console.log('after reload', await P.evaluate(() => localStorage.getItem('coop-survival.settings')));
    check('다시 열어도 저장된 크기 (50%)', (await scale(P)).s === '0.5', JSON.stringify(await scale(P)));
    await P.evaluate(() => document.querySelector('[data-open-settings]').click()); await sleep(300);
    await P.evaluate(() => document.getElementById('set-uiscale-auto').click()); await sleep(200);
    check('"자동"을 누르면 폰 기본 70%로', (await scale(P)).s === '0.7' && (await P.evaluate(() => document.getElementById('set-uiscale-val').textContent)).includes('자동'));
    check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  } catch (e) { fails++; console.log('ERROR', e); }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
