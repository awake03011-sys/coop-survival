// 19단계 3부: 꾸미기 8종 (그네·오리 연못·우체통·가로등 …) · 예쁨 점수(상점 할인·펫 기분) · 꾸미기 돌리기·옮기기 · 꾸민 마을 — 모험 모드
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3132), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s21');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_c', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const PG = require(D + 'data/petgrow.js');
const AD = require(D + 'data/adventure.js');
const SH = require(D + 'data/shop.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); document.querySelectorAll('#perk-reopen, #achv-pop').forEach(e => (e.hidden = true)); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['buildError', 'mail', 'beautyUp', 'shopDone', 'savedExit']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const clearEv = (p, n) => p.evaluate((n) => (window.__ev[n] = []), n);
const st = (p) => p.evaluate(() => { const r = window.__game.room; const s = r.state; const q = s.players.get(r.sessionId); const bag = {}; q.bag.forEach((v, k) => (bag[k] = v)); const b = []; s.buildings.forEach((x, id) => b.push({ id, kind: x.kind, tx: x.tx, ty: x.ty, rot: x.rot, letter: x.letter, hp: x.hp, progress: x.progress })); return { bag, x: q.x, y: q.y, buildings: b, beauty: s.beauty, coins: s.coins, day: s.day, phase: s.phase }; });
const bview = (p, id) => p.evaluate((id) => { const v = window.__game.game.scene.getScene('game').buildings.get(id); if (!v) return null; return { kind: v.kind, tx: v.tx, ty: v.ty, flip: v.main.flipX, frame: v.main.frame?.name, swinging: v.swinging, letter: v.hasLetter, anim: v.main.anims?.currentAnim?.key, playing: v.main.anims?.isPlaying }; }, id);
const screenOf = (p, x, y) => p.evaluate(([x, y]) => { const cam = window.__game.game.scene.getScene('game').cameras.main; return { x: (x - cam.worldView.x) * cam.zoom, y: (y - cam.worldView.y) * cam.zoom }; }, [x, y]);

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_c' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => { localStorage.setItem('coop-survival.name', '딸'); localStorage.setItem('coop-survival.settings', JSON.stringify({ advancedKeys: true })); }); // 20단계: V 는 고급 단축키
  await A.goto(BASE + '?debug=1&quick=1&adv=1');
  await inGame(A); await hook(A);
  await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
  await clean(A);
  const code = await A.evaluate(() => window.__game.room.roomId);
  const sign = AD.signTile(AD.advGeometry(AD.ADV.mapTiles));
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'give', res: { wood: 400, stone: 300, food: 80 } });
  check('처음 예쁨 점수 0 (배지 숨김)', (await st(A)).beauty === 0 && !(await vis(A, '#beauty-badge')));

  // ── 건설 바: 꾸미기 탭에 8종 ──
  await A.keyboard.press('b'); await sleep(200);
  await A.evaluate(() => [...document.querySelectorAll('#build-tabs button')].find(b => b.dataset.cat === 'decor').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await sleep(400);
  const items = await A.evaluate(() => [...document.querySelectorAll('#build-items button')].map(b => b.dataset.kind));
  const NEW = ['deco_bench', 'deco_swing', 'deco_picnic', 'deco_mailbox', 'deco_lamp', 'deco_flower_arch', 'deco_duck_pond', 'deco_rainbow'];
  check('꾸미기 탭: 새 8종 + 펫 마당', NEW.every(k => items.includes(k)) && ['pet_house', 'fence_h', 'bowl_food'].every(k => items.includes(k)), items.join(','));
  await A.keyboard.press('b'); await sleep(200);

  // ── 8종 짓기 (마을 오른쪽) ──
  const bx = sign.tx + 3, by = sign.ty + 2;
  await dbg(A, { action: 'tp', x: (bx + 4) * T, y: (by + 5.5) * T }); await sleep(400);
  const spots = {};
  NEW.forEach((k, i) => { spots[k] = { tx: bx + (i % 4) * 2, ty: by + Math.floor(i / 4) * 3 }; });
  for (const k of NEW) await send(A, 'build', { kind: k, ...spots[k] });
  await sleep(400);
  await dbg(A, { action: 'finishBuilds' }); await sleep(1600);
  let s = await st(A);
  const ids = {};
  for (const k of NEW) ids[k] = s.buildings.find(b => b.kind === k)?.id;
  check('8종 모두 지음', NEW.every(k => ids[k]), JSON.stringify(ids));
  const views = {};
  for (const k of NEW) views[k] = await bview(A, ids[k]);
  check('그림: 8종 모두 그림 시트', NEW.every(k => views[k]?.kind === k));
  check('오리 연못: 오리가 헤엄침 (2칸 애니메이션)', views.deco_duck_pond.anim === 'deco_duck_pond' && views.deco_duck_pond.playing);
  check('그네: 아무도 없으면 가만히', views.deco_swing.swinging === false && !views.deco_swing.playing);
  const expected = PG.beautyScore(NEW);
  check('예쁨 점수 = 꾸미기 점수 합', s.beauty === expected, `${s.beauty} vs ${expected}`);
  check('HUD 예쁨 배지', await vis(A, '#beauty-badge') && (await txt(A, '#beauty-count')).includes(String(expected)));
  const ups = await ev(A, 'beautyUp');
  check('예쁨 단계가 오르면 알림', ups.length >= 1 && ups.at(-1).name === PG.beautyTier(expected).name, JSON.stringify(ups));

  // ── 그네: 올라서면 흔들흔들 ──
  const sw = spots.deco_swing;
  await dbg(A, { action: 'tp', x: (sw.tx + 0.5) * T, y: (sw.ty + 0.5) * T }); await sleep(800);
  check('그네에 올라서면 흔들림', (await bview(A, ids.deco_swing)).swinging === true);
  await A.screenshot({ path: OUT + 'swing.png' });
  await dbg(A, { action: 'tp', x: (bx + 4) * T, y: (by + 6.5) * T }); await sleep(800);
  check('내리면 멈춤', (await bview(A, ids.deco_swing)).swinging === false);

  // ── 우체통: 다음 날 아침 편지 → 가까이 가면 선물 ──
  check('처음엔 편지 없음', !(await st(A)).buildings.find(b => b.id === ids.deco_mailbox).letter);
  await dbg(A, { action: 'skipPhase' }); await sleep(600);
  await dbg(A, { action: 'skipPhase' }); await sleep(800);
  s = await st(A);
  check('다음 날 아침 우체통에 편지', s.day === 2 && s.buildings.find(b => b.id === ids.deco_mailbox).letter === true, `day ${s.day}`);
  check('화면: 깃발 + 💌', (await bview(A, ids.deco_mailbox)).letter === true && (await bview(A, ids.deco_mailbox)).frame === 1);
  await clean(A);
  await A.screenshot({ path: OUT + 'mailbox_letter.png' });
  const c0 = s.coins, bag0 = s.bag;
  const mb = spots.deco_mailbox;
  await dbg(A, { action: 'tp', x: (mb.tx + 0.5) * T, y: (mb.ty + 1.6) * T }); await sleep(1500);
  s = await st(A);
  const mail = await ev(A, 'mail');
  const gotSomething = s.coins > c0 || Object.keys(s.bag).some(k => (s.bag[k] ?? 0) > (bag0[k] ?? 0));
  check('가까이 가면 편지 선물 (코인 · 간식 · 물약)', mail.length === 1 && gotSomething && !s.buildings.find(b => b.id === ids.deco_mailbox).letter, JSON.stringify(mail));
  await sleep(1500);
  check('하루에 한 번만', (await ev(A, 'mail')).length === 1);

  // ── 가로등: 밤에 빛 ──
  await dbg(A, { action: 'skipPhase' }); await sleep(3500);
  const lit = await A.evaluate(([x, y]) => { const g = window.__game.game.scene.getScene('game'); const v = [...g.buildings.values()].find(b => b.kind === 'deco_lamp'); return { phase: window.__game.room.state.phase, cx: v.cx }; }, []);
  check('밤', lit.phase === 'night');
  await dbg(A, { action: 'tp', x: (spots.deco_lamp.tx + 0.5) * T, y: (spots.deco_lamp.ty + 3) * T }); await sleep(1200);
  await clean(A);
  await A.screenshot({ path: OUT + 'lamp_night.png' });
  await dbg(A, { action: 'skipPhase' }); await sleep(2500);

  // ── 돌리기 (건설 모드 → 가리키고 ↻) ──
  await dbg(A, { action: 'tp', x: (bx + 4) * T, y: (by + 6.5) * T }); await sleep(500);
  await A.keyboard.press('b'); await sleep(200);
  const bench = spots.deco_bench;
  let sc = await screenOf(A, (bench.tx + 0.5) * T, (bench.ty + 0.5) * T);
  // 58단계: 짓기 모드에서는 가리키기만 하면 창이 안 뜸 → 눌러서 고름
  await A.mouse.click(sc.x, sc.y); await sleep(400);
  check('꾸미기를 누르면 ↻ 돌리기 · ✥ 옮기기 버튼', await vis(A, '#btn-rotate') && await vis(A, '#btn-move'));
  await A.click('#btn-rotate'); await sleep(500);
  check('돌리기: 좌우 뒤집힘', (await st(A)).buildings.find(b => b.id === ids.deco_bench).rot === 1 && (await bview(A, ids.deco_bench)).flip === true);
  // 울타리: 가로 → 세로
  await send(A, 'build', { kind: 'fence_h', tx: bx, ty: by + 8 }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(400);
  await send(A, 'rotateBuilding', { tx: bx, ty: by + 8 }); await sleep(500);
  s = await st(A);
  const fence = s.buildings.find(b => b.tx === bx && b.ty === by + 8);
  check('울타리 돌리기: 가로 → 세로', fence.kind === 'fence_v' && (await bview(A, fence.id)).kind === 'fence_v', fence.kind);
  // 기능 건물은 안 됨
  await send(A, 'build', { kind: 'wood_wall', tx: bx + 1, ty: by + 8 }); await sleep(300);
  await clearEv(A, 'buildError');
  await send(A, 'rotateBuilding', { tx: bx + 1, ty: by + 8 }); await sleep(300);
  check('기능 건물은 못 돌림', (await ev(A, 'buildError')).some(e => /꾸미기 건물만/.test(e.reason)));

  // ── 옮기기 (✥ → 새 자리 누르기, 다시 짓지 않음) ──
  const duck = spots.deco_duck_pond;
  await dbg(A, { action: 'tp', x: (bx + 4) * T, y: (by + 9.5) * T }); await sleep(900);
  const before = (await st(A)).buildings.find(b => b.id === ids.deco_duck_pond);
  const wood0 = await A.evaluate(() => window.__game.room.state.wood);
  sc = await screenOf(A, (duck.tx + 0.5) * T, (duck.ty + 0.5) * T);
  await A.mouse.click(sc.x, sc.y); await sleep(400);
  await A.click('#btn-move'); await sleep(300);
  const dest = { tx: bx + 1, ty: by + 6 };
  sc = await screenOf(A, (dest.tx + 0.5) * T, (dest.ty + 0.5) * T);
  await A.mouse.move(sc.x, sc.y); await sleep(300);
  const ptxt = await A.evaluate(() => window.__game.game.scene.getScene('game').previewText.text);
  check('옮기기 미리보기', ptxt.includes('옮기기'), ptxt);
  await A.mouse.click(sc.x, sc.y); await sleep(700);
  s = await st(A);
  const moved = s.buildings.find(b => b.id === ids.deco_duck_pond);
  const wood1 = await A.evaluate(() => window.__game.room.state.wood);
  check('옮겨짐 (같은 건물, 체력 그대로, 재료 안 듦)', moved.tx === dest.tx && moved.ty === dest.ty && moved.hp === before.hp && wood1 === wood0, JSON.stringify({ before, moved }));
  const mv = await bview(A, ids.deco_duck_pond);
  check('화면: 새 자리에 그림', mv.tx === dest.tx && mv.ty === dest.ty);
  check('옛 자리는 비었음 (거기 지을 수 있음)', await A.evaluate(([x, y]) => !window.__game.game.scene.getScene('game').tileBuildings.has(`${x},${y}`), [duck.tx, duck.ty]));
  // 막힌 곳으로는 못 옮김
  await clearEv(A, 'buildError');
  await send(A, 'moveBuilding', { fromX: dest.tx, fromY: dest.ty, tx: bx + 1, ty: by + 8 }); await sleep(300);
  check('이미 건물이 있는 곳으로는 못 옮김', (await ev(A, 'buildError')).length === 1 && (await st(A)).buildings.find(b => b.id === ids.deco_duck_pond).tx === dest.tx);
  await send(A, 'moveBuilding', { fromX: dest.tx, fromY: dest.ty, tx: dest.tx + 100, ty: dest.ty }); await sleep(300);
  check('멀거나 마을 밖으로는 못 옮김', (await ev(A, 'buildError')).length === 2);
  // Esc 로 옮기기 취소
  sc = await screenOf(A, (spots.deco_rainbow.tx + 0.5) * T, (spots.deco_rainbow.ty + 0.5) * T);
  await A.mouse.click(sc.x, sc.y); await sleep(300);
  await A.click('#btn-move'); await sleep(200);
  await A.keyboard.press('Escape'); await sleep(200);
  check('Esc: 옮기기 취소 (건설 모드는 그대로)', await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return !g.moving && g.buildMode; }));
  await A.keyboard.press('Escape'); await sleep(200);

  // ── 예쁨 점수 혜택: 상점 할인 ──
  await send(A, 'build', { kind: 'deco_fountain', tx: bx + 9, ty: by }); await send(A, 'build', { kind: 'deco_fountain', tx: bx + 9, ty: by + 2 });
  for (let i = 0; i < 6; i++) await send(A, 'build', { kind: 'deco_rainbow', tx: bx + 8 + (i % 3) * 2, ty: by + 4 + Math.floor(i / 3) * 2 });
  await sleep(400); await dbg(A, { action: 'finishBuilds' }); await sleep(1800);
  s = await st(A);
  const tier = PG.beautyTier(s.beauty);
  check('예쁨 점수가 높아지면 할인 단계', tier.shopDiscount > 0, `${s.beauty} ${tier.name}`);
  const stx = sign.tx + 3, sty = sign.ty - 5;
  await dbg(A, { action: 'tp', x: (stx + 1) * T, y: (sty + 4) * T }); await sleep(400);
  await send(A, 'build', { kind: 'shop', tx: stx, ty: sty }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(600);
  await dbg(A, { action: 'coins', n: 500 }); await sleep(300);
  const deals = await A.evaluate(() => window.__game.room.state.deals.split(','));
  const item = SH.ITEM_IDS.find(i => !deals.includes(i) && SH.ITEMS[i].price >= 20);
  const expectPrice = PG.beautyPrice(SH.ITEMS[item].price, s.beauty);
  const coinsB = (await st(A)).coins;
  await send(A, 'shopBuy', { item, n: 1 }); await sleep(500);
  const coinsA = (await st(A)).coins;
  check(`상점 할인 (${Math.round(tier.shopDiscount * 100)}%)`, coinsB - coinsA === expectPrice && expectPrice < SH.ITEMS[item].price, `${SH.ITEMS[item].price} → ${coinsB - coinsA}`);
  await A.keyboard.press('o'); await sleep(500);
  const row = await A.evaluate((id) => { const r = document.querySelector(`#shop-modal .shop-row[data-item="${id}"]`); return { price: r.querySelector('.shop-price').textContent, sub: document.querySelector('#shop-modal .shop-sub')?.textContent ?? document.querySelector('#shop-modal').textContent }; }, item);
  check('상점 창에도 할인 가격', row.price.endsWith(String(expectPrice)) && row.sub.includes(tier.name), JSON.stringify(row));
  await A.keyboard.press('Escape'); await sleep(200);
  // 펫 기분이 천천히 내려감
  await dbg(A, { action: 'pet', kind: 'pet_cloud', xp: 300 }); await sleep(300);
  await dbg(A, { action: 'petMood', n: 90 }); await sleep(200);
  await dbg(A, { action: 'petMoodTick', sec: 600 }); await sleep(400);
  const mood = await A.evaluate(() => window.__game.room.state.pets.get(window.__game.room.sessionId).mood);
  check('예쁜 마을: 펫 기분이 천천히 내려감', mood === Math.round(90 - PG.PET_MOOD.decayPerMin * 10 * tier.moodMul), `${mood} (×${tier.moodMul})`);

  // ── 꾸민 마을 + 펫 마당 스크린샷 ──
  const hx = sign.tx - 7, hy = sign.ty + 1;
  await dbg(A, { action: 'tp', x: (hx + 1) * T, y: (hy + 7) * T }); await sleep(400);
  await send(A, 'build', { kind: 'pet_house', tx: hx, ty: hy });
  for (let dx = -2; dx <= 3; dx++) await send(A, 'build', { kind: dx === 0 ? 'fence_gate' : 'fence_h', tx: hx + dx, ty: hy + 5 });
  for (let dy = 0; dy <= 4; dy++) { await send(A, 'build', { kind: 'fence_v', tx: hx - 2, ty: hy + dy }); await send(A, 'build', { kind: 'fence_v', tx: hx + 3, ty: hy + dy }); }
  await send(A, 'build', { kind: 'bowl_food', tx: hx - 1, ty: hy + 3 });
  await send(A, 'build', { kind: 'bowl_water', tx: hx + 2, ty: hy + 3 });
  await send(A, 'build', { kind: 'deco_flowerbed', tx: hx - 1, ty: hy + 1 }); await send(A, 'build', { kind: 'deco_flowerbed', tx: hx + 2, ty: hy + 1 });
  await sleep(400); await dbg(A, { action: 'finishBuilds' }); await sleep(600);
  await dbg(A, { action: 'meal', n: 20 }); await dbg(A, { action: 'tameChance', chance: 1 });
  for (const k of ['wolf', 'shaman', 'spider', 'slime']) {
    await dbg(A, { action: 'spawn', kind: k, dx: 50, dy: 0 }); await sleep(200);
    await dbg(A, { action: 'weaken' }); await sleep(150);
    await send(A, 'tame', {}); await sleep(1400);
    await dbg(A, { action: 'nuke' }); await sleep(150);
  }
  const keys = await A.evaluate(() => { const o = []; window.__game.room.state.pets.forEach((p, k) => p.resting && o.push(k)); return o; });
  for (let i = 0; i < keys.length; i++) await dbg(A, { action: 'petMood', n: 60 + i * 10, key: keys[i] });
  await dbg(A, { action: 'petXp', n: 0 });
  await dbg(A, { action: 'tp', x: (sign.tx + 1) * T, y: (sign.ty + 5) * T }); await sleep(3500);
  await clean(A);
  await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); g.cameras.main.setZoom(0.85); });
  await sleep(600);
  await A.screenshot({ path: OUT + 'village_decorated.png' });
  await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); g.cameras.main.setZoom(1); });

  // ── 저장 → 이어하기 (돌림 · 옮긴 자리 · 예쁨 점수) ──
  s = await st(A);
  const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
  await send(A, 'saveAndExit', {}); await A.waitForFunction(() => window.__ev.savedExit.length > 0, null, { timeout: 8000 });
  await ctx.close(); await sleep(1500);
  const raw = fs.readFileSync(`${OUT}saves_c/${code}.save.json`, 'utf8');
  const save = JSON.parse(require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8'));
  check('저장: 돌림 · 옮긴 자리', save.buildings.some(b => b.kind === 'deco_bench' && b.rot === 1) && save.buildings.some(b => b.kind === 'deco_duck_pond' && b.tx === dest.tx && b.ty === dest.ty));
  const ctx2 = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const P = await ctx2.newPage();
  P.on('pageerror', e => errors.push(e.message));
  await P.addInitScript((ls) => { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
  await P.goto(BASE + `?room=${code}&debug=1&quick=1`); await inGame(P); await sleep(2500);
  const s2 = await st(P);
  check('이어하기: 예쁨 점수 · 꾸미기 그대로', s2.beauty === s.beauty && s2.buildings.find(b => b.kind === 'deco_bench').rot === 1, `${s.beauty} → ${s2.beauty}`);

  check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
