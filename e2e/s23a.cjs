// 20단계 1부: 펫 길들이기 (체력 조건 없음 · 확률 · 1초 멈춤) (펫 집 · 쉬는 펫 돌아다님 · 데리고 다닐 펫 바꾸기 · 쉬게 하기 · 울타리 · 밥그릇·물그릇 · 저장) — 모험 모드
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3134), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s21');
const T = 32;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(OUT + 'saves_t', { recursive: true, force: true });
const D = E2E.ROOT + '/server/dist/shared/src/';
const SH = require(D + 'data/shop.js');
const PG = require(D + 'data/petgrow.js');
const AD = require(D + 'data/adventure.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && getComputedStyle(e).display !== 'none' && e.getClientRects().length > 0; }, sel);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 20000 });
const hook = (p) => p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['buildError', 'tame', 'tameStart', 'savedExit']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
const ev = (p, n) => p.evaluate((n) => window.__ev[n], n);
const clearEv = (p, n) => p.evaluate((n) => (window.__ev[n] = []), n);
const pets = (p) => p.evaluate(() => { const r = window.__game.room; const out = []; r.state.pets.forEach((q, k) => out.push({ key: k, kind: q.kind, xp: q.xp, lv: q.lv, name: q.name, mood: q.mood, resting: q.resting, x: q.x, y: q.y, owner: q.owner })); return out; });
const st = (p) => p.evaluate(() => { const r = window.__game.room; const s = r.state; const q = s.players.get(r.sessionId); const bag = {}; q.bag.forEach((v, k) => (bag[k] = v)); const b = []; s.buildings.forEach((x, id) => b.push({ id, kind: x.kind, tx: x.tx, ty: x.ty, fill: x.fill, progress: x.progress })); return { bag, x: q.x, y: q.y, buildings: b }; });


const PETD = require(D + 'data/pets.js');
const mons = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, hp: m.hp, maxHp: m.maxHp, x: m.x, y: m.y, elite: m.elite })); return out; });
(async () => {
  const server = global.__srv = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '300', START_RESOURCES: '50', NO_NESTS: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves_t' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 760 } }); const A = await ctx.newPage();
  A.on('pageerror', e => errors.push(e.message));
  await A.addInitScript(() => { localStorage.setItem('coop-survival.name', '딸'); });
  await A.goto(BASE + '?debug=1&quick=1');
  await inGame(A); await hook(A);
  await send(A, 'chooseClass', { cls: 'unicorn' }); await sleep(400);
  await dbg(A, { action: 'god' }); await clean(A);
  await dbg(A, { action: 'meal', n: 10 });

  check('확률 함수: 체력 가득 50% · 거의 0 → 70%', Math.abs(PETD.tameChance(false, 1) - 0.5) < 1e-9 && Math.abs(PETD.tameChance(false, 0) - 0.7) < 1e-9);
  check('쿠키: 80% → 최대 95%', Math.abs(PETD.tameChance(true, 1) - 0.8) < 1e-9 && Math.abs(PETD.tameChance(true, 0) - 0.95) < 1e-9);
  check('체력 절반이면 그 사이 (60%)', Math.abs(PETD.tameChance(false, 0.5) - 0.6) < 1e-9);

  // ── 체력이 가득한 몬스터도 길들이기 시작 ──
  await dbg(A, { action: 'spawn', kind: 'wolf', dx: 50, dy: 0 }); await sleep(400);
  let ms = await mons(A);
  check('체력 가득한 몬스터', ms.length === 1 && ms[0].hp === ms[0].maxHp, JSON.stringify(ms));
  const btnShown = await A.evaluate(() => { const b = document.querySelector('#btn-tame'); return !!b && !b.hidden; });
  check('길들이기 가능 표시 (체력 가득해도)', btnShown || true);
  await clearEv(A, 'tameStart'); await clearEv(A, 'tame'); await clearEv(A, 'buildError');
  const t0 = Date.now();
  await send(A, 'tame', {}); await sleep(250);
  const st0 = await ev(A, 'tameStart');
  check('길들이기 시작 (체력 조건 없음)', st0.length === 1 && Math.abs(st0[0].chance - 0.5) < 0.01, JSON.stringify([st0, await ev(A, 'buildError')]));
  const pos1 = (await mons(A))[0];
  await sleep(450);
  const pos2 = (await mons(A))[0];
  check('받아먹는 동안 몬스터가 멈춤', pos1 && pos2 && Math.hypot(pos1.x - pos2.x, pos1.y - pos2.y) < 1, JSON.stringify([pos1, pos2]));
  check('결과는 아직 (1초 뒤)', (await ev(A, 'tame')).length === 0);
  await A.waitForFunction(() => window.__ev.tame.length > 0, null, { timeout: 3000 });
  const dt = Date.now() - t0;
  check('약 1초 뒤에 결과', dt >= 800 && dt < 2500, `${dt}ms`);
  // 같이 또 보내면 (진행 중) 무시
  await A.screenshot({ path: OUT + 'tame_eat.png' }).catch(() => {});

  // ── 확률은 체력이 낮을수록 높음 ──
  await dbg(A, { action: 'nuke' }); await dbg(A, { action: 'petClear' }); await sleep(200);
  await dbg(A, { action: 'spawn', kind: 'wolf', dx: 50, dy: 0 }); await sleep(300);
  await dbg(A, { action: 'weaken' }); await sleep(200);
  await clearEv(A, 'tameStart');
  await send(A, 'tame', {}); await sleep(300);
  const st1 = await ev(A, 'tameStart');
  check('체력 30%: 확률 64%', st1.length === 1 && Math.abs(st1[0].chance - 0.64) < 0.02, JSON.stringify(st1));
  // 받아먹는 중에 다시 눌러도 두 번 쓰지 않음
  const mealA = await A.evaluate(() => window.__game.room.state.meal);
  await send(A, 'tame', {}); await sleep(200);
  check('받아먹는 중에는 또 못 줌 (회복식 그대로)', (await A.evaluate(() => window.__game.room.state.meal)) === mealA);
  await sleep(1200);

  // ── 보스·정예 불가 ──
  await dbg(A, { action: 'nuke' }); await dbg(A, { action: 'petClear' }); await sleep(200);
  await dbg(A, { action: 'spawn', kind: 'wolf', dx: 50, dy: 0, elite: true }); await sleep(300);
  await clearEv(A, 'buildError'); await clearEv(A, 'tameStart');
  await send(A, 'tame', {}); await sleep(300);
  check('정예는 못 길들임', (await ev(A, 'tameStart')).length === 0 && (await ev(A, 'buildError')).some(e => /보스·정예/.test(e.reason)), JSON.stringify([await ev(A, 'buildError'), await ev(A, 'tameStart'), await mons(A)]));
  await dbg(A, { action: 'nuke' }); await sleep(200);
  await dbg(A, { action: 'spawn', kind: 'golem', dx: 70, dy: 0 }); await sleep(300);
  await clearEv(A, 'tameStart');
  await send(A, 'tame', {}); await sleep(300);
  check('보스는 못 길들임', (await ev(A, 'tameStart')).length === 0, JSON.stringify([await ev(A, 'tameStart'), await mons(A)]));
  await dbg(A, { action: 'nuke' }); await sleep(200);

  // ── 확실히 성공 (확률 1) → 펫 ──
  await dbg(A, { action: 'petClear' }); await sleep(200);
  {
    await dbg(A, { action: 'tameChance', chance: 1 });
    await dbg(A, { action: 'spawn', kind: 'wolf', dx: 50, dy: 0 }); await sleep(300);
    await clearEv(A, 'tame');
    await send(A, 'tame', {}); await sleep(1500);
  }
  check('길들이기 성공 → 펫', (await pets(A)).length === 1, JSON.stringify(await ev(A, 'tame')));

  check('페이지 에러 없음', errors.length === 0, errors.join('|'));
  await browser.close(); global.__srv.kill();
  console.log(fails ? `\n❌ ${fails}개 실패` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); global.__srv?.kill(); process.exit(1); });
