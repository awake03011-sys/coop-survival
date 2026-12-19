// 60단계: 30일 히든 보스 직업 균형
//   ② 별 사냥 노포: 용이 있을 때만 짓기 목록에 · 건설가 반값 · 2배 빠르게 · 머리를 자동으로 쏨 (기본 약함)
//      · 별가루를 넣으면 넣은 만큼 큰 화살 (1개 = 2.5%) · 용의 공격에 부서짐 · 용이 사라지면 같이 사라짐
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3601), OUT = E2E.outDir('t60b');
const KEY = 'k' + crypto.randomBytes(12).toString('hex');
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const SD = require(D + 'skyDragon.js');
const { SKY } = SD;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const info = async (p, m = {}) => { await p.evaluate(() => (window.__si = null)); await dbg(p, { action: 'sky', ...m }); await sleep(300); return p.evaluate(() => window.__si); };
const msgs = (p, t) => p.evaluate((t) => window.__m.filter(m => m.t === t).map(m => ({ ...m.e, at: m.at })), t);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, dust: q.starDust }; });
const attack = async (p) => { await send(p, 'attack', {}); await sleep(700); };
const waitFor = async (fn, ms = 8000, step = 150) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(step); } return false; };
const errors = [];

async function open(browser, name, url, cls) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript((name) => {
    if (sessionStorage.getItem('__init')) return;
    sessionStorage.setItem('__init', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
  }, name);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__m = []; window.__si = null;
    const r = window.__game.room;
    for (const t of ['skyCast', 'skyPaw', 'skyDust', 'skyDustHit', 'skyDustGot', 'skyThrow', 'adminResult', 'skyHint', 'skyLoad', 'skyBolt', 'skyBallistaGone', 'buildError'])
      r.onMessage(t, (e) => window.__m.push({ t, e, at: performance.now() }));
    r.onMessage('skyInfo', (e) => (window.__si = e));
  });
  await send(p, 'chooseClass', { cls }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  return p;
}


const BAL = 'sky_ballista';
const stockOf = (p) => p.evaluate(() => { const s = window.__game.room.state; return { wood: s.wood, stone: s.stone }; });
const balls = (p) => p.evaluate(() => [...window.__game.room.state.buildings.entries()].filter(([, b]) => b.kind === 'sky_ballista').map(([id, b]) => ({ id, tx: b.tx, ty: b.ty, hp: b.hp, max: b.maxHp, progress: b.progress, owner: b.owner })));
const hkKinds = (p) => p.evaluate(() => { const c = window.__game.game.scene.getScene('game').controls; c.openHotkeyMenu('advanced'); const k = [...document.querySelectorAll('[data-kind]')].filter(b => b.closest('.hk-grid')).map(b => b.dataset.kind); c.closeHotkeyMenu(); return k; });
const T = 32;

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    const BD = require(D + 'buildings.js');
    const def = BD.BUILDINGS[BAL];
    check('② 별 사냥 노포 데이터: 용이 있을 때만 · 건설가 반값 · 2배 빠르게 · 1개 = 2.5%', def.skyOnly && BD.SKY_BUILD.builderCostMul === 0.5 && BD.SKY_BUILD.builderSpeedMul === 2 && SKY.ballista.dustFrac === 0.025 && SKY.ballista.baseFrac < SKY.ballista.dustFrac / 5);
    check('② 평소 짓기 목록에는 없음', !BD.buildingsIn('trap', false, 'builder').includes(BAL) && BD.buildingsIn('trap', false, 'builder', true).includes(BAL));

    const A = await open(browser, '노포전사', URL, 'warrior');
    const code = await A.evaluate(() => window.__game.room.roomId);
    const B = await open(browser, '노포목수', `${URL}&room=${code}`, 'builder');
    await dbg(A, { action: 'give', res: { wood: 600, stone: 600, iron: 200 } });
    await sleep(300);
    // 용이 없으면 못 지음 · 단축키 메뉴에도 없음
    let b = await me(B);
    const btx = Math.floor(b.x / T) + 2, bty = Math.floor(b.y / T);
    check('② 용이 없으면 단축키 메뉴에 없음', !(await hkKinds(B)).includes(BAL));
    await send(B, 'build', { kind: BAL, tx: btx, ty: bty }); await sleep(400);
    const err = (await msgs(B, 'buildError')).slice(-1)[0];
    check('② 용이 없으면 못 지음 (안내)', (await balls(B)).length === 0 && !!err && err.reason.includes('용이 나와 있을 때만'), err && err.reason);

    await info(A, { spawn: 1, quick: true });
    await waitFor(async () => (await A.evaluate(() => window.__game.room.state.run.sky.stage)) === 2, 6000);
    let si = await info(A, { hold: true });
    await dbg(A, { action: 'god' }); await dbg(B, { action: 'god' });
    await sleep(600);
    check('② 용이 나오면 단축키 메뉴 · 짓기 목록에 생김', (await hkKinds(B)).includes(BAL) && await B.evaluate(() => { const c = window.__game.game.scene.getScene('game').controls; c.setCategory('trap'); return c.kindsInCategory.includes('sky_ballista'); }));

    // 건설가: 반값 · 2배 빠르게 / 전사: 그대로
    let s0 = await stockOf(A);
    await send(B, 'build', { kind: BAL, tx: btx, ty: bty }); await sleep(400);
    let s1 = await stockOf(A);
    let a = await me(A);
    const atx = Math.floor(a.x / T) - 2, aty = Math.floor(a.y / T) + 2;
    await send(A, 'build', { kind: BAL, tx: atx, ty: aty }); await sleep(400);
    let s2 = await stockOf(A);
    const costB = [s0.wood - s1.wood, s0.stone - s1.stone], costA = [s1.wood - s2.wood, s1.stone - s2.stone];
    check('② 건설가는 반값 · 다른 직업도 지음 (값 그대로)', costB[0] === 15 && costB[1] === 10 && costA[0] === 30 && costA[1] === 20, `건설가 ${costB} · 전사 ${costA}`);
    await sleep(1500);
    let L = await balls(A);
    const pB = L.find(x => x.tx === btx)?.progress ?? 0, pA = L.find(x => x.tx === atx)?.progress ?? 0;
    check('② 건설가는 2배 빠르게 지음', L.length === 2 && pB > pA * 1.6 && pB < 100, `건설가 ${pB}% · 전사 ${pA}%`);
    await B.screenshot({ path: OUT + 'building.png' });
    await dbg(A, { action: 'finishBuilds' }); await sleep(400);
    L = await balls(A);
    check('② 다 지음', L.length === 2 && L.every(x => x.progress === 100));

    // 기본 화살 (약함) · 머리를 자동으로 겨눔
    await sleep(3600);
    si = await info(A);
    const bolts0 = await msgs(A, 'skyBolt');
    const baseWant = Math.round(si.max * SKY.ballista.baseFrac);
    check('② 별가루 없이는 약한 기본 화살 (자동으로 머리)', bolts0.length >= 2 && bolts0.every(e => e.n === 0 && e.dealt === baseWant && Math.abs(e.tx - si.head.x) < 400), `${bolts0.length}발 ${JSON.stringify(bolts0[0])} want ${baseWant}`);
    if (bolts0.length >= 3) {
      const byB = bolts0.filter(e => e.b === bolts0[0].b);
      check('② 기본 화살 간격 약 2.5초', byB.length < 2 || byB[1].at - byB[0].at > SKY.ballista.cooldownMs - 600, JSON.stringify(byB.map(e => Math.round(e.at))));
    }

    // 별가루 넣기 → 넣은 만큼 큰 화살
    const bb = L.find(x => x.tx === btx);
    await dbg(A, { action: 'tp', x: (bb.tx + 0.5) * T, y: (bb.ty + 1.5) * T + 6 }); await sleep(500);
    await info(A, { carry: 3 });
    const hp0 = (await info(A)).hp;
    const nb = (await msgs(A, 'skyBolt')).length;
    await attack(A);
    await waitFor(async () => (await msgs(A, 'skyBolt')).slice(nb).some(e => e.n > 0), 3000, 100);
    const ld = (await msgs(A, 'skyLoad')).slice(-1)[0];
    const big = (await msgs(A, 'skyBolt')).slice(nb).find(e => e.n > 0);
    const bigWant = Math.round(si.max * SKY.ballista.dustFrac * 3);
    a = await me(A);
    check('② 별가루를 든 채 노포 가까이서 공격 = 넣기', !!ld && ld.n === 3 && ld.b === bb.id && a.dust === 0, JSON.stringify(ld));
    check('② 넣은 만큼 큰 화살 (3개 = 머리 최대 체력의 7.5%)', !!big && big.n === 3 && big.dealt === bigWant && hp0 - (await info(A)).hp >= bigWant, `${JSON.stringify(big)} want ${bigWant}`);
    await A.screenshot({ path: OUT + 'bolt.png' });

    // 용의 공격에 부서짐 (앞발이 노포 옆 나를 내려침)
    const ab = L.find(x => x.tx === atx);
    await dbg(A, { action: 'tp', x: (ab.tx + 0.5) * T, y: (ab.ty + 1.5) * T + 4 }); await sleep(600);
    const hpB0 = (await balls(A)).find(x => x.id === ab.id).hp;
    for (let k = 0; k < 3; k++) {
      const p0 = (await msgs(A, 'skyPaw')).length;
      await info(A, { cast: 'paws' });
      await waitFor(async () => (await msgs(A, 'skyPaw')).length > p0, 6000, 100);
      await waitFor(async () => (await info(A)).tracks.length === 0, 12000, 400);
      if (!(await balls(A)).some(x => x.id === ab.id)) break;
    }
    const after = (await balls(A)).find(x => x.id === ab.id);
    check('② 노포도 용의 공격에 부서짐', !after || after.hp < hpB0, after ? `${hpB0}→${after.hp}` : '부서짐');

    // 용이 사라지면 노포도 사라짐 (하나 새로 짓고)
    b = await me(B);
    await send(B, 'build', { kind: BAL, tx: Math.floor(b.x / T), ty: Math.floor(b.y / T) + 2 }); await sleep(400);
    await dbg(A, { action: 'finishBuilds' }); await sleep(400);
    const nBefore = (await balls(A)).length;
    await info(A, { reset: true });
    await sleep(800);
    check('② 용이 사라지면 노포도 사라짐', nBefore >= 1 && (await balls(A)).length === 0 && (await msgs(A, 'skyBallistaGone')).length >= 1, `${nBefore} → ${(await balls(A)).length}`);
    await sleep(300);
    check('② 용이 사라지면 짓기 목록에서도 빠짐', !(await hkKinds(B)).includes(BAL));

    check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
