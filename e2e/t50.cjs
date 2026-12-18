// 50단계: 자동 합치기 · 빈자리 다시 짓기 · 부드러운 업그레이드 · 게임 커서 · 광석 모양 · 제단 영원의 불꽃 · 배치도 계속 키우기
//   ① 데이터: 합칠 수 있는 종류 · 간격 · 제단 불꽃 반경 (52단계: 1일차 420px → 15일차 600px, 그 뒤로 그대로)
//   ② 자동 합치기: 10개 → 가운데에 가장 가까운 자리에 1개 · 2초 간격 · 끄면 안 합침 · 켜면 바로 · 반짝임 1번(빨강 없음)
//   ③ 빈자리 다시 짓기: 자원 보존 비율보다 적으면 기다림 · 넉넉하면 건축봇이 기본 단계로 다시 지음
//   ④ 배치도 계속 키우기: 다 지어도 남음 · 합친 횟수 · 가장 높은 단계 · 빈 칸 다시 짓기 · 끄면 멈춤 · 저장
//   ⑤ 부드러운 업그레이드: 먼저 보여 주기 · 거절되면 조용히 되돌림 · U 누르고 있기 · 모두 업그레이드
//   ⑥ 게임 커서 6가지 · 크기 32/48/64 · 테두리 ⑧ 제단 불꽃 빛 (최종 보스가 나와도) ⑨ 설정 창 · 저장 (⑦ 광석 그림은 t50b)
const E2E = require('./lib.cjs');
const fs = require('fs');
const zlib = require('zlib');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3450), OUT = E2E.outDir('s50');
const D = E2E.ROOT + '/server/dist/shared/src';
const C = require(D + '/constants.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const blds = (p, kind) => p.evaluate((kind) => { const out = []; window.__game.room.state.buildings.forEach((b, id) => { if (!kind || b.kind === kind) out.push({ id, kind: b.kind, tx: b.tx, ty: b.ty, p: b.progress, merged: b.merged, level: b.level }); }); return out; }, kind);
const queue = (p) => p.evaluate(() => JSON.parse(window.__game.room.state.bots.queue || '[]'));
const team = (p) => p.evaluate(() => { const t = window.__game.room.state.bots; return { autoMerge: t.autoMerge, rebuildN: t.rebuildN, reserve: t.reserve, n: t.list.size }; });
const waitFor = async (fn, ms = 10000, step = 200) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(150); };
const drain = (p) => p.evaluate(() => { const s = window.__game.room.state; const res = {}; for (const k of ['wood', 'stone', 'iron', 'copper', 'gold', 'crystal']) res[k] = -(s[k] ?? 0); window.__game.room.send('debug', { action: 'give', res }); });

(async () => {
  // ══ ① 데이터 ══
  const M = C.MERGE;
  // 58단계: 포탑은 합치지 않음 (업그레이드로만) — 예전에 합친 포탑은 저장에서 그대로 살림
  check('합칠 수 있는 종류: 창고·화로·농장·채집기 (벽·함정·포탑은 빼기)', ['storage', 'furnace', 'farm', 'auto_harvester'].every(k => C.canMerge(k)) && !['arrow_turret', 'magic_turret', 'cannon_turret', 'flame_turret', 'frost_turret', 'stone_wall', 'spike_trap'].some(k => C.canMerge(k)) && C.keepsMerged('arrow_turret') && !C.keepsMerged('stone_wall'), M.kinds.join());
  check('10개 · 최고 3단계 · 짓기↔합치기 간격 2초 · 검사 1초에 한 번까지', M.count === 10 && M.maxTier === 3 && M.autoGapMs === 2000 && M.autoCheckMs === 1000);
  const r1 = C.altarFlameRadius(1), r8 = C.altarFlameRadius(8), r15 = C.altarFlameRadius(15), r40 = C.altarFlameRadius(40);
  check('제단 불꽃 (52단계): 1일차 420px(모닥불 정도) → 15일차 600px 까지 조금씩 → 그 뒤로 그대로', r1 === 420 && r1 === C.BUILDINGS.campfire.light && r1 < r8 && r8 < r15 && r15 === 600 && r40 === 600 && C.altarFlameRadius(16) === 600, `${r1} ${r8} ${r15} ${r40}`);
  check('제단 불꽃은 조명탑보다 좁음 (예전엔 조명탑의 2~3배)', r15 < C.BUILDINGS.lamp_tower.light, `${r15} < ${C.BUILDINGS.lamp_tower.light}`);

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1200', NIGHT_SECONDS: '600' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'builder' }); await sleep(500); await clean(A);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'safeOff' });
    await dbg(A, { action: 'bots', on: false });
    await A.evaluate(() => { window.__err = []; window.__merged = []; window.__toasts = []; const r = window.__game.room; r.onMessage('buildError', (e) => window.__err.push(e.reason)); r.onMessage('merged', (e) => window.__merged.push({ ...e, t: Date.now() })); });
    const me = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
    const T0 = { tx: Math.floor(me.x / 32), ty: Math.floor(me.y / 32) };
    const g = (fn, arg) => A.evaluate(fn, arg);

    // ══ ② 자동 합치기 ══
    check('자동 합치기 기본 켜짐', (await team(A)).autoMerge === true);
    const row = [];
    for (let i = 0; i < 10; i++) row.push({ tx: T0.tx - 5 + i, ty: T0.ty + 7 });
    const putAt = Date.now();
    for (const t of row) await dbg(A, { action: 'putBuilding', kind: 'storage', ...t });
    await sleep(900);
    const early = await blds(A, 'storage');
    check('막 지은 건물은 2초 안에 합치지 않음', early.length === 10, `${early.length}`);
    const merged1 = await waitFor(async () => { const l = await blds(A, 'storage'); return l.length === 1 && l[0].merged === 1 ? l[0] : null; }, 6000);
    const ev = await g(() => window.__merged[0]);
    check('창고 10개 → 자동으로 금빛 창고 1개 (×10)', !!merged1, JSON.stringify(await blds(A, 'storage')));
    check('합친 자리 = 10개 가운데에 가장 가까운 자리', !!merged1 && merged1.ty === T0.ty + 7 && Math.abs(merged1.tx - (T0.tx - 0.5)) <= 0.5, JSON.stringify(merged1));
    check('합치기 알림: by=auto · 2초 간격 지킴', ev?.by === 'auto' && ev.t - putAt >= 2000, JSON.stringify(ev));
    // 반짝임: 금빛 (빨강 없음) · 한 번만 밝아졌다 사라짐 (반복 트윈 없음)
    const fx = await g(() => { const s = window.__game.game.scene.getScene('game'); const tw = s.tweens.getTweens().filter(t => t.targets.some(o => o.name === 'mergeGlow')); return tw.map(t => ({ rep: t.repeat ?? t.data?.[0]?.repeat ?? 0, tint: t.targets[0].tintTopLeft })); });
    check('합치기 반짝임: 반복 없는 한 번 · 빨강 아님', fx.length >= 1 && fx.every(f => !f.rep && f.tint !== 0xff0000), JSON.stringify(fx));
    check('합친 9자리 → 빈자리 다시 짓기 9곳 (봇 꺼짐이라 그대로)', (await team(A)).rebuildN === 9, JSON.stringify(await team(A)));

    // 끄기 → 안 합침 · 켜기 → 바로
    // 58단계: 포탑은 자동 합치기 켜져 있어도 안 합침
    for (let i = 0; i < 10; i++) await dbg(A, { action: 'putBuilding', kind: 'arrow_turret', tx: T0.tx - 5 + i, ty: T0.ty + 16 });
    await sleep(3500);
    const tur = await blds(A, 'arrow_turret');
    check('포탑 10개는 자동 합치기가 켜져 있어도 그대로 (합치지 않음)', tur.length === 10 && tur.every(t => !t.merged), String(tur.length));
    await send(A, 'botSet', { autoMerge: false }); await sleep(200);
    for (let i = 0; i < 10; i++) await dbg(A, { action: 'putBuilding', kind: 'auto_harvester', tx: T0.tx - 5 + i, ty: T0.ty + 10 });
    await sleep(3500);
    check('자동 합치기 끄면 채집기 10개 그대로', (await blds(A, 'auto_harvester')).length === 10);
    await send(A, 'botSet', { autoMerge: true });
    const t2 = await waitFor(async () => { const l = await blds(A, 'auto_harvester'); return l.length === 1 && l[0].merged === 1 ? l : null; }, 4000);
    check('켜면 바로 합침', !!t2, JSON.stringify(await blds(A, 'auto_harvester')));
    // 🔒 잠긴 건물은 빼기
    const st2 = []; for (let i = 0; i < 10; i++) st2.push({ tx: T0.tx - 5 + i, ty: T0.ty + 13 });
    for (const t of st2) await dbg(A, { action: 'putBuilding', kind: 'farm', ...t });
    await sleep(200);
    const farms = await blds(A, 'farm');
    if (farms.length) await send(A, 'botLock', { id: farms[0].id, on: true });
    await sleep(3500);
    check('🔒 잠긴 건물이 있으면 9개라 안 합침', (await blds(A, 'farm')).length === farms.length && farms.length === 10, `${farms.length}`);
    // ══ ③ 빈자리 다시 짓기 (자원 보존) ══
    await send(A, 'botSet', { autoMerge: false, allowMerge: false }); await sleep(200); // 농장이 합쳐져 칸 수가 바뀌지 않게 (건축봇 합치기도 끔)
    if (farms.length) await send(A, 'botLock', { id: farms[0].id, on: false });
    await dbg(A, { action: 'botsOwned', n: 1 }); await send(A, 'botRoles', { roles: ['builder'] }); await dbg(A, { action: 'bots', on: true });
    await waitFor(async () => (await team(A)).n > 0, 6000);
    const rbBefore = (await team(A)).rebuildN;
    await drain(A); await sleep(300);
    await dbg(A, { action: 'give', res: { wood: 30, stone: 12 } }); // 창고 하나 값(25·10)만 조금 넘게 → 보존 30% 를 못 지킴
    await sleep(5000);
    const wait1 = await team(A);
    check('자원이 보존 비율보다 적으면 다시 짓지 않고 기다림', wait1.rebuildN === rbBefore && rbBefore >= 9 && (await blds(A, 'storage')).length === 1, JSON.stringify({ ...wait1, rbBefore, st: (await blds(A, 'storage')).length }));
    await dbg(A, { action: 'give', res: { wood: 3000, stone: 3000, iron: 500, copper: 500 } });
    const rebuilt = await waitFor(async () => { await dbg(A, { action: 'finishBuilds' }); const t = await team(A); const l = await blds(A, 'storage'); return l.length === 10 ? l : null; }, 90000, 800);
    check('넉넉하면 건축봇이 빈 9자리에 기본 단계 창고를 다시 지음', !!rebuilt && rebuilt.filter(b => b.merged === 0).length === 9, JSON.stringify((await blds(A, 'storage')).map(b => `${b.tx - T0.tx},${b.ty - T0.ty}:${b.merged}`)));
    await A.screenshot({ path: OUT + 'rebuild.png' });

    // ══ ④ 배치도 계속 키우기 ══
    await send(A, 'botSet', { autoMerge: true, allowMerge: true });
    // 농장은 아까 10개 → 자동 합치기 켜면 합쳐짐 (배치도 밖이라 빈자리 목록에)
    await waitFor(async () => (await blds(A, 'farm')).length === 1, 5000);
    // 배치도는 화로 10개 (밖에 있는 창고·포탑과 섞이지 않게) · 화로는 작업대가 있어야 지음
    await dbg(A, { action: 'putBuilding', kind: 'workbench', tx: T0.tx + 8, ty: T0.ty - 9 });
    const parts = []; for (let i = 0; i < 10; i++) parts.push({ kind: 'furnace', dx: -5 + i, dy: 3 });
    const at = { tx: T0.tx, ty: T0.ty - 16, r: 0 };
    await dbg(A, { action: 'give', res: { wood: 3000, stone: 3000 } });
    await send(A, 'bpBuy', { id: 'custom', bp: { v: 1, name: '화로 줄', mode: 'survival', parts }, at });
    let q = await waitFor(async () => { const qq = await queue(A); return qq.length ? qq : null; }, 4000);
    check('내 배치도 대기열에 들어감 (계속 키우기 기본 켜짐)', q?.length === 1 && q[0].g === undefined, JSON.stringify(q));
    // 배치도로 10개 다 지음 → 자동 합치기 → 배치도는 남음(f) · 합친 횟수 1 · 가장 높은 단계 1
    const grown = await waitFor(async () => { await dbg(A, { action: 'finishBuilds' }); await dbg(A, { action: 'give', res: { wood: 200, stone: 100 } }); const qq = await queue(A); return qq[0]?.mc >= 1 ? qq[0] : null; }, 150000, 1000);
    check('배치도로 지은 10개도 자동 합치기 (합친 횟수 1)', !!grown && grown.f === 1 && grown.mc >= 1 && grown.top >= 1, JSON.stringify(grown ?? (await queue(A))[0]));
    const regrow = await waitFor(async () => { await dbg(A, { action: 'finishBuilds' }); await dbg(A, { action: 'give', res: { wood: 200, stone: 100 } }); const qq = await queue(A); return qq[0] && !qq[0].d.includes('0') && qq[0].mc >= 1 ? qq[0] : null; }, 90000, 1000);
    check('합쳐서 빈 배치도 칸 → 배치도 건물(기본 단계)을 다시 지음 · 배치도는 대기열에 남음', !!regrow, JSON.stringify((await queue(A))[0]));
    // K 창: 합친 횟수 · 가장 높은 단계 · 계속 키우기
    await clean(A); await A.keyboard.press('k'); await sleep(600);
    const kui = await g(() => { const p = document.getElementById('bp-panel'); return { open: !!p && !p.hidden, auto: p?.querySelector('input[data-set="autoMerge"]')?.checked, grow: p?.querySelector('input[data-grow]')?.checked, info: p?.querySelector('.bp-grow-info')?.textContent ?? '' }; });
    check('K 창: 자동 합치기 · 🌱 계속 키우기 · 합친 횟수 · 가장 높은 단계', kui.open && kui.auto === true && kui.grow === true && /합친 횟수 \d+/.test(kui.info) && /가장 높은 단계 .*1단계/.test(kui.info), JSON.stringify(kui));
    await A.screenshot({ path: OUT + 'k_panel.png' });
    // 끄기 → 다시 합쳐도 그 칸은 다시 짓지 않음
    await A.click('#bp-panel input[data-grow]'); await sleep(400);
    q = await queue(A);
    check('계속 키우기 끄기 → 서버에 반영 (g=0)', q[0]?.g === 0, JSON.stringify(q[0]));
    await A.keyboard.press('k'); await sleep(200);
    // 배치도 화로 9개(기본) + 밖에 화로 1개 → 10개 묶음 → 합쳐서 빈 배치도 칸은 다시 짓지 않음
    const before = await queue(A);
    const mergedN = await g(() => window.__merged.length);
    await dbg(A, { action: 'putBuilding', kind: 'furnace', tx: T0.tx + 8, ty: T0.ty - 13 });
    await waitFor(async () => (await g(() => window.__merged.length)) > mergedN, 8000);
    await sleep(5000);
    q = await queue(A);
    const zeros = (q[0]?.d.match(/0/g) ?? []).length;
    check('끈 배치도는 합쳐서 빈 칸을 다시 짓지 않고 멈춤', q[0]?.g === 0 && zeros > 0 && q[0].mc > before[0].mc, JSON.stringify(q[0]));

    // ══ ⑤ 부드러운 업그레이드 ══
    await dbg(A, { action: 'bots', on: false });
    await dbg(A, { action: 'give', res: { wood: 5000, stone: 5000, iron: 2000, copper: 2000, gold: 500, crystal: 500 } });
    const W = { tx: T0.tx + 2, ty: T0.ty - 2 };
    await dbg(A, { action: 'putBuilding', kind: 'stone_wall', ...W }); await sleep(300);
    const wall = (await blds(A, 'stone_wall')).find(b => b.tx === W.tx && b.ty === W.ty);
    await clean(A);
    await g(([tx, ty]) => window.__game.game.scene.getScene('game').inspectBuilding(tx, ty), [W.tx, W.ty]); await sleep(400);
    const opt = await g((id) => { const s = window.__game.game.scene.getScene('game'); s.tryUpgrade(); return { view: s.buildings.get(id).level, server: window.__game.room.state.buildings.get(id).level }; }, wall.id);
    check('업그레이드: 서버 답보다 먼저 화면에 레벨 2', opt.view === 2 && opt.server === 1, JSON.stringify(opt));
    await sleep(600);
    const conf = await g((id) => { const s = window.__game.game.scene.getScene('game'); return { view: s.buildings.get(id).level, server: window.__game.room.state.buildings.get(id).level, pend: s.upPending.size }; }, wall.id);
    check('서버가 받아 주면 그대로 (멈칫 없음)', conf.view === 2 && conf.server === 2 && conf.pend === 0, JSON.stringify(conf));
    // 거절 → 조용히 되돌림 (재료를 서버에서만 먼저 비워 둠)
    const toastsBefore = await g(() => document.getElementById('toast')?.textContent ?? '');
    const rej = await g((id) => { const s = window.__game.game.scene.getScene('game'); const r = window.__game.room; const st = r.state; const res = {}; for (const k of ['wood', 'stone', 'iron', 'copper', 'gold', 'crystal']) res[k] = -(st[k] ?? 0); r.send('debug', { action: 'give', res }); s.tryUpgrade(); return s.buildings.get(id).level; }, wall.id);
    await sleep(900);
    const back = await g((id) => { const s = window.__game.game.scene.getScene('game'); return { view: s.buildings.get(id).level, server: window.__game.room.state.buildings.get(id).level, toast: (document.getElementById('toast')?.hidden ? '' : document.getElementById('toast')?.textContent ?? '') }; }, wall.id);
    check('서버가 거절하면 조용히 되돌림 (알림 없음)', rej === 3 && back.view === 2 && back.server === 2 && !/재료가 부족/.test(back.toast), JSON.stringify({ rej, back, toastsBefore }));
    // U 누르고 있기
    await dbg(A, { action: 'give', res: { wood: 5000, stone: 5000, iron: 2000, copper: 2000, gold: 500, crystal: 500 } }); await sleep(300);
    await g(([tx, ty]) => window.__game.game.scene.getScene('game').inspectBuilding(tx, ty), [W.tx, W.ty]); await sleep(300);
    await A.keyboard.down('u'); await sleep(1400); await A.keyboard.up('u'); await sleep(800);
    const held = await g((id) => window.__game.room.state.buildings.get(id).level, wall.id);
    check('U 를 누르고 있으면 자원이 있는 한 계속 업그레이드', held >= 4, `Lv${held}`);
    // 모두 업그레이드
    for (let i = 0; i < 4; i++) await dbg(A, { action: 'putBuilding', kind: 'wood_wall', tx: T0.tx - 4 + i, ty: T0.ty - 4 });
    await sleep(300);
    await g(([tx, ty]) => window.__game.game.scene.getScene('game').inspectBuilding(tx, ty), [T0.tx - 4, T0.ty - 4]); await sleep(500);
    const allBtn = await g(() => { const b = document.getElementById('btn-upgrade-all'); return { vis: !!b && !b.hidden, text: b?.textContent }; });
    check('건물 창: ⏫ 모두 업그레이드 버튼 (같은 종류 수)', allBtn.vis && /나무 벽|벽/.test(allBtn.text) && /4개/.test(allBtn.text), JSON.stringify(allBtn));
    await A.screenshot({ path: OUT + 'upgrade_all.png' });
    await A.click('#btn-upgrade-all'); await sleep(700);
    const ww = await blds(A, 'wood_wall');
    check('모두 업그레이드: 나무 벽 4개 모두 Lv2', ww.length === 4 && ww.every(b => b.level === 2), JSON.stringify(ww.map(b => b.level)));
    await A.keyboard.press('Escape'); await sleep(200);
    if (await g(() => window.__game.room.state.paused)) { await send(A, 'pause', { on: false }); await sleep(300); }

    // ══ ⑥ 게임 커서 ══
    const cv = await g(() => { const s = window.__game.game.scene.getScene('game'); s.setBuildMode(false); const c = s.cameras.main; const r = s.game.canvas.getBoundingClientRect(); return { vx: c.worldView.x, vy: c.worldView.y, z: c.zoom, left: r.left, top: r.top }; });
    const toScreen = (x, y) => ({ x: cv.left + (x - cv.vx) * cv.z, y: cv.top + (y - cv.vy) * cv.z });
    const cursorAt = async (x, y) => { await clean(A); const s = toScreen(x, y); await A.mouse.move(s.x, s.y); await sleep(250); const k = await g(() => window.__game.game.scene.getScene('game').cursorKind); if (process.env.T50_DEBUG) console.log('  cursor', x | 0, y | 0, Math.round(s.x), Math.round(s.y), k, await g(([sx, sy]) => { const e = document.elementFromPoint(sx, sy); return e ? `${e.tagName}#${e.id}.${e.className}` : '-'; }, [s.x, s.y]), JSON.stringify(await g(() => { const p = window.__game.game.scene.getScene('game').input.activePointer; return [p.worldX | 0, p.worldY | 0]; }))); return k; };
    // 58단계: 자원 후보 여러 개 (합친 채집기가 옆 자원을 캐서 막 사라질 수 있어서 — 곡괭이가 나올 때까지 3개까지)
    const resList = await g(() => { const s = window.__game.game.scene.getScene('game'); const v = s.cameras.main.worldView; const out = []; for (const r of s.resources.values()) if (r.alive && v.contains(r.x, r.y) && Math.abs(r.x - (v.centerX)) < v.width * 0.4 && Math.abs(r.y - v.centerY) < v.height * 0.4) out.push({ x: r.x, y: r.y }); return out.slice(0, 3); });
    const kinds = {};
    for (const res of resList) { kinds.pick = await cursorAt(res.x, res.y); if (kinds.pick === 'pick') break; }
    kinds.hand = await cursorAt((T0.tx - 4 + 0.5) * 32, (T0.ty - 4 + 0.5) * 32);
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: 120, dy: 40 }); await dbg(A, { action: 'stunAll' }); await sleep(500);
    // 54단계: 목록 첫 몬스터가 아니라 방금 내 옆에 부른(기절한) 좀비 — 가끔 멀리 있는 다른 몬스터를 골라 실패하던 것
    const monNear = () => g(([px, py]) => { const s = window.__game.game.scene.getScene('game'); let best = null, bd = 1e9; for (const m of s.monsters.values()) { const d = Math.hypot(m.x - px, m.y - py); if (d < bd) { bd = d; best = { x: m.x, y: m.y }; } } return best; }, [me.x, me.y]);
    for (let i = 0; i < 3 && kinds.sword !== 'sword'; i++) { const mon = await monNear(); if (mon) kinds.sword = await cursorAt(mon.x, mon.y); }
    // 58단계: 빈 땅 찾기 (정해 둔 자리에 자원이 생길 때가 있어서 — 자원·건물·몬스터에서 50px 넘게 떨어진 곳)
    const empty = await g(([px, py]) => { const s = window.__game.game.scene.getScene('game'); const st = window.__game.room.state; const busy = []; for (const r of s.resources.values()) if (r.alive) busy.push([r.x, r.y]); for (const m of s.monsters.values()) busy.push([m.x, m.y]); st.buildings.forEach((b) => busy.push([(b.tx + 0.5) * 32, (b.ty + 0.5) * 32])); for (let r = 0; r < 12; r++) for (let a = 0; a < 16; a++) { const x = px - 200 + Math.cos(a / 16 * 6.28) * r * 32, y = py + 300 + Math.sin(a / 16 * 6.28) * r * 32; if (busy.every(([bx, by]) => Math.hypot(bx - x, by - y) > 50)) return { x, y }; } return { x: px - 200, y: py + 330 }; }, [me.x, me.y]);
    kinds.arrow = await cursorAt(empty.x, empty.y);
    await g(() => window.__game.game.scene.getScene('game').setBuildMode(true));
    kinds.hammer = await cursorAt(me.x + 70, me.y + 60);
    await drain(A); await sleep(400); await A.mouse.move(5, 5); await sleep(150);
    kinds.no = await cursorAt(me.x + 70, me.y + 60); // 같은 자리 · 재료가 없어 못 지음
    const css = await g(() => window.__game.game.canvas.style.cursor);
    check('커서: 자원 위 곡괭이 · 건물 위 손 · 적 위 칼 · 기본 화살표 · 짓기 망치 · 못 짓는 곳 X', kinds.pick === 'pick' && kinds.hand === 'hand' && kinds.sword === 'sword' && kinds.arrow === 'arrow' && kinds.hammer === 'hammer' && kinds.no === 'no', JSON.stringify(kinds));
    check('커서는 그림(data URL)', /url\("?data:image\/png/.test(css), css.slice(0, 40));
    await g(() => window.__game.game.scene.getScene('game').setBuildMode(false));
    // 크기 · 테두리 · 색
    const cur = await g(async () => {
      const sc = window.__game.game.scene.getScene('game'); const m = { cursorUrl: (k, n) => sc.cursorImage(k, n) };
      const out = {};
      for (const k of ['arrow', 'sword', 'pick', 'hand', 'hammer', 'no']) {
        for (const size of [32, 48, 64]) {
          const img = new Image(); img.src = m.cursorUrl(k, size); await img.decode();
          const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
          const d = x.getImageData(0, 0, size, size).data; let dark = 0, color = 0, red = 0;
          for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; if (l < 50) dark++; else color++; if (d[i] > 200 && d[i + 1] < 80 && d[i + 2] < 80) red++; }
          out[`${k}${size}`] = { w: img.width, dark, color, red };
        }
      }
      return out;
    });
    if (cur) {
      check('커서 6종 × 크기 32/48/64', Object.keys(cur).length === 18 && Object.entries(cur).every(([k, v]) => k.endsWith(String(v.w))), Object.keys(cur).length);
      check('커서마다 어두운 테두리(밤에도 보임) · 빨강 없음', Object.values(cur).every(v => v.dark > 10 && v.color > 20 && v.red === 0), JSON.stringify(Object.entries(cur).filter(([, v]) => !(v.dark > 10 && v.color > 20 && v.red === 0))));
    } else check('커서 모듈 불러오기', false);
    await g(() => { const s = window.__game.game.scene.getScene('game'); return s; });
    await A.evaluate(() => { const sel = document.getElementById('set-cursor'); sel.value = '64'; sel.dispatchEvent(new Event('change')); }); await sleep(300);
    const css64 = await g(() => window.__game.game.canvas.style.cursor);
    const s64 = await g(async (u) => { const m = /url\("?([^")]+)"?\)/.exec(u); if (!m) return 0; const i = new Image(); i.src = m[1]; await i.decode(); return i.width; }, css64);
    check('설정에서 커서 크기 64 → 커서 그림 64px', s64 === 64, `${s64}`);

    // ══ ⑧ 제단 영원의 불꽃 ══
    const lit = async (x, y) => { await A.evaluate(() => (window.__lit = null)); await A.evaluate(() => window.__game.room.onMessage('lit', (e) => (window.__lit = e.lit))); await dbg(A, { action: 'lit', x, y }); return waitFor(async () => { const v = await g(() => window.__lit); return v === null ? null : { v }; }, 2000, 100).then(r => r?.v); };
    const AL = C.ALTAR;
    check('제단 불꽃 그림 (생존 모드)', await g(() => !!window.__game.game.scene.getScene('game').altarFlame));
    for (let i = 0; i < 5 && (await g(() => window.__game.room.state.phase)) !== 'night'; i++) { await dbg(A, { action: 'skipPhase' }); await sleep(700); }
    const ph = await g(() => window.__game.room.state.phase);
    await dbg(A, { action: 'setDay', day: 1 }); await sleep(200);
    // 오른쪽 아래 비스듬히 (다른 불빛이 닿지 않는 쪽)
    const dir = (d) => ({ x: AL.x + d * 0.6, y: AL.y - d * 0.8 });
    const a1 = await lit(dir(r1 - 40).x, dir(r1 - 40).y), a2 = await lit(dir(r1 + 60).x, dir(r1 + 60).y);
    check('1일차 밤: 제단 불꽃 빛 안 = 밝음 · 밖 = 어두움 (420px)', a1 === true && a2 === false, `${a1} ${a2} (${ph})`);
    await dbg(A, { action: 'setDay', day: 15 }); await sleep(200);
    const b1 = await lit(dir(r15 - 40).x, dir(r15 - 40).y), b2 = await lit(dir(r15 + 60).x, dir(r15 + 60).y);
    check('15일차: 빛이 넓어짐 (600px) · 그 밖은 어두움', b1 === true && b2 === false && r15 - 40 > r1 + 60, `${b1} ${b2}`);
    await dbg(A, { action: 'cores', n: 4 }); await dbg(A, { action: 'tp', x: AL.x, y: AL.y + 60 }); await sleep(500);
    await send(A, 'summonFinal', {}); await sleep(1500);
    const fin = await g(() => window.__game.room.state.finalState);
    const c1 = await lit(dir(r15 - 40).x, dir(r15 - 40).y);
    const dark = await g(() => { const s = window.__game.game.scene.getScene('game'); return { flame: !!s.altarFlame?.visible, alpha: s.altarFlame?.alpha }; });
    check('최종 보스가 나와도 불꽃은 그대로 (빛 범위 · 그림)', fin > 0 && c1 === true && dark.flame && dark.alpha > 0.5, JSON.stringify({ fin, c1, dark, err: await g(() => window.__err.slice(-3)) }));
    await dbg(A, { action: 'nuke' }); await sleep(300);
    await A.screenshot({ path: OUT + 'altar_night.png' });

    // ══ ⑨ 설정 창 · 저장 ══
    const setUi = await g(() => { const a = document.getElementById('set-automerge'); const c = document.getElementById('set-cursor'); return { auto: a?.checked, opts: [...(c?.options ?? [])].map(o => o.value).join(',') }; });
    check('⚙️ 설정: ✨ 자동 합치기(켜짐) · 🖱️ 커서 크기 32/48/64', setUi.auto === true && setUi.opts === '32,48,64', JSON.stringify(setUi));
    await A.evaluate(() => { const a = document.getElementById('set-automerge'); a.checked = false; a.dispatchEvent(new Event('change')); }); await sleep(400);
    check('설정 창에서 끄면 팀 설정(서버)도 꺼짐', (await team(A)).autoMerge === false);
    await dbg(A, { action: 'saveNow' }); await sleep(1200);
    const SAVES = E2E.outDir(`saves_${PORT}`);
    const f = fs.readdirSync(SAVES).find((n) => n.endsWith('.save.json'));
    let raw = f ? fs.readFileSync(SAVES + '/' + f, 'utf8') : '{}';
    if (raw.startsWith('z1:')) raw = zlib.inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString();
    const data = JSON.parse(raw);
    const bs = data.bots ?? {};
    check('저장: 자동 합치기 설정 · 빈자리 목록 · 배치도 계속 키우기/다 지음/합친 횟수', bs.autoMerge === false && Array.isArray(bs.rebuild) && bs.queue?.[0]?.g === false && bs.queue?.[0]?.f === true && bs.queue?.[0]?.mc >= 1, JSON.stringify({ a: bs.autoMerge, rb: bs.rebuild?.length, q: bs.queue?.map(j => ({ g: j.g, f: j.f, mc: j.mc })) }));
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); console.log(`fails=${fails}`); process.exit(fails ? 1 : 0); }
})();
