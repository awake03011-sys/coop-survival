// 16단계 버그 수정: 모바일·아이패드 조이스틱 멈춤 (멀티터치) + 모자 1.5배 + 길들이기 알림
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3110), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s16');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves', { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp }; });
const joy = (p) => p.evaluate(() => { const j = window.__game.game.scene.getScene('game').joystick; return { active: j.active, vx: +j.vector.x.toFixed(2), vy: +j.vector.y.toFixed(2) }; });
const hiddenEl = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !e || e.hidden; }, sel);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '300', START_RESOURCES: '300', NO_NESTS: '1', NO_SPAWN_SAFE: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];

  const devices = [
    { name: '폰', vp: { width: 390, height: 844 }, tag: 'phone' },
    { name: '아이패드(가로)', vp: { width: 1180, height: 820 }, tag: 'ipad' },
    { name: '아이패드(세로)', vp: { width: 820, height: 1180 }, tag: 'ipadp' },
  ];

  for (const dev of devices) {
    console.log(`\n── ${dev.name} ${dev.vp.width}x${dev.vp.height} ──`);
    const ctx = await browser.newContext({ viewport: dev.vp, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem('coop-survival.name', '터치'));
    await p.goto(BASE + '?debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
    await send(p, 'chooseClass', { cls: 'builder' }); await sleep(300);
    const c = await p.$('#perk-later'); if (c && await c.isVisible()) await c.click();
    const cdp = await ctx.newCDPSession(p);
    const act = new Map(); // 지금 화면에 닿아 있는 손가락 id → 위치
    const pts = (list) => list.map(([id, x, y]) => ({ id, x, y, radiusX: 8, radiusY: 8, force: 1 }));
    const T = {
      down: async (id, x, y) => { act.set(id, [x, y]); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts([...act].map(([i, [a, b]]) => [i, a, b])) }); },
      move: async (id, x, y) => { act.set(id, [x, y]); await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts([...act].map(([i, [a, b]]) => [i, a, b])) }); },
      up: async (id) => { const [x, y] = act.get(id); act.delete(id); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts([[id, x, y]]) }); },
      cancel: async () => { act.clear(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); },
      upAll: async () => { for (const id of [...act.keys()]) await T.up(id); },
    };
    const W = dev.vp.width, H = dev.vp.height;
    /* 54단계: 40단계부터 조이스틱은 왼쪽 아래 고정 자리 둘레만 잡음 (떠다니는 조이스틱은 설정) → 그 자리를 누름 */
    const L = await p.evaluate(() => { const j = window.__game.game.scene.getScene('game').joystick; const c = j.idlePosition(); const r = window.__game.game.canvas.getBoundingClientRect(); return [r.left + c.x * r.width / window.__game.game.scale.width, r.top + c.y * r.height / window.__game.game.scale.height]; });
    const R = [W * 0.8, H * 0.35];             // 오른손

    await dbg(p, { action: 'god' });
    await dbg(p, { action: 'tp', x: 1500, y: 1500 }); await sleep(400);
    const walk = async (label, _pts, ms = 700) => { const a = await me(p); await sleep(ms); const b = await me(p); return dist(a, b); };

    // 1. 기본 이동
    await T.down(1, L[0], L[1]);
    await T.move(1, L[0] + 50, L[1]);
    await sleep(150);
    let j = await joy(p);
    let d = await walk('기본');
    check('왼쪽 터치 + 드래그 → 조이스틱 켜지고 이동', j.active && j.vx > 0.5 && d > 25, `조이스틱 ${JSON.stringify(j)} 이동 ${d.toFixed(0)}px`);
    await p.screenshot({ path: OUT + `${dev.tag}_joystick_held.png` });

    // 2. 왼손은 계속 쥐고, 오른손으로 🔨 건설 버튼 → 건물 탭
    const pos0 = await me(p);
    await send(p, 'build', { kind: 'stone_wall', tx: Math.floor(pos0.x / T) + 2, ty: Math.floor(pos0.y / T) - 2 }); await sleep(100);
    await dbg(p, { action: 'finishBuilds' }); await sleep(300);
    const bb = await (await p.$('#btn-build')).boundingBox();
    await T.down(2, bb.x + bb.width / 2, bb.y + bb.height / 2);
    await T.up(2);
    await sleep(300);
    j = await joy(p);
    check('오른손으로 🔨 건설 버튼을 눌러도 조이스틱 유지', j.active && j.vx > 0.5, JSON.stringify(j));
    d = await walk('건설 모드 중');
    check('건설 모드로 바뀐 뒤에도 계속 이동', d > 25, `${d.toFixed(0)}px`);
    // 건물이 화면에서 어디인지 → 그 자리를 오른손으로 탭 (두 번: 철거 준비 + 안내), 왼손은 그대로
    const wallScreen = await p.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'); const r = window.__game.room; let t = null;
      r.state.buildings.forEach((b) => { if (b.kind === 'stone_wall') t = { tx: b.tx, ty: b.ty }; });
      if (!t) return null; const cam = g.cameras.main; const wx = t.tx * 32 + 16, wy = t.ty * 32 + 16;
      const rect = g.game.canvas.getBoundingClientRect();
      return { x: rect.left + (wx - cam.worldView.x) * cam.zoom, y: rect.top + (wy - cam.worldView.y) * cam.zoom };
    });
    // 건물이 조이스틱 때문에 지나쳐 갔을 수 있어 화면 오른쪽 절반에 있는 가장 가까운 칸을 탭해도 됨 (빈 칸 탭 = 설치 위치 지정)
    const tapX = Math.max(W * 0.6, Math.min(W - 30, wallScreen?.x ?? W * 0.7)), tapY = Math.max(110, Math.min(H * 0.6, wallScreen?.y ?? H * 0.4));
    for (let i = 0; i < 3; i++) { await T.down(3, tapX, tapY); await sleep(60); await T.up(3); await sleep(120); }
    j = await joy(p);
    check('오른손으로 화면(건물)을 연달아 탭해도 조이스틱 유지', j.active && j.vx > 0.5, `탭 (${tapX | 0},${tapY | 0}) ${JSON.stringify(j)}`);
    d = await walk('건물 탭 뒤');
    check('건물 탭 뒤에도 계속 이동', d > 30, `${d.toFixed(0)}px`);
    await T.up(1); await sleep(200);
    j = await joy(p);
    check('왼손을 떼면 조이스틱 꺼지고 정지', !j.active && j.vx === 0, JSON.stringify(j));
    // 건물을 누른 직후 바로 다시 움직이기 (예전에 멈추던 순서)
    await T.down(4, tapX, tapY); await T.up(4);
    // 건설 모드에는 아래쪽에 건물 고르는 바(DOM)가 있으니, 그 위쪽 빈 화면에서 조이스틱을 잡는다
    const barTop = await p.evaluate(() => { const b = document.getElementById('build-bar'); return b && !b.hidden ? b.getBoundingClientRect().top : window.innerHeight; });
    // 29단계부터 건설 모드에서는 왼쪽 아래 구석만 조이스틱 (나머지 왼쪽은 설치 위치 탭)
    let LY = Math.min(H - 120, barTop - 50), LX = 70;
    /* 36단계: 건설 바·버튼(DOM)에 가리지 않은 조이스틱 구역(왼쪽 아래) 안의 빈 화면을 찾아서 잡음 */
    const spot = await p.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const js = g.joystick || g.stick || null; const H = innerHeight;
      for (let y = H - 30; y >= H - 250; y -= 10) for (let x = 40; x <= 200; x += 10) { const e = document.elementFromPoint(x, y); if (e && e.tagName === 'CANVAS' && document.elementFromPoint(x + 50, y)?.tagName === 'CANVAS' && (!js || !js.inStickZone || js.inStickZone(x, y))) return { x, y }; }
      return null; });
    void barTop;
    if (spot) { LX = spot.x; LY = spot.y; }
    await T.down(5, LX, LY); await T.move(5, LX + 50, LY); await sleep(200);
    d = await walk('건물 누른 직후 이동');
    j = await joy(p);
    check('건물을 누른 직후 조이스틱을 잡아도 바로 움직임', j.active && d > 30, `${JSON.stringify(j)} ${d.toFixed(0)}px`);
    await T.up(5); await sleep(150);

    // 3. 건설 모드 끄고 ⚔️ 공격 버튼(오른손) + 왼손 이동 동시
    await send(p, 'debug', { action: 'tp', x: 1500, y: 1500 });
    await p.evaluate(() => window.__game.game.scene.getScene('game').setBuildMode(false)); await sleep(300);
    await T.down(1, L[0], L[1] - 25); await T.move(1, L[0], L[1] + 50); await sleep(200); // 54단계: 고정 조이스틱 자리 (건설 모드가 남아 있어도 조이스틱)
    const ab = await (await p.$('#btn-action')).boundingBox();
    const ax = ab.x + ab.width / 2, ay = ab.y + ab.height / 2;
    await T.down(2, ax, ay); await sleep(250);
    j = await joy(p);
    check('오른손 ⚔️ 버튼을 누르고 있는 동안 조이스틱 유지', j.active && j.vy > 0.5, JSON.stringify(j));
    await T.up(2); await sleep(100);
    j = await joy(p);
    check('공격 버튼을 떼도 조이스틱 유지', j.active && j.vy > 0.5, JSON.stringify(j));
    await T.up(1); await sleep(150);
    j = await joy(p);
    check('둘 다 떼면 조이스틱이 깨끗이 꺼짐', !j.active && j.vx === 0 && j.vy === 0, JSON.stringify(j));

    // 4. 터치 취소 (알림·제스처·앱 전환): 예전엔 여기서 영구히 멈췄음
    await T.down(6, L[0], L[1]); await T.move(6, L[0] + 50, L[1]); await sleep(150);
    check('(준비) 조이스틱 켜짐', (await joy(p)).active);
    await T.cancel(); await sleep(200);
    j = await joy(p);
    check('터치 취소(touchcancel) → 조이스틱 초기화', !j.active && j.vx === 0, JSON.stringify(j));
    await T.down(7, L[0], L[1]); await T.move(7, L[0] + 50, L[1]); await sleep(150);
    d = await walk('취소 뒤');
    j = await joy(p);
    check('취소 직후 다시 터치하면 바로 살아남', j.active && d > 40, `${JSON.stringify(j)} 이동 ${d.toFixed(0)}px`);
    await T.up(7); await sleep(150);

    // 5. 손가락이 화면 밖으로 나갔다가 떼기
    await T.down(8, L[0], L[1]); await T.move(8, L[0], L[1] + 40);
    await T.move(8, -30, H + 30); await sleep(100);
    await T.up(8); await sleep(200);
    j = await joy(p);
    check('손가락이 화면 밖으로 나가서 떼도 초기화', !j.active && j.vx === 0 && j.vy === 0, JSON.stringify(j));
    d = await walk('밖에서 뗀 뒤', null, 400);
    check('뗀 뒤 캐릭터가 계속 걷지 않음', d < 6, `${d.toFixed(1)}px`);

    // 6. 놓친 터치 (pointerup 유실) → 새 터치로 되살림
    await T.down(9, L[0], L[1]); await T.move(9, L[0] + 50, L[1]); await sleep(100);
    await p.evaluate(() => { window.__game.game.scene.getScene('game').joystick.pointerId = 99; }); // Phaser 가 pointerup 을 놓친 상황
    await sleep(150);
    check('쥐고 있다고 믿는 손가락이 사라졌으면 몇 프레임 안에 초기화', !(await joy(p)).active);
    await T.up(9); await sleep(100);
    await p.evaluate(() => { window.__game.game.scene.getScene('game').joystick.pointerId = 99; });
    await T.down(10, L[0], L[1]); await T.move(10, L[0] + 50, L[1]); await sleep(150);
    j = await joy(p);
    check('엉뚱한 id 를 쥔 상태에서도 새 터치가 바로 먹힘', j.active && j.vx > 0.5, JSON.stringify(j));
    await T.up(10); await sleep(100);

    // 7. 앱 전환 / 창 포커스 잃음
    await T.down(11, L[0], L[1]); await T.move(11, L[0] + 50, L[1]); await sleep(120);
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await sleep(100);
    check('앱 전환(blur) → 초기화', !(await joy(p)).active);
    await T.up(11); await sleep(100);

    // 8. 창이 열리고 닫힐 때
    await T.down(12, L[0], L[1]); await T.move(12, L[0] + 50, L[1]); await sleep(120);
    await p.evaluate(() => { document.getElementById('collection-modal').hidden = false; }); await sleep(100);
    check('전체 창(도감·설정 등)이 열리면 초기화', !(await joy(p)).active);
    await p.evaluate(() => { document.getElementById('collection-modal').hidden = true; });
    await T.up(12); await sleep(100);
    await T.down(13, L[0], L[1]); await T.move(13, L[0] - 50, L[1]); await sleep(150);
    j = await joy(p);
    check('창이 닫힌 뒤 바로 다시 조작 가능', j.active && j.vx < -0.5, JSON.stringify(j));
    await T.up(13); await sleep(100);

    // 9. 오른손 이모티콘 창은 왼손 조이스틱을 건드리지 않음
    await T.down(14, L[0], L[1]); await T.move(14, L[0] + 50, L[1]); await sleep(100);
    const eb = await (await p.$('#btn-emote')).boundingBox();
    await T.down(15, eb.x + eb.width / 2, eb.y + eb.height / 2); await T.up(15); await sleep(250);
    j = await joy(p);
    check('😊 이모티콘 창을 여는 동안에도 조이스틱 유지', j.active && !(await hiddenEl(p, '#emote-picker')), JSON.stringify(j));
    await T.up(14); await sleep(200);
    await p.keyboard.press('Escape');
    check('마지막에 조이스틱 깨끗', !(await joy(p)).active);
    await p.screenshot({ path: OUT + `${dev.tag}_end.png` });

    await ctx.close();
  }

  // ───────── 모자 · 길들이기 알림 (PC 화면) ─────────
  console.log('\n── 모자 크기 / 길들이기 알림 ──');
  const ctx2 = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  const A = await ctx2.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.name', '모자'));
  await A.goto(BASE + '?debug=1&quick=1');
  await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
  await send(A, 'chooseClass', { cls: 'builder' }); await sleep(300);
  const c2 = await A.$('#perk-later'); if (c2 && await c2.isVisible()) await c2.click();
  await dbg(A, { action: 'god' });
  const hatInfo = await A.evaluate(() => {
    const g = window.__game.game.scene.getScene('game'); const v = g.localView;
    v.setHat('hat_crown'); return { sx: v.hat.scaleX, size: v.hat.displayWidth };
  });
  // 이전: 0.62*0.8 = 0.496 → 폭 32*0.496 = 15.9px ; 지금: 1.5배 = 23.8px
  check('모자가 이전보다 1.5배 크기', Math.abs(hatInfo.size - 15.872 * 1.5) < 0.2, `폭 ${hatInfo.size.toFixed(1)}px (이전 15.9px)`);
  // 직업별 위치: 직업마다 새 방으로 들어가서 모자를 씌우고 확대 캡처
  const placed = {};
  const shots = [];
  for (const cls of ['warrior', 'hunter', 'builder', 'gatherer', 'unicorn']) {
    const cx = await browser.newContext({ viewport: { width: 700, height: 500 }, deviceScaleFactor: 3 });
    const q = await cx.newPage();
    q.on('pageerror', e => errors.push(e.message));
    await q.addInitScript(() => localStorage.setItem('coop-survival.name', '모자'));
    await q.goto(BASE + '?debug=1&quick=1');
    await q.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
    await send(q, 'chooseClass', { cls }); await sleep(400);
    const cc = await q.$('#perk-later'); if (cc && await cc.isVisible()) await cc.click();
    await dbg(q, { action: 'god' });
    const row = [];
    for (const hat of ['hat_flower', 'hat_crown', 'hat_chef', 'hat_sunglasses']) {
      const o = await q.evaluate((h) => { const v = window.__game.game.scene.getScene('game').localView; v.setHat(h); return { y: +v.hat.y.toFixed(1), vis: v.hat.visible, scale: +v.hat.scaleX.toFixed(3) }; }, hat);
      if (hat === 'hat_flower') placed[cls] = o;
      await sleep(250);
      const f = OUT + `hat_${cls}_${hat}.png`;
      await q.screenshot({ path: f, clip: { x: 310, y: 190, width: 80, height: 80 } });
      row.push(f);
    }
    shots.push(row);
    await cx.close();
  }
  console.log('   ', JSON.stringify(placed));
  check('다섯 직업 모두 모자가 보임', Object.values(placed).every(o => o.vis));
  check('건축가 모자: 헬멧 꼭대기에 얹히도록 다른 직업보다 위', placed.builder.y < placed.warrior.y, `건축가 ${placed.builder.y} / 전사 ${placed.warrior.y}`);
  fs.writeFileSync(OUT + 'hat_files.json', JSON.stringify(shots));

  // 길들이기 알림: 분홍 하트 (빨간 토스트 아님)
  await dbg(A, { action: 'tp', x: 1500, y: 1500 }); await sleep(300);
  await dbg(A, { action: 'meal', n: 5 }); await dbg(A, { action: 'tameChance', chance: 1 });
  const before = new Set(await A.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => o.push(id)); return o; }));
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 40, dy: 0 }); await sleep(400);
  const zid = await A.evaluate((b) => { let r = null; window.__game.room.state.monsters.forEach((m, id) => { if (!b.includes(id)) r = id; }); return r; }, [...before]);
  await A.evaluate((id) => window.__game.room.send('debug', { action: 'nuke', amount: 100000 - 0, id }), zid).catch(() => {});
  // nuke 는 죽여 버리므로, 체력을 30% 로: 다시 소환
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 40, dy: 0 }); await sleep(400);
  const z2 = await A.evaluate(() => { let r = null; window.__game.room.state.monsters.forEach((m, id) => { r = { id, hp: m.hp, max: m.maxHp }; }); return r; });
  await A.evaluate(([id, n]) => window.__game.room.send('debug', { action: 'nuke', amount: n, id }), [z2.id, Math.ceil(z2.hp - z2.max * 0.3)]);
  await sleep(300);
  await send(A, 'tame', { id: z2.id });
  await sleep(1900); // 23단계: 먹이 주고 1초 멈춘 뒤 성공
  const pop = await A.evaluate(() => { const e = document.getElementById('tame-pop'); const cs = getComputedStyle(e); return { hidden: e.hidden, text: e.textContent, bg: cs.backgroundImage, toastHidden: document.getElementById('toast').hidden, toastText: document.getElementById('toast').textContent }; });
  check('길들이기 성공: 분홍·하트 축하 알림', !pop.hidden && pop.text.includes('💕') && pop.text.includes('가족이 됐어요') && pop.bg.includes('255, 179, 217'), JSON.stringify(pop).slice(0, 160));
  check('빨간 토스트에 길들이기 알림이 안 뜸', pop.toastHidden || !pop.toastText.includes('가족이 됐어요'), pop.toastText);
  await A.screenshot({ path: OUT + 'tame_celebrate.png' });
  await sleep(3800);
  check('알림은 몇 초 뒤 사라짐', await hiddenEl(A, '#tame-pop'));
  await ctx2.close();

  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `${fails} FAILED` : 'ALL OK');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
