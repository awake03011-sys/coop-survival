// 16단계: 모험 모드 (기반) — 모드 선택 · 큰 맵 청크 · 탐험 안개 · 마을 · 야생 몬스터 · 부활 · 계속 저장 · 마을 이름
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3113), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s18');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const AD = require(D + 'adventure.js');
const { MONSTERS } = require(D + 'difficulty.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, dead: q.dead, lv: q.lv, xp: q.xp }; });
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; }, sel);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['buildError', 'notice', 'advDown', 'advRevived', 'advInfo', 'savedExit', 'saveError', 'gameOver']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const info = async (p) => { await p.evaluate(() => (window.__ev.advInfo = [])); await dbg(p, { action: 'advInfo' }); await p.waitForFunction(() => window.__ev.advInfo.length > 0, null, { timeout: 8000 }); return (await ev(p, 'advInfo'))[0]; };
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const emoji12 = /[\u{1FA70}-\u{1FAFF}\u{1F971}\u{1F97B}\u{1F7E0}-\u{1F7EB}\u{1F90D}-\u{1F90F}\u{1F93F}\u{1F9A5}-\u{1F9AA}\u{1F9AE}\u{1F9AF}\u{1F9BA}-\u{1F9BF}\u{1F9C3}-\u{1F9CA}\u{1F9CD}-\u{1F9CF}\u{1F9FF}]/u;

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '300', START_RESOURCES: '300', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves' }, stdio: ['ignore', 'pipe', 'inherit'] });
  let srvLog = ''; server.stdout.on('data', d => (srvLog += d));
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const ctxOpts = { viewport: { width: 1200, height: 760 } };

  // ───────── 0. 데이터 ─────────
  const strs = [...Object.values(AD.GAME_MODES).flatMap(m => [m.name, m.icon, m.desc]), ...AD.REGIONS.flatMap(r => [r.name, r.icon]), ...AD.LANDMARKS.flatMap(l => [l.name, l.icon])];
  check('모험 모드 글자에 Emoji 12+ 없음', strs.every(s => !emoji12.test(String(s ?? ''))));
  check('지역은 마을에서 멀수록 강해짐', AD.REGIONS.every((r, i) => i === 0 || (r.hpMul > AD.REGIONS[i - 1].hpMul && r.from > AD.REGIONS[i - 1].from && r.maxNear >= AD.REGIONS[i - 1].maxNear)), AD.REGIONS.map(r => `${r.name} x${r.hpMul}`).join(' · '));
  const geo = AD.advGeometry(AD.ADV.mapTiles);
  check('마을은 5시 방향 구석', geo.villageX > geo.mapPx * 0.85 && geo.villageY > geo.mapPx * 0.85, `${AD.ADV.mapTiles}칸 맵 · 마을 (${geo.villageX},${geo.villageY})`);
  check('11시 방향 끝이 가장 위험', AD.dangerAt(geo, 64, 64) > 0.95 && AD.dangerAt(geo, geo.villageX, geo.villageY) === 0 && AD.regionFor(AD.dangerAt(geo, 64, 64)).id === 'shadow');
  check('마을 이름 정리', AD.sanitizeVillageName('  <햇살>\n마을이름이아주아주길어요 ') === '햇살마을이름이아주아주길'.slice(0, 12) || AD.sanitizeVillageName('  <햇살>\n마을이름이아주아주길어요 ').length <= 12, AD.sanitizeVillageName('  <햇살>\n마을이름이아주아주길어요 '));
  const c1 = AD.generateChunk(1234, geo, 30, 40), c2 = AD.generateChunk(1234, geo, 30, 40);
  check('같은 씨앗 → 같은 청크 (저장은 바뀐 것만)', JSON.stringify(c1) === JSON.stringify(c2) && c1.length > 0, `${c1.length}개`);

  // ───────── 1. 타이틀: 모드 고르기 · 마을 이름 ─────────
  const ctx = await browser.newContext(ctxOpts); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.name', '딸'));
  await A.goto(BASE + '?debug=1');
  await A.waitForSelector('#title-mode .mode-btn');
  check('타이틀에 모드 버튼 2개', (await A.$$eval('#title-mode .mode-btn', b => b.map(x => x.dataset.mode))).join() === 'survival,adventure');
  check('생존 모드가 기본 · 마을 이름 칸 숨김', !(await vis(A, '#title-village-row')));
  await A.click('#title-mode .mode-btn[data-mode=adventure]');
  check('모험 모드 → 마을 이름 칸', await vis(A, '#title-village-row') && (await A.$eval('#title-village', e => e.placeholder)) === '우리 마을');
  check('만들기 버튼 글자', (await txt(A, '#title-create')).includes('새 세계'), await txt(A, '#title-create'));
  await A.fill('#title-village', '햇살 마을');
  await A.screenshot({ path: OUT + 'title.png' });
  await A.click('#title-create');
  await inGame(A); await hook(A);
  await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
  { const c = await A.$('#perk-later'); if (c && await c.isVisible()) await c.click(); }
  const st = await A.evaluate(() => { const s = window.__game.room.state; return { mode: s.mode, w: s.mapWidth, h: s.mapHeight, name: s.villageName, vx: s.villageX, vy: s.villageY }; });
  check('모험 모드 방', st.mode === 'adventure' && st.name === '햇살 마을', JSON.stringify(st));
  check('맵 크기 1998칸 (63,936px)', st.w === 1998 * T && st.h === 1998 * T);
  const p0 = await me(A);
  check('마을에서 시작', Math.hypot(p0.x - st.vx, p0.y - st.vy) < 8 * T, `(${Math.round(p0.x)},${Math.round(p0.y)})`);
  await sleep(600);
  check('화면 위 마을 이름', await vis(A, '#village-badge') && (await txt(A, '#village-badge')).includes('햇살 마을'), await txt(A, '#village-badge'));
  check('지역 표시', await vis(A, '#region-badge') && (await txt(A, '#region-badge')).includes('마을 들판'), await txt(A, '#region-badge'));
  check('생존 모드 전용 표시 숨김', !(await vis(A, '#cores')) && !(await vis(A, '#btn-ready-night')));
  const code = await A.evaluate(() => window.__game.room.roomId);

  // ───────── 2. 청크: 보이는 곳만 ─────────
  let i0 = await info(A);
  check('주변 청크만 불러옴', i0.loadedChunks > 0 && i0.loadedChunks <= 25 && i0.resources > 50, `청크 ${i0.loadedChunks}/${(1998 / 18) ** 2} · 자원 ${i0.resources}`);
  const nearVillage = (p) => p.evaluate(([vx, vy]) => { let n = 0; window.__game.room.state.resources.forEach(r => { if (Math.hypot(r.x - vx, r.y - vy) < 1500) n++; }); return n; }, [st.vx, st.vy]);
  check('마을 둘레 비워 둠', await A.evaluate(([vx, vy]) => { let ok = true; window.__game.room.state.resources.forEach(r => { if (Math.hypot(r.x - vx, r.y - vy) < 6 * 32) ok = false; }); return ok; }, [st.vx, st.vy]));
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'tp', x: 20000, y: 20000 }); await sleep(1500);
  const i1 = await info(A);
  const farRes = await A.evaluate(() => { let n = 0; window.__game.room.state.resources.forEach(r => { if (Math.hypot(r.x - 20000, r.y - 20000) < 1500) n++; }); return n; });
  check('멀리 가면 그쪽 청크가 생기고 마을 쪽은 내려감', farRes > 20 && (await nearVillage(A)) === 0 && i1.loadedChunks <= 25, `새 자원 ${farRes} · 청크 ${i1.loadedChunks}`);
  check('서버 틱 가벼움', i1.avgMs < 8, `평균 ${i1.avgMs}ms · 최대 ${i1.maxMs}ms · RSS ${i1.rssMb}MB`);

  // ───────── 3. 탐험 안개 ─────────
  const fog = () => A.evaluate(() => { const f = window.__game.fog; return { cols: f.cols, rows: f.rows, explored: f.explored, at: f.seenAt(20000, 20000), village: f.seenAt(window.__game.room.state.villageX, window.__game.room.state.villageY), unseen: f.seenAt(8000, 30000) }; });
  const f1 = await fog();
  check('안개: 지나간 곳만 드러남', f1.cols === Math.ceil(1998 / 4) && f1.at && f1.village && !f1.unseen && f1.explored > 0 && f1.explored < f1.cols * f1.rows * 0.01, JSON.stringify(f1));
  check('서버와 같은 탐험 수', Math.abs(i1.explored - f1.explored) <= 2, `서버 ${i1.explored} · 화면 ${f1.explored}`);

  // ───────── 4. 야생 몬스터: 멀수록 강함, 마을 근처는 약하고 드묾 ─────────
  await dbg(A, { action: 'tp', x: 2400, y: 2400 }); await sleep(13000);
  const wild = () => A.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach(m => out.push({ kind: m.kind, maxHp: m.maxHp, elite: m.elite, x: m.x, y: m.y })); return out; });
  const far = await wild();
  const ratio = (list) => list.map(m => m.maxHp / MONSTERS[m.kind].hp);
  check('그림자 땅: 조금씩 몰려옴 (웨이브 아님)', far.length >= 1 && far.length <= 9, `${far.length}마리: ${far.map(m => m.kind).join(',')}`);
  check('그림자 땅 몬스터는 튼튼함', far.length > 0 && ratio(far).every(r => r > 2.5), ratio(far).map(r => r.toFixed(2)).join(','));
  await dbg(A, { action: 'tp', x: st.vx - 300, y: st.vy - 300 }); await sleep(3500);
  const afterBack = await wild();
  check('멀리 떠나면 그쪽 몬스터는 사라짐', afterBack.every(m => Math.hypot(m.x - 2400, m.y - 2400) > 1700), `${afterBack.length}마리 남음`);
  check('마을 근처 몬스터 규칙: 최대 1마리 · 40초마다 · 약함', AD.REGIONS[0].maxNear === 1 && AD.REGIONS[0].spawnEveryMs >= 30000 && AD.REGIONS[0].hpMul < 0.6);
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 120, dy: 0 }); await sleep(300);

  // ───────── 5. 마을: 건설 구역 · 표지판 ─────────
  const sign = AD.signTile(geo);
  await A.evaluate(() => (window.__ev.buildError = []));
  await send(A, 'build', { kind: 'wood_wall', tx: sign.tx, ty: sign.ty }); await sleep(400);
  const e1 = await ev(A, 'buildError');
  check('표지판 자리엔 못 지음', e1.some(e => String(e.reason).includes('표지판')), JSON.stringify(e1));
  await dbg(A, { action: 'tp', x: 30000, y: 30000 }); await sleep(800);
  await A.evaluate(() => (window.__ev.buildError = []));
  await send(A, 'build', { kind: 'wood_wall', tx: Math.floor(30000 / T) + 2, ty: Math.floor(30000 / T) }); await sleep(400);
  const e2 = await ev(A, 'buildError');
  check('마을 밖엔 못 지음', e2.some(e => String(e.reason).includes('건설 구역')), JSON.stringify(e2));
  await dbg(A, { action: 'tp', x: st.vx, y: st.vy + 3 * T }); await sleep(800);
  await dbg(A, { action: 'give', res: { wood: 400, stone: 400, iron: 100, gold: 50, crystal: 50 } });
  const before = await A.evaluate(() => window.__game.room.state.buildings.size);
  const plan = [
    ['bed', sign.tx + 3, sign.ty - 3], ['campfire', sign.tx - 3, sign.ty + 2], ['deco_flowerbed', sign.tx - 2, sign.ty - 2], ['deco_flowerbed', sign.tx + 2, sign.ty - 2],
    ['deco_lanterns', sign.tx - 2, sign.ty + 1], ['deco_flag', sign.tx + 2, sign.ty + 1], ['workbench', sign.tx + 5, sign.ty + 2], ['farm', sign.tx - 4, sign.ty + 5],
    ['wood_wall', sign.tx + 4, sign.ty + 4], ['wood_wall', sign.tx + 4, sign.ty + 5], ['wood_wall', sign.tx + 4, sign.ty + 6],
  ];
  await A.evaluate(() => (window.__ev.buildError = []));
  for (const [kind, tx, ty] of plan) { await send(A, 'build', { kind, tx, ty }); await sleep(150); if (kind === 'workbench') { await dbg(A, { action: 'finishBuilds' }); await sleep(200); } }
  console.log('  건설 오류:', JSON.stringify(await ev(A, 'buildError')));
  await dbg(A, { action: 'finishBuilds' }); await sleep(500);
  const built = await A.evaluate(() => { const out = []; window.__game.room.state.buildings.forEach(b => out.push({ kind: b.kind, tx: b.tx, ty: b.ty })); return out; });
  check('마을 구역 안엔 지어짐', built.length - before >= 8 && built.some(b => b.kind === 'bed'), `${built.length - before}개 · ${built.map(b => b.kind).join(',')}`);

  // ───────── 6. 표지판 눌러 이름 바꾸기 ─────────
  await dbg(A, { action: 'tp', x: st.vx + 40, y: st.vy + 90 }); await sleep(900);
  await clean(A);
  const signScreen = await A.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); const s = sc.adv.sign; const cam = sc.cameras.main; const canvas = window.__game.game.canvas.getBoundingClientRect(); const k = canvas.width / cam.width; return { x: canvas.left + (s.x - cam.worldView.x) * cam.zoom * (canvas.width / window.__game.game.canvas.width), y: canvas.top + (s.y - 20 - cam.worldView.y) * cam.zoom * (canvas.height / window.__game.game.canvas.height) }; });
  await A.mouse.click(signScreen.x, signScreen.y); await sleep(400);
  const modal = await vis(A, '#village-modal');
  check('표지판 누르면 이름 바꾸기 창', modal && (await A.$eval('#village-name-input', e => e.value)) === '햇살 마을');
  if (!modal) await A.evaluate(() => window.__game.game.scene.getScene('game').adv.openRename());
  await A.fill('#village-name-input', '별빛 마을'); await A.click('#village-save'); await sleep(600);
  const n1 = await A.evaluate(() => window.__game.room.state.villageName);
  check('이름 바뀜 · 화면 위 표시', n1 === '별빛 마을' && (await txt(A, '#village-badge')).includes('별빛 마을') && !(await vis(A, '#village-modal')));
  check('모두에게 알림', (await ev(A, 'notice')).some(e => String(e.text).includes('별빛 마을')));
  const prevRename = await ev(A, 'buildError');
  await send(A, 'renameVillage', { name: '   ' }); await sleep(300);
  check('빈 이름은 안 됨', (await A.evaluate(() => window.__game.room.state.villageName)) === '별빛 마을');

  // 마을 스크린샷 (건설 모드 → 건설 구역 보임)
  await A.evaluate(() => (window.__ev.notice = []));
  await dbg(A, { action: 'pet', kind: 'pet_jelly' }); await sleep(300);
  await dbg(A, { action: 'tp', x: st.vx + 10, y: st.vy + 70 }); await sleep(1500);
  await clean(A);
  await A.screenshot({ path: OUT + 'village.png' });
  await A.keyboard.press('b'); await sleep(500);
  await A.screenshot({ path: OUT + 'village_build.png' });
  await A.keyboard.press('Escape'); await sleep(300);

  // ───────── 7. 쓰러져도 게임 오버 없음 → 침대에서 부활 ─────────
  await dbg(A, { action: 'tp', x: st.vx - 2500, y: st.vy - 2500 }); await sleep(500);
  await dbg(A, { action: 'suicide' }); await sleep(700);
  const d1 = await me(A);
  check('쓰러짐 → 부활 안내', d1.dead && (await ev(A, 'advDown')).length === 1 && !(await A.evaluate(() => window.__game.room.state.gameOver)));
  await A.waitForFunction(() => { const r = window.__game.room; return !r.state.players.get(r.sessionId).dead; }, null, { timeout: 12000 }).catch(() => {});
  const d2 = await me(A);
  const bed = built.find(b => b.kind === 'bed');
  check('6초 뒤 침대에서 부활', !d2.dead && d2.hp > 0 && Math.hypot(d2.x - (bed.tx + 0.5) * T, d2.y - (bed.ty + 0.5) * T) < 3 * T && (await ev(A, 'advRevived'))[0]?.bed === true, `(${Math.round(d2.x)},${Math.round(d2.y)})`);

  // ───────── 8. 큰 지도 (안개 · 마을 · 이름) ─────────
  await dbg(A, { action: 'fogWalk', steps: 900 }); await sleep(1800);
  await dbg(A, { action: 'xp', n: 600 }); await sleep(300);
  await clean(A);
  await A.click('#minimap'); await sleep(1500);
  check('큰 지도 열림', await A.$eval('#minimap', e => e.classList.contains('big')));
  await A.screenshot({ path: OUT + 'bigmap.png' });
  const mapPix = await A.$eval('#minimap', (c) => { const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height).data; let dark = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 97) { n++; if (d[i] < 40 && d[i + 1] < 40 && d[i + 2] < 60) dark++; } return dark / n; });
  check('큰 지도 대부분은 안개', mapPix > 0.5, `${Math.round(mapPix * 100)}% 어두움`);
  // 더 많이 돌아다닌 뒤의 큰 지도 (지역 색이 보이게)
  await dbg(A, { action: 'fogWalk', steps: 6000 }); await sleep(2500);
  await A.screenshot({ path: OUT + 'bigmap_explored.png' });
  await A.click('#minimap'); await sleep(300);
  const lvBefore = (await me(A)).lv;
  const fogBefore = (await fog()).explored;

  // ───────── 9. 계속 저장 → 이어하기 ─────────
  // 55단계: 꽃밭(체력 40·몹이 지나다님)은 저장 전 돌아다니는 동안 부서질 수 있음 → 저장 직전 건물과 비교
  const preSave = await A.evaluate(() => { const out = []; window.__game.room.state.buildings.forEach(b => out.push(b.kind)); return out; });
  if (preSave.length !== built.length) console.log('  저장 전에 부서진 건물:', built.map(b => b.kind).filter((k) => built.filter(x => x.kind === k).length > preSave.filter(x => x === k).length).join(','));
  await send(A, 'saveAndExit', {}); await A.waitForFunction(() => window.__ev.savedExit.length > 0, null, { timeout: 8000 });
  const saved = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.saves') || '[]'));
  const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
  await ctx.close(); await sleep(1500);
  const file = fs.readFileSync(`${OUT}saves/${code}.save.json`, 'utf8');
  const meta = JSON.parse(fs.readFileSync(`${OUT}saves/${code}.meta.json`, 'utf8'));
  check('저장은 압축 (z1:)', file.startsWith('z1:') && file.length < 40000, `${file.length} bytes`);
  check('저장 목록에 마을 이름', meta.mode === 'adventure' && meta.villageName === '별빛 마을', JSON.stringify(meta));
  check('브라우저 저장 목록에도', saved.some(s => s.code === code && s.mode === 'adventure'), JSON.stringify(saved.find(s => s.code === code)));

  const ctx2 = await browser.newContext(ctxOpts); const B = await ctx2.newPage();
  B.on('pageerror', e => errors.push(e.message));
  await B.addInitScript((ls) => { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
  await B.goto(BASE + '?debug=1');
  await B.waitForSelector('#title-mode .mode-btn');
  await sleep(500);
  const saveRow = await txt(B, '#title-saves');
  check('타이틀 이어하기에 마을 이름', saveRow.includes('별빛 마을'), saveRow.replace(/\s+/g, ' ').slice(0, 120));
  await B.screenshot({ path: OUT + 'title_saves.png' });
  await B.goto(BASE + `?room=${code}&debug=1&quick=1`); await inGame(B); await hook(B); await sleep(1200);
  const r = await B.evaluate(() => { const s = window.__game.room.state; const out = { mode: s.mode, name: s.villageName, w: s.mapWidth, b: [], pets: s.pets.size }; s.buildings.forEach(b => out.b.push(b.kind)); return out; });
  const meB = await me(B);
  check('세계가 이어짐: 모드 · 이름 · 맵', r.mode === 'adventure' && r.name === '별빛 마을' && r.w === 1998 * T, JSON.stringify({ ...r, b: r.b.length }));
  check('건물 남음 (저장 직전과 같음)', r.b.length === preSave.length && r.b.includes('bed'), `${r.b.length}/${preSave.length}개 · 없어진 것: ${preSave.filter((k, i, a) => a.filter(x => x === k).length > r.b.filter(x => x === k).length).join(',')}`);
  check('레벨 남음', meB.lv === lvBefore && meB.lv > 1, `Lv ${meB.lv}`);
  check('펫 남음', r.pets === 1);
  const fB = await B.evaluate(() => window.__game.fog.explored);
  check('탐험 기록 남음', Math.abs(fB - fogBefore) < 30 && fB > 500, `${fogBefore} → ${fB}`);
  check('마을 표시', (await txt(B, '#village-badge')).includes('별빛 마을'));

  // ───────── 10. 생존 모드는 그대로 ─────────
  const ctx3 = await browser.newContext(ctxOpts); const C = await ctx3.newPage();
  C.on('pageerror', e => errors.push(e.message));
  await C.addInitScript(() => localStorage.setItem('coop-survival.name', '철수'));
  await C.goto(BASE + '?debug=1&quick=1'); await inGame(C);
  const sv = await C.evaluate(() => { const s = window.__game.room.state; return { mode: s.mode, w: s.mapWidth, res: s.resources.size }; });
  check('생존 모드 그대로', sv.mode === 'survival' && sv.w === 130 * T && sv.res > 100 && !(await vis(C, '#village-badge')), JSON.stringify(sv));

  check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
