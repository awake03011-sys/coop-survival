// 39-3단계: 보스 구역 — 모서리 수호자 · 달님을 구역 밖에서 원거리로 깎는 꼼수 막기
//  · 구역 밖 공격자(화살봇 · 사람 · 포탑)는 피해 0 + 💫 + "너무 멀어서" 알림 (3초에 한 번)
//  · 사람이 구역 안에서 싸우지 않으면 봇은 먼저 때리지 않음
//  · 구역 안 사람 + 봇은 정상 피해 · 보스는 구역 밖 공격자를 쫓아 나가지 않음
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3399), OUT = E2E.outDir('s39z');
const G = require(E2E.ROOT + '/server/dist/shared/src/data/guardians.js');
const A = require(E2E.ROOT + '/server/dist/shared/src/data/adventure.js');
const { NESTS, NEST, BOSS_ZONE } = G;
const progress = JSON.stringify({ version: 1, points: 0, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots: 3 });

(async () => {
  check('데이터: BOSS_ZONE (구역 > 끈 거리, 알림 3초)', BOSS_ZONE && BOSS_ZONE.nestRadius > NEST.leashRadius && BOSS_ZONE.noticeMs === 3000 && BOSS_ZONE.color !== 0xff0000,
    JSON.stringify({ r: BOSS_ZONE?.nestRadius, leash: NEST.leashRadius }));
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (q) => {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((v) => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.progress.v1', v); }, progress);
    await p.goto(`http://localhost:${PORT}/?debug=1&quick=1${q}`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await p.evaluate(() => {
      const r = window.__game.room;
      window.__h = []; window.__zb = []; window.__zi = null; window.__mi = null;
      r.onMessage('monsterHit', (e) => window.__h.push(e));
      r.onMessage('zoneBlocked', (e) => window.__zb.push({ t: Date.now(), ...e }));
      r.onMessage('zoneInfo', (e) => (window.__zi = e));
      r.onMessage('moonInfo', (e) => (window.__mi = e));
    });
    await p.evaluate(() => window.__game.room.send('chooseClass', { cls: 'unicorn' })); await sleep(800);
    await p.evaluate(() => window.__game.room.send('debug', { action: 'god' }));
    return p;
  };
  const dbg = (p, m) => p.evaluate((m) => window.__game.room.send('debug', m), m);
  const monster = (p, kind) => p.evaluate((k) => { let o = null; window.__game.room.state.monsters.forEach((m, id) => { if (m.kind === k) o = { id, x: Math.round(m.x), y: Math.round(m.y), hp: m.hp }; }); return o; }, kind);
  const botId = (p, role) => p.evaluate((role) => { const r = window.__game.room; let o = null; r.state.bots.list.forEach((b, id) => { if (b.role === role && b.owner === r.sessionId) o = id; }); return o; }, role);
  const hitsOn = (p, id) => p.evaluate((id) => window.__h.filter(e => e.id === id), id);
  const zoneInfo = async (p, id) => { await p.evaluate(() => (window.__zi = undefined)); await dbg(p, { action: 'zoneInfo', id }); await p.waitForFunction(() => window.__zi !== undefined, null, { timeout: 3000 }).catch(() => {}); return p.evaluate(() => window.__zi); };
  const sum = (hs) => hs.reduce((a, e) => a + e.damage, 0);
  const bots = (hs) => hs.filter(e => String(e.by).startsWith('bot:'));

  try {
    // ───────────── 생존: 불꽃 둥지 ─────────────
    const P = await open('');
    const n = NESTS[0];
    const boss0 = await monster(P, n.guardian);
    check('생존: 모서리 수호자 있음', !!boss0, JSON.stringify(boss0));
    const id = boss0.id;
    // 버그 수정 확인: 들어올 때 이미 있던 몬스터(처음 3마리, 수호자 포함)도 화면에 그려짐
    await sleep(500);
    const views = await P.evaluate((id) => { const s = window.__game.game.scene.getScene('game'); let miss = 0; window.__game.room.state.monsters.forEach((_m, k) => { if (!s.monsters.has(k)) miss++; }); return { boss: s.monsters.has(id), miss }; }, id);
    check('들어올 때 있던 수호자도 그려짐 (빠진 몬스터 그림 없음)', views.boss && views.miss === 0, JSON.stringify(views));
    const zi0 = await zoneInfo(P, id);
    check('생존: 수호자 구역 = 둥지 중심 · 데이터 반지름', zi0 && zi0.x === n.x && zi0.y === n.y && zi0.r === BOSS_ZONE.nestRadius && zi0.botOk === false, JSON.stringify(zi0));
    const archer = await botId(P, 'archer');
    check('유니콘 개인 화살봇 있음', !!archer, archer);
    const farthest = { d: 0 };
    const watchBoss = async () => { const b = await monster(P, n.guardian); if (b) farthest.d = Math.max(farthest.d, Math.hypot(b.x - n.x, b.y - n.y)); return b; };

    // (1) 사람이 구역 밖 → 화살봇이 구역 안(440)에 있어도 먼저 때리지 않음 (예전: 8초에 15번 · 375 피해)
    await dbg(P, { action: 'tp', x: n.x, y: n.y + 700 }); await sleep(500);
    await dbg(P, { action: 'botGoto', role: 'archer', x: n.x, y: n.y + 440, holdMs: 1, tp: true }); await sleep(1200);
    await P.evaluate(() => (window.__h = []));
    for (let i = 0; i < 8; i++) { await sleep(1000); await watchBoss(); }
    let hs = await hitsOn(P, id);
    check('사람이 구역 밖: 화살봇이 수호자를 먼저 때리지 않음 (8초)', bots(hs).length === 0, `봇 타격 ${bots(hs).length}`);

    // (2) 구역 밖 화살봇이 때림 → 피해 0 + 💫 + 알림
    await dbg(P, { action: 'botGoto', role: 'archer', x: n.x, y: n.y + 700, holdMs: 60000, tp: true }); await sleep(600);
    await P.evaluate(() => { window.__h = []; window.__zb = []; });
    const hp1 = (await monster(P, n.guardian)).hp;
    await dbg(P, { action: 'nuke', id, amount: 50, nest: true, by: archer }); await sleep(500);
    hs = await hitsOn(P, id);
    check('구역 밖 화살봇: 피해 0 (💫 막힘 표시)', hs.length === 1 && hs[0].damage === 0 && hs[0].zone === true && hs[0].blocked === true && (await monster(P, n.guardian)).hp === hp1, JSON.stringify(hs));
    const fx = await P.evaluate(() => window.__game.game.scene.getScene('game').zoneFxCount);
    check('화면: 💫 방어막이 반짝임', fx >= 1, `fx ${fx}`);
    let zb = await P.evaluate(() => window.__zb);
    const toast = await P.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; });
    check('봇 주인에게 "너무 멀어서 닿지 않아요" 알림', zb.length === 1 && /너무 멀어서 닿지 않아요/.test(zb[0].text) && /너무 멀어서/.test(toast), toast);
    // 3초 안에 여러 번 → 알림은 한 번
    for (let i = 0; i < 3; i++) { await dbg(P, { action: 'nuke', id, amount: 50, nest: true, by: archer }); await sleep(500); }
    zb = await P.evaluate(() => window.__zb);
    check('알림은 3초에 한 번만', zb.length === 1, `${zb.length}번`);
    await sleep(2000);
    await dbg(P, { action: 'nuke', id, amount: 50, nest: true, by: archer }); await sleep(500);
    zb = await P.evaluate(() => window.__zb);
    check('3초가 지나면 다시 알림', zb.length === 2, `${zb.length}번`);
    await P.screenshot({ path: OUT + 'blocked.png' });

    // (3) 구역 밖 사람 · 포탑도 피해 0
    await P.evaluate(() => (window.__h = []));
    await dbg(P, { action: 'nuke', id, amount: 50, nest: true, by: await P.evaluate(() => window.__game.room.sessionId) }); await sleep(500);
    hs = await hitsOn(P, id);
    check('구역 밖 사람(700): 피해 0', hs.length === 1 && hs[0].damage === 0 && hs[0].zone === true, JSON.stringify(hs));
    const ttx = Math.floor(n.x / 32), tty = Math.floor((n.y + 720) / 32);
    await dbg(P, { action: 'putBuilding', kind: 'arrow_turret', tx: ttx, ty: tty }); await sleep(500);
    const turret = await P.evaluate(([tx, ty]) => { let o = null; window.__game.room.state.buildings.forEach((b, id) => { if (b.tx === tx && b.ty === ty) o = id; }); return o; }, [ttx, tty]);
    await P.evaluate(() => (window.__h = []));
    await dbg(P, { action: 'nuke', id, amount: 50, nest: true, by: turret }); await sleep(500);
    hs = await hitsOn(P, id);
    check('구역 밖 포탑: 피해 0', !!turret && hs.length === 1 && hs[0].damage === 0 && hs[0].zone === true, `${turret} ${JSON.stringify(hs)}`);
    await watchBoss();
    check('구역 밖에서 맞아도 수호자는 쫓아 나가지 않음 (끈 거리 안)', farthest.d <= NEST.leashRadius, `둥지에서 최대 ${Math.round(farthest.d)} ≤ ${NEST.leashRadius}`);

    // (4) 사람이 구역 안에서 싸움 → 정상 피해, 봇도 도움
    await dbg(P, { action: 'tp', x: n.x, y: n.y + 300 }); await sleep(500);
    await P.evaluate(() => (window.__h = []));
    const me = await P.evaluate(() => window.__game.room.sessionId);
    // 66단계: 62단계부터 수호자가 하늘로 뛰어오른 동안(air)은 누구의 공격도 안 맞음 → 내려올 때까지 몇 번 더 때려 봄
    for (let i = 0; i < 8; i++) {
      await P.evaluate(() => (window.__h = []));
      await dbg(P, { action: 'nuke', id, amount: 20, nest: true, by: me }); await sleep(400);
      hs = await hitsOn(P, id);
      if (!(hs[0] && hs[0].gim === 'air')) break;
      await sleep(600);
    }
    check('구역 안 사람: 정상 피해', hs.length >= 1 && hs[0].damage > 0 && !hs[0].zone, JSON.stringify(hs[0]));
    const zi1 = await zoneInfo(P, id);
    check('사람이 구역 안에서 싸우면 봇이 도와도 됨', zi1?.botOk === true, JSON.stringify(zi1));
    await dbg(P, { action: 'botGoto', role: 'archer', x: n.x + 60, y: n.y + 380, holdMs: 1, tp: true });
    await P.evaluate(() => (window.__h = []));
    for (let i = 0; i < 5; i++) { await dbg(P, { action: 'nuke', id, amount: 5, nest: true, by: me }); await sleep(2000); }
    // 66단계: 62단계부터 화살봇은 수호자 곁 졸개·화로를 먼저 쏨 → 수호자만이 아니라 구역 안 모든 몬스터에 준 봇 피해를 봄
    hs = await P.evaluate(() => window.__h);
    const bh = bots(hs);
    check('구역 안 사람 + 봇: 봇도 정상 피해', bh.length > 0 && sum(bh) > 0 && bh.every(e => !e.zone), `봇 타격 ${bh.length} · 피해 ${sum(bh)}`);
    // 사람이 싸우는 중이라도 구역 밖 봇은 피해 0
    await dbg(P, { action: 'botGoto', role: 'archer', x: n.x, y: n.y + 700, holdMs: 60000, tp: true }); await sleep(500);
    // 봇 순간이동은 봇 판단 틱에 적용됨 — 정말 구역 밖(700)에 있을 때 때려 봄 (예전엔 가끔 아직 안쪽에서 때려서 실패)
    await P.waitForFunction(([nx, ny]) => { const r = window.__game.room; let ok = false; r.state.bots.list.forEach((b) => { if (b.role === 'archer' && b.owner === r.sessionId && Math.hypot(b.x - nx, b.y - ny) > 650) ok = true; }); return ok; }, [n.x, n.y], { timeout: 15000 }).catch(() => {});
    await sleep(300);
    // 66단계: 0.4초 사이 봇이 안쪽에서 쏜 화살(피해 5)이 늦게 닿는 때가 있어서, 운영자 타격(50)만 봄 — 50 짜리가 들어가면 실패
    await P.evaluate(() => (window.__h = []));
    await dbg(P, { action: 'nuke', id, amount: 50, nest: true, by: archer }); await sleep(400);
    hs = (await hitsOn(P, id)).filter(e => e.by === archer);
    check('사람이 싸우는 중이어도 구역 밖 봇은 피해 0', hs.some(e => e.damage === 0 && e.zone) && !hs.some(e => e.damage >= 20), JSON.stringify(hs));
    // 구역 경계 그림 (화면을 조금 멀리)
    await P.evaluate(() => { const s = window.__game.game.scene.getScene('game'); s.cameras.main.setZoom(0.55); });
    await sleep(500);
    await P.screenshot({ path: OUT + 'zone_ring.png' });
    await P.context().close();

    // ───────────── 모험: 잠꾸러기 달님 ─────────────
    const M = await open('&adv=1');
    await dbg(M, { action: 'moonInfo' }); await sleep(500);
    const mi = await M.evaluate(() => window.__mi);
    const ar = A.LAIR.arenaTiles * 32;
    await dbg(M, { action: 'tp', x: mi.lairX, y: mi.lairY + 520 }); await sleep(3000);
    const moon = await monster(M, 'moon');
    check('모험: 달님 있음', !!moon, JSON.stringify(moon));
    const zm = await zoneInfo(M, moon.id);
    check('모험: 달님 구역 = 둥지 빈 터', zm && Math.round(zm.r) === ar && Math.abs(zm.x - mi.lairX) < 1 && Math.abs(zm.y - mi.lairY) < 1, JSON.stringify(zm));
    const mArcher = await botId(M, 'archer');
    // 사람 · 봇 모두 구역 밖 (예전: 10초에 봇 24번 · 526 피해)
    await dbg(M, { action: 'tp', x: mi.lairX, y: mi.lairY + 760 });
    for (const role of ['archer', 'guard']) await dbg(M, { action: 'botGoto', role, x: mi.lairX + 20, y: mi.lairY + 740, holdMs: 1, tp: true });
    await sleep(1200); await M.evaluate(() => (window.__h = []));
    await sleep(8000);
    hs = await hitsOn(M, moon.id);
    check('모험: 사람이 구역 밖이면 봇이 달님을 깎지 못함 (8초)', sum(bots(hs)) === 0, `봇 타격 ${bots(hs).length} · 피해 ${sum(bots(hs))}`);
    await dbg(M, { action: 'botGoto', role: 'archer', x: mi.lairX, y: mi.lairY + 760, holdMs: 60000, tp: true }); await sleep(500);
    await M.evaluate(() => (window.__h = []));
    await dbg(M, { action: 'nuke', id: moon.id, amount: 50, by: mArcher }); await sleep(400);
    hs = await hitsOn(M, moon.id);
    check('모험: 구역 밖 화살봇 피해 0', hs.length === 1 && hs[0].damage === 0 && hs[0].zone === true, JSON.stringify(hs));
    // 구역 안 사람 + 봇
    await dbg(M, { action: 'tp', x: mi.lairX, y: mi.lairY + 300 }); await sleep(500);
    const mme = await M.evaluate(() => window.__game.room.sessionId);
    await M.evaluate(() => (window.__h = []));
    await dbg(M, { action: 'nuke', id: moon.id, amount: 20, by: mme }); await sleep(400);
    hs = await hitsOn(M, moon.id);
    check('모험: 구역 안 사람 정상 피해', hs.length >= 1 && hs[0].damage > 0, JSON.stringify(hs[0]));
    await dbg(M, { action: 'botGoto', role: 'archer', x: mi.lairX + 60, y: mi.lairY + 380, holdMs: 1, tp: true });
    await M.evaluate(() => (window.__h = []));
    for (let i = 0; i < 5; i++) { await dbg(M, { action: 'nuke', id: moon.id, amount: 5, by: mme }); await sleep(2000); }
    hs = await hitsOn(M, moon.id);
    check('모험: 구역 안 사람 + 봇 → 봇도 정상 피해', sum(bots(hs)) > 0, `봇 타격 ${bots(hs).length} · 피해 ${sum(bots(hs))}`);
    await M.evaluate(() => { const s = window.__game.game.scene.getScene('game'); s.cameras.main.setZoom(0.5); });
    await sleep(500);
    await M.screenshot({ path: OUT + 'moon_ring.png' });
    await M.context().close();
  } catch (e) { fails++; console.log('❌ 예외', e.stack || e); }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
