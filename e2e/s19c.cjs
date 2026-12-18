// 17단계 3부: 순간이동 돌 (배치 · 만지면 켜짐 · 큰 지도에서 목적지 · 마을 돌 · 저장 · 지도 표시)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3116), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s19');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_c', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const AD = require(D + 'adventure.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none'; }, sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['stoneLit', 'warped', 'buildError', 'teleport', 'savedExit']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const clearEv = (p) => p.evaluate(() => { for (const k of Object.keys(window.__ev)) window.__ev[k] = []; window.__toasts = []; });
const sites = (p) => p.evaluate(() => { const out = []; window.__game.room.state.sites.forEach((s, id) => out.push({ id, type: s.type, x: s.x, y: s.y, region: s.region, on: s.on })); return out; });
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
const toasts = (p) => p.evaluate(() => (window.__toasts ?? []).join(' | '));
const watchToasts = (p) => p.evaluate(() => { window.__toasts = []; const el = document.getElementById('toast'); new MutationObserver(() => window.__toasts.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true }); });
// 큰 지도에서 (x, y) 를 누름
const clickMap = async (p, x, y) => {
  const r = await p.$eval('#minimap', (c) => { const b = c.getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width }; });
  const mapPx = AD.ADV.mapTiles * T;
  const cx = r.l + x / mapPx * r.w, cy = r.t + y / mapPx * r.w;
  console.log('   clickMap', JSON.stringify(r), await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.tagName + '#' + e.id + '.' + e.className + ' ' + innerWidth + 'x' + innerHeight; }, [cx, cy]));
  await p.mouse.click(cx, cy);
};

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '300', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_c' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];

  // ───────── 데이터 ─────────
  const R = AD.REGIONS;
  const geo = AD.advGeometry(AD.ADV.mapTiles);
  const gen = AD.generateSites(777, geo);
  const stones = gen.filter(s => s.type === 'stone');
  const vs = stones.find(s => s.id === 'stone_village');
  const sign = AD.signTile(geo);
  check('마을 중앙에 기본 돌', vs && Math.floor(vs.x / T) === sign.tx + AD.SITE.villageStone.dx && Math.floor(vs.y / T) === sign.ty + AD.SITE.villageStone.dy);
  check('지역마다 돌 몇 개씩 (26단계: 원래 수 + 추가 ×1.5)', R.every((r, i) => stones.filter(s => s.region === i && s.id !== 'stone_village').length === r.stones + Math.ceil(r.stones * AD.SITE.extraStoneMul) && r.stones >= 2), R.map((r, i) => stones.filter(s => s.region === i && s.id !== 'stone_village').length).join(','));

  // ───────── 게임 안 ─────────
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.name', '딸'));
  await A.goto(BASE + '?debug=1&quick=1&adv=1');
  await inGame(A); await hook(A); await watchToasts(A);
  await send(A, 'chooseClass', { cls: 'gatherer' }); await sleep(500);
  await dbg(A, { action: 'god' }); await clean(A);
  const code = await A.evaluate(() => window.__game.room.roomId);
  const all = (await sites(A)).filter(s => s.type === 'stone');
  const village = all.find(s => s.id === 'stone_village');
  check('처음엔 마을 돌만 켜짐', village?.on && all.filter(s => s.on).length === 1, `${all.length}개 돌`);
  check('화면: 순간이동 돌 그림', await A.evaluate(() => window.__game.game.scene.getScene('game').children.list.some(o => o.texture?.key === 'adv_waystone')));
  // 마을 돌 자리엔 못 지음
  await dbg(A, { action: 'tp', x: village.x + 40, y: village.y + 50 }); await sleep(600);
  await send(A, 'build', { kind: 'wood_wall', tx: Math.floor(village.x / T), ty: Math.floor(village.y / T) }); await sleep(400);
  check('마을 돌 자리엔 건물 못 지음', (await ev(A, 'buildError')).some(e => String(e.reason).includes('순간이동 돌')));
  check('켜진 돌 근처: "E ⭐ 순간이동" 안내', await A.evaluate(() => window.__game.game.scene.getScene('game').interact?.key === 'warp'));
  await clearEv(A);
  await A.keyboard.press('g'); await sleep(400);
  check('다른 켜진 돌이 없으면 안내', (await toasts(A)).includes('다른 켜진 돌이 없어요') && !(await A.$eval('#minimap', c => c.classList.contains('picking'))), await toasts(A));

  // 숲 돌 켜기
  const vill = { x: village.x, y: village.y };
  const near = (list) => list.slice().sort((a, b) => Math.hypot(a.x - vill.x, a.y - vill.y) - Math.hypot(b.x - vill.x, b.y - vill.y));
  const forest = near(all.filter(s => s.region === 1))[0];
  const hills = near(all.filter(s => s.region === 2))[0];
  await dbg(A, { action: 'tp', x: forest.x + 200, y: forest.y + 150 }); await sleep(800);
  check('멀리 있으면 안내 없음 · 아직 안 켜짐', !(await A.evaluate(() => window.__game.game.scene.getScene('game').interact?.key === 'warp')) && !(await sites(A)).find(s => s.id === forest.id).on);
  await send(A, 'warp', { to: forest.id }); await sleep(300);
  check('(서버) 돌 근처가 아니면 순간이동 안 됨', (await ev(A, 'buildError')).some(e => String(e.reason).includes('가까이')));
  await dbg(A, { action: 'tp', x: forest.x + 20, y: forest.y + 30 }); await sleep(900);
  const lit = await ev(A, 'stoneLit');
  check('만지면 켜짐 (파란 별)', lit.length === 1 && lit[0].id === forest.id && (await sites(A)).find(s => s.id === forest.id).on, JSON.stringify(lit));
  const anim = await A.evaluate(([x, y]) => { const o = window.__game.game.scene.getScene('game').children.list.find(o => o.texture?.key === 'adv_waystone' && Math.abs(o.x - x) < 2 && Math.abs(o.y - y - 14) < 2); return o?.anims?.currentAnim?.key ?? ''; }, [forest.x, forest.y]);
  check('켜진 돌은 반짝이는 그림', anim === 'adv_waystone_on', anim);
  check('켜짐 알림', (await toasts(A)).includes('순간이동 돌을 켰어요'));
  await send(A, 'warp', { to: hills.id }); await sleep(300);
  check('(서버) 안 켠 돌로는 못 감', (await ev(A, 'buildError')).some(e => String(e.reason).includes('아직 켜지 않은')));
  await clean(A);
  await dbg(A, { action: 'tp', x: forest.x + 10, y: forest.y + 70 }); await sleep(800);
  await A.screenshot({ path: OUT + 'stone_lit.png' });

  // 큰 지도에서 마을 고르기 (펫도 따라옴)
  await dbg(A, { action: 'pet', kind: 'pet_cloud' }); await sleep(400);
  await clearEv(A);
  await A.keyboard.press('g'); await sleep(1200);
  const picking = await A.$eval('#minimap', c => c.classList.contains('picking') && c.classList.contains('big'));
  check('E → 큰 지도에서 목적지 고르기', picking);
  await A.screenshot({ path: OUT + 'stone_pick.png' });
  await clickMap(A, vill.x, vill.y); await sleep(1500);
  const p1 = await me(A);
  check('마을 돌로 순간이동', Math.hypot(p1.x - vill.x, p1.y - vill.y) < 120 && (await ev(A, 'warped'))[0]?.id === 'stone_village', `(${Math.round(p1.x)},${Math.round(p1.y)})`);
  check('큰 지도 닫힘', !(await A.$eval('#minimap', c => c.classList.contains('big') || c.classList.contains('picking'))));
  check('순간이동 효과 · 알림', (await ev(A, 'teleport')).length === 1 && (await toasts(A)).includes('마을로 순간이동'));
  await sleep(1500);
  const pet = await A.evaluate(() => { const r = window.__game.room; let out = null; r.state.pets.forEach(p => { if (p.owner === r.sessionId) out = { x: p.x, y: p.y }; }); return out; });
  check('펫도 따라옴', pet && Math.hypot(pet.x - p1.x, pet.y - p1.y) < 200, JSON.stringify(pet));
  check('도착한 곳 주변 청크가 바로 생김', await A.evaluate(([x, y]) => { let n = 0; window.__game.room.state.resources.forEach(r => { if (Math.hypot(r.x - x, r.y - y) < 1200) n++; }); return n > 10; }, [p1.x, p1.y]));

  // 언덕 돌 켜고 마을 → 언덕 (G 키), 빈 곳 누르면 취소, Esc 취소
  await dbg(A, { action: 'tp', x: hills.x + 20, y: hills.y + 30 }); await sleep(900);
  check('언덕 돌도 켜짐', (await sites(A)).find(s => s.id === hills.id).on);
  await dbg(A, { action: 'tp', x: vill.x + 30, y: vill.y + 50 }); await sleep(900);
  await clearEv(A);
  await A.keyboard.press('g'); await sleep(800);
  await A.keyboard.press('Escape'); await sleep(300);
  check('Esc 로 고르기 취소', !(await A.$eval('#minimap', c => c.classList.contains('picking'))) && (await ev(A, 'warped')).length === 0);
  await A.keyboard.press('g'); await sleep(800);
  await clickMap(A, 40000, 8000); await sleep(600); // 아무 돌도 없는 곳
  check('빈 곳을 누르면 취소', !(await A.$eval('#minimap', c => c.classList.contains('picking'))) && (await ev(A, 'warped')).length === 0);
  await A.keyboard.press('g'); await sleep(800);
  await clickMap(A, hills.x, hills.y); await sleep(1500);
  const p2 = await me(A);
  check('E → 큰 지도 → 언덕 돌로', Math.hypot(p2.x - hills.x, p2.y - hills.y) < 120 && (await ev(A, 'warped'))[0]?.id === hills.id, `(${Math.round(p2.x)},${Math.round(p2.y)})`);

  // 큰 지도 표시 (켜진 돌 파란 별, 본 적 있는 꺼진 돌 회색)
  await clean(A);
  await A.click('#minimap'); await sleep(1500);
  const px = await A.$eval('#minimap', (c, [pts, mapPx]) => { const g = c.getContext('2d'); const W = c.width; return pts.map(([x, y]) => { const d = g.getImageData(Math.round(x / mapPx * W), Math.round(y / mapPx * W), 1, 1).data; return [d[0], d[1], d[2]]; }); }, [[[vill.x, vill.y], [forest.x, forest.y], [hills.x, hills.y]], AD.ADV.mapTiles * T]);
  // (마을 돌은 🏡 아이콘, 언덕 돌은 지금 내 위치 점에 가려짐 → 숲 돌로 확인)
  check('큰 지도: 켜진 돌은 파란 별', px[1][2] > 200 && px[1][0] < 150, JSON.stringify(px));
  await A.screenshot({ path: OUT + 'stone_bigmap.png' });
  await A.click('#minimap'); await sleep(300);

  // 저장 → 이어하기
  const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
  await send(A, 'saveAndExit', {}); await A.waitForFunction(() => window.__ev.savedExit.length > 0, null, { timeout: 8000 });
  await ctx.close(); await sleep(1500);
  const raw = fs.readFileSync(`${OUT}saves_c/${code}.save.json`, 'utf8');
  const save = JSON.parse(require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8'));
  check('켜진 돌 저장', ['stone_village', forest.id, hills.id].every(id => save.adventure.stones.includes(id)) && save.adventure.stones.length === 3, JSON.stringify(save.adventure.stones));
  const ctx2 = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const B = await ctx2.newPage();
  B.on('pageerror', e => errors.push(e.message));
  await B.addInitScript((ls) => { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
  await B.goto(BASE + `?room=${code}&debug=1&quick=1`); await inGame(B); await hook(B); await sleep(800);
  const s2 = (await sites(B)).filter(s => s.type === 'stone' && s.on).map(s => s.id).sort();
  check('이어하기: 켜진 돌 그대로', JSON.stringify(s2) === JSON.stringify(['stone_village', forest.id, hills.id].sort()), JSON.stringify(s2));
  await dbg(B, { action: 'tp', x: vill.x + 30, y: vill.y + 50 }); await sleep(800);
  await send(B, 'warp', { to: forest.id }); await sleep(1200);
  const p3 = await me(B);
  check('이어하기: 바로 순간이동 가능', Math.hypot(p3.x - forest.x, p3.y - forest.y) < 120);

  check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
