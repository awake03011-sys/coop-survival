// 18단계 3부: 가방 · 물건 효과 (씨앗→농작물, 물약 3종, 펫 쿠키·말랑 젤리, 깜짝 선물, 꾸미기 상자, 귀환 두루마리) · 요리 · 저장
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3122), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s20');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_c', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const SH = require(D + 'data/shop.js');
const AD = require(D + 'data/adventure.js');
const CO = require(D + 'data/cosmetics.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['buildError', 'gotHat', 'gotDeco', 'cropHarvest', 'warped', 'savedExit']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const clearEv = (p, n) => p.evaluate((n) => (window.__ev[n] = []), n);
const st = (p) => p.evaluate(() => { const r = window.__game.room; const s = r.state; const q = s.players.get(r.sessionId); const bag = {}; q.bag.forEach((v, k) => (bag[k] = v)); const pet = s.pets.get(r.sessionId); const b = []; s.buildings.forEach((x, id) => b.push({ id, kind: x.kind, tx: x.tx, ty: x.ty, crop: x.crop, grow: x.grow, progress: x.progress })); return { bag, hp: q.hp, maxHp: q.maxHp, x: q.x, y: q.y, speedSec: q.speedSec, powerSec: q.powerSec, pet: pet ? { kind: pet.kind, happy: pet.happy, xp: pet.xp } : null, buildings: b, wood: s.wood, stone: s.stone, food: s.food, meal: s.meal, carrot: s.carrot, berry: s.berry }; });
const use = (p, item, extra = {}) => send(p, 'useItem', { item, ...extra });

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', NO_SPAWN_SAFE: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_c' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => { localStorage.setItem('coop-survival.name', '딸'); localStorage.removeItem('coop-survival.collection'); });
  await A.goto(BASE + '?debug=1&quick=1&adv=1');
  await inGame(A); await hook(A);
  await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
  await clean(A);
  const code = await A.evaluate(() => window.__game.room.roomId);
  const village = await A.evaluate(() => ({ x: window.__game.room.state.villageX, y: window.__game.room.state.villageY }));
  const sign = AD.signTile(AD.advGeometry(AD.ADV.mapTiles));

  // ───────── 가방 ─────────
  // 20단계: 가방은 Tab 큰 메뉴의 가방 탭 (모험 모드는 처음 탭이 가방)
  await A.keyboard.press('Tab'); await sleep(400);
  check('Tab 메뉴에 가방 탭 (모험 모드)', await A.evaluate(() => !!document.querySelector('#menu-tabs button[data-tab="bag"]')));
  check('Tab: 가방 열림 (비어 있음 안내)', await vis(A, '#bag-panel') && await vis(A, '#bag-panel .bag-empty'));
  for (const id of SH.ITEM_IDS) await dbg(A, { action: 'giveItem', item: id, n: 2 });
  await sleep(600);
  const slots = await A.evaluate(() => [...document.querySelectorAll('#bag-panel .bag-cell')].map(c => ({ item: c.querySelector('.bag-slot').dataset.item, n: c.querySelector('.bag-slot b').textContent, quick: c.querySelectorAll('.bag-quick button').length })));
  check('가방: 11칸 + 개수 + 빠른 칸 1~4 버튼', slots.length === 11 && slots.every(s => s.n === '2' && s.quick === 4), slots.map(s => s.item).join(','));
  check('빠른 칸 2번 = 하트 물약 (개수 2)', await A.evaluate(() => { const q = document.querySelectorAll('#quickbar .quick-slot')[1]; return !!q && q.textContent.includes('2'); }));
  await A.screenshot({ path: OUT + 'bag_panel.png' });

  // ── 하트 물약 (Z) ──
  let s = await st(A);
  await clearEv(A, 'buildError');
  await A.keyboard.press('2'); await sleep(400);
  check('체력이 가득이면 안 마심 (그대로)', (await ev(A, 'buildError')).some(e => /가득/.test(e.reason)) && (await st(A)).bag.potion_heal === 2);
  await dbg(A, { action: 'hurt', amount: 90 }); await sleep(300);
  const hp0 = (await st(A)).hp;
  await A.keyboard.press('2'); await sleep(400);
  s = await st(A);
  check('빠른 칸 2: 하트 물약 → 체력 +60', s.hp >= Math.min(s.maxHp, hp0 + SH.POTION.heal) && s.hp <= Math.min(s.maxHp, hp0 + SH.POTION.heal + 3) && s.bag.potion_heal === 1, `${hp0} → ${s.hp}`);

  // ── 번개 물약: 빨라짐 (같은 길을 두 번 걸어 비교) ──
  const start = { x: village.x + 40, y: village.y + 120 };
  const walk = async () => {
    await dbg(A, { action: 'tp', x: start.x, y: start.y }); await sleep(500);
    // 66단계: 키를 누른 뒤 0.3초(입력·첫 틱 지연)는 빼고, 걷는 중간 0.8초만 잼 — 지연이 섞이면 비율이 ×1.2 쯤으로 흐려짐
    await A.keyboard.down('d'); await sleep(300);
    const a = await st(A);
    await sleep(800);
    const b = await st(A);
    await A.keyboard.up('d'); await sleep(400);
    return b.x - a.x;
  };
  await A.keyboard.press('Escape'); await sleep(200); // 가방 닫기
  const d1 = await walk();
  await use(A, 'potion_speed'); await sleep(400);
  s = await st(A);
  check('번개 물약: 45초', s.speedSec >= SH.POTION.speed.sec - 1 && s.bag.potion_speed === 1);
  const d2 = await walk();
  check('번개 물약: 더 빨리 걸음 (서버·화면 같이)', d2 / d1 > 1.25 && d2 / d1 < 1.8, `${d1.toFixed(0)} → ${d2.toFixed(0)} px (×${(d2 / d1).toFixed(2)})`);
  const pred = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const r = window.__game.room; const q = r.state.players.get(r.sessionId); return Math.hypot(g.prediction.position.x - q.x, g.prediction.position.y - q.y); });
  check('예측 위치 = 서버 위치 (어긋남 없음)', pred < 3, pred.toFixed(1));
  check('화면 위 물약 시간 표시', (await txt(A, '#potion-row')).includes('빨라짐'), await txt(A, '#potion-row'));

  // ── 별 물약: 강해짐 ──
  const hitOnce = async () => {
    await dbg(A, { action: 'tp', x: village.x + 600, y: village.y + 300 }); await sleep(400);
    await dbg(A, { action: 'spawn', kind: 'troll', dx: 34, dy: 0 }); await sleep(300);
    const before = await A.evaluate(() => { const r = []; window.__game.room.state.monsters.forEach((m, id) => m.kind === 'troll' && r.push({ id, hp: m.hp })); return r; });
    await send(A, 'attack', { ax: 1, ay: 0 }); await sleep(400);
    const after = await A.evaluate(() => { const r = []; window.__game.room.state.monsters.forEach((m, id) => m.kind === 'troll' && r.push({ id, hp: m.hp })); return r; });
    const t = before[before.length - 1];
    const a = after.find(m => m.id === t.id);
    await dbg(A, { action: 'nuke', amount: 99999 }); await sleep(300);
    return t.hp - (a?.hp ?? 0);
  };
  const h1 = await hitOnce();
  await sleep(400);
  await use(A, 'potion_power'); await sleep(300);
  const h2 = await hitOnce();
  check('별 물약: 공격 피해 +35%', h1 > 0 && Math.abs(h2 / h1 - SH.POTION.power.mul) < 0.12, `${h1} → ${h2}`);
  check('물약 두 개 시간 함께 표시', /빨라짐.*강해짐/.test(await txt(A, '#potion-row')));

  // ── 펫 쿠키 · 말랑 젤리 ──
  await clearEv(A, 'buildError');
  await use(A, 'pet_cookie'); await sleep(300);
  check('펫이 없으면 펫 쿠키 못 씀 (그대로)', (await ev(A, 'buildError')).some(e => /펫이 없어요/.test(e.reason)) && (await st(A)).bag.pet_cookie === 2);
  await dbg(A, { action: 'pet', kind: 'pet_shroom' }); await sleep(400);
  await use(A, 'pet_cookie'); await sleep(400);
  s = await st(A);
  check('펫 쿠키: 펫 기분 좋음 (능력 UP)', s.pet?.happy === true && s.bag.pet_cookie === 1);
  const heart = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const v = g.pets.get(window.__game.room.sessionId); return !!v?.heart; });
  check('화면: 펫 머리 위 하트 · 펫 배지', heart && (await txt(A, '#pet-badge')).includes('신났어요'), await txt(A, '#pet-badge'));
  await use(A, 'pet_jelly'); await sleep(400);
  s = await st(A);
  check('말랑 젤리: 펫 경험치 +25', s.pet?.xp === SH.PET_TREAT.jellyXp && /Lv\d/.test(await txt(A, '#pet-badge')), JSON.stringify(s.pet) + ' ' + await txt(A, '#pet-badge'));
  await dbg(A, { action: 'tp', x: village.x + 60, y: village.y + 90 }); await sleep(600);
  await clean(A);
  await A.screenshot({ path: OUT + 'pet_treat.png' });

  // ── 깜짝 선물 (아직 없는 모자) ──
  await A.keyboard.press('Tab'); await sleep(300);
  // 가방에서 깜짝 선물을 빠른 칸 4번에 넣고 숫자 4
  await A.evaluate(() => [...document.querySelectorAll('#bag-panel .bag-cell')].find(c => c.querySelector('.bag-slot').dataset.item === 'gift_hat').querySelector('.bag-quick button[data-quick="3"]').click()); await sleep(300);
  await A.keyboard.press('Escape'); await sleep(200);
  await A.keyboard.press('4'); await sleep(600);
  const gh = await ev(A, 'gotHat');
  const owned = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.collection') ?? '{}').gifts ?? []);
  check('빠른 칸 4 (가방에서 등록) → 깜짝 선물: 모자', gh.length === 1 && CO.HAT_IDS.includes(gh[0].hat) && owned.includes(gh[0].hat) && (await st(A)).bag.gift_hat === 1, JSON.stringify(gh));
  check('선물 알림', (await txt(A, '#announce')).includes(CO.HATS[gh[0].hat].name));
  await A.screenshot({ path: OUT + 'gift_hat.png' });
  await clearEv(A, 'buildError');
  await use(A, 'gift_hat', { owned: CO.HAT_IDS }); await sleep(300);
  check('모자를 다 가졌으면 선물 안 열림 (그대로)', (await ev(A, 'buildError')).some(e => /다 가지고/.test(e.reason)) && (await st(A)).bag.gift_hat === 1);
  await use(A, 'gift_hat', { owned: CO.HAT_IDS.filter(h => h !== 'hat_crown') }); await sleep(300);
  check('없는 모자 중에서만 나옴', (await ev(A, 'gotHat')).slice(-1)[0]?.hat === 'hat_crown');

  // ── 꾸미기 상자 → 설치권 → 공짜로 짓기 ──
  await use(A, 'deco_box'); await sleep(400);
  const gd = await ev(A, 'gotDeco');
  s = await st(A);
  const ticket = `free:${gd[0]?.kind}`;
  check('꾸미기 상자 → 랜덤 꾸미기 설치권', gd.length === 1 && gd[0].kind.startsWith('deco_') && s.bag[ticket] === 1, JSON.stringify(gd));
  await A.keyboard.press('b'); await sleep(200);
  await A.evaluate(() => [...document.querySelectorAll('#build-tabs button')].find(b => b.dataset.cat === 'decor').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await sleep(400);
  const freeBtn = await A.evaluate((k) => { const b = document.querySelector(`#build-items button[data-kind="${k}"]`); return b ? { free: b.classList.contains('free'), small: b.querySelector('small').textContent } : null; }, gd[0].kind);
  check('건설 바: 설치권 표시 (공짜)', freeBtn?.free && freeBtn.small.includes('공짜'), JSON.stringify(freeBtn));
  await A.screenshot({ path: OUT + 'deco_ticket.png' });
  await A.keyboard.press('b'); await sleep(200);
  const before = await st(A);
  await send(A, 'build', { kind: gd[0].kind, tx: sign.tx - 3, ty: sign.ty + 3 }); await sleep(500);
  s = await st(A);
  check('설치권으로 공짜로 지음 (재료 그대로, 설치권 사용)', s.buildings.some(b => b.kind === gd[0].kind) && s.wood === before.wood && s.stone === before.stone && !s.bag[ticket], JSON.stringify({ w: [before.wood, s.wood], bag: s.bag }));

  // ── 씨앗 → 농장 → 수확 ──
  await dbg(A, { action: 'give', res: { wood: 100, stone: 50 } });
  const fx = sign.tx + 4, fy = sign.ty + 3;
  await dbg(A, { action: 'tp', x: (fx + 0.5) * T, y: (fy + 3) * T }); await sleep(500);
  await clearEv(A, 'buildError');
  await use(A, 'seed_carrot'); await sleep(300);
  check('농장이 없으면 씨앗 못 심음 (그대로)', (await ev(A, 'buildError')).some(e => /농장 가까이/.test(e.reason)) && (await st(A)).bag.seed_carrot === 2);
  await send(A, 'build', { kind: 'workbench', tx: fx + 3, ty: fy }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(300);
  await send(A, 'build', { kind: 'farm', tx: fx, ty: fy }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(400);
  await dbg(A, { action: 'tp', x: (fx + 0.5) * T, y: (fy + 1.9) * T }); await sleep(400);
  await use(A, 'seed_carrot'); await sleep(500);
  s = await st(A);
  let farm = s.buildings.find(b => b.kind === 'farm');
  check('농장 가까이서 당근 씨앗 → 심음', farm?.crop === 'carrot' && farm.grow < 5 && s.bag.seed_carrot === 1, JSON.stringify(farm));
  await clearEv(A, 'buildError');
  await use(A, 'seed_berry'); await sleep(300);
  check('이미 자라는 농장에는 또 못 심음', (await ev(A, 'buildError')).some(e => /이미/.test(e.reason)) && (await st(A)).bag.seed_berry === 2);
  await sleep(1500);
  farm = (await st(A)).buildings.find(b => b.kind === 'farm');
  check('조금씩 자람', farm.grow >= 1 && farm.grow < 100, String(farm.grow));
  const sprout = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); for (const v of g.buildings.values()) if (v.kind === 'farm') return v.cropIcon?.text; return null; });
  check('화면: 새싹', sprout === '🌱');
  await dbg(A, { action: 'tp', x: (fx + 0.5) * T, y: (fy + 3.5) * T }); await sleep(300);
  await clean(A);
  await A.screenshot({ path: OUT + 'farm_growing.png' });
  await dbg(A, { action: 'growAll' }); await sleep(500);
  farm = (await st(A)).buildings.find(b => b.kind === 'farm');
  const ripe = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); for (const v of g.buildings.values()) if (v.kind === 'farm') return v.cropIcon?.text; return null; });
  check('다 자람 → 당근', farm.grow === 100 && ripe === '🥕');
  await A.screenshot({ path: OUT + 'farm_ripe.png' });
  const c0 = (await st(A)).carrot;
  await dbg(A, { action: 'tp', x: (fx + 0.5) * T, y: (fy + 0.5) * T }); await sleep(600);
  s = await st(A);
  farm = s.buildings.find(b => b.kind === 'farm');
  check('밟으면 수확 → 팀 창고 당근 +4', s.carrot === c0 + SH.CROPS.carrot.yield && !farm.crop && (await ev(A, 'cropHarvest')).length === 1, `${c0} → ${s.carrot}`);
  check('HUD 창고에 당근', await A.evaluate(() => [...document.querySelectorAll('#stock-row img')].some(i => i.alt === '당근')));

  // ── 26단계: 포탈 두루마리 (귀환 두루마리 대신) ──
  await dbg(A, { action: 'tp', x: village.x - 3000, y: village.y - 2500 }); await sleep(1000);
  await use(A, 'teleport_scroll'); await sleep(900);
  s = await st(A);
  const portal = await A.evaluate(() => { let o = null; window.__game.room.state.portals.forEach((p) => (o = { bx: p.bx, by: p.by, ox: p.ox, oy: p.oy })); return o; });
  check('포탈 두루마리: 파란 포탈 + 마을 주황 포탈', portal && Math.hypot(portal.ox - village.x, portal.oy - village.y) < 200 && s.bag.teleport_scroll === 1, JSON.stringify(portal));
  await dbg(A, { action: 'tp', x: portal.bx, y: portal.by }); await sleep(900);
  s = await st(A);
  check('파란 포탈로 들어가면 마을로', Math.hypot(s.x - village.x, s.y - village.y) < 260, `${Math.round(s.x)},${Math.round(s.y)}`);
  check('포탈 알림', (await txt(A, '#toast')).includes('마을'), await txt(A, '#toast'));

  // ── 요리: 식량이 모자라면 농작물 2개로 (채집가, 두 번째 사람) ──
  const ctxB = await browser.newContext({ viewport: { width: 900, height: 600 } }); const Bp = await ctxB.newPage();
  Bp.on('pageerror', e => errors.push(e.message));
  await Bp.addInitScript(() => localStorage.setItem('coop-survival.name', '쿡'));
  await Bp.goto(BASE + `?room=${code}&debug=1&quick=1`); await inGame(Bp);
  await send(Bp, 'chooseClass', { cls: 'gatherer' }); await sleep(500);
  const f = (await st(A)).food;
  await dbg(A, { action: 'give', res: { food: -f, carrot: 2 - (await st(A)).carrot } }); await sleep(300);
  const m0 = (await st(A)).meal;
  await send(Bp, 'cook', {}); await sleep(400);
  s = await st(A);
  // 19단계 후속: 채집가는 농작물 1개로 회복식 2개
  // 66단계: 식량 0 은 보지 않음 (요리 뒤 0.4초 사이 농장이 식량 1을 만들 때가 있음 · 농작물이 1개 줄었으면 식량 대신 썼다는 뜻)
  check('요리 (채집가): 식량 없으면 농작물 1개 → 회복식 2개', s.meal === m0 + 2 && s.carrot === 1, JSON.stringify({ meal: s.meal, carrot: s.carrot, food: s.food }));
  await ctxB.close();

  // ── 저장 → 이어하기 (가방 · 펫 경험치 · 농장) ──
  await use(A, 'seed_berry'); // 멀리서 → 거절 (가방 그대로)
  await dbg(A, { action: 'tp', x: (fx + 0.5) * T, y: (fy + 2.5) * T }); await sleep(500);
  await use(A, 'seed_berry'); await sleep(500);
  const bagBefore = (await st(A)).bag;
  const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
  await send(A, 'saveAndExit', {}); await A.waitForFunction(() => window.__ev.savedExit.length > 0, null, { timeout: 8000 });
  await ctx.close(); await sleep(1500);
  const raw = fs.readFileSync(`${OUT}saves_c/${code}.save.json`, 'utf8');
  const save = JSON.parse(require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8'));
  const sp = save.players.find(p => p.name === '딸');
  check('가방 · 펫 경험치 저장', JSON.stringify(sp.bag) === JSON.stringify(bagBefore) && sp.petXp === SH.PET_TREAT.jellyXp, JSON.stringify({ bag: sp.bag, petXp: sp.petXp }));
  check('농장 농작물 저장', save.buildings.some(b => b.kind === 'farm' && b.crop === 'berry' && typeof b.grow === 'number'));
  const ctx2 = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const P = await ctx2.newPage();
  P.on('pageerror', e => errors.push(e.message));
  await P.addInitScript((ls) => { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
  await P.goto(BASE + `?room=${code}&debug=1&quick=1`); await inGame(P); await sleep(1200);
  s = await st(P);
  check('이어하기: 가방 그대로', JSON.stringify(s.bag) === JSON.stringify(bagBefore), JSON.stringify(s.bag));
  check('이어하기: 펫 경험치 · 농장 딸기', s.pet?.xp === SH.PET_TREAT.jellyXp && s.buildings.some(b => b.kind === 'farm' && b.crop === 'berry'));
  check('이어하기: 깜짝 선물 모자는 이 브라우저에 남음', await P.evaluate((h) => JSON.parse(localStorage.getItem('coop-survival.collection')).gifts.includes(h), gh[0].hat));

  check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
