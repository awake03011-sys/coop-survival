// 21단계 5부: 넓어진 생존 맵 · 생존 모드 펫 집/여러 마리 · 펫은 판이 끝나도 · 플레이어별 저장 (다른 방에도) · 옛 저장 옮기기
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const zlib = require('zlib');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3144), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s24');
const SAVES = OUT + 'saves_d';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const W = require(D + 'data/world.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const pets = (p) => p.evaluate(() => { const r = window.__game.room; const out = []; r.state.pets.forEach((q, k) => out.push({ key: k, kind: q.kind, xp: q.xp, name: q.name, resting: q.resting, owner: q.owner, x: q.x, y: q.y })); return out; });
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y }; });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '200', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const page = async (init) => { const c = await browser.newContext({ viewport: { width: 1200, height: 800 } }); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); await p.addInitScript((init) => { localStorage.setItem('coop-survival.tutorialDone', '1'); if (init) for (const [k, v] of Object.entries(init)) localStorage.setItem(k, v); }, init); return { c, p }; };
  try {
    check('맵 130칸 · 자원은 넓이만큼 (×1.69)', W.MAP_TILES === 130 && Math.abs(W.RESOURCE_COUNT_MUL - 1.69) < 0.001);
    const { c: ca, p: A } = await page();
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(400); await dbg(A, { action: 'god' }); await clean(A);
    const ms = await A.evaluate(() => ({ w: window.__game.room.state.mapWidth, n: window.__game.room.state.resources.size }));
    check('생존 맵 4160px · 자원 1000개 이상', ms.w === 4160 && ms.n > 1000, JSON.stringify(ms));
    const pos = await me(A);
    check('시작 위치는 넓은 맵 가운데', Math.abs(pos.x - 2080) < 200 && Math.abs(pos.y - 2080) < 200, JSON.stringify(pos));

    // ── 펫 집 (생존 모드에서도) ──
    const btn = await A.evaluate(() => !!document.querySelector('#build-items button[data-kind="pet_house"], [data-kind="pet_house"]'));
    const tx = Math.floor(pos.x / 32) + 3, ty = Math.floor(pos.y / 32) - 4;
    await A.evaluate(() => { window.__err = []; window.__game.room.onMessage('buildError', (e) => window.__err.push(e.reason)); });
    await send(A, 'build', { kind: 'pet_house', tx, ty }); await sleep(400);
    await dbg(A, { action: 'finishBuilds' }); await sleep(400);
    const house = await A.evaluate(() => { let h = null; window.__game.room.state.buildings.forEach((b) => { if (b.kind === 'pet_house') h = { tx: b.tx, ty: b.ty, p: b.progress }; }); return h; });
    check('생존 모드에서 펫 집 짓기', house && house.p >= 100, JSON.stringify([house, await A.evaluate(() => window.__err)]));
    void btn;
    // 두 마리 (첫째 데리고 다님 · 둘째는 펫 마당)
    await dbg(A, { action: 'pet', kind: 'pet_jelly' }); await sleep(300);
    await dbg(A, { action: 'petXp', n: 120 }); await sleep(200);
    await send(A, 'petName', { name: '말랑이' }); await sleep(200);
    await dbg(A, { action: 'meal', n: 10 });
    await dbg(A, { action: 'tameChance', chance: 1 }).catch(() => {});
    await dbg(A, { action: 'spawn', kind: 'wolf', dx: 50, dy: 0 }); await sleep(400);
    await send(A, 'tame', {}); await sleep(1500);
    let ps = await pets(A);
    check('펫 집이 있으면 생존 모드에서도 두 마리째', ps.filter((q) => q.owner === pos.id || q.key.startsWith(pos.id)).length >= 2, JSON.stringify(ps.map((q) => [q.key, q.kind, q.resting]) ) + JSON.stringify(await A.evaluate(() => window.__err)));
    // 브라우저 저장
    await sleep(1200);
    const stored = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.pets.v1') || '[]'));
    check('내 펫들이 브라우저에 저장됨 (데리고 다니는 펫 표시)', stored.length >= 2 && stored[0].active && stored.some((q) => q.name === '말랑이'), JSON.stringify(stored));

    // ── 판이 끝나도 펫은 그대로 ──
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'suicide' }); await sleep(800);
    await A.click('#btn-ready'); await sleep(1500);
    const after = await pets(A);
    const meNow = await me(A);
    const active = after.find((q) => q.key === meNow.id);
    check('새 판: 펫이 사라지지 않음 (경험치·이름도)', after.length === ps.length && active && active.name === '말랑이' && active.xp >= 120, JSON.stringify(after.map((q) => [q.key, q.kind, q.xp, q.name])));
    check('새 판: 데리고 다니는 펫은 내 옆', active && Math.hypot(active.x - meNow.x, active.y - meNow.y) < 120, JSON.stringify([active, meNow]));
    await A.screenshot({ path: OUT + 'survival_pets.png' });
    const storedA = await A.evaluate(() => localStorage.getItem('coop-survival.pets.v1'));
    await ca.close(); await sleep(500);

    // ── 다른 방(새 방)에도 데려감 ──
    const { c: cb, p: B } = await page({ 'coop-survival.pets.v1': storedA });
    await B.goto(BASE + '?debug=1&quick=1'); await inGame(B);
    await send(B, 'chooseClass', { cls: 'hunter' }); await sleep(600); await clean(B);
    const bp = await pets(B);
    const bme = await me(B);
    const bact = bp.find((q) => q.key === bme.id);
    check('새 방에 들고 온 펫 (데리고 다니는 펫 + 펫 마당)', bp.length === JSON.parse(storedA).length && bact && bact.name === '말랑이' && bp.some((q) => q.resting), JSON.stringify(bp.map((q) => [q.key, q.kind, q.name, q.resting])));
    await cb.close();

    // ── 모험 모드는 따로 (브라우저 펫을 가져가지 않음) ──
    const { c: cc, p: C } = await page({ 'coop-survival.pets.v1': storedA });
    await C.goto(BASE + '?debug=1&quick=1&adv=1'); await inGame(C);
    await send(C, 'chooseClass', { cls: 'hunter' }); await sleep(600);
    check('모험 모드 세계에는 생존 펫을 안 가져감', (await pets(C)).length === 0);
    await cc.close();

    // ── 옛 저장(100칸)은 새 맵 가운데로 ──
    const { c: cd, p: E } = await page();
    await E.goto(BASE + '?debug=1&quick=1'); await inGame(E);
    await send(E, 'chooseClass', { cls: 'warrior' }); await sleep(400); await clean(E);
    const code = await E.evaluate(() => window.__game.room.roomId);
    const epos = await me(E);
    const btx = Math.floor(epos.x / 32) + 2, bty = Math.floor(epos.y / 32) + 2;
    await send(E, 'build', { kind: 'wood_wall', tx: btx, ty: bty }); await sleep(300);
    await dbg(E, { action: 'finishBuilds' }); await sleep(300);
    await dbg(E, { action: 'saveNow' }); await sleep(1000);
    await cd.close(); await sleep(1500);
    // 저장 파일을 옛 모양(100칸, mapTiles 없음)으로 바꿈: 새 맵 가운데에서 15칸 왼쪽 위로
    const file = `${SAVES}/${code}.save.json`;
    const raw = fs.readFileSync(file, 'utf8');
    const data = raw.startsWith('z1:') ? JSON.parse(zlib.inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8')) : JSON.parse(raw);
    check('새 저장에는 맵 크기가 들어감', data.mapTiles === 130, `${data.mapTiles}`);
    delete data.mapTiles;
    const S = 15 * 32;
    data.resources = data.resources.filter((r) => r.x >= S + 64 && r.y >= S + 64 && r.x < S + 3200 - 64 && r.y < S + 3200 - 64).map((r) => ({ ...r, x: r.x - S, y: r.y - S }));
    data.buildings = data.buildings.map((b) => ({ ...b, tx: b.tx - 15, ty: b.ty - 15 }));
    data.players = data.players.map((p) => ({ ...p, x: p.x - S, y: p.y - S }));
    const oldRes = data.resources.length;
    fs.writeFileSync(file, JSON.stringify(data));
    const { c: cf, p: F } = await page();
    await F.goto(BASE + `?debug=1&quick=1&room=${code}`); await inGame(F);
    await sleep(800);
    const fs2 = await F.evaluate(() => { const s = window.__game.room.state; let wall = null; s.buildings.forEach((b) => { if (b.kind === 'wood_wall') wall = { tx: b.tx, ty: b.ty }; }); return { wall, res: s.resources.size }; });
    check('옛 저장: 건물이 새 맵 가운데로 (+15칸)', fs2.wall && fs2.wall.tx === btx && fs2.wall.ty === bty, JSON.stringify([fs2.wall, btx, bty]));
    check('옛 저장: 넓어진 바깥에 자원을 새로 채움', fs2.res > oldRes + 200, `${oldRes} → ${fs2.res}`);
    await cf.close();

    check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { console.log('❌ 예외', e); fails++; }
  await browser.close(); server.kill();
  console.log(`fails=${fails}`); process.exit(fails ? 1 : 0);
})();
