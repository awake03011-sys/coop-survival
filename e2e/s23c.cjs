// 20단계 3부: 화면·터치 — 겹침 없음(PC·폰·아이패드 가로·세로) · 왼쪽 건설 · 두 손가락/휠 줌 · 데미지 숫자 · 타이틀로 나가기
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3136), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s23');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_d', { recursive: true, force: true });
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


// 화면 위 고정 요소끼리 겹치는지 (조이스틱 자리 포함)
const overlapsOf = (p) => p.evaluate(() => {
  const vis = (e) => e && !e.hidden && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length > 0;
  const ids = ['hud', 'hp', 'minimap', 'quickbar', 'btn-chat', 'btn-emote', 'pet-badge', 'perk-row', 'help', 'tutorial', 'potion-row', 'btn-menu', 'btn-build', 'btn-interact', 'btn-skill', 'btn-action', 'build-bar'];
  // 40단계: 폰 · 아이패드는 오른쪽 위 아이콘 · 한 줄 정보 · 부채꼴 버튼도 (PC 는 이 버튼들이 상태 줄 안에 있음)
  if (document.body.classList.contains('touch')) ids.push('hud-mini', 'btn-pause', 'btn-collection', 'btn-settings', 'btn-dash', 'btn-skill2');
  const items = [];
  for (const id of ids) { const e = document.getElementById(id); if (vis(e)) { const r = e.getBoundingClientRect(); if (r.width > 0) items.push({ id, r }); } }
  // 버튼 아래 작은 이름표도 포함
  for (const id of ['btn-menu', 'btn-build', 'btn-interact']) { const s = document.querySelector(`#${id} small`); if (vis(s)) items.push({ id: id + '-label', r: s.getBoundingClientRect() }); }
  const chatLines = document.querySelectorAll('#chat-log .chat-line'); if (chatLines.length) { const a = chatLines[0].getBoundingClientRect(), b = chatLines[chatLines.length - 1].getBoundingClientRect(); items.push({ id: 'chat-log', r: { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: a.top, bottom: b.bottom } }); }
  // 조이스틱 자리 (40단계: 실제 조이스틱 위치 · 크기를 읽음)
  if (document.body.classList.contains('touch')) { const j = window.__game.game.scene.getScene('game').joystick; const b = j.base, rr = b.radius; items.push({ id: 'joystick', r: { left: b.x - rr, right: b.x + rr, top: b.y - rr, bottom: b.y + rr } }); }
  const out = [];
  const W = innerWidth, H = innerHeight;
  for (const it of items) { if (it.r.left < -1 || it.r.top < -1 || it.r.right > W + 1 || it.r.bottom > H + 1) out.push(`${it.id} 화면 밖`); }
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j];
    if (a.id.startsWith(b.id) || b.id.startsWith(a.id)) continue;
    const ov = a.r.left < b.r.right - 1 && a.r.right > b.r.left + 1 && a.r.top < b.r.bottom - 1 && a.r.bottom > b.r.top + 1;
    if (ov) out.push(`${a.id}(${a.r.top|0}-${a.r.bottom|0},${a.r.left|0}-${a.r.right|0}) × ${b.id}(${b.r.top|0}-${b.r.bottom|0},${b.r.left|0}-${b.r.right|0})`);
  }
  return out;
});
const camZoom = (p) => p.evaluate(() => window.__game.game.scene.getScene('game').cameras.main.zoom);

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_d' }, stdio: ['ignore', 'ignore', 'inherit'] });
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
  const code = await A.evaluate(() => window.__game.room.roomId);
  // 화면을 채우기: 펫 · 능력 2개 · 채팅 · 코인
  await dbg(A, { action: 'pet', kind: 'pet_jelly', xp: 60 });
  await dbg(A, { action: 'xp', n: 400 }); await sleep(600);
  for (let i = 0; i < 2; i++) { const c = await A.$('#perk-cards .perk-card, #perk-cards button'); if (c) { await c.click(); await sleep(400); } }
  await clean(A);
  await dbg(A, { action: 'coins', n: 123 });
  await A.keyboard.press('Enter'); await A.keyboard.type('안녕! 같이 놀자'); await A.keyboard.press('Enter'); await sleep(400);
  await A.mouse.move(640, 300); await sleep(200);

  // ── 겹침 검사: PC ──
  const sizes = [
    { name: 'PC 1280×800', vp: { width: 1280, height: 800 } },
    { name: 'PC 1024×640', vp: { width: 1024, height: 640 } },
  ];
  for (const s of sizes) {
    await A.setViewportSize(s.vp); await sleep(900);
    const ov = await overlapsOf(A);
    check(`${s.name}: 겹침 없음`, ov.length === 0, JSON.stringify(ov));
  }
  await A.setViewportSize({ width: 1280, height: 800 }); await sleep(800);
  await A.screenshot({ path: OUT + 'pc_screen.png' });
  const help = await A.evaluate(() => { const e = document.getElementById('help'); return { w: e.scrollWidth, cw: e.clientWidth, h: e.getBoundingClientRect().height }; });
  check('PC: 아래 설명 줄 안 잘림', help.w <= help.cw + 1, JSON.stringify(help));

  // ── 마우스 휠 확대·축소 ──
  const z0 = await camZoom(A);
  for (let i = 0; i < 4; i++) { await A.mouse.wheel(0, 300); await sleep(80); }
  await sleep(900);
  const z1 = await camZoom(A);
  for (let i = 0; i < 12; i++) { await A.mouse.wheel(0, -300); await sleep(60); }
  await sleep(1100);
  const z2 = await camZoom(A);
  check('휠 아래: 축소', z1 < z0 - 0.1, `${z0.toFixed(2)} → ${z1.toFixed(2)}`);
  check('휠 위: 확대 (최대 1.5)', z2 > z0 && z2 <= 1.51, `${z2.toFixed(2)}`);
  for (let i = 0; i < 30; i++) { await A.mouse.wheel(0, 300); await sleep(20); }
  await sleep(1300);
  check('축소 한계 0.7', (await camZoom(A)) >= 0.69, `${(await camZoom(A)).toFixed(2)}`);
  for (let i = 0; i < 4; i++) { await A.mouse.wheel(0, -300); await sleep(40); }
  await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); g.userZoom = 1; });
  await sleep(800);

  // ── 데미지 숫자: 글꼴 칸이 글자+테두리보다 넓음, 잘리지 않음 ──
  const font = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const d = g.cache.bitmapFont.get('dmg_font2'); if (!d) return null; const c = d.data.chars; return Object.keys(c).map(k => ({ k: String.fromCharCode(k), x: c[k].x, w: c[k].width })); });
  check('데미지 글꼴: 칸이 겹치지 않게 잘림 (20px 칸)', !!font && font.every((f) => f.x === '0123456789!+-'.indexOf(f.k) * 20 && f.w === 20), JSON.stringify(font?.slice(0, 3)));
  await dbg(A, { action: 'spawn', kind: 'golem', dx: 90, dy: 0 }); await sleep(400);
  for (let i = 0; i < 6; i++) { await A.mouse.click(640 + 90, 400); await sleep(130); }
  const shot = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const m = [...g.monsters.values()][0]; const c = g.cameras.main; return m ? { x: (m.x - c.worldView.x) * c.zoom, y: (m.y - c.worldView.y) * c.zoom } : null; });
  if (shot) await A.screenshot({ path: OUT + 'damage_numbers.png', clip: { x: Math.max(0, shot.x - 120), y: Math.max(0, shot.y - 140), width: 240, height: 200 } }).catch(() => {});
  await dbg(A, { action: 'nuke' });

  // ── 타이틀로 나가기 (일시정지 · 설정) ──
  check('설정: 타이틀로 나가기 버튼', await A.evaluate(() => !document.getElementById('set-exit').hidden));
  check('일시정지: 타이틀로 나가기 버튼', await A.evaluate(() => !!document.querySelector('#pause-overlay [data-exit-title]')));

  // ── 폰·아이패드 가로·세로 ──
  const devs = [
    ['iPhone 13', 'phone_portrait'], ['iPhone 13 landscape', 'phone_landscape'],
    ['iPad Mini', 'ipad_portrait'], ['iPad Mini landscape', 'ipad_landscape'],
    ['Galaxy S24', 'galaxy_portrait'],
  ];
  let P0;
  for (const [dev, file] of devs) {
    const c = await browser.newContext({ ...devices[dev] });
    const P = await c.newPage();
    P.on('pageerror', e => errors.push(dev + ': ' + e.message));
    await P.addInitScript(() => localStorage.setItem('coop-survival.name', '폰'));
    await P.goto(BASE + `?room=${code}&debug=1&quick=1`);
    /* 65단계: 5번째 기기(Galaxy S24, 화면 배율 3)는 느린 테스트 환경에서 첫 화면이 20초 넘게 걸릴 때가 있음 → 45초 기다림 */
    await P.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 45000 });
    await clean(P);
    await send(P, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(P);
    await dbg(P, { action: 'pet', kind: 'pet_cloud', xp: 0 }); await sleep(1500);
    const ov = await overlapsOf(P);
    check(`${dev}: 겹침 없음`, ov.length === 0, JSON.stringify(ov));
    await P.screenshot({ path: OUT + file + '.png' });
    // 건설 모드 화면도 겹침 없음 + 화면 가운데(내 캐릭터 둘레)를 가리지 않음
    await P.tap('#btn-build'); await sleep(500);
    const ovb = await overlapsOf(P);
    check(`${dev} 건설 모드: 겹침 없음`, ovb.length === 0, JSON.stringify(ovb));
    const mid = await P.evaluate(() => { const r = document.getElementById('build-bar').getBoundingClientRect(); const cy = innerHeight / 2; return r.top > cy + 20 || r.bottom < cy - 20; });
    check(`${dev} 건설 바가 화면 가운데를 안 가림`, mid);
    await P.screenshot({ path: OUT + file + '_build.png' });
    await P.tap('#btn-build'); await sleep(300);
    /* 65단계: 방은 4명까지 — 그냥 닫으면 다시 들어올 자리를 잠깐 잡아 둬서 5번째 기기(Galaxy)가 못 들어옴 → 먼저 방을 나감 */
    if (!P0) P0 = P; else { await P.evaluate(() => window.__game.room.leave(true)).catch(() => {}); await sleep(400); await c.close(); }
  }

  // ── 폰: 건설 모드에서 화면 왼쪽도 지을 수 있음 ──
  const P = P0;
  await P.bringToFront();
  await dbg(P, { action: 'give', res: { wood: 200, stone: 200 } });
  await P.tap('#btn-build'); await sleep(400);
  const vp = P.viewportSize();
  const before = await P.evaluate(() => window.__game.room.state.buildings.size);
  // 왼쪽 위쪽 (조이스틱 자리 아님)
  await P.screenshot({ path: OUT + 'dbg_before_build.png' });
  console.log('cover dbg', await P.evaluate(() => [[70, innerHeight * 0.42], [innerWidth / 2, innerHeight * 0.4], [235, innerHeight*0.4]].map(([x, y]) => { const e = document.elementFromPoint(x, y); return e.tagName + '#' + e.id + '.' + e.className + ' < ' + (e.parentElement && (e.parentElement.id || e.parentElement.className)); })));
  const [lx, ly] = await P.evaluate(() => { const w = innerWidth, h = innerHeight; for (let y = Math.round(h * 0.3); y < h - 260; y += 10) for (let x = 30; x < w * 0.4; x += 10) { const e = document.elementFromPoint(x, y); if (e && e.tagName === 'CANVAS') return [x, y]; } return [70, h * 0.42]; });
  const tgt = await P.evaluate(([x, y]) => { const g = window.__game.game.scene.getScene('game'); const c = g.cameras.main; const wx = c.worldView.x + x / c.zoom, wy = c.worldView.y + y / c.zoom; return { tx: Math.floor(wx / 32), ty: Math.floor(wy / 32) }; }, [lx, ly]);
  await P.touchscreen.tap(lx, ly); await sleep(300);
  const tt = await P.evaluate(() => window.__game.game.scene.getScene('game').touchTarget);
  check('폰 건설: 화면 왼쪽을 탭하면 그 칸이 설치 위치', tt && tt.tx === tgt.tx && tt.ty === tgt.ty, JSON.stringify([tt, tgt, lx, ly]));
  const stickBefore = await P.evaluate(() => window.__game.game.scene.getScene('game').joystick.active);
  check('그 탭은 조이스틱이 아님', !stickBefore);
  await P.screenshot({ path: OUT + 'phone_build_left.png' });
  // 왼쪽 아래 구석은 여전히 조이스틱
  const cdp = await P.context().newCDPSession(P);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 100, y: vp.height - 100, id: 1 }] }); await sleep(100);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 150, y: vp.height - 100, id: 1 }] }); await sleep(150);
  check('건설 중에도 왼쪽 아래 구석은 조이스틱', await P.evaluate(() => window.__game.game.scene.getScene('game').joystick.active));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200);
  await P.tap('#btn-build'); await sleep(300);

  // ── 폰: 두 손가락 확대·축소 ──
  /* 35단계: 손가락이 마을 표지판을 누르면 '마을 이름' 창이 떠서 핀치가 끊김 → 표지판에서 떨어진 곳으로 옮기고 창을 닫음 */
  { const q = await P.evaluate(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { x: p.x, y: p.y }; }); await dbg(P, { action: 'tp', x: q.x + 260, y: q.y + 200 }); await sleep(600); }
  await P.evaluate(() => { document.getElementById('village-modal').hidden = true; });
  const pz0 = await camZoom(P);
  await P.evaluate(() => { window.__te = []; for (const t of ['touchstart','touchmove','touchend','touchcancel']) document.addEventListener(t, (e) => window.__te.push(t + ':' + e.touches.length + ':' + (e.target.tagName||'') + (e.target.id ? '#' + e.target.id : '')), true); });
  const cx = vp.width / 2, cy = vp.height * 0.55;
  console.log('pinch pts', await P.evaluate(([cx, cy]) => [cx - 40, cx + 40, cx - 150, cx + 150].map(x => { const e = document.elementFromPoint(x, cy); return x + ':' + e.tagName + '#' + e.id + '.' + e.className; }), [cx, cy]));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 40, y: cy, id: 1 }, { x: cx + 40, y: cy, id: 2 }] }); await sleep(100);
  for (let i = 1; i <= 6; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 40 - i * 12, y: cy, id: 1 }, { x: cx + 40 + i * 12, y: cy, id: 2 }] }); await sleep(50); }
  await sleep(200);
  const pz1 = await camZoom(P);
  console.log('te', await P.evaluate(() => window.__te.splice(0).join(' ')), await P.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return [g.joystick.active, g.buildMode, document.querySelector('.modal:not([hidden])')?.id]; }));
  console.log('pinch dbg', await P.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return JSON.stringify({ uz: g.userZoom, pinch: g.pinch, bm: g.buildMode, ptr: g.input.manager.pointers.map(p => [p.id, p.isDown, p.wasTouch, p.x | 0]) }); }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200);
  check('두 손가락 벌리기: 확대', pz1 > pz0 + 0.2, `${pz0.toFixed(2)} → ${pz1.toFixed(2)}`);
  /* 35단계: 두 손가락 모두 게임 화면(버튼·미니맵이 아닌 곳)에 닿는 높이를 찾음 */
  const cy2 = await P.evaluate((cx) => { const game = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.tagName === 'CANVAS' && !e.id; }; for (let y = Math.round(innerHeight * 0.3); y < innerHeight * 0.8; y += 10) if (game(cx - 100, y) && game(cx + 100, y) && game(cx, y)) return y; return Math.round(innerHeight * 0.45); }, cx);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - 100, y: cy2, id: 1 }, { x: cx + 100, y: cy2, id: 2 }] }); await sleep(100);
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - 100 + i * 10, y: cy2, id: 1 }, { x: cx + 100 - i * 10, y: cy2, id: 2 } /* 35단계: 왼쪽 가운데의 😊 버튼을 피해 조금 위에서 */] }); await sleep(50); }
  await sleep(200);
  const pz2 = await camZoom(P);
  console.log('te2', await P.evaluate(() => window.__te.splice(0).slice(0, 6).join(' ')), await P.evaluate(([cx, cy]) => [cx - 100, cx + 100].map(x => { const e = document.elementFromPoint(x, cy); return x + ':' + e.tagName + '#' + e.id + '.' + e.className; }), [cx, cy2]));
  console.log('pinch dbg2', await P.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return JSON.stringify({ uz: g.userZoom, pinch: g.pinch, ptr: g.input.manager.pointers.map(p => [p.id, p.isDown, p.identifier, p.x | 0]) }); }));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200);
  check('두 손가락 모으기: 축소 (최소 0.7)', pz2 < pz1 - 0.2 && pz2 >= 0.69, `${pz1.toFixed(2)} → ${pz2.toFixed(2)}`);
  check('줌 하는 동안 건물 안 지어짐', (await P.evaluate(() => window.__game.room.state.buildings.size)) === before);

  // ── 타이틀로 나가기 (폰, 두 번 눌러 확인) ──
  await P.evaluate(() => { document.getElementById('settings-modal').hidden = false; });
  await sleep(200);
  await P.tap('#set-exit'); await sleep(300);
  check('한 번 누르면 확인 문구', (await txt(P, '#set-exit')).includes('한 번 더'));
  await P.tap('#set-exit');
  await P.waitForFunction(() => !location.search.includes('room='), null, { timeout: 8000 }).catch(() => {});
  await sleep(1200);
  check('두 번 누르면 타이틀로', await vis(P, '#title'), await P.evaluate(() => location.href));

  check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  await browser.close(); global.__srv.kill();
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); global.__srv?.kill(); process.exit(1); });
