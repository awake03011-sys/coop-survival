// 18단계 1부: 별사탕 코인 (떨어짐·줍기·HUD·저장) + 상점 건물 (2x2·마을 구역·하나만) + 알파카 상인
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3120), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s20');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_a', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const SH = require(D + 'data/shop.js');
const B = require(D + 'data/buildings.js');
const PL = require(D + 'placement.js');
const AD = require(D + 'data/adventure.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['coinPick', 'buildError', 'killRate', 'savedExit']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const clearEv = (p, n) => p.evaluate((n) => (window.__ev[n] = []), n);
const st = (p) => p.evaluate(() => { const s = window.__game.room.state; const d = []; s.drops.forEach((c, id) => d.push({ id, x: c.x, y: c.y, v: c.v })); const b = []; s.buildings.forEach((x, id) => b.push({ id, kind: x.kind, tx: x.tx, ty: x.ty, progress: x.progress })); return { coins: s.coins, drops: d, buildings: b, wood: s.wood, stone: s.stone }; });
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });

(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_a' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];

  // ───────── 데이터 ─────────
  const C = SH.COIN;
  check('코인: 강한 지역일수록 자주·많이', C.dropChance.every((v, i) => i === 0 || v > C.dropChance[i - 1]) && C.dropMax.every((v, i) => i === 0 || v >= C.dropMax[i - 1]) && C.camp.every((v, i) => i === 0 || v > C.camp[i - 1]), `확률 ${C.dropChance.join('/')} · 진지 ${C.camp.join('/')}`);
  check('상점 건물: 2x2 · 모험 전용 · 하나만', B.BUILDINGS.shop.size === 2 && B.BUILDINGS.shop.adventureOnly && B.BUILDINGS.shop.unique && B.buildingTiles('shop', 10, 20).length === 4);
  check('생존 모드 건설 바에는 상점 없음', !B.buildingsIn('production').includes('shop') && B.buildingsIn('production', true).includes('shop'));
  const stockFull = Object.fromEntries(Object.keys(B.BUILDINGS.shop.cost).map(k => [k, 999]));
  const ctxBase = { isOccupied: () => false, players: [], builder: { x: 10.9 * T, y: 20.9 * T }, stock: { wood: 999, stone: 999 }, completed: new Set() };
  check('생존 모드에서는 못 지음', /모험 모드에서만/.test(PL.validatePlacement('shop', 10, 20, ctxBase) ?? ''), PL.validatePlacement('shop', 10, 20, ctxBase));
  check('2x2 칸 중 하나라도 차 있으면 못 지음', PL.validatePlacement('shop', 10, 20, { ...ctxBase, adventure: true, isOccupied: (x, y) => x === 11 && y === 21 }) === '이미 건물이 있어요');
  void stockFull;

  // ───────── 게임 안 ─────────
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.name', '딸'));
  await A.goto(BASE + '?debug=1&quick=1&adv=1');
  await inGame(A); await hook(A);
  await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
  await dbg(A, { action: 'god' }); await clean(A);
  const code = await A.evaluate(() => window.__game.room.roomId);
  check('HUD 코인 표시 (처음 0)', await vis(A, '#coin-badge') && (await txt(A, '#coin-count')) === '0');
  check('HUD 코인 그림 (coin24 회전)', await A.$eval('#coin-badge .coin-ic', (e) => getComputedStyle(e).backgroundImage.includes('coin24') && getComputedStyle(e).animationName === 'coin-spin'));

  // 지역별 코인 (서버 계산: 같은 확률·양으로 2000마리)
  const village = await A.evaluate(() => ({ x: window.__game.room.state.villageX, y: window.__game.room.state.villageY }));
  const at = (t) => ({ x: village.x * (1 - t), y: village.y * (1 - t) });
  const rates = [];
  for (const t of [0.05, 0.95]) { const p = at(t); await dbg(A, { action: 'killRate', x: p.x, y: p.y, n: 2000 }); }
  await sleep(500);
  const kr = await ev(A, 'killRate');
  check('강한 지역에서 코인이 더 많이 떨어짐', kr.length === 2 && kr[0].region === 0 && kr[1].region === 5 && kr[1].drops > kr[0].drops * 2 && kr[1].coins > kr[0].coins * 4, JSON.stringify(kr));
  void rates;

  // 정예 몬스터를 잡으면 반드시 코인 → 가까이 가면 자동으로 주움
  const m0 = await me(A);
  await dbg(A, { action: 'tp', x: village.x + 900, y: village.y - 900 }); await sleep(1200);
  await dbg(A, { action: 'spawn', kind: 'slime', dx: 140, dy: 0, elite: true }); await sleep(400);
  const mon = await A.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, elite: m.elite })); return out.filter(m => m.elite); });
  await dbg(A, { action: 'nuke', amount: 99999, id: mon[0]?.id }); await sleep(600);
  let s = await st(A);
  check('정예 처치 → 코인이 땅에 떨어짐', s.drops.length >= 1 && s.drops[0].v >= C.eliteMul, JSON.stringify(s.drops));
  const drop = s.drops[0];
  const spr = await A.evaluate((id) => { const g = window.__game.game.scene.getScene('game'); const v = g.shop.drops.get(id); return v ? { key: v.texture.key, anim: v.anims.currentAnim?.key } : null; }, drop.id);
  check('화면: 회전하는 코인 (coin16)', spr && spr.key === 'coin16' && spr.anim === 'coin_spin', JSON.stringify(spr));
  await clean(A);
  await A.screenshot({ path: OUT + 'coin_drop.png' });
  check('멀리 있으면 안 주워짐', s.coins === 0);
  await dbg(A, { action: 'tp', x: drop.x - 20, y: drop.y + 10 }); await sleep(700);
  s = await st(A);
  const picks = await ev(A, 'coinPick');
  check('가까이 가면 자동으로 주움 (팀 공용)', s.coins === drop.v && s.drops.length === 0 && picks.length === 1 && picks[0].v === drop.v, `coins ${s.coins}`);
  await sleep(300);
  check('HUD 코인 수 갱신', (await txt(A, '#coin-count')) === String(drop.v));
  // 여러 개
  const p1 = await me(A);
  await dbg(A, { action: 'dropCoins', x: p1.x + 200, y: p1.y, v: 3 });
  await dbg(A, { action: 'dropCoins', x: p1.x + 230, y: p1.y + 20, v: 5 }); await sleep(500);
  await A.screenshot({ path: OUT + 'coin_drops.png' });
  await dbg(A, { action: 'tp', x: p1.x + 215, y: p1.y + 10 }); await sleep(700);
  s = await st(A);
  check('여러 개 한꺼번에 줍기', s.coins === drop.v + 8 && s.drops.length === 0, `coins ${s.coins}`);
  const floatOk = await A.evaluate(() => window.__game.game.scene.getScene('game').children.list.some(o => o.type === 'Text' && /\+\d+ 코인/.test(o.text)));
  check('줍기: "+n 코인" 글자', floatOk);
  await A.screenshot({ path: OUT + 'coin_pick.png' });

  // ───────── 상점 건물 ─────────
  const sign = AD.signTile(AD.advGeometry(AD.ADV.mapTiles));
  const stx = sign.tx + 3, sty = sign.ty - 5;
  await dbg(A, { action: 'tp', x: (stx + 1) * T, y: (sty + 4) * T }); await sleep(800);
  await dbg(A, { action: 'give', res: { wood: 200, stone: 200 } }); await sleep(300);
  // 건설 바에 상점
  await A.keyboard.press('b'); await sleep(200);
  await A.evaluate(() => [...document.querySelectorAll('#build-tabs button')].find(b => b.dataset.cat === 'production').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await sleep(200);
  check('모험 모드 건설 바에 상점', await A.evaluate(() => !!document.querySelector('#build-items button[data-kind="shop"]')));
  await A.keyboard.press('b'); await sleep(200);
  await clearEv(A, 'buildError');
  await send(A, 'build', { kind: 'shop', tx: sign.tx + 60, ty: sign.ty - 60 }); await sleep(300);
  check('마을 구역 밖에는 못 지음', (await ev(A, 'buildError')).some(e => /건설 구역|너무 멀어요/.test(e.reason)), JSON.stringify(await ev(A, 'buildError')));
  await send(A, 'build', { kind: 'shop', tx: stx, ty: sty }); await sleep(400);
  s = await st(A);
  const shopB = s.buildings.find(b => b.kind === 'shop');
  check('상점 지음 (재료 소모)', !!shopB && shopB.tx === stx && s.wood < 250 && s.stone < 250, JSON.stringify({ shopB, wood: s.wood, stone: s.stone }));
  await clearEv(A, 'buildError');
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) await send(A, 'build', { kind: 'wood_wall', tx: stx + dx, ty: sty + dy });
  await send(A, 'build', { kind: 'shop', tx: stx - 4, ty: sty }); await sleep(500);
  const errs = (await ev(A, 'buildError')).map(e => e.reason);
  check('2x2 네 칸 모두 차지', errs.filter(r => r === '이미 건물이 있어요').length === 3, JSON.stringify(errs));
  check('상점은 하나만', errs.some(r => /하나만/.test(r)));
  // 짓는 중에는 상인 없음 → 완성하면 등장
  let mi = await A.evaluate(() => window.__game.game.scene.getScene('game').shop.merchantInfo());
  check('짓는 중에는 상인 없음', mi.length === 1 && !mi[0].ready);
  await dbg(A, { action: 'finishBuilds' }); await sleep(800);
  mi = await A.evaluate(() => window.__game.game.scene.getScene('game').shop.merchantInfo());
  check('완성 → 알파카 상인 등장 (상점 앞)', mi[0]?.ready && Math.abs(mi[0].x - (stx + 1) * T) < 90 && mi[0].y > (sty + 2) * T, JSON.stringify(mi));
  const shopView = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); for (const v of g.buildings.values()) if (v.kind === 'shop') return { key: v.main.texture.key, anim: v.main.anims?.currentAnim?.key, cx: v.cx, cy: v.cy }; return null; });
  check('상점 그림 (간판 흔들림 2칸)', shopView?.key === 'shop_building' && shopView.anim === 'shop_sign' && shopView.cx === (stx + 1) * T, JSON.stringify(shopView));
  // 멀리서: 어슬렁
  await dbg(A, { action: 'tp', x: (stx + 1) * T + 520, y: (sty + 4) * T }); await sleep(600);
  const path = [];
  for (let i = 0; i < 12; i++) { path.push((await A.evaluate(() => window.__game.game.scene.getScene('game').shop.merchantInfo()[0]))); await sleep(500); }
  const moved = path.some(p => Math.hypot(p.x - path[0].x, p.y - path[0].y) > 8);
  const leash = path.every(p => Math.abs(p.x - (stx + 1) * T) <= 62 && Math.abs(p.y - ((sty + 1) * T + 52)) <= 16);
  check('상인이 상점 앞을 어슬렁거림', moved && leash && path.some(p => p.anim === 'merchant_walk'), path.map(p => `${Math.round(p.x)},${Math.round(p.y)}:${p.anim}`).slice(0, 5).join(' '));
  check('멀리서는 상점 안내 없음', !(await A.evaluate(() => window.__game.game.scene.getScene('game').interact?.key === 'shop')));
  // 가까이 가면 손 흔들어 인사
  await dbg(A, { action: 'tp', x: (stx + 1) * T + 40, y: (sty + 2) * T + 92 }); await sleep(350);
  mi = await A.evaluate(() => window.__game.game.scene.getScene('game').shop.merchantInfo());
  check('가까이 가면 손 흔들어 인사', mi[0].anim === 'merchant_wave' && mi[0].waving, JSON.stringify(mi));
  await sleep(300);
  check('상점 근처: "E 🏪 상점 열기" 안내', (await A.evaluate(() => window.__game.game.scene.getScene('game').interact?.key === 'shop')));
  await clean(A);
  await A.screenshot({ path: OUT + 'shop_merchant.png' });
  await sleep(2000);
  mi = await A.evaluate(() => window.__game.game.scene.getScene('game').shop.merchantInfo());
  check('인사 뒤에는 손님을 보고 서 있음', !mi[0].waving && mi[0].anim === 'merchant_idle', JSON.stringify(mi));

  // 코인 저장 → 이어하기
  await dbg(A, { action: 'coins', n: 321 }); await sleep(300);
  const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
  await send(A, 'saveAndExit', {}); await A.waitForFunction(() => window.__ev.savedExit.length > 0, null, { timeout: 8000 });
  await ctx.close(); await sleep(1500);
  const raw = fs.readFileSync(`${OUT}saves_a/${code}.save.json`, 'utf8');
  const save = JSON.parse(require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString('utf8'));
  check('코인 저장', save.adventure.coins === 321, String(save.adventure.coins));
  const ctx2 = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const P = await ctx2.newPage();
  P.on('pageerror', e => errors.push(e.message));
  await P.addInitScript((ls) => { for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
  await P.goto(BASE + `?room=${code}&debug=1&quick=1`); await inGame(P); await sleep(1000);
  s = await st(P);
  check('이어하기: 코인 · 상점 그대로', s.coins === 321 && s.buildings.some(b => b.kind === 'shop' && b.tx === stx && b.progress === 100) && (await txt(P, '#coin-count')) === '321');
  mi = await P.evaluate(() => window.__game.game.scene.getScene('game').shop.merchantInfo());
  check('이어하기: 상인도 그대로', mi.length === 1 && mi[0].ready);

  check('페이지 에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  await browser.close(); server.kill();
  process.exit(fails ? 1 : 0);
})().catch(async (e) => { console.error(e); global.__srv?.kill(); process.exit(1); });
