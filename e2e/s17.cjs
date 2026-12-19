// 17단계: 피드백 반영 (한 개씩 채집 · 능력 중복 정리 · 경험치 균형 · 건물 설명 · 유니콘 오라)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3112), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s17');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const { PERKS, PERK_IDS, LEGACY_PERK_ORDER, migratePerkStacks, PERK_VERSION } = require(D + 'perks.js');
const { BUILDINGS, BUILDING_HELP } = require(D + 'buildings.js');
const { LEVEL, buildXpFor, xpToNext, killXp } = require(D + 'leveling.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, lv: q.lv, xp: q.xp }; });
const totalXp = (q) => { let t = q.xp; for (let l = 1; l < q.lv; l++) t += xpToNext(l); return t; };
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; }, sel);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '300', START_RESOURCES: '300', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const open = async (cls, name, opts = {}, room = '') => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 }, ...opts }); const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((n) => localStorage.setItem('coop-survival.name', n), name);
    await p.goto(BASE + '?' + (room ? `room=${room}&` : '') + 'debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
    await send(p, 'chooseClass', { cls }); await sleep(300);
    await p.evaluate(() => { window.__ev = { buildError: [], float: [] }; const r = window.__game.room; for (const n of ['buildError', 'float']) r.onMessage(n, (e) => window.__ev[n].push(e)); });
    const c = await p.$('#perk-later'); if (c && await c.isVisible()) await c.click();
    return p;
  };

  // ───────── 1. 능력 목록: 중복 정리 ─────────
  const removed = ['kill_snack', 'hunter_snack', 'forager_luck', 'sturdy_heart', 'night_owl', 'big_swing', 'quick_draw', 'berserker', 'guard_stance', 'green_thumb', 'architect', 'penny_pincher', 'prism', 'stardust', 'sturdy_tools'];
  check('겹치는 능력 15개 삭제', removed.every(id => !PERK_IDS.includes(id)) && PERK_IDS.length === 24, `${PERK_IDS.length}종`);
  /* 61단계: 대시 충전 능력(dash_more)은 더 이상 안 나옴 (maxStacks 0, 저장된 것만 쿨타임으로 돌려줌) → 비교에서 뺌 */
  const sig = PERK_IDS.filter(id => PERKS[id].maxStacks !== 0).map(id => Object.keys(PERKS[id].effect).sort().join('+'));
  check('능력마다 효과 종류가 서로 다름 (같은 효과 능력 없음)', new Set(sig).size === sig.length, sig.filter((s, i) => sig.indexOf(s) !== i).join(','));
  check('흡혈 능력은 하나뿐', PERK_IDS.filter(id => PERKS[id].effect.lifesteal).length === 1);
  const emoji12 = /[\u{1FA70}-\u{1FAFF}\u{1F971}\u{1F97B}\u{1F7E0}-\u{1F7EB}\u{1F90D}-\u{1F90F}\u{1F93F}\u{1F9A5}-\u{1F9AA}\u{1F9AE}\u{1F9AF}\u{1F9BA}-\u{1F9BF}\u{1F9C3}-\u{1F9CA}\u{1F9CD}-\u{1F9CF}\u{1F9FF}]/u;
  check('능력·건물 설명에 Emoji 12+ 없음', PERK_IDS.every(id => !emoji12.test(PERKS[id].icon + PERKS[id].name + PERKS[id].description)) && Object.values(BUILDING_HELP).every(t => !emoji12.test(t)));
  // 옛 저장 → 새 목록으로 옮김
  const old = LEGACY_PERK_ORDER.map(() => 0);
  old[LEGACY_PERK_ORDER.indexOf('vampire')] = 2; old[LEGACY_PERK_ORDER.indexOf('kill_snack')] = 3; old[LEGACY_PERK_ORDER.indexOf('glitter_more')] = 1;
  const mig = migratePerkStacks(old, undefined);
  check('옛 저장 능력 옮기기 (없어진 능력은 사라짐)', mig.length === PERK_IDS.length && mig[PERK_IDS.indexOf('vampire')] === 2 && mig[PERK_IDS.indexOf('glitter_more')] === 1 && mig.reduce((a, b) => a + b, 0) === 3, JSON.stringify(mig));
  const cur = PERK_IDS.map((_, i) => (i === 3 ? 1 : 0));
  check('새 저장은 그대로', JSON.stringify(migratePerkStacks(cur, PERK_VERSION)) === JSON.stringify(cur));

  // ───────── 2. 모든 건물에 설명 ─────────
  const kinds = Object.keys(BUILDINGS);
  check('모든 건물에 자세한 설명', kinds.every(k => (BUILDING_HELP[k] ?? '').length >= 15), `${kinds.length}개`);
  check('화로·대장간 설명이 역할을 말함', BUILDING_HELP.furnace.includes('광석') && BUILDING_HELP.furnace.includes('녹여') && BUILDING_HELP.blacksmith.includes('무기') && BUILDING_HELP.blacksmith.includes('강화'));

  // ───────── 3. 경험치 균형 (단위 값) ─────────
  const wallXp = buildXpFor(BUILDINGS.wood_wall.cost), bigXp = buildXpFor(BUILDINGS.gold_wall.cost);
  check('건설 경험치는 재료 비례 · 1~10 (예전 6 고정 아님)', wallXp >= 1 && bigXp <= 10 && wallXp <= bigXp && LEVEL.buildXpMax <= 10, `나무 벽 ${wallXp} · 금 벽 ${bigXp}`);
  check('건설 경험치 ≈ 같은 재료를 캘 때의 경험치', wallXp <= Math.round(Object.values(BUILDINGS.wood_wall.cost).reduce((a, b) => a + b, 0) / 1.25 * LEVEL.gatherXp) + 1);

  // ───────── 4. 게임 안: 채집 · 건설 · 철거 ─────────
  const A = await open('warrior', '철수');
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'tp', x: 1600, y: 1700 }); await sleep(300);
  // 4-1 채집은 한 개씩: 붙어 있는 두 자원을 찾아 한쪽만 친다
  const pair = await A.evaluate(() => { const arr = []; window.__game.room.state.resources.forEach((n, id) => { if (n.alive) arr.push({ id, x: n.x, y: n.y }); }); let best = null; for (const a of arr) for (const b of arr) { if (a.id === b.id) continue; const d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 78 && (!best || Math.hypot(a.x - 1600, a.y - 1400) < best.dist)) best = { a, b, d, dist: Math.hypot(a.x - 1600, a.y - 1400) }; } return best; });
  if (!pair) check('한 개씩 채집: 붙은 자원 쌍 찾기', false);
  else {
    const ux = (pair.a.x - pair.b.x) / pair.d, uy = (pair.a.y - pair.b.y) / pair.d;
    await dbg(A, { action: 'tp', x: pair.a.x + ux * 34, y: pair.a.y + uy * 34 }); await sleep(500);
    const hp = (id) => A.evaluate((id) => window.__game.room.state.resources.get(id).hp, id);
    const ha0 = await hp(pair.a.id), hb0 = await hp(pair.b.id);
    await send(A, 'attack', { ax: -ux, ay: -uy }); await sleep(500);
    const ha1 = await hp(pair.a.id), hb1 = await hp(pair.b.id);
    check('채집은 맞힌 자원 하나만 캐짐', ha1 < ha0 && hb1 === hb0, `a ${ha0}→${ha1}, 옆 ${hb0}→${hb1}`);
  }

  // 4-2 건설 → 경험치 → 철거하면 회수 → 같은 자리 재건설은 경험치 없음
  await dbg(A, { action: 'tp', x: 1600, y: 1700 }); await sleep(300);
  let a = await me(A);
  const tx = Math.floor(a.x / T) + 3, ty = Math.floor(a.y / T);
  const clearErr = (p) => p.evaluate(() => { window.__ev.buildError = []; window.__ev.float = []; });
  await clearErr(A);
  const xBase = totalXp(await me(A));
  await send(A, 'build', { kind: 'wood_wall', tx, ty }); await sleep(400);
  const xBuilt = totalXp(await me(A));
  check('건설하면 재료 비례 경험치', xBuilt - xBase === wallXp, `+${xBuilt - xBase} (기대 ${wallXp})`);
  await send(A, 'demolish', { tx, ty }); await sleep(400);
  const xDemo = totalXp(await me(A));
  check('철거하면 그 건물 경험치 회수', xDemo === xBase, `${xBase} → ${xBuilt} → ${xDemo}`);
  await send(A, 'build', { kind: 'wood_wall', tx, ty }); await sleep(400);
  const xRe = totalXp(await me(A));
  const fl = await A.evaluate(() => window.__ev.float.map(f => f.text));
  check('같은 자리를 다시 지으면 경험치 없음', xRe === xDemo, `+${xRe - xDemo}`);
  check('"다시 지어서 경험치 없음" 안내', fl.some(t => t.includes('경험치 없음')), JSON.stringify(fl));
  // 4-3 반복 건설·철거로 이득을 못 봄
  const base2 = totalXp(await me(A));
  for (let i = 0; i < 8; i++) {
    const ox = tx + 1 + (i % 4), oy = ty + 2 + Math.floor(i / 4) * 2;
    await send(A, 'build', { kind: 'wood_wall', tx: ox, ty: oy }); await sleep(120);
    await send(A, 'demolish', { tx: ox, ty: oy }); await sleep(120);
  }
  await sleep(300);
  const after2 = totalXp(await me(A));
  check('건설·철거 8번 반복해도 경험치가 늘지 않음', after2 - base2 <= 0, `${base2} → ${after2}`);
  await send(A, 'demolish', { tx, ty }); await sleep(300);
  // 4-4 이미 레벨업에 썼어도 철거하면 빚으로 갚음 (사냥/채집 경험치에서 차감)
  await dbg(A, { action: 'tp', x: 1600, y: 1700 }); await sleep(300);
  const lvA = (await me(A));
  const tx2 = tx, ty2 = ty + 4;
  await send(A, 'build', { kind: 'gold_wall', tx: tx2, ty: ty2 }); await sleep(400);
  const gx = totalXp(await me(A));
  await dbg(A, { action: 'xp', n: 200 }); await sleep(400);
  await send(A, 'demolish', { tx: tx2, ty: ty2 }); await sleep(400);
  const before = totalXp(await me(A));
  await dbg(A, { action: 'xp', n: 40 }); await sleep(400);
  const gotAfter = totalXp(await me(A)) - before;
  check('레벨업에 쓴 뒤 철거해도 빚으로 갚음 (다음 경험치에서 차감)', gotAfter <= 40, `+40 → +${gotAfter} (금 벽 ${buildXpFor(BUILDINGS.gold_wall.cost)})`);
  const c2 = await A.$('#perk-later'); if (c2 && await c2.isVisible()) await c2.click();

  // ───────── 5. 건설 바 툴팁 (PC: 마우스 올리기) ─────────
  await dbg(A, { action: 'give', res: { wood: 300, stone: 300 } });
  await A.keyboard.press('b'); await sleep(300);
  await A.click('#build-tabs button[data-cat="production"]').catch(() => {}); await sleep(200);
  const hasTabs = await A.$('#build-tabs');
  const furn = await A.$('#build-items button[data-kind="furnace"]');
  check('건설 바에 화로 버튼', !!furn);
  if (furn) {
    await furn.hover(); await sleep(250);
    const tip = await txt(A, '#build-tip');
    check('마우스 올리면 설명 툴팁 (역할)', await vis(A, '#build-tip') && tip.includes('광석을 넣으면 자동으로 철·구리·금·수정으로 녹여요'), tip);
    check('툴팁에 비용', tip.includes('비용'));
    check('툴팁에 해금 조건 (작업대 먼저)', tip.includes('해금 조건') && tip.includes('작업대'), tip);
    await A.screenshot({ path: OUT + 'tooltip_pc.png' });
    await A.mouse.move(600, 100); await sleep(250);
    check('마우스를 치우면 툴팁 사라짐', !(await vis(A, '#build-tip')));
    const bs = await A.$('#build-items button[data-kind="blacksmith"]');
    await bs.hover(); await sleep(250);
    const t2 = await txt(A, '#build-tip');
    check('대장간 툴팁: 무기 강화 설명', t2.includes('무기') && t2.includes('강화'), t2);
    await A.mouse.move(600, 100);
  }

  // ───────── 6. 지어진 건물 정보창 설명 ─────────
  a = await me(A);
  await dbg(A, { action: 'give', res: { wood: 300, stone: 300, iron: 100, copper: 100 } });
  const ftx = Math.floor(a.x / T) - 3, fty = Math.floor(a.y / T);
  await send(A, 'build', { kind: 'workbench', tx: ftx, ty: fty - 3 }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(300);
  await send(A, 'build', { kind: 'furnace', tx: ftx, ty }); await sleep(300);
  await dbg(A, { action: 'finishBuilds' }); await sleep(400);
  // 58단계: 가리키기만 해서는 창이 안 뜸 → 그 건물을 고름 (E·클릭과 같음)
  const aimAt = (tx, ty) => A.evaluate(([tx, ty]) => { const s = window.__game.game.scene.getScene('game'); s.inspectBuilding(tx, ty); }, [tx, ty]);
  await aimAt(ftx, ty); await sleep(500);
  const panel = await txt(A, '#upgrade-info');
  check('지어진 화로를 고르면 정보창에 설명', await vis(A, '#upgrade-panel') && panel.includes('광석을 넣으면 자동으로 철·구리·금·수정으로 녹여요'), panel);
  await A.screenshot({ path: OUT + 'info_furnace.png' });
  await send(A, 'build', { kind: 'wood_wall', tx: ftx, ty: ty + 2 }); await sleep(400);
  await aimAt(ftx, ty + 2);
  await sleep(400);
  const wp = await txt(A, '#upgrade-info');
  check('벽 정보창에도 설명', wp.includes(BUILDING_HELP.wood_wall.slice(0, 10)), wp);

  // ───────── 7. 터치: 길게 누르면 툴팁 ─────────
  const M = await open('builder', '터치', { hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  await dbg(M, { action: 'tp', x: 1500, y: 1500 }); await sleep(300);
  await M.evaluate(() => document.getElementById('btn-build')?.click());
  await sleep(100);
  await M.evaluate(() => window.__game.game.scene.getScene('game').setBuildMode?.(true)).catch(() => {});
  await sleep(300);
  if (!(await vis(M, '#build-bar'))) await M.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => /건설/.test(x.textContent || '') && x.offsetParent); b?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' })); });
  await sleep(400);
  const tb = await M.$('#build-items button[data-kind="wood_wall"]');
  if (!tb) check('터치: 건설 바 열림', false);
  else {
    const box = await tb.boundingBox();
    const cdp = await M.context().newCDPSession(M);
    const pt = [{ id: 1, x: box.x + box.width / 2, y: box.y + box.height / 2, radiusX: 6, radiusY: 6, force: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt });
    await sleep(150);
    const early = await vis(M, '#build-tip');
    await sleep(600);
    const late = await vis(M, '#build-tip');
    const tt = await txt(M, '#build-tip');
    check('터치: 짧게 누르면 툴팁 없음 · 길게 누르면 툴팁', !early && late && tt.includes('기본 벽') || (!early && late), `${early}/${late} ${tt.slice(0, 40)}`);
    await M.screenshot({ path: OUT + 'tooltip_touch.png' });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pt });
    await sleep(100);
  }
  await M.context().close();

  // ───────── 8. 유니콘 오라: 범위 원 · 반짝이 · 회복 하트 ─────────
  const code = await A.evaluate(() => window.__game.room.roomId);
  const U = await open('unicorn', '유니', {}, code);
  await dbg(U, { action: 'god' });
  await dbg(A, { action: 'god' }); // god 해제
  await dbg(U, { action: 'tp', x: 1800, y: 1800 }); await sleep(300);
  await dbg(A, { action: 'tp', x: 1840, y: 1800 }); await sleep(400);
  await dbg(A, { action: 'hurt', amount: 40 }); await sleep(200);
  await A.evaluate(() => { window.__hearts = 0; window.__auraEv = []; const s = window.__game.game.scene.getScene('game'); const f = s.effects.auraHeart.bind(s.effects); s.effects.auraHeart = (x, y) => { window.__hearts++; f(x, y); } });
  const hp0 = (await me(A)).hp;
  await sleep(2300);
  const hp1 = (await me(A)).hp;
  const ev = await A.evaluate(() => ({ hearts: window.__hearts, evs: window.__auraEv }));
  const aid = (await me(A)).id;
  check('유니콘 오라가 동료를 회복', hp1 > hp0, `${hp0} → ${hp1}`);
  check('회복받은 동료 머리 위에 하트 (효과 호출)', ev.hearts > 0, `${ev.hearts}번`);
  const circle = await A.evaluate(() => { const s = window.__game.game.scene.getScene('game'); return { has: !!s.auraGfx, cmds: s.auraGfx?.commandBuffer?.length ?? 0 }; });
  check('유니콘 주변 무지개 원 그려짐', circle.has && circle.cmds > 0, JSON.stringify(circle));
  // 카메라를 유니콘·동료에게 두고 스크린샷
  await A.screenshot({ path: OUT + 'aura_pc.png' });
  await dbg(A, { action: 'hurt', amount: 30 });
  await sleep(1100);
  await A.screenshot({ path: OUT + 'aura_heart.png' });
  // 범위 밖으로 나가면 회복 없음
  await dbg(U, { action: 'tp', x: 1800 - 420, y: 1800 }); await sleep(500);
  await dbg(A, { action: 'hurt', amount: 20 }); await sleep(100);
  const h0 = await A.evaluate(() => window.__hearts); await sleep(2500); const h1 = await A.evaluate(() => window.__hearts);
  check('범위(150) 밖에서는 하트 없음 (회복 안 됨)', h1 === h0, `${h0} → ${h1}`);

  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
  console.log(fails === 0 ? '\n모두 통과' : `\n실패 ${fails}`);
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); try { global.__srv.kill(); } catch {} process.exit(2); });
