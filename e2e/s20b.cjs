// 18단계 2부: 상점 창 — [사기] [팔기] · 오늘의 특가 · 거리·코인 검사 · 데이터 파일
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3121), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s20');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_b', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const SH = require(D + 'data/shop.js');
const AD = require(D + 'data/adventure.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 }); await p.evaluate(() => { window.__game.room.send('debug', { action: 'safeOff' }); window.__game.room.send('debug', { action: 'bots', on: false }); }); };
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['buildError', 'shopDone']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const clearEv = (p, n) => p.evaluate((n) => (window.__ev[n] = []), n);
const st = (p) => p.evaluate(() => { const r = window.__game.room; const s = r.state; const bag = {}; s.players.get(r.sessionId).bag.forEach((v, k) => (bag[k] = v)); return { coins: s.coins, deals: s.deals, bag, wood: s.wood, stone: s.stone, carrot: s.carrot, day: s.day }; });
const clickRow = (p, sel, btnIdx) => p.evaluate(([sel, i]) => { const row = document.querySelector(sel); const b = row?.querySelectorAll('.shop-btns button')[i]; if (!b || b.disabled) return false; b.click(); return true; }, [sel, btnIdx]);

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_b' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];

  // ───────── 데이터 파일 ─────────
  check('물건 11종 (그림 시트 items.png 있음)', SH.ITEM_IDS.length === 11 && fs.existsSync(E2E.ROOT + '/client/public/assets/shop/items.png') && SH.ITEM_IDS.every(id => SH.ITEMS[id].price > 0 && SH.ITEMS[id].desc));
  const d1 = SH.dailyDeals(777, 1), d1b = SH.dailyDeals(777, 1);
  const days = [1, 2, 3, 4, 5, 6].map(d => SH.dailyDeals(777, d).join(','));
  check('오늘의 특가: 같은 날은 같고, 날마다 바뀜', JSON.stringify(d1) === JSON.stringify(d1b) && d1.length === SH.SHOP.dealCount && new Set(d1).size === d1.length && new Set(days).size >= 5, days.join(' | '));
  check('특가 가격 = 할인', SH.itemPrice('gift_hat', ['gift_hat']) === Math.round(120 * SH.SHOP.dealMul) && SH.itemPrice('gift_hat', []) === 120);
  check('팔기 값 (소수는 내림)', SH.sellValue('wood', 7) === 1 && SH.sellValue('wood', 10) === 2 && SH.sellValue('carrot', 4) === 12 && SH.sellValue('crystal', 3) === 15);

  // ───────── 게임: 상점 짓기 ─────────
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.name', '딸'));
  await A.goto(BASE + '?debug=1&quick=1&adv=1');
  await inGame(A); await hook(A);
  await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
  await dbg(A, { action: 'god' }); await clean(A);
  const sign = AD.signTile(AD.advGeometry(AD.ADV.mapTiles));
  const stx = sign.tx + 3, sty = sign.ty - 5;
  const shopC = { x: (stx + 1) * T, y: (sty + 1) * T };
  await dbg(A, { action: 'tp', x: shopC.x, y: shopC.y + 150 }); await sleep(800);
  await dbg(A, { action: 'give', res: { wood: 200, stone: 200 } }); await sleep(300);
  await send(A, 'build', { kind: 'shop', tx: stx, ty: sty }); await sleep(400);
  await dbg(A, { action: 'finishBuilds' }); await sleep(400);
  await dbg(A, { action: 'coins', n: 500 }); await sleep(300);

  // 멀리서는 안 열림 (V) + 서버도 거절
  await dbg(A, { action: 'tp', x: shopC.x + 600, y: shopC.y + 200 }); await sleep(600);
  await A.keyboard.press('g'); await sleep(300);
  check('멀리서 E: 상점 안 열림 + 안내', !(await vis(A, '#shop-modal')) && (await txt(A, '#toast')).includes('가까이에 할 수 있는 게 없어요'), await txt(A, '#toast'));
  await clearEv(A, 'buildError');
  await send(A, 'shopBuy', { item: 'potion_heal', n: 1 }); await sleep(300);
  check('서버: 멀리서 사기 거절', (await ev(A, 'buildError')).some(e => /상점 가까이/.test(e.reason)) && (await st(A)).coins === 500);

  // 가까이: V 로 열기
  await dbg(A, { action: 'tp', x: shopC.x + 20, y: shopC.y + 90 }); await sleep(700);
  await clean(A);
  await A.keyboard.press('g'); await sleep(500);
  check('가까이서 E: 상점 창 열림', await vis(A, '#shop-modal'));
  const rows = await A.evaluate(() => [...document.querySelectorAll('#shop-modal .shop-row:not([data-item="meal"])')].map(r => ({ item: r.dataset.item, deal: r.classList.contains('deal'), price: r.querySelector('.shop-price')?.textContent.trim(), icon: getComputedStyle(r.querySelector('.item-ic')).backgroundImage.includes('items.png') })));
  let s = await st(A);
  const deals = s.deals.split(',');
  check('사기 탭: 물건 11종 + 그림', rows.length === 11 && rows.every(r => r.icon), rows.map(r => r.item).join(','));
  check('오늘의 특가 3개 (맨 위, 할인 가격)', deals.length === 3 && rows.slice(0, 3).every(r => r.deal && deals.includes(r.item)) && rows.filter(r => r.deal).every(r => r.price.endsWith(String(SH.itemPrice(r.item, deals)))), JSON.stringify(rows.slice(0, 3)));
  check('창 위에 코인 수', (await txt(A, '#shop-modal .shop-coins')) === '500');
  await A.screenshot({ path: OUT + 'shop_buy.png' });

  // 일반 물건 사기 (1개)
  const normal = SH.ITEM_IDS.find(id => !deals.includes(id) && id === 'potion_heal') ?? SH.ITEM_IDS.find(id => !deals.includes(id));
  await clickRow(A, `#shop-modal .shop-row[data-item="${normal}"]`, 0); await sleep(500);
  s = await st(A);
  check(`사기: ${SH.ITEMS[normal].name} → 가방, 코인 −${SH.ITEMS[normal].price}`, s.bag[normal] === 1 && s.coins === 500 - SH.ITEMS[normal].price, JSON.stringify(s));
  check('산 뒤 알림', (await txt(A, '#shop-modal .shop-note')).includes('샀어요'), await txt(A, '#shop-modal .shop-note'));
  // 특가 물건 5개
  const deal = deals[0];
  const c0 = s.coins;
  await clickRow(A, `#shop-modal .shop-row[data-item="${deal}"]`, 1); await sleep(500);
  s = await st(A);
  check(`특가 ×5: ${SH.ITEMS[deal].name} (개당 ${SH.itemPrice(deal, deals)})`, s.bag[deal] >= 5 && s.coins === c0 - SH.itemPrice(deal, deals) * 5, `${c0} → ${s.coins}`);
  // 코인이 모자라면 버튼이 꺼짐 + 서버도 거절
  await dbg(A, { action: 'coins', n: 10 }); await sleep(600);
  const dis = await A.evaluate(() => { const r = document.querySelector('#shop-modal .shop-row[data-item="gift_hat"]'); return [...r.querySelectorAll('button')].map(b => b.disabled); });
  check('코인이 모자라면 사기 버튼 꺼짐', dis.every(Boolean));
  await clearEv(A, 'buildError');
  await send(A, 'shopBuy', { item: 'gift_hat', n: 1 }); await sleep(300);
  check('서버: 코인 부족 거절', (await ev(A, 'buildError')).some(e => /코인이 부족/.test(e.reason)) && (await st(A)).coins === 10);
  await send(A, 'shopBuy', { item: 'nope', n: 1 }); await send(A, 'shopBuy', { item: 'potion_heal', n: -5 }); await sleep(300);
  check('서버: 이상한 요청은 무시/1개로', (await st(A)).coins === 10 - SH.itemPrice('potion_heal', deals) || (await st(A)).coins === 10, String((await st(A)).coins));

  // ───────── 팔기 ─────────
  await dbg(A, { action: 'give', res: { wood: 100, carrot: 4, crystal: 3 } }); await sleep(300);
  await A.evaluate(() => document.querySelector('#shop-modal .shop-tabs button[data-tab="sell"]').click()); await sleep(400);
  const sellRows = await A.evaluate(() => [...document.querySelectorAll('#shop-modal .shop-row')].map(r => r.dataset.res));
  check('팔기 탭: 창고에 있는 자원·농작물', sellRows.includes('wood') && sellRows.includes('carrot') && sellRows.includes('crystal'), sellRows.join(','));
  await A.screenshot({ path: OUT + 'shop_sell.png' });
  s = await st(A);
  const w0 = s.wood, k0 = s.coins;
  await clickRow(A, '#shop-modal .shop-row[data-res="carrot"]', 2); await sleep(500);
  s = await st(A);
  check('당근 전부 팔기 → 코인 +12', s.carrot === 0 && s.coins === k0 + 12, JSON.stringify(s));
  await clickRow(A, '#shop-modal .shop-row[data-res="wood"]', 2); await sleep(500);
  const s2 = await st(A);
  check(`목재 ${w0}개 전부 → +${SH.sellValue('wood', w0)}`, s2.wood === w0 % 5 && s2.coins === s.coins + SH.sellValue('wood', w0), JSON.stringify(s2));
  check('판 뒤 알림', (await txt(A, '#shop-modal .shop-note')).includes('팔았어요'));
  // 코인이 안 되는 양은 못 팜 (목재 4개 → 0코인)
  await dbg(A, { action: 'give', res: { wood: 4 - s2.wood } }); await sleep(300);
  await clearEv(A, 'buildError');
  await send(A, 'shopSell', { res: 'wood', n: 4 }); await sleep(300);
  check('너무 적으면 안 팔림 (자원 그대로)', (await ev(A, 'buildError')).some(e => /너무 적어서/.test(e.reason)) && (await st(A)).wood === 4);
  // 7개 → 5개만 팔리고 2개 남음
  await dbg(A, { action: 'give', res: { wood: 3 } }); await sleep(300);
  const k1 = (await st(A)).coins;
  await send(A, 'shopSell', { res: 'wood', n: 7 }); await sleep(300);
  s = await st(A);
  check('코인으로 안 되는 나머지는 남김 (7개 → 5개 팔림)', s.wood === 2 && s.coins === k1 + 1, JSON.stringify(s));
  await send(A, 'shopSell', { res: 'meal_xx', n: 3 }); await send(A, 'shopSell', { res: 'coins', n: 3 }); await sleep(200);
  check('서버: 없는 자원은 무시', (await st(A)).coins === k1 + 1);

  // Esc 로 닫기 · 버튼으로 열기
  await A.keyboard.press('Escape'); await sleep(300);
  check('Esc: 상점 창 닫힘', !(await vis(A, '#shop-modal')));
  await A.evaluate(() => document.querySelector('#btn-interact').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await sleep(400);
  check('✋ 상호작용 버튼으로 열기', await vis(A, '#shop-modal'));
  // 멀어지면 저절로 닫힘
  await dbg(A, { action: 'tp', x: shopC.x + 700, y: shopC.y + 300 }); await sleep(800);
  check('멀어지면 상점 창 닫힘', !(await vis(A, '#shop-modal')));

  // 하루가 지나면 특가가 바뀜
  const dealsDay1 = (await st(A)).deals;
  await dbg(A, { action: 'skipPhase' }); await sleep(600);
  await dbg(A, { action: 'skipPhase' }); await sleep(800);
  s = await st(A);
  check('다음 날: 오늘의 특가 바뀜', s.day === 2 && s.deals.split(',').length === 3 && s.deals !== dealsDay1, `${dealsDay1} → ${s.deals}`);

  check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
