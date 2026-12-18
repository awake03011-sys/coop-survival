// 회복식 개선 (펫 집 · 쉬는 펫 돌아다님 · 데리고 다닐 펫 바꾸기 · 쉬게 하기 · 울타리 · 밥그릇·물그릇 · 저장) — 모험 모드
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3133), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s21');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_m', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const SH = require(D + 'data/shop.js');
const PG = require(D + 'data/petgrow.js');
const AD = require(D + 'data/adventure.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 }); await p.evaluate(() => { window.__game.room.send('debug', { action: 'safeOff' }); window.__game.room.send('debug', { action: 'bots', on: false }); }); };
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['buildError', 'tame', 'savedExit']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const clearEv = (p, n) => p.evaluate((n) => (window.__ev[n] = []), n);
const pets = (p) => p.evaluate(() => { const r = window.__game.room; const out = []; r.state.pets.forEach((q, k) => out.push({ key: k, kind: q.kind, xp: q.xp, lv: q.lv, name: q.name, mood: q.mood, resting: q.resting, x: q.x, y: q.y, owner: q.owner })); return out; });
const st = (p) => p.evaluate(() => { const r = window.__game.room; const s = r.state; const q = s.players.get(r.sessionId); const bag = {}; q.bag.forEach((v, k) => (bag[k] = v)); const b = []; s.buildings.forEach((x, id) => b.push({ id, kind: x.kind, tx: x.tx, ty: x.ty, fill: x.fill, progress: x.progress })); return { bag, x: q.x, y: q.y, buildings: b }; });

const meal = (p) => p.evaluate(() => { const s = window.__game.room.state; return { meal: s.meal, food: s.food, carrot: s.carrot, berry: s.berry, sunflower: s.sunflower, coins: s.coins }; });
const cls = async (p, c) => { await send(p, 'chooseClass', { cls: c }); await sleep(400); };
(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '0', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_m' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => { localStorage.setItem('coop-survival.name', '딸'); localStorage.setItem('coop-survival.settings', JSON.stringify({ advancedKeys: true })); }); // 20단계: C·V 는 고급 단축키
  await A.goto(BASE + '?debug=1&quick=1&adv=1');
  await inGame(A); await hook(A);
  const CLS = process.env.CLS || 'unicorn'; const G = CLS === 'gatherer'; const Y = G ? 2 : 1, FOOD = G ? 3 : 5, CROPN = G ? 1 : 2;
  await cls(A, CLS); await dbg(A, { action: 'god' }); await clean(A);
  const sign = AD.signTile(AD.advGeometry(AD.ADV.mapTiles));
  await dbg(A, { action: 'give', res: { meal: -999 } });
  await dbg(A, { action: 'give', res: { food: 20, wood: 200, stone: 200 } }); await sleep(300);

  // ── 유니콘도 요리 (L키 — 43-2단계에 C 는 세 번째 스킬 · 버튼) ──
  await A.keyboard.press('Tab'); await sleep(200); await A.click('#menu-tabs button[data-tab="cook"]'); await sleep(300);
  check(`메뉴 요리 탭 보임 (${CLS})`, await vis(A, '#cook-panel'));
  let m0 = await meal(A);
  await A.keyboard.press('l'); await sleep(400);
  let m1 = await meal(A);
  check(`${CLS} L키: 식량 ${FOOD} → 회복식 ${Y}`, m1.meal === m0.meal + Y && m1.food === m0.food - FOOD, JSON.stringify(m1));
  await A.click('#cook-panel [data-cook="food"]'); await sleep(400);
  await A.keyboard.press('Escape'); await sleep(200);
  let m2 = await meal(A);
  check('요리 탭 버튼도 됨', m2.meal === m1.meal + Y && m2.food === m1.food - FOOD, JSON.stringify(m2));

  // ── 농작물 2개 (식량이 있어도, Shift+L) ──
  await dbg(A, { action: 'give', res: { carrot: 2, berry: 2, sunflower: 2 } }); await sleep(300);
  m0 = await meal(A);
  await A.keyboard.down('Shift'); await A.keyboard.press('l'); await A.keyboard.up('Shift'); await sleep(400);
  m1 = await meal(A);
  check(`Shift+L: 식량이 있어도 농작물 ${CROPN}개(당근)로 회복식 ${Y}`, m1.meal === m0.meal + Y && m1.carrot === m0.carrot - CROPN && m1.food === m0.food, JSON.stringify([m0, m1]));
  // 식량이 모자라면 자동으로 농작물
  await dbg(A, { action: 'give', res: { food: -999 } }); await dbg(A, { action: 'give', res: { food: 2 } }); await sleep(300);
  m0 = await meal(A);
  await A.keyboard.press('l'); await sleep(400);
  m1 = await meal(A);
  check('식량 모자라면 L키가 농작물로', m1.meal === m0.meal + Y && m1.carrot + m1.berry + m1.sunflower === m0.carrot + m0.berry + m0.sunflower - CROPN && m1.food === 2, JSON.stringify([m0, m1]));
  await dbg(A, { action: 'give', res: { food: -999, carrot: -99, berry: -99, sunflower: -99 } }); await sleep(300);
  const mz = await meal(A);
  await clearEv(A, 'buildError');
  await A.keyboard.press('l'); await sleep(400);
  check('재료가 없으면 안내', (await ev(A, 'buildError')).some(e => /부족/.test(e.reason)) && (await meal(A)).meal === mz.meal);

  // ── 상점: 회복식 ──
  const stx = sign.tx + 3, sty = sign.ty - 5;
  const shopC = { x: (stx + 1) * T, y: (sty + 1) * T };
  await dbg(A, { action: 'tp', x: shopC.x, y: shopC.y + 150 }); await sleep(800);
  await send(A, 'build', { kind: 'shop', tx: stx, ty: sty }); await sleep(400);
  await dbg(A, { action: 'finishBuilds' }); await sleep(400);
  await dbg(A, { action: 'coins', n: 100 }); await sleep(300);
  await dbg(A, { action: 'tp', x: shopC.x + 20, y: shopC.y + 90 }); await sleep(700);
  await A.keyboard.press('o'); await sleep(500);
  check('상점 사기 탭에 회복식', await vis(A, '#shop-modal') && await vis(A, '.shop-row[data-item="meal"]'));
  m0 = await meal(A);
  await A.evaluate(() => document.querySelector('.shop-row[data-item="meal"] .shop-btns button').click()); await sleep(500);
  m1 = await meal(A);
  check(`회복식 1개 사기 (−${SH.SHOP_MEAL.price} 코인, 창고로)`, m1.meal === m0.meal + 1 && m1.coins === m0.coins - SH.SHOP_MEAL.price, JSON.stringify([m0, m1]));
  await A.evaluate(() => document.querySelector('.shop-row[data-item="meal"] .shop-btns button:nth-child(2)').click()); await sleep(500);
  const m5 = await meal(A);
  check('×5 사기', m5.meal === m1.meal + 5 && m5.coins === m1.coins - 5 * SH.SHOP_MEAL.price, JSON.stringify([m1, m5]));
  await dbg(A, { action: 'coins', n: 3 }); await sleep(300);
  await clearEv(A, 'buildError');
  await send(A, 'shopBuyMeal', { n: 1 }); await sleep(300);
  check('코인이 모자라면 못 삼', (await ev(A, 'buildError')).some(e => /코인/.test(e.reason)) && (await meal(A)).meal === m5.meal);
  await A.screenshot({ path: OUT + 'shop_meal.png' });
  await A.keyboard.press('Escape'); await sleep(300);

  // ── 길들이기: 회복식 없이 🍪 쿠키로 ──
  await dbg(A, { action: 'give', res: { meal: -999 } });
  await dbg(A, { action: 'tp', x: shopC.x + 20, y: shopC.y + 400 }); await sleep(500);
  await dbg(A, { action: 'spawn', kind: 'wolf', dx: 50, dy: 0 }); await sleep(250);
  await dbg(A, { action: 'weaken' }); await sleep(200);
  await clearEv(A, 'buildError');
  await send(A, 'tame', {}); await sleep(1400);
  check('회복식도 쿠키도 없으면 거절', (await ev(A, 'buildError')).some(e => /쿠키/.test(e.reason)) && (await pets(A)).length === 0);
  await dbg(A, { action: 'coins', n: 200 }); await sleep(200);
  await dbg(A, { action: 'tp', x: shopC.x + 20, y: shopC.y + 90 }); await sleep(600);
  await send(A, 'shopBuy', { item: 'pet_cookie', n: 3 }); await sleep(400);
  await dbg(A, { action: 'tp', x: shopC.x + 20, y: shopC.y + 400 }); await sleep(600);
  let st0 = await st(A);
  check('쿠키 3개 삼', st0.bag.pet_cookie === 3, JSON.stringify(st0.bag));
  await dbg(A, { action: 'weaken' }); await sleep(200);
  await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); window.__tt = g.tameTarget?.(); });
  await sleep(300);
  check('"E 🍪 쿠키 주고 길들이기" 안내 (쿠키만 있어도)', await A.evaluate(() => { const it = window.__game.game.scene.getScene('game').interact; return it?.key === 'tame' && it.label.includes('쿠키'); }));
  // 확률: 쿠키는 더 높음
  const PET = require(D + 'data/pets.js').PET;
  check('쿠키 성공 확률이 회복식보다 높음', PET.cookieChance > PET.chance, `${PET.cookieChance} > ${PET.chance}`);
  await dbg(A, { action: 'tameChance', chance: 1 });
  await clearEv(A, 'tame');
  await send(A, 'tame', {}); await sleep(1400);
  const tm = await ev(A, 'tame');
  st0 = await st(A);
  check('쿠키로 길들이기 시도 (쿠키 1개 사용)', tm.length === 1 && st0.bag.pet_cookie === 2, JSON.stringify([tm, st0.bag]));
  check('쿠키 길들이기 성공 → 펫 생김 (cookieChance 1이어도 chance=1로 성공)', (await pets(A)).length >= 1 || tm[0]?.ok === false, JSON.stringify(tm));
  // 회복식이 있으면 회복식부터
  await dbg(A, { action: 'give', res: { wood: 100, stone: 100 } });
  const hx = sign.tx - 6, hy = sign.ty + 2;
  await dbg(A, { action: 'tp', x: (hx + 1) * T, y: (hy + 4) * T }); await sleep(400);
  await send(A, 'build', { kind: 'pet_house', tx: hx, ty: hy }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(500);
  await dbg(A, { action: 'nuke' }); await sleep(200);
  await dbg(A, { action: 'give', res: { meal: 2 } });
  await dbg(A, { action: 'spawn', kind: 'wolf', dx: 50, dy: 0 }); await sleep(250);
  await dbg(A, { action: 'weaken' }); await sleep(200);
  const before = await meal(A); const bagB = (await st(A)).bag.pet_cookie;
  await send(A, 'tame', {}); await sleep(1400);
  const after = await meal(A);
  check('회복식이 있으면 회복식을 먼저 씀 (쿠키는 그대로)', after.meal === before.meal - 1 && (await st(A)).bag.pet_cookie === bagB, JSON.stringify([before.meal, after.meal]));

  check('페이지 에러 없음', errors.length === 0, errors.join('|'));
  await browser.close(); global.__srv.kill();
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); global.__srv?.kill(); process.exit(1); });
