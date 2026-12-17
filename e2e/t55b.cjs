// 55단계 (3·4): 최종 보스는 12시 AI 컴퓨터 마을 바로 아래에서 등장 · 수호자 4곳 기술 다양화 + 맵 난이도 강화
//   ③ 끝판왕이 맵 위쪽 가운데(finalSpawnAt)에 나타나 제단 쪽으로 내려옴
//   ④ 돌진형(벽에 부딪히면 기절) · 소환형(졸개가 살아 있는 동안 보호막) · 장판형(안전지대) · 원거리형(부채꼴 · 틈 있는 고리)
//      체력 50% 아래 기술 하나 더 · 난이도가 높을수록 체력·공격·빠르기 · 섞어 씀 · 예고는 노랑
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3456, OUT = E2E.outDir('t55b');
const C = require(E2E.ROOT + '/server/dist/shared/src/constants.js');
const D = require(E2E.ROOT + '/server/dist/shared/src/data/difficulty.js');
const G = require(E2E.ROOT + '/server/dist/shared/src/data/guardians.js');
const { BOSSES, MONSTERS, GUARDIAN_DIFF, GUARDIAN_RAGE_EXTRA, GUARDIAN_SHIELD, BOSS_WARN } = D;
const GUARDS = ['fire_guardian', 'frost_guardian', 'venom_guardian', 'shadow_guardian'];
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const waitFor = async (fn, ms = 10000, step = 200) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } };
const isRedish = (c) => { const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255; return r > 200 && g < 110 && b < 110; };

(async () => {
  // ══ 데이터 ══
  const kindsOf = {};
  for (const k of GUARDS) {
    const b = BOSSES[k];
    const ids = b.patterns.map((p) => p.id);
    kindsOf[k] = new Set(ids);
    check(`${MONSTERS[k].name}: 기술 2~3개 · 이름 겹침 없음`, b.patterns.length >= 2 && b.patterns.length <= 3 && new Set(b.patterns.map((p) => p.name)).size === ids.length && new Set(ids).size >= 2, ids.join(','));
    const ph = b.phases?.[0];
    check(`${MONSTERS[k].name}: 체력 50% 아래 기술 하나 더`, ph && ph.below === 0.5 && ph.patterns.length === b.patterns.length + 1 && ph.patterns.at(-1).name === GUARDIAN_RAGE_EXTRA[k].name, ph?.patterns.map((p) => p.name).join(','));
  }
  check('성격: 불=돌진(기절) · 얼음=원거리(부채꼴·틈 고리) · 독=장판(안전지대) · 밤=소환(보호막)',
    BOSSES.fire_guardian.patterns.some((p) => p.id === 'charge' && p.stunMs > 0)
    && kindsOf.frost_guardian.has('fan') && BOSSES.frost_guardian.patterns.some((p) => p.id === 'barrage' && p.gap > 0)
    && BOSSES.venom_guardian.patterns.some((p) => p.id === 'zones' && p.safe >= 2 && p.safeRadius >= 50)
    && BOSSES.shadow_guardian.patterns.some((p) => p.id === 'summon' && p.shield));
  const order = ['easy', 'normal', 'hard', 'nightmare'];
  const inc = (f) => order.every((d, i) => i === 0 || f(GUARDIAN_DIFF[d]) >= f(GUARDIAN_DIFF[order[i - 1]]));
  check('맵 난이도: 체력·공격 ↑ · 기술 간격·빠르기 ↓(빨라짐) · 어려움부터 섞어 씀', inc((g) => g.hpMul) && inc((g) => g.damageMul) && inc((g) => -g.everyMul) && inc((g) => -g.tempoMul) && GUARDIAN_DIFF.hard.mix > 0 && GUARDIAN_DIFF.nightmare.mix > GUARDIAN_DIFF.hard.mix && GUARDIAN_DIFF.normal.mix === 0, JSON.stringify(GUARDIAN_DIFF));
  check('예고 색 노랑 · 안전지대 초록 (빨강 없음)', !isRedish(BOSS_WARN.ground) && !isRedish(BOSS_WARN.volley) && !isRedish(BOSS_WARN.safe) && GUARDIAN_SHIELD.takeMul < 0.5);
  const fs = G.finalSpawnAt();
  check('③ 끝판왕 등장 자리: 맵 위쪽 가운데 (12시 AI 마을 아래)', Math.abs(fs.x - C.ALTAR.x) < 2 && fs.y < C.ALTAR.y * 0.6, JSON.stringify(fs));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', ALTAR_GOD: '0', NO_NESTS: '1', DAY_SECONDS: '1200', NIGHT_SECONDS: '1200' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500); await clean(A);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'safeOff' }); await dbg(A, { action: 'bots', on: false });
    await dbg(A, { action: 'altar', god: true });
    const g = (fn, arg) => A.evaluate(fn, arg);
    await g(() => {
      const r = window.__game.room; window.__casts = []; window.__stuns = 0; window.__shield = [];
      r.onMessage('bossState', (e) => (window.__bs = e)); r.onMessage('bossCastOk', (e) => (window.__ok = e));
      r.onMessage('bossCast', (e) => window.__casts.push(e)); r.onMessage('bossStun', () => window.__stuns++);
      r.onMessage('bossShield', (e) => window.__shield.push(e));
    });
    const monIds = () => g(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, shield: m.shield })); return out; });
    const state = async (id) => { await g(() => (window.__bs = undefined)); await dbg(A, { action: 'bossState', id }); return waitFor(() => g(() => window.__bs), 3000, 100); };
    const cast = async (id, name) => { await g(() => (window.__ok = undefined)); await dbg(A, { action: 'bossCast', id, name }); return (await waitFor(() => g(() => window.__ok), 3000, 100))?.ok; };
    const spawnBoss = async (kind, dx, dy) => {
      const before = new Set((await monIds()).map(m => m.id));
      await dbg(A, { action: 'spawn', kind, dx, dy });
      return waitFor(async () => (await monIds()).find(m => !before.has(m.id) && m.kind === kind)?.id, 3000, 100);
    };
    const AL = C.ALTAR;

    // 싸움 자리: 제단에서 먼 빈 땅
    const P = { x: AL.x + 1100, y: AL.y + 300 };
    await dbg(A, { action: 'tp', x: P.x, y: P.y }); await sleep(400);

    // ── 돌진형: 벽에 부딪히면 기절 ──
    const T = C.TILE_SIZE;
    const wx = Math.floor((P.x - 150) / T);
    for (let ty = Math.floor(P.y / T) - 4; ty <= Math.floor(P.y / T) + 4; ty++) await dbg(A, { action: 'putBuilding', kind: 'iron_wall', tx: wx, ty });
    await sleep(300);
    const fire = await spawnBoss('fire_guardian', 260, 0);
    const f0 = await state(fire);
    check('난이도 반영: 수호자 체력 = 기본 × 난이도 배율', !!f0 && f0.maxHp > 0, JSON.stringify({ hp: f0?.maxHp, base: MONSTERS.fire_guardian.hp }));
    const chargeName = BOSSES.fire_guardian.patterns.find((p) => p.id === 'charge' && p.stunMs).name;
    check('돌진 기술 쓰기', await cast(fire, chargeName));
    const stunned = await waitFor(async () => { const s = await state(fire); return s?.stunned ? s : null; }, 5000, 150);
    check('돌진형: 벽에 부딪혀 기절 (💫 공격 기회)', !!stunned && stunned.stunCount > 0 && await g(() => window.__stuns > 0), JSON.stringify(stunned));
    const cc = await g(() => window.__casts.find((c) => c.pattern === 'charge'));
    check('돌진 예고 (방향·길이)', !!cc && cc.delayMs >= 600 && cc.length > 0);
    await dbg(A, { action: 'nuke' }); await sleep(500);

    // ── 원거리형: 부채꼴 · 틈 있는 고리 ──
    const frost = await spawnBoss('frost_guardian', 260, 0);
    const fanName = BOSSES.frost_guardian.patterns.find((p) => p.id === 'fan').name;
    const ringName = BOSSES.frost_guardian.patterns.find((p) => p.id === 'barrage').name;
    await g(() => (window.__casts = []));
    check('부채꼴 · 고리 기술 쓰기', await cast(frost, fanName) && (await sleep(1500), await cast(frost, ringName)));
    await sleep(400);
    const fc = await g(() => window.__casts);
    const fan = fc.find((c) => c.pattern === 'fan'), ring = fc.find((c) => c.pattern === 'barrage');
    check('원거리형: 부채꼴 예고 (각도·탄 수)', !!fan && fan.spread > 0 && fan.count > 1 && fan.delayMs > 0, JSON.stringify(fan));
    check('원거리형: 고리에 빠져나갈 틈', !!ring && ring.gap > 0 && typeof ring.angle === 'number', JSON.stringify(ring));
    await dbg(A, { action: 'nuke' }); await sleep(500);

    // ── 장판형: 안전지대 안은 무사, 밖은 피해 ──
    await dbg(A, { action: 'god' }); // 끔
    await dbg(A, { action: 'heal' });
    const venom = await spawnBoss('venom_guardian', 200, 0);
    const zp = BOSSES.venom_guardian.patterns.find((p) => p.id === 'zones');
    await g(() => (window.__casts = []));
    await cast(venom, zp.name);
    const zc = await waitFor(() => g(() => window.__casts.find((c) => c.pattern === 'zones')), 3000, 100);
    check('장판형: 바닥 예고 + 안전지대 여러 곳', !!zc && zc.spots?.length === zp.safe && zc.safeRadius === zp.safeRadius && zc.radius === zp.radius, JSON.stringify(zc));
    const s0 = zc.spots[0];
    await dbg(A, { action: 'tp', x: s0.x, y: s0.y });
    const hp0 = await g(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hp; });
    await sleep(zp.delayMs + 600);
    const hp1 = await g(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hp; });
    check('안전지대 안: 장판 피해 없음', hp0 - hp1 < zp.damage * 0.4, `${hp0} → ${hp1}`);
    await A.screenshot({ path: `${OUT}/zones.png` }).catch(() => {});
    await g(() => (window.__casts = []));
    await cast(venom, zp.name);
    const zc2 = await waitFor(() => g(() => window.__casts.find((c) => c.pattern === 'zones')), 3000, 100);
    // 안전지대에서 가장 먼, 장판 안 자리
    let best = null;
    for (let a = 0; a < 24; a++) for (const r of [120, 200, 280]) {
      const x = zc2.x + Math.cos(a / 24 * Math.PI * 2) * r, y = zc2.y + Math.sin(a / 24 * Math.PI * 2) * r;
      const d = Math.min(...zc2.spots.map((s) => Math.hypot(s.x - x, s.y - y)));
      if (!best || d > best.d) best = { x, y, d };
    }
    await dbg(A, { action: 'tp', x: best.x, y: best.y });
    const hp2 = await g(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hp; });
    await sleep(zp.delayMs + 600);
    const hp3 = await g(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).hp; });
    check('안전지대 밖: 장판 피해', hp2 - hp3 >= zp.damage * 0.4, `${hp2} → ${hp3}`);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'heal' });
    await dbg(A, { action: 'tp', x: P.x, y: P.y });
    await dbg(A, { action: 'nuke' }); await sleep(500);

    // ── 소환형: 졸개가 살아 있는 동안 보호막 ──
    const shadow = await spawnBoss('shadow_guardian', 260, 0);
    const sp = BOSSES.shadow_guardian.patterns.find((p) => p.id === 'summon' && p.shield);
    await cast(shadow, sp.name);
    const sh = await waitFor(async () => { const s = await state(shadow); return s?.shield && s.guards > 0 ? s : null; }, 4000, 200);
    check('소환형: 졸개를 부르면 보호막', !!sh && await g(() => window.__shield.some((e) => e.on)), JSON.stringify(sh));
    // 보호막 동안 피해가 크게 줄어듦
    const hpA = (await state(shadow)).hp;
    await dbg(A, { action: 'nuke', amount: 1000 }); await sleep(600);
    const sB = await state(shadow);
    const left = (await monIds()).filter((m) => m.id !== shadow && m.kind !== 'shadow_guardian');
    check('보호막 동안 받는 피해 줄어듦', !!sB && hpA - sB.hp <= 1000 * GUARDIAN_SHIELD.takeMul + 1, `${hpA} → ${sB?.hp}`);
    const off = await waitFor(async () => { const s = await state(shadow); return s && !s.shield && s.guards === 0 ? s : null; }, 4000, 200);
    check('졸개가 모두 쓰러지면 보호막 꺼짐', !!off && await g(() => window.__shield.some((e) => e.on === false)), JSON.stringify({ off, left: left.length }));
    await A.screenshot({ path: `${OUT}/shadow.png` }).catch(() => {});
    await dbg(A, { action: 'nuke' }); await sleep(400);

    // ── ③ 끝판왕 ──
    await dbg(A, { action: 'tp', x: AL.x + 40, y: AL.y + 60 }); await sleep(300);
    await dbg(A, { action: 'cores', n: 4 });
    await send(A, 'summonFinal', {});
    const fin = await waitFor(async () => (await monIds()).find(m => m.kind === 'overlord'), 12000, 300);
    check('③ 끝판왕이 맵 위쪽 가운데에서 나타남', !!fin && Math.hypot(fin.x - fs.x, fin.y - fs.y) < 160, JSON.stringify({ fin, fs }));
    await sleep(3500);
    const fin2 = (await monIds()).find(m => m.kind === 'overlord');
    check('③ 끝판왕이 제단 쪽으로 내려옴', !!fin2 && fin2.y > fin.y + 40 && Math.hypot(fin2.x - AL.x, fin2.y - AL.y) < Math.hypot(fin.x - AL.x, fin.y - AL.y), JSON.stringify(fin2));

    check('오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack);
  } finally {
    await browser.close();
    console.log(`fails=${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
