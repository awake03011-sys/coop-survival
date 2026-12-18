// 58단계 (4): 짓기 모드에서는 건물·봇·자원 정보 창을 띄우지 않음
//   ① 짓기 모드에서 커서를 내 건물 위에 올려도 건물 창(체력·레벨·설명)이 안 뜸 · 그 자리는 회색 X (빨강 없음) · 커서도 X
//   ② 빈 자리는 초록 · 커서는 망치 · 못 짓는 빈 자리(너무 멂)도 회색 X
//   ③ 짓기 모드에서는 광석 이름 말풍선도 안 뜸 → Esc 로 끝내면 다시 보임
//   ④ 건물을 직접 누르면(클릭) 그 건물 창은 뜸 · 다른 건물을 집으면(미리보기를 들면) 닫힘
//   ⑤ 옮기기 모드 · 배치도 놓기 중에도 정보 창 · 광석 이름 안 뜸 → 끝내면 다시 보임
//   ⑥ 폰: 짓기 모드에서 손가락으로 빈 자리를 고르면 건물 창 없이 초록 미리보기만
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3584), OUT = E2E.outDir('t58d');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];
const vis = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); return !!e && !e.hidden && e.offsetParent !== null; }, sel);
// 월드 좌표 → 화면 좌표 (카메라 · 캔버스 위치)
const toScreen = (p, x, y) => p.evaluate(([x, y]) => {
  const s = window.__game.game.scene.getScene('game'); const cam = s.cameras.main; const r = window.__game.game.canvas.getBoundingClientRect();
  const sx = (x - cam.worldView.x) * cam.zoom, sy = (y - cam.worldView.y) * cam.zoom;
  return { x: r.left + sx * (r.width / window.__game.game.scale.width), y: r.top + sy * (r.height / window.__game.game.scale.height) };
}, [x, y]);
const state = (p) => p.evaluate(() => {
  const s = window.__game.game.scene.getScene('game');
  return { build: s.buildMode, placing: s.isPlacing(), panel: !document.getElementById('upgrade-panel').hidden, x: s.previewX.visible, fill: s.preview.fillColor, pv: s.preview.visible, cursor: s.cursorKind, ore: !!s.oreLabel?.visible };
});
const isRed = (c) => ((c >> 16) & 255) > 200 && ((c >> 8) & 255) < 120 && (c & 255) < 120;

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  try {
    const A = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'builder' }); await sleep(500);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'safeOff' }); await dbg(A, { action: 'bots', on: false });
    await dbg(A, { action: 'give', res: { wood: 900, stone: 900, iron: 300, copper: 100 } });
    await A.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });

    // 광석 하나 옆으로 가서, 그 옆에 벽 하나 · 작업대 짓기
    const ore = await A.evaluate(() => {
      const s = window.__game.game.scene.getScene('game'); const me = s.prediction.position; let best = null, bd = 1e9;
      s.resources.forEach((r, id) => { if (!r.oreName || !r.alive) return; const d = Math.hypot(r.x - me.x, r.y - me.y); if (d < bd) { bd = d; best = { id, x: r.x, y: r.y, name: r.oreName }; } });
      return best;
    });
    check('광석이 있음', !!ore, JSON.stringify(ore));
    await dbg(A, { action: 'tp', x: ore.x - 40, y: ore.y + 60 }); await sleep(700);
    const me = await A.evaluate(() => { const p = window.__game.game.scene.getScene('game').prediction.position; return { x: p.x, y: p.y }; });
    const W = { tx: Math.floor(me.x / 32) - 3, ty: Math.floor(me.y / 32) + 1 };
    await dbg(A, { action: 'putBuilding', kind: 'workbench', tx: W.tx - 4, ty: W.ty + 3 });
    await dbg(A, { action: 'putBuilding', kind: 'wood_wall', tx: W.tx, ty: W.ty });
    await sleep(800);
    const wallAt = await A.evaluate((W) => window.__game.game.scene.getScene('game').tileBuildings.has(`${W.tx},${W.ty}`), W);
    check('벽을 지음', wallAt);
    // 평소: 광석 이름이 보임 (가까이 있음)
    const op = await toScreen(A, ore.x, ore.y - 8);
    await A.mouse.move(op.x, op.y); await sleep(500);
    let s = await state(A);
    check('평소에는 광석 위에 커서를 올리면 이름이 보임', s.ore && !s.placing, JSON.stringify(s));

    // ══ ① 짓기 모드 · 건물 위 ══
    await A.evaluate(() => window.__game.game.scene.getScene('game').selectKind('wood_wall'));
    await sleep(300);
    const wp = await toScreen(A, (W.tx + 0.5) * 32, (W.ty + 0.5) * 32);
    await A.mouse.move(wp.x, wp.y); await sleep(500);
    s = await state(A);
    check('① 짓기 모드: 내 건물 위에 커서를 올려도 건물 창이 안 뜸', s.build && !s.panel, JSON.stringify(s));
    check('① 건물 위 자리는 회색 X (빨강 아님)', s.x && s.fill === 0x9a9a9a && !isRed(s.fill), JSON.stringify(s));
    check('① 커서도 X (손 모양 아님)', s.cursor === 'no', s.cursor);
    await A.screenshot({ path: OUT + 'hover_building.png' });

    // ══ ② 빈 자리 · 너무 먼 자리 ══
    const empty = await A.evaluate(() => {
      const s = window.__game.game.scene.getScene('game'); const me = s.prediction.position; const t0 = s.worldToTile(me.x, me.y);
      for (let r = 2; r < 6; r++) for (let dx = -r; dx <= r; dx++) for (const dy of [-r, r]) { const t = { tx: t0.tx + dx, ty: t0.ty + dy }; if (!s.validate(t)) return t; }
      return null;
    });
    const ep = await toScreen(A, (empty.tx + 0.5) * 32, (empty.ty + 0.5) * 32);
    await A.mouse.move(ep.x, ep.y); await sleep(500);
    s = await state(A);
    check('② 지을 수 있는 빈 자리는 초록 · X 없음 · 커서 망치', s.fill === 0x5cff5c && !s.x && s.cursor === 'hammer' && !s.panel, JSON.stringify(s));
    const far = await A.evaluate(() => {
      const s = window.__game.game.scene.getScene('game'); const me = s.prediction.position; const t0 = s.worldToTile(me.x, me.y);
      for (let d = 8; d < 30; d++) { const t = { tx: t0.tx + d, ty: t0.ty }; if (!s.tileBuildings.has(`${t.tx},${t.ty}`) && s.validate(t)) return { t, err: s.validate(t) }; }
      return null;
    });
    await A.evaluate((t) => { const s = window.__game.game.scene.getScene('game'); s.mouseActive = true; s.mouseTile = t; }, far.t); await sleep(400);
    s = await state(A);
    check('② 못 짓는 빈 자리도 회색 X (빨강 없음)', s.x && s.fill === 0x9a9a9a && !isRed(s.fill), `${far.err} ${JSON.stringify(s)}`);
    const tint = await A.evaluate(() => window.__game.game.scene.getScene('game').previewGhost.tintTopLeft);
    check('② 미리보기 그림도 회색 (빨간 물 안 듦)', !isRed(tint), tint.toString(16));
    await A.screenshot({ path: OUT + 'blocked_grey.png' });

    // ══ ③ 광석 이름 ══
    await A.mouse.move(op.x, op.y); await sleep(500);
    s = await state(A);
    check('③ 짓기 모드: 광석 위에 커서를 올려도 이름이 안 뜸', !s.ore && !s.panel, JSON.stringify(s));
    await A.keyboard.press('Escape'); await sleep(500);
    s = await state(A);
    check('③ Esc 로 짓기 모드를 끝내면 광석 이름이 다시 보임', !s.build && s.ore && !s.pv, JSON.stringify(s));

    // ══ ④ 직접 누르면 창이 뜸 ══
    await A.evaluate(() => window.__game.game.scene.getScene('game').selectKind('wood_wall')); await sleep(300);
    await A.mouse.move(wp.x, wp.y); await sleep(300);
    s = await state(A);
    check('④ 가리키기만 하면 창 없음', !s.panel, JSON.stringify(s));
    await A.mouse.click(wp.x, wp.y); await sleep(500);
    s = await state(A);
    const info = await A.evaluate(() => document.getElementById('upgrade-info').textContent);
    check('④ 내 건물을 누르면 그 건물 창이 뜸 (체력·레벨)', s.panel && info.includes('나무 벽') && info.includes('체력'), info.slice(0, 60));
    await A.evaluate(() => window.__game.game.scene.getScene('game').selectKind('stone_wall')); await sleep(400);
    s = await state(A);
    check('④ 다른 건물을 집으면(미리보기를 들면) 창이 닫힘', !s.panel && s.build, JSON.stringify(s));

    // ══ ⑤ 옮기기 모드 ══
    await A.mouse.click(wp.x, wp.y); await sleep(500);
    check('⑤ (준비) 벽 창 열림', (await state(A)).panel);
    await A.click('#btn-move'); await sleep(400);
    await A.mouse.move(op.x, op.y); await sleep(500);
    s = await state(A);
    const moving = await A.evaluate(() => !!window.__game.game.scene.getScene('game').moving);
    check('⑤ 옮기기 중: 건물 창 · 광석 이름 안 뜸', moving && s.placing && !s.panel && !s.ore, JSON.stringify(s));
    await A.keyboard.press('Escape'); await sleep(300);
    if (await A.evaluate(() => window.__game.game.scene.getScene('game').buildMode)) { await A.keyboard.press('Escape'); await sleep(300); }
    await A.mouse.move(op.x, op.y); await sleep(500);
    s = await state(A);
    check('⑤ 옮기기를 끝내면 다시 평소 (광석 이름 보임)', !s.placing && s.ore, JSON.stringify(s));

    // 배치도 놓기
    await A.evaluate(() => window.__game.game.scene.getScene('game').startBlueprintPlace({ name: '시험', parts: [{ kind: 'wood_wall', dx: 0, dy: 0 }], send() {} }));
    await A.mouse.move(op.x, op.y); await sleep(500);
    s = await state(A);
    check('⑤ 배치도 놓기 중: 건물 창 · 광석 이름 안 뜸 · 커서 망치', s.placing && !s.panel && !s.ore && s.cursor === 'hammer', JSON.stringify(s));
    await A.mouse.click(op.x, op.y, { button: 'right' }); await sleep(400);
    await A.mouse.move(op.x + 1, op.y); await sleep(500);
    s = await state(A);
    check('⑤ 오른쪽 클릭으로 취소하면 다시 평소 (광석 이름 보임)', !s.placing && s.ore, JSON.stringify(s));

    // ══ ⑥ 폰 ══
    const P = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    P.on('pageerror', e => errors.push(e.message));
    await P.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    const code = await A.evaluate(() => window.__game.room.roomId);
    await P.goto(`http://localhost:${PORT}/?debug=1&quick=1&room=${code}`);
    await P.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(P, 'chooseClass', { cls: 'builder' }); await sleep(500);
    await dbg(P, { action: 'god' });
    await dbg(P, { action: 'tp', x: me.x + 20, y: me.y + 20 }); await sleep(700);
    await P.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    await P.evaluate(() => window.__game.game.scene.getScene('game').selectKind('wood_wall')); await sleep(300);
    const pe = await P.evaluate(() => {
      const s = window.__game.game.scene.getScene('game'); const me = s.prediction.position; const t0 = s.worldToTile(me.x, me.y);
      const errs = [];
      for (let r = 2; r < 6; r++) for (const [dx, dy] of [[r, 0], [0, -r], [r, -r], [-r, 0], [0, r]]) { const t = { tx: t0.tx + dx, ty: t0.ty + dy }; const e = s.validate(t); if (!e) return t; errs.push(e); }
      return { err: errs.slice(0, 4) };
    });
    check('⑥ (준비) 폰: 지을 수 있는 빈 자리', pe && pe.tx !== undefined, JSON.stringify(pe));
    const pp = await toScreen(P, (pe.tx + 0.5) * 32, (pe.ty + 0.5) * 32);
    await P.touchscreen.tap(pp.x, pp.y); await sleep(500);
    s = await state(P);
    check('⑥ 폰: 짓기 모드에서 빈 자리를 고르면 건물 창 없이 초록 미리보기', s.build && !s.panel && s.pv && s.fill === 0x5cff5c && !s.x, JSON.stringify(s));
    const pw = await toScreen(P, (W.tx + 0.5) * 32, (W.ty + 0.5) * 32);
    await P.evaluate((W) => { const s = window.__game.game.scene.getScene('game'); s.touchTarget = W; }, W); await sleep(400);
    s = await state(P);
    check('⑥ 폰: 손가락 자리가 건물 위로 가도 (탭 전) 창 없음', !s.panel, JSON.stringify(s) + JSON.stringify(pw));
    await P.screenshot({ path: OUT + 'phone_build.png' });
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack || e.message);
  } finally {
    await browser.close();
  }
  check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
