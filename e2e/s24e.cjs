// 21단계 6부: 화로 광석 선택 · 창고/화로 합치기
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const zlib = require('zlib');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3145), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s24');
const SAVES = OUT + 'saves_e';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const blds = (p, kind) => p.evaluate((kind) => { const out = []; window.__game.room.state.buildings.forEach((b, id) => { if (b.kind === kind) out.push({ id, tx: b.tx, ty: b.ty, p: b.progress, merged: b.merged, ore: b.ore, maxHp: b.maxHp }); }); return out; }, kind);
const st = (p) => p.evaluate(() => { const s = window.__game.room.state; return { cap: s.storageCap, iron: s.iron, copper: s.copper, ore: s.ore, copper_ore: s.copper_ore }; });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '200', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const c = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const A = await c.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'builder' }); await sleep(400); await dbg(A, { action: 'god' }); await clean(A);
    await A.evaluate(() => { window.__err = []; window.__game.room.onMessage('buildError', (e) => window.__err.push(e.reason)); });
    await dbg(A, { action: 'give', res: { wood: 3000, stone: 3000 } });
    // 50단계: 손으로 합치기를 보려고 자동 합치기는 끔
    await send(A, 'botSet', { autoMerge: false }); await sleep(100);
    const me = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
    const T0 = { tx: Math.floor(me.x / 32), ty: Math.floor(me.y / 32) };
    // 주변 자원 치우기 어려우니 빈 칸을 찾아서 짓기
    const cands = [];
    for (let r = 2; r <= 7; r++) for (let dx = -r; dx <= r; dx++) for (const dy of [-r, r]) cands.push([dx, dy]);
    let ci = 0;
    const buildN = async (kind, n) => {
      let made = 0;
      while (made < n && ci < cands.length) {
        const [dx, dy] = cands[ci++];
        const before = (await blds(A, kind)).length;
        await A.evaluate(() => (window.__err = []));
        await send(A, 'build', { kind, tx: T0.tx + dx, ty: T0.ty + dy });
        // 지어졌거나(개수 늘어남) 거절(buildError)될 때까지 기다림 — 늦게 도착해서 두 번 세는 일 없게
        for (let k = 0; k < 40; k++) { await sleep(30); if ((await blds(A, kind)).length > before || (await A.evaluate(() => window.__err.length)) > 0) break; }
        if ((await blds(A, kind)).length > before) made++;
      }
      await dbg(A, { action: 'finishBuilds' }); await sleep(300);
      return made;
    };
    await buildN('workbench', 1);
    const s0 = await st(A);
    check('창고 10개 짓기', (await buildN('storage', 10)) === 10);
    const s1 = await st(A);
    check('창고 10개 → 보관량 +1000', s1.cap - s0.cap === 1000, JSON.stringify([s0.cap, s1.cap]));
    let sts = await blds(A, 'storage');
    // 합치기
    await send(A, 'merge', { id: sts[0].id }); await sleep(500);
    sts = await blds(A, 'storage');
    const s2 = await st(A);
    check('합치기: 창고 1개 (1단계, 체력 ×2)', sts.length === 1 && sts[0].merged === 1 && sts[0].maxHp === 500, JSON.stringify(sts));
    check('합친 창고: 보관량 그대로 +1000 (1칸에 10개 분량)', s2.cap === s1.cap, JSON.stringify([s1.cap, s2.cap]));
    await A.evaluate(() => (window.__err = []));
    await send(A, 'merge', { id: sts[0].id }); await sleep(300);
    const err = await A.evaluate(() => window.__err);
    check('같은 단계가 10개 없으면 합치기 안 됨', err.length === 1 && /10개/.test(err[0]) && (await blds(A, 'storage')).length === 1, JSON.stringify(err));
    // 합친 색 확인 (그림)
    const tint = await A.evaluate((id) => { const v = window.__game.game.scene.getScene('game').buildings.get(id); return { merged: v.merged, tint: v.main.tintTopLeft }; }, sts[0].id);
    check('합친 창고는 금빛', tint.merged === 1 && tint.tint === 0xffd84a, JSON.stringify(tint));

    // ── 화로: 광석 고르기 ──
    check('화로 1개 짓기', (await buildN('furnace', 1)) === 1);
    let fs1 = await blds(A, 'furnace');
    await send(A, 'furnaceOre', { id: fs1[0].id, ore: 'ore' }); await sleep(200);
    await dbg(A, { action: 'give', res: { copper_ore: 10 } }); await sleep(300);
    const c0 = await st(A); await sleep(3600); const c1 = await st(A);
    check('철광석만 녹이는 화로는 구리 광석을 안 건드림', c1.copper === c0.copper && c1.copper_ore === c0.copper_ore, JSON.stringify([c0, c1]));
    // 화로 E 창
    await A.evaluate(([x, y]) => window.__game.room.send('debug', { action: 'tp', x, y }), [(fs1[0].tx + 0.5) * 32, (fs1[0].ty + 1.5) * 32]); await sleep(800);
    await clean(A); await A.bringToFront(); await A.keyboard.press('g'); await sleep(400);
    const panelVis = await A.evaluate(() => { const p = document.getElementById('furnace-panel'); return !!p && !p.hidden; });
    check('화로 가까이에서 E → 화로 창', panelVis);
    await A.click('#furnace-panel button[data-ore="copper_ore"]'); await sleep(400);
    fs1 = await blds(A, 'furnace');
    check('화로 창에서 구리 광석 고르기 → 서버에 저장', fs1[0].ore === 'copper_ore', JSON.stringify(fs1));
    await clean(A); await A.screenshot({ path: OUT + 'furnace_panel.png' });
    await sleep(3400);
    const c2 = await st(A);
    check('구리용 화로가 구리를 녹임', c2.copper > c1.copper, JSON.stringify([c1, c2]));
    await A.click('#furnace-panel .furnace-close:last-child'); await sleep(200);
    // 화로 9개 더 → 합치기 → 한 번에 10개
    await A.evaluate(([x, y]) => window.__game.room.send('debug', { action: 'tp', x, y }), [me.x, me.y]); await sleep(600);
    check('화로 9개 더 짓기', (await buildN('furnace', 9)) === 9);
    fs1 = await blds(A, 'furnace');
    const target = fs1.find((f) => f.ore === 'copper_ore');
    await send(A, 'merge', { id: target.id }); await sleep(500);
    fs1 = await blds(A, 'furnace');
    check('화로 10개 → 합친 화로 1개 (광석 설정 유지)', fs1.length === 1 && fs1[0].merged === 1 && fs1[0].ore === 'copper_ore', JSON.stringify(fs1));
    await dbg(A, { action: 'give', res: { copper_ore: 40 } }); await sleep(300);
    const d0 = await st(A);
    let d1 = d0;
    for (let i = 0; i < 40 && d1.copper - d0.copper < 10; i++) { await sleep(100); d1 = await st(A); }
    check('합친 화로는 한 번에 10개씩 녹임', d1.copper - d0.copper === 10 && d0.copper_ore - d1.copper_ore === 10, JSON.stringify([d0, d1]));

    // 건물 창: 합치기 버튼
    await clean(A); await A.evaluate(([tx, ty]) => window.__game.game.scene.getScene('game').inspectBuilding(tx, ty), [sts[0].tx, sts[0].ty]); await sleep(500);
    const ui = await A.evaluate(() => { const b = document.getElementById('btn-merge'); return { vis: !!b && !b.hidden, dis: b?.disabled, text: b?.textContent, info: document.getElementById('upgrade-info')?.textContent }; });
    check('건물 창: 합치기 버튼 · 단계 표시', ui.vis && ui.dis && /1\/10/.test(ui.text) && /금빛/.test(ui.info), JSON.stringify(ui));
    await A.screenshot({ path: OUT + 'merge_panel.png' });
    await A.keyboard.press('Escape'); await sleep(200);

    // 저장
    await dbg(A, { action: 'saveNow' }); await sleep(1200);
    const f = fs.readdirSync(SAVES).find((n) => n.endsWith('.save.json'));
    let raw = fs.readFileSync(SAVES + '/' + f, 'utf8');
    if (raw.startsWith('z1:')) raw = zlib.inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString();
    const data = JSON.parse(raw);
    const sv = data.buildings.filter((b) => b.kind === 'furnace' || b.kind === 'storage');
    check('저장: 합친 단계 · 화로 광석', sv.some((b) => b.kind === 'storage' && b.merged === 1) && sv.some((b) => b.kind === 'furnace' && b.merged === 1 && b.ore === 'copper_ore'), JSON.stringify(sv));
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); server.kill(); console.log(`fails=${fails}`); process.exit(fails ? 1 : 0); }
})();
