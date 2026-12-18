// 27단계 4부: 장비 창 — Tab 메뉴 ⚔️ 장비 · 장착 칸 · 가방 · 비교(초록/빨강) · 장착/분해/팔기 버튼 · 동료 장비 · 이름 옆 아이콘
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3197), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s30');
const SAVES = OUT + 'saves_d';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const vis = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== "none"; }, sel);

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const open = async (url, vp = { width: 1200, height: 800 }, name) => {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2 });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((name) => { localStorage.setItem('coop-survival.tutorialDone', '1'); if (name) localStorage.setItem('coop-survival.name', name); }, name);
    await p.goto(BASE + url); await inGame(p);
    return { ctx, p };
  };
  try {
    let { ctx, p: A } = await open('?debug=1&quick=1&adv=1', undefined, '딸기');
    await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(500);
    await dbg(A, { action: 'god' }); await clean(A);
    const code = await A.evaluate(() => window.__game.room.roomId);
    const { ctx: ctxB, p: B } = await open(`?room=${code}&debug=1&quick=1`, undefined, '토끼');
    await send(B, 'chooseClass', { cls: 'warrior' }); await sleep(800); await clean(B);
    // 장비 주기: A — 활(희귀) 장착 + 가방에 활(전설) · 검(영웅, 다른 직업) · 투구 · 신발 등
    await dbg(A, { action: 'gearGive', r: 2, base: 'bow' });
    await dbg(A, { action: 'gearGive', r: 1, base: 'helm' });
    await dbg(A, { action: 'gearGive', r: 0, base: 'boots' });
    await sleep(400);
    let st = await A.evaluate(() => window.__game.room.state);
    for (const b of ['bow', 'helm', 'boots']) {
      const id = await A.evaluate((b) => { const g = window.__gearStore; return null; }, b);
    }
    // 화면에서 장착 (메뉴 → 장비 → 가방 칸 → 장착 버튼)
    await A.keyboard.press('Tab'); await sleep(400);
    await A.click('#menu-tabs [data-tab="gear"]'); await sleep(400);
    check('Tab 메뉴에 ⚔️ 장비 탭 · 창 열림', await vis(A, '#gear-panel'));
    for (let i = 0; i < 3; i++) {
      await A.click('#gear-panel .gear-bag .gear-cell'); await sleep(250);
      await A.click('#gear-panel [data-act="equip"]'); await sleep(450);
    }
    let eqN = await A.evaluate(() => [...document.querySelectorAll('#gear-panel .gear-eq .gear-ic:not(.empty)')].length);
    check('화면에서 장착: 장착 칸 3개 채워짐', eqN === 3, `${eqN}`);
    await dbg(A, { action: 'gearGive', r: 4, base: 'bow', fx: 'thunder' });
    await dbg(A, { action: 'gearGive', r: 3, base: 'sword' });
    await dbg(A, { action: 'gearGive', r: 3, base: 'helm' });
    await dbg(A, { action: 'gearGive', r: 2, base: 'ring' });
    await dbg(A, { action: 'gearGive', r: 1, base: 'amulet' });
    await dbg(A, { action: 'gearGive', r: 0, base: 'body' });
    await sleep(600);
    const bagN = await A.evaluate(() => document.querySelectorAll('#gear-panel .gear-bag .gear-cell').length);
    check('가방 장비 목록 (6개) · 등급 테두리', bagN === 6 && (await A.evaluate(() => document.querySelectorAll('#gear-panel .gear-bag .gear-ic.r4').length)) === 1, `${bagN}`);
    check('다른 직업 무기는 흐리게', (await A.evaluate(() => document.querySelectorAll('#gear-panel .gear-cell.noequip').length)) === 1);
    await A.screenshot({ path: OUT + 'gear_panel.png' });
    // 전설 활 누르기 → 비교
    await A.evaluate(() => { const c = [...document.querySelectorAll('#gear-panel .gear-bag .gear-cell')].find(c => c.querySelector('.gear-ic.r4')); c.click(); });
    await sleep(400);
    const cmp = await A.evaluate(() => ({ good: document.querySelectorAll('#gear-panel .gear-cmp .good').length, bad: document.querySelectorAll('#gear-panel .gear-cmp .bad').length, cols: document.querySelectorAll('#gear-panel .gear-compare .gear-card').length, btn: document.querySelector('#gear-panel [data-act="equip"]')?.disabled, sell: !!document.querySelector('#gear-panel [data-act="sell"]'), salv: !!document.querySelector('#gear-panel [data-act="salvage"]') }));
    check('비교: 새 장비 · 지금 장비 나란히 · 좋아지는 줄 초록', cmp.cols === 2 && cmp.good >= 1, JSON.stringify(cmp));
    check('버튼: 장착 · 팔기(모험) · 분해', cmp.btn === false && cmp.sell && cmp.salv);
    await A.screenshot({ path: OUT + 'gear_compare.png' });
    await A.locator('#gear-panel').screenshot({ path: OUT + 'gear_compare_panel.png' });
    // 나빠지는 비교 (빨강): 일반 갑옷 vs 없음은 초록만 → 영웅 투구 vs 고급 투구 / 일반 신발
    await dbg(A, { action: 'gearGive', r: 0, base: 'helm' }); await sleep(400);
    await A.evaluate(() => { const c = [...document.querySelectorAll('#gear-panel .gear-bag .gear-cell')][0]; c.click(); });
    await sleep(300);
    const bad = await A.evaluate(() => document.querySelectorAll('#gear-panel .gear-cmp .bad').length);
    check('나빠지는 줄은 빨강', bad >= 1, `${bad}`);
    // 다른 직업 검 → 장착 버튼 막힘
    await A.evaluate(() => { const c = document.querySelector('#gear-panel .gear-cell.noequip'); c.click(); });
    await sleep(300);
    const dis = await A.evaluate(() => { const b = document.querySelector('#gear-panel [data-act="equip"]'); return b && b.disabled && b.textContent; });
    check('다른 직업 무기: 장착 버튼 막힘 (전사 전용)', !!dis && dis.includes('전사'), String(dis));
    // 분해 버튼
    const before = await A.evaluate(() => document.querySelectorAll('#gear-panel .gear-bag .gear-cell').length);
    await A.click('#gear-panel [data-act="salvage"]'); await sleep(500);
    const after = await A.evaluate(() => document.querySelectorAll('#gear-panel .gear-bag .gear-cell').length);
    check('분해 버튼 → 가방에서 사라짐', after === before - 1, `${before} → ${after}`);
    // 동료 장비: B 가 장착하면 A 창에 보임
    await dbg(B, { action: 'gearGive', r: 3, base: 'sword' }); await dbg(B, { action: 'gearGive', r: 4, base: 'body' }); await sleep(400);
    await B.evaluate(() => 0);
    const bItems = await B.evaluate(() => new Promise((res) => { const r = window.__game.room; r.onMessage('gearInfo', (e) => res(e)); r.send('debug', { action: 'gearInfo' }); }));
    for (const it of bItems.bag) await send(B, 'gearEquip', { id: it.id });
    await sleep(1200);
    const mates = await A.evaluate(() => ({ rows: document.querySelectorAll('#gear-panel .gear-mate').length, icons: document.querySelectorAll('#gear-panel .gear-mate .gear-cell').length, txt: document.querySelector('#gear-panel .gear-mates')?.textContent }));
    check('동료 장비: 토끼 장비 2개 보임', mates.rows === 1 && mates.icons === 2 && mates.txt.includes('토끼'), JSON.stringify(mates));
    await A.evaluate(() => document.querySelector('#gear-panel .gear-mate .gear-cell').click()); await sleep(300);
    check('동료 장비 눌러서 자세히', (await A.evaluate(() => document.querySelector('#gear-panel .gear-detail')?.textContent || '')).includes('동료 장비'));
    await A.locator('#gear-panel').screenshot({ path: OUT + 'gear_mates.png' });
    // 이름 옆 장비 아이콘
    await A.keyboard.press('Escape'); await sleep(300);
    await dbg(B, { action: 'tp', x: await A.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).x + 70; }), y: await A.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).y; }) });
    await sleep(1000); await clean(A);
    const heads = await A.evaluate(() => { const s = window.__game.game.scene.getScene('game'); let n = 0; for (const v of s.players?.values?.() ?? []) if (v.gearIcon?.visible) n++; return n; });
    check('머리 위(이름 옆) 장비 아이콘', heads === 2, `${heads}`);
    await A.evaluate(() => window.__game.game.scene.getScene('game').cameras.main.setZoom(2.2)); await sleep(500);
    await A.screenshot({ path: OUT + 'gear_heads.png' });
    await A.evaluate(() => window.__game.game.scene.getScene('game').cameras.main.setZoom(1)); await sleep(300);
    await ctxB.close(); await ctx.close();

    // 생존: 장비 탭 · 팔기 버튼 없음 · 폰 화면
    ({ ctx, p: A } = await open('?debug=1&quick=1', { width: 390, height: 844 }));
    await send(A, 'chooseClass', { cls: 'gatherer' }); await sleep(500); await clean(A);
    await dbg(A, { action: 'gearGive', r: 3, base: 'pickaxe' }); await dbg(A, { action: 'gearGive', r: 2, base: 'boots' }); await sleep(400);
    await A.evaluate(() => { document.querySelector('#btn-menu, [data-btn="menu"]')?.click(); });
    await sleep(300);
    if (!(await vis(A, '#menu-tabs'))) { await A.keyboard.press('Tab'); await sleep(300); }
    await A.click('#menu-tabs [data-tab="gear"]'); await sleep(400);
    await A.click('#gear-panel .gear-bag .gear-cell'); await sleep(300);
    const surv = await A.evaluate(() => ({ sell: !!document.querySelector('#gear-panel [data-act="sell"]'), hint: document.querySelector('#gear-panel .gear-detail')?.textContent || '' }));
    check('생존: 팔기 없이 분해만 (안내)', !surv.sell && surv.hint.includes('분해만'), surv.hint.slice(-40));
    await A.screenshot({ path: OUT + 'gear_phone.png' });
    await ctx.close();
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('ERROR', e); fails++;
  } finally {
    await browser.close(); server.kill();
    console.log(fails === 0 ? 'ALL PASS' : `${fails} FAIL`);
  }
})();
