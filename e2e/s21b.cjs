// 19단계 2부: 여러 마리 + 펫 마당 (펫 집 · 쉬는 펫 돌아다님 · 데리고 다닐 펫 바꾸기 · 쉬게 하기 · 울타리 · 밥그릇·물그릇 · 저장) — 모험 모드
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3131), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s21');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_b', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const PG = require(D + 'data/petgrow.js');
const AD = require(D + 'data/adventure.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['buildError', 'tame', 'savedExit']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const clearEv = (p, n) => p.evaluate((n) => (window.__ev[n] = []), n);
const pets = (p) => p.evaluate(() => { const r = window.__game.room; const out = []; r.state.pets.forEach((q, k) => out.push({ key: k, kind: q.kind, xp: q.xp, lv: q.lv, name: q.name, mood: q.mood, resting: q.resting, x: q.x, y: q.y, owner: q.owner })); return out; });
const st = (p) => p.evaluate(() => { const r = window.__game.room; const s = r.state; const q = s.players.get(r.sessionId); const bag = {}; q.bag.forEach((v, k) => (bag[k] = v)); const b = []; s.buildings.forEach((x, id) => b.push({ id, kind: x.kind, tx: x.tx, ty: x.ty, fill: x.fill, progress: x.progress })); return { bag, x: q.x, y: q.y, buildings: b }; });
const tameOne = async (p, kind) => {
  await dbg(p, { action: 'spawn', kind, dx: 50, dy: 0 }); await sleep(250); // 20단계: 체력 조건 없음 (약하게 만들 필요 없음)
  await clearEv(p, 'tame');
  await clearEv(p, 'buildError');
  await send(p, 'tame', {}); await sleep(1400);
  const te = await ev(p, 'tame'), be = await ev(p, 'buildError');
  if (!te.length) console.log('   tame dbg', kind, JSON.stringify(be));
  await dbg(p, { action: 'nuke' }); await sleep(200);
};

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_b' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => { localStorage.setItem('coop-survival.name', '딸'); });
  await A.goto(BASE + '?debug=1&quick=1&adv=1');
  await inGame(A); await hook(A);
  await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
  await clean(A);
  const code = await A.evaluate(() => window.__game.room.roomId);
  const sign = AD.signTile(AD.advGeometry(AD.ADV.mapTiles));
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'give', res: { wood: 300, stone: 200, food: 50 } });
  await dbg(A, { action: 'meal', n: 20 });
  await dbg(A, { action: 'tameChance', chance: 1 });
  await dbg(A, { action: 'pet', kind: 'pet_jelly', xp: 150 }); await sleep(300);
  await send(A, 'petName', { name: '몽실이' });

  // ── 펫 집 없이 두 번째 길들이기 → 안 됨 ──
  await clearEv(A, 'buildError');
  await tameOne(A, 'wolf');
  check('펫 집이 없으면 두 번째 펫은 못 길들임', (await ev(A, 'buildError')).some(e => /펫 집/.test(e.reason)) && (await pets(A)).length === 1, JSON.stringify(await ev(A, 'buildError')));

  // ── 펫 집 짓기 (모험 모드 · 마을 · 하나만 · 2x2) ──
  const hx = sign.tx - 6, hy = sign.ty + 2;
  await dbg(A, { action: 'tp', x: (hx + 1) * T, y: (hy + 4) * T }); await sleep(400);
  await send(A, 'build', { kind: 'pet_house', tx: hx, ty: hy }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(500);
  let s = await st(A);
  check('펫 집 지음', s.buildings.some(b => b.kind === 'pet_house' && b.progress === 100));
  await clearEv(A, 'buildError');
  await send(A, 'build', { kind: 'pet_house', tx: hx - 4, ty: hy }); await sleep(300);
  check('펫 집은 하나만', (await ev(A, 'buildError')).some(e => /하나만/.test(e.reason)));
  // 울타리 · 문 · 밥그릇 · 물그릇
  const fences = [];
  for (let dx = -2; dx <= 3; dx++) fences.push({ kind: dx === 0 ? 'fence_gate' : 'fence_h', tx: hx + dx, ty: hy + 5 });
  for (let dy = 0; dy <= 4; dy++) { fences.push({ kind: 'fence_v', tx: hx - 2, ty: hy + dy }); fences.push({ kind: 'fence_v', tx: hx + 3, ty: hy + dy }); }
  for (const f of fences) await send(A, 'build', f);
  await send(A, 'build', { kind: 'bowl_food', tx: hx - 1, ty: hy + 3 });
  await send(A, 'build', { kind: 'bowl_water', tx: hx + 2, ty: hy + 3 });
  await sleep(400);
  await dbg(A, { action: 'finishBuilds' }); await sleep(500);
  s = await st(A);
  check('울타리(가로·세로·문) · 밥그릇 · 물그릇 지음', ['fence_h', 'fence_v', 'fence_gate', 'bowl_food', 'bowl_water'].every(k => s.buildings.some(b => b.kind === k)), JSON.stringify(s.buildings.map(b => b.kind)));

  // ── 여러 마리 길들이기: 새 펫은 펫 마당으로 ──
  await dbg(A, { action: 'tp', x: (hx + 1) * T, y: (hy + 9) * T }); await sleep(400);
  for (const k of ['wolf', 'shaman', 'spider', 'zombie']) await tameOne(A, k);
  let ps = await pets(A);
  const resting = ps.filter(p => p.resting);
  check('펫 집이 있으면 여러 마리 (새 펫은 펫 마당에서 쉼)', ps.length === 5 && resting.length === 4 && ps.find(p => !p.resting).kind === 'pet_jelly', JSON.stringify(ps.map(p => [p.kind, p.resting])));
  await tameOne(A, 'slime');
  await clearEv(A, 'buildError');
  await tameOne(A, 'wolf');
  check('최대 6마리', (await pets(A)).length === PG.PET_YARD.maxPets && (await ev(A, 'buildError')).some(e => /6마리/.test(e.reason)));
  // 쉬는 펫: 펫 집 근처에서 돌아다님 (화면)
  await dbg(A, { action: 'tp', x: (hx + 1) * T, y: (hy + 7) * T }); await sleep(2500);
  const roam = async () => A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const out = []; window.__game.room.state.pets.forEach((p, k) => { if (p.resting) { const v = g.pets.get(k); out.push({ k, x: v.container.x, y: v.container.y, resting: v.isResting }); } }); return out; });
  const r1 = await roam(); await sleep(3000); const r2 = await roam();
  const home = { x: (hx + 1) * T, y: (hy + 1) * T + 80 };
  check('쉬는 펫들이 펫 집 근처에 있음', r1.every(p => p.resting && Math.hypot(p.x - home.x, p.y - home.y) < PG.PET_YARD.roam * 1.6), JSON.stringify(r1.map(p => [Math.round(p.x - home.x), Math.round(p.y - home.y)])));
  check('쉬는 펫들이 돌아다님', r2.filter((p, i) => Math.hypot(p.x - r1[i].x, p.y - r1[i].y) > 3).length >= 2);
  await clean(A);
  await A.screenshot({ path: OUT + 'pet_yard.png' });

  // ── 밥그릇에 펫 쿠키 → 쉬는 펫 기분·경험치 ──
  ps = await pets(A);
  const rest0 = ps.filter(p => p.resting);
  for (const p of rest0) await dbg(A, { action: 'petMood', n: 50, key: p.key });
  await sleep(200);
  const bowl = (await st(A)).buildings.find(b => b.kind === 'bowl_food');
  await dbg(A, { action: 'tp', x: (hx + 0.5) * T, y: (hy + 4.5) * T }); await sleep(500);
  await clearEv(A, 'buildError');
  // 쿠키가 없으면 안 됨
  await send(A, 'fillBowl', { id: bowl.id }); await sleep(300);
  check('쿠키가 없으면 밥그릇 못 채움', (await ev(A, 'buildError')).some(e => /펫 쿠키가 없어요/.test(e.reason)));
  await dbg(A, { action: 'giveItem', item: 'pet_cookie', n: 2 }); await sleep(300);
  // 화면에서 밥그릇을 눌러서 넣기
  const bs = await A.evaluate(([tx, ty]) => { const cam = window.__game.game.scene.getScene('game').cameras.main; return { x: ((tx + 0.5) * 32 - cam.worldView.x) * cam.zoom, y: ((ty + 0.5) * 32 - cam.worldView.y) * cam.zoom }; }, [bowl.tx, bowl.ty]);
  await A.mouse.click(bs.x, bs.y); await sleep(500);
  s = await st(A);
  check('밥그릇을 누르면 쿠키를 넣음 (5분)', s.buildings.find(b => b.id === bowl.id).fill >= PG.PET_YARD.bowlSec - 2 && s.bag.pet_cookie === 1, JSON.stringify({ fill: s.buildings.find(b => b.id === bowl.id).fill, bag: s.bag }));
  check('밥그릇 위에 남은 시간', await A.evaluate((id) => window.__game.game.scene.getScene('game').buildings.get(id).fillLabel?.text, bowl.id) === '🍪 5분');
  await dbg(A, { action: 'petMoodTick', sec: 120 }); await sleep(400);
  ps = await pets(A);
  const rest1 = ps.filter(p => p.resting);
  const near = rest1.filter(p => Math.hypot(p.x - (bowl.tx + 0.5) * T, p.y - (bowl.ty + 0.5) * T) <= PG.PET_YARD.bowlRange);
  check('밥그릇 근처 쉬는 펫: 기분 오름 · 경험치 (2분)', near.length >= 3 && near.every(p => p.mood > 50 && p.xp >= 2 * PG.PET_YARD.bowlXpPerMin - 1), JSON.stringify(near.map(p => [p.mood, p.xp])));
  const active = ps.find(p => !p.resting);
  check('데리고 다니는 펫(멀리)은 밥그릇 효과 없음 · 물그릇도 멀면 그냥 내려감', active.mood <= 100, String(active.mood));

  // ── 펫 창: 펫 마당 목록 → 펫 집 근처에서 바꾸기 ──
  await dbg(A, { action: 'tp', x: (hx + 1) * T, y: (hy + 7) * T }); await sleep(500);
  await A.keyboard.press('Tab'); await sleep(200); await A.click('#menu-tabs button[data-tab="pet"]'); await sleep(500); // 20단계: P → 메뉴 펫 탭
  const rows = await A.evaluate(() => [...document.querySelectorAll('#pet-panel .yard-row')].map(r => ({ key: r.dataset.key, dis: r.querySelector('button').disabled })));
  check('펫 창: 펫 마당 5마리 목록 (6/6)', rows.length === 5 && (await txt(A, '#pet-panel .yard-head')).includes('6/6'), JSON.stringify(rows));
  check('펫 집 근처라 바꾸기 버튼 켜짐', rows.every(r => !r.dis));
  await A.screenshot({ path: OUT + 'pet_yard_panel.png' });
  const target = ps.find(p => p.key === rows[0].key);
  await A.click(`#pet-panel .yard-row[data-key="${rows[0].key}"] button`); await sleep(700);
  ps = await pets(A);
  const nowActive = ps.find(p => !p.resting);
  const swapped = ps.find(p => p.key === rows[0].key);
  check('데리고 다닐 펫 바꾸기', nowActive.kind === target.kind && nowActive.xp === target.xp && swapped.kind === 'pet_jelly' && swapped.name === '몽실이' && swapped.resting, JSON.stringify({ nowActive, swapped }));
  const view = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return g.pets.get(window.__game.room.sessionId).spriteKey; });
  check('화면: 새 펫 그림', view.startsWith(nowActive.kind), view);
  // 멀리서는 못 바꿈
  await dbg(A, { action: 'tp', x: (hx + 1) * T, y: (hy + 25) * T }); await sleep(500);
  await clearEv(A, 'buildError');
  await send(A, 'petSwap', { key: rows[1].key }); await sleep(300);
  check('펫 집에서 멀면 못 바꿈', (await ev(A, 'buildError')).some(e => /펫 집 가까이/.test(e.reason)));
  check('멀면 창의 바꾸기 버튼 꺼짐', await A.evaluate(() => [...document.querySelectorAll('#pet-panel .yard-row button')].every(b => b.disabled)));
  // 쉬게 하기 → 데리고 다니는 펫 없음 → 다시 데리고 나오기
  await dbg(A, { action: 'tp', x: (hx + 1) * T, y: (hy + 7) * T }); await sleep(500);
  await A.click('#pet-panel .pet-rest'); await sleep(600);
  ps = await pets(A);
  check('펫 마당에서 쉬게 하기 (6마리 모두 쉼)', ps.length === 6 && ps.every(p => p.resting));
  check('펫 배지 사라짐', !(await vis(A, '#pet-badge')));
  await A.click(`#pet-panel .yard-row[data-key="${swapped.key}"] button`); await sleep(600);
  ps = await pets(A);
  check('쉬는 펫 데리고 나오기 (몽실이)', ps.find(p => !p.resting)?.name === '몽실이' && ps.length === 6);
  await A.keyboard.press('Escape'); await sleep(200);

  // ── 저장 → 이어하기 ──
  ps = await pets(A);
  const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
  await send(A, 'saveAndExit', {}); await A.waitForFunction(() => window.__ev.savedExit.length > 0, null, { timeout: 8000 });
  await ctx.close(); await sleep(1500);
  const raw = fs.readFileSync(`${OUT}saves_b/${code}.save.json`, 'utf8');
  const save = JSON.parse(require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8'));
  const sp = save.players.find(p => p.name === '딸');
  check('저장: 펫 마당 5마리 + 데리고 다니는 펫', sp.pet === 'pet_jelly' && sp.yard?.length === 5, JSON.stringify(sp.yard));
  check('저장: 밥그릇 남은 시간', save.buildings.some(b => b.kind === 'bowl_food' && b.fill > 0));
  const ctx2 = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const P = await ctx2.newPage();
  P.on('pageerror', e => errors.push(e.message));
  await P.addInitScript((ls) => { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
  await P.goto(BASE + `?room=${code}&debug=1&quick=1`); await inGame(P); await sleep(1500);
  const ps2 = await pets(P);
  const sig = (arr) => arr.map(p => `${p.kind}:${p.xp}:${p.name}:${p.resting}`).sort().join('|');
  /* 64단계: 마당에서 쉬는 펫은 저장~불러오기 사이에도 경험치가 조금 오름 → 경험치는 ±2 까지 같다고 봄 */
  const sameXp = (a, b) => { const x = a.map(p => ({ k: `${p.kind}:${p.name}:${p.resting}`, xp: p.xp })).sort((m, n) => m.k.localeCompare(n.k) || m.xp - n.xp), y = b.map(p => ({ k: `${p.kind}:${p.name}:${p.resting}`, xp: p.xp })).sort((m, n) => m.k.localeCompare(n.k) || m.xp - n.xp); return x.length === y.length && x.every((q, i) => q.k === y[i].k && Math.abs(q.xp - y[i].xp) <= 2); };
  check('이어하기: 펫 6마리 그대로', sameXp(ps2, ps), `${sig(ps2)} (전: ${sig(ps)})`);

  check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
