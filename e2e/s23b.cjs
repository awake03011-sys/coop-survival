// 20단계 2부: 조작 단순화 — E 상호작용 · Tab 메뉴 · 빠른 칸 · 고급 단축키 · 폰 버튼 5개
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3135), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s23');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_c', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const SH = require(D + 'data/shop.js');
const AD = require(D + 'data/adventure.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['buildError', 'shopDone', 'tameStart', 'mail']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const clearEv = (p, n) => p.evaluate((n) => (window.__ev[n] = []), n);
const st = (p) => p.evaluate(() => { const r = window.__game.room; const s = r.state; const bag = {}; s.players.get(r.sessionId).bag.forEach((v, k) => (bag[k] = v)); return { coins: s.coins, deals: s.deals, bag, wood: s.wood, stone: s.stone, carrot: s.carrot, day: s.day }; });
const clickRow = (p, sel, btnIdx) => p.evaluate(([sel, i]) => { const row = document.querySelector(sel); const b = row?.querySelectorAll('.shop-btns button')[i]; if (!b || b.disabled) return false; b.click(); return true; }, [sel, btnIdx]);


const shown = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter(e => !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0).map(e => e.id || e.className), sel);
const interact = (p) => p.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const t = g.interactLabel; return { label: t?.visible ? t.text : '', btn: document.querySelector('#btn-interact small')?.textContent, idle: document.querySelector('#btn-interact').classList.contains('idle') }; });
const tp = async (p, x, y) => { await dbg(p, { action: 'tp', x, y }); await sleep(500); };
const meal = (p) => p.evaluate(() => window.__game.room.state.meal);
const hp = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { hp: q.hp, max: q.maxHp }; });

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_c' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.name', '딸'));
  await A.goto(BASE + '?debug=1&quick=1&adv=1');
  await inGame(A); await hook(A);
  await send(A, 'chooseClass', { cls: 'unicorn' }); await sleep(500);
  await dbg(A, { action: 'god' }); await clean(A);
  const sign = AD.signTile(AD.advGeometry(AD.ADV.mapTiles));
  const code = await A.evaluate(() => window.__game.room.roomId);

  // ── 화면 버튼: 메뉴 · 건설 · 상호작용 · 스킬 (PC) ──
  const btns = await shown(A, '#controls button');
  check('PC 버튼 6개 (메뉴·건설·상호작용·스킬·두 번째 스킬·궁극기 — 61단계 모든 직업 3칸)', JSON.stringify(btns.sort()) === JSON.stringify(['btn-build', 'btn-interact', 'btn-menu', 'btn-skill', 'btn-skill2', 'btn-ult'].sort()), JSON.stringify(btns));
  check('예전 버튼(먹기·요리·가방·상점…)은 화면에 없음', (await shown(A, '#btn-eat, #btn-cook, #btn-bag, #btn-shop, #btn-tame, #btn-give, #btn-forge, #btn-warp')).length === 0);
  check('빠른 사용 칸 4개 (1번 회복식)', (await A.evaluate(() => [...document.querySelectorAll('#quickbar .quick-slot')].map(b => b.dataset.item))).join(',') === 'meal,potion_heal,,');

  // ── 상점 짓기 → 가까이 가면 "G 상점 열기" ──
  const stx = sign.tx + 3, sty = sign.ty - 5;
  const shopC = { x: (stx + 1) * T, y: (sty + 1) * T };
  await tp(A, shopC.x, shopC.y + 150);
  await dbg(A, { action: 'give', res: { wood: 300, stone: 300, iron: 50, ore: 50, food: 50 } });
  await send(A, 'build', { kind: 'shop', tx: stx, ty: sty }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(400);
  await dbg(A, { action: 'coins', n: 500 });
  await tp(A, shopC.x + 600, shopC.y + 200);
  let it = await interact(A);
  check('멀리서는 안내 없음 (✋ 흐림)', !it.label && it.idle, JSON.stringify(it));
  await A.keyboard.press('g'); await sleep(300);
  check('할 게 없으면 E: 안내', (await txt(A, '#toast')).includes('할 수 있는 게 없어요'));
  await tp(A, shopC.x + 20, shopC.y + 90); await sleep(300);
  it = await interact(A);
  check('상점 가까이: "G 🏪 상점 열기" 안내 (64단계: E→G) + 버튼 아이콘', it.label.startsWith('G') && it.label.includes('상점 열기') && !it.idle && it.btn.includes('상점'), JSON.stringify(it));
  await A.screenshot({ path: OUT + 'pc_interact_shop.png' });
  // 고급 단축키가 꺼져 있으면 O 안 됨 (33단계부터 상점 단축키는 O, V 는 고급 건설 메뉴)
  await A.keyboard.press('o'); await sleep(300);
  check('O (고급 단축키 꺼짐): 상점 안 열림', !(await vis(A, '#shop-modal')));
  await A.keyboard.press('g'); await sleep(400);
  check('E: 상점 열림', await vis(A, '#shop-modal'));
  await A.keyboard.press('Escape'); await sleep(300);
  check('Esc: 닫힘', !(await vis(A, '#shop-modal')));

  // ── Tab 큰 메뉴 ──
  await A.keyboard.press('Tab'); await sleep(400);
  check('Tab: 메뉴 탭 줄 + 가방', await vis(A, '#menu-tabs') && await vis(A, '#bag-panel'));
  const tabs = await A.evaluate(() => [...document.querySelectorAll('#menu-tabs button[data-tab]')].map(b => b.dataset.tab).join(','));
  check('탭: 가방·장비·요리·펫·배치도·도감·모자·지도', tabs === 'bag,gear,cook,pet,bp,dex,hat,map', tabs);
  await A.screenshot({ path: OUT + 'pc_menu_bag.png' });
  await A.click('#menu-tabs [data-tab="cook"]'); await sleep(400);
  check('요리 탭', await vis(A, '#cook-panel') && !(await vis(A, '#bag-panel')));
  let m0 = await meal(A);
  await A.click('#cook-panel [data-cook="food"]'); await sleep(400);
  check('요리 탭에서 식량으로 요리', (await meal(A)) === m0 + 1, `${m0} → ${await meal(A)}`);
  await A.screenshot({ path: OUT + 'pc_menu_cook.png' });
  await A.click('#menu-tabs [data-tab="pet"]'); await sleep(300);
  check('펫 탭', await vis(A, '#pet-panel'));
  await A.click('#menu-tabs [data-tab="dex"]'); await sleep(300);
  check('도감 탭', await vis(A, '#collection-modal') && await A.evaluate(() => document.querySelector('#collection-tabs .on')?.dataset.tab === 'dex'));
  await A.click('#menu-tabs [data-tab="hat"]'); await sleep(300);
  check('모자 탭', await A.evaluate(() => document.querySelector('#collection-tabs .on')?.dataset.tab === 'achv'));
  await A.click('#menu-tabs [data-tab="map"]'); await sleep(300);
  check('지도 탭: 큰 지도', await A.evaluate(() => document.querySelector('#minimap').classList.contains('big')) && !(await vis(A, '#collection-modal')));
  await A.keyboard.press('Escape'); await sleep(300);
  check('Esc: 메뉴 통째로 닫힘', !(await vis(A, '#menu-tabs')) && !(await A.evaluate(() => document.querySelector('#minimap').classList.contains('big'))));
  await A.keyboard.press('Tab'); await sleep(300);
  check('다시 Tab: 마지막 탭(지도)', await A.evaluate(() => document.querySelector('#minimap').classList.contains('big')));
  await A.keyboard.press('Tab'); await sleep(300);
  check('Tab 한 번 더: 닫힘', !(await vis(A, '#menu-tabs')));
  // 폰 메뉴 버튼과 같음
  await A.click('#btn-menu'); await sleep(300);
  check('☰ 버튼: 메뉴 열림', await vis(A, '#menu-tabs'));
  await A.click('#menu-tabs .menu-close'); await sleep(300);

  // ── 빠른 칸: 1 = 회복식 먹기, 가방에서 넣기 ──
  await dbg(A, { action: 'god' }); await dbg(A, { action: 'hurt', amount: 50 }); await sleep(300);
  await send(A, 'shopBuy', { item: 'potion_speed', n: 2 }); await sleep(300);
  m0 = await meal(A);
  await A.keyboard.press('1'); await sleep(400);
  const m1 = await meal(A);
  check('숫자 1: 회복식 먹기', m1 === m0 - 1, `${m0} → ${m1} ${await txt(A, '#toast')}`);
  await A.keyboard.press('Tab'); await sleep(300);
  await A.click('#menu-tabs [data-tab="bag"]'); await sleep(400);
  const assigned = await A.evaluate(() => { const c = [...document.querySelectorAll('.bag-cell')].find(x => x.querySelector('.bag-slot')?.dataset.item === 'potion_speed'); const b = c?.querySelector('.bag-quick button[data-quick="2"]'); if (!b) return false; b.click(); return true; });
  await sleep(300);
  check('가방에서 3번 칸에 번개 물약 넣기', assigned && (await A.evaluate(() => document.querySelector('#quickbar [data-slot="2"]').dataset.item)) === 'potion_speed');
  await A.keyboard.press('Escape'); await sleep(300);
  await A.keyboard.press('3'); await sleep(500);
  const spd = await A.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).speedSec; });
  check('숫자 3: 번개 물약 사용', spd > 0, `speedSec=${spd}`);
  check('빠른 칸은 이 기기에 저장', (await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.quick'))[2])) === 'potion_speed');
  await dbg(A, { action: 'god' });

  // ── 대장간 · 표지판 · 건물 정보 · 길들이기 ──
  const ftx = sign.tx - 9, fty = sign.ty + 9;
  await clearEv(A, 'buildError');
  await tp(A, (ftx + 0.5) * T, (fty + 3.5) * T);
  await dbg(A, { action: 'give', res: { copper: 20, iron: 30, stone: 100 } });
  await send(A, 'build', { kind: 'workbench', tx: ftx + 2, ty: fty }); await sleep(200); await dbg(A, { action: 'finishBuilds' }); await sleep(300);
  await send(A, 'build', { kind: 'furnace', tx: ftx + 3, ty: fty }); await sleep(200); await dbg(A, { action: 'finishBuilds' }); await sleep(300);
  await send(A, 'build', { kind: 'blacksmith', tx: ftx, ty: fty }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(400);
  await tp(A, (ftx + 0.5) * T, (fty + 1.6) * T);
  it = await interact(A);
  it.err = await ev(A, 'buildError'); it.forge = (await A.evaluate(() => { const o = []; window.__game.room.state.buildings.forEach(b => o.push(b.kind)); return o; }));
  check('대장간: "무기 강화" 안내', it.label.includes('무기 강화'), JSON.stringify(it));
  const wl = await A.evaluate(() => window.__game.room.state.weaponLevel);
  await A.keyboard.press('g'); await sleep(400);
  check('E: 무기 강화', (await A.evaluate(() => window.__game.room.state.weaponLevel)) === wl + 1);
  const sp = { x: (sign.tx + 0.5) * T, y: (sign.ty + 0.5) * T };
  await tp(A, sp.x, sp.y + 50);
  it = await interact(A);
  check('표지판: "마을 이름 바꾸기"', it.label.includes('마을 이름'), JSON.stringify(it));
  await A.keyboard.press('g'); await sleep(300);
  check('E: 마을 이름 창', await vis(A, '#village-modal'));
  await A.click('#village-cancel'); await sleep(200);
  // 내 벽 정보
  const wtx = sign.tx + 6, wty = sign.ty + 4;
  await tp(A, (wtx + 0.5) * T, (wty + 1.6) * T);
  await send(A, 'build', { kind: 'wood_wall', tx: wtx, ty: wty }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(400);
  it = await interact(A);
  check('내 건물 옆: "정보·업그레이드"', it.label.includes('정보·업그레이드'), JSON.stringify(it));
  await A.keyboard.press('g'); await sleep(400);
  check('E: 건설 모드 + 업그레이드 창', await vis(A, '#upgrade-panel') && await vis(A, '#build-bar'));
  await A.keyboard.press('Escape'); await sleep(300);
  // 길들이기
  await dbg(A, { action: 'meal', n: 5 });
  await tp(A, sp.x + 400, sp.y + 400);
  await dbg(A, { action: 'spawn', kind: 'wolf', dx: 50, dy: 0 }); await sleep(400);
  it = await interact(A);
  check('밤 손님 옆: "길들이기" 안내 (체력 가득해도)', it.label.includes('길들이기'), JSON.stringify(it));
  await clearEv(A, 'tameStart');
  await A.keyboard.press('g'); await sleep(400);
  check('E: 길들이기 시작', (await ev(A, 'tameStart')).length === 1);
  await A.screenshot({ path: OUT + 'pc_tame.png' });
  await sleep(1200);
  await dbg(A, { action: 'nuke' });

  // ── 고급 단축키 켜기 ──
  await A.evaluate(() => document.querySelector('[data-open-settings]')?.click());
  await A.evaluate(() => { const s = document.querySelector('#settings-modal'); s.hidden = false; });
  await sleep(200);
  check('설정: 고급 단축키 · 조작법 보기', await vis(A, '#set-advkeys') && await vis(A, '#set-guide'));
  await A.click('#set-guide'); await sleep(300);
  check('조작법 그림', await vis(A, '#controls-guide'));
  await A.screenshot({ path: OUT + 'controls_guide.png' });
  await A.click('#controls-guide .guide-close'); await sleep(200);
  await A.check('#set-advkeys'); await sleep(100);
  await A.click('#settings-close'); await sleep(200);
  await tp(A, shopC.x + 20, shopC.y + 90); await dbg(A, { action: 'nuke' });
  check('설정 저장됨', await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.settings')).advancedKeys === true));
  await A.keyboard.press('o'); await sleep(400);
  check('고급 단축키 켜면 O: 상점', await vis(A, '#shop-modal'));
  await A.keyboard.press('Escape'); await sleep(200);
  await A.evaluate(() => { const s = JSON.parse(localStorage.getItem('coop-survival.settings')); s.advancedKeys = false; localStorage.setItem('coop-survival.settings', JSON.stringify(s)); });

  // ── 폰: 조이스틱 + 버튼 5개 ──
  const P = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
  P.on('pageerror', e => errors.push('phone: ' + e.message));
  await P.addInitScript(() => localStorage.setItem('coop-survival.name', '폰'));
  await P.goto(BASE + `?room=${code}&debug=1&quick=1`);
  await inGame(P); await clean(P);
  await send(P, 'chooseClass', { cls: 'warrior' }); await sleep(400); await clean(P);
  const pb = await shown(P, '#controls button');
  // 36단계: 전사는 두 번째 스킬(가시 함성) 버튼 · 40단계: 폰 메뉴 버튼은 오른쪽 위 구석 아이콘 줄로 옮김
  check('폰 버튼 7개 (건설·상호작용·스킬·두 번째 스킬·궁극기·공격·대시)', JSON.stringify(pb.sort()) === JSON.stringify(['btn-action', 'btn-build', 'btn-dash', 'btn-interact', 'btn-skill', 'btn-skill2', 'btn-ult'].sort()), JSON.stringify(pb));
  check('폰: 메뉴 버튼은 구석 아이콘 줄', await P.evaluate(() => { const b = document.querySelector('#corner-icons #btn-menu'); return !!b && b.getBoundingClientRect().width > 0; }));
  check('폰: 빠른 칸 아래', await vis(P, '#quickbar'));
  await dbg(P, { action: 'tp', x: shopC.x + 20, y: shopC.y + 90 }); await dbg(P, { action: 'nuke' }); await sleep(800);
  const pi = await interact(P);
  check('폰: 상호작용 버튼이 🏪 로 바뀜', !pi.idle && pi.btn.includes('상점') && await P.evaluate(() => document.querySelector('#btn-interact .icon').textContent === '🏪'), JSON.stringify(pi));
  await P.screenshot({ path: OUT + 'phone_interact.png' });
  await P.tap('#btn-interact'); await sleep(500);
  check('폰: 상호작용 버튼으로 상점 열기', await vis(P, '#shop-modal'));
  await P.evaluate(() => { for (const b of document.querySelectorAll('#shop-modal button')) if (/닫기|✕/.test(b.textContent) || b.getAttribute('aria-label') === '닫기') { b.click(); break; } }); await sleep(300);
  check('폰: 상점 닫기', !(await vis(P, '#shop-modal')));
  await P.tap('#btn-menu'); await sleep(400);
  check('폰: ☰ 메뉴', await vis(P, '#menu-tabs'));
  await P.screenshot({ path: OUT + 'phone_menu.png' });

  check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  await browser.close(); global.__srv.kill();
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); global.__srv?.kill(); process.exit(1); });
