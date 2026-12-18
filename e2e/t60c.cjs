// 60단계: 30일 히든 보스 직업 균형
//   ③ 직업별 균형: 채집가 · 건설가는 용에게 주는 피해 ×2 · 혼자일 때 체력 최종 보스의 2배 (여럿은 그대로 5배)
//      · 운영자 [보스] 탭 [별가루 놓기] [노포 바로 짓기]
//   ④ 안내: 용이 처음 나오면 화면 아래 작은 안내 한 번 (다음부터는 안 나옴)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3602), OUT = E2E.outDir('t60c');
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



const T = 32;
const balls = (p) => p.evaluate(() => [...window.__game.room.state.buildings.values()].filter(b => b.kind === 'sky_ballista').map(b => ({ tx: b.tx, ty: b.ty, progress: b.progress })));

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    check('③ 채집가 · 건설가는 용에게 주는 피해 ×2 (다른 직업은 그대로)', SKY.classDamageMul.gatherer === 2 && SKY.classDamageMul.builder === 2 && !SKY.classDamageMul.warrior && !SKY.classDamageMul.hunter);
    check('③ 체력: 혼자 최종 보스의 2배 · 여럿은 5배', SKY.hpMul.solo === 2 && SKY.hpMul.team === 5 && SD.skyHp(1, 1, 1) === Math.round(SKY.baseHp * 2 * require(D + 'difficulty.js').partyBoost(1).hp) && SD.skyHp(2, 1, 1) > SKY.baseHp * 5);

    const A = await open(browser, '균형전사', URL, 'warrior');
    await info(A, { spawn: 1, quick: true });
    await waitFor(async () => (await A.evaluate(() => window.__game.room.state.run.sky.stage)) === 2, 6000);
    let si = await info(A, { hold: true });
    check('③ 혼자일 때 체력 = 최종 보스의 2배 (보통)', si.max === SD.skyHp(1, 1, 1), `${si.max} = ${SD.skyHp(1, 1, 1)}`);
    const HINT = '갈라진 땅에서 별가루를 캐서 던지거나, 별 사냥 노포에 넣어 보세요!';
    // 63단계 안정화: 안내는 등장 연출(화면 시계) 뒤에 나옴 — 테스트 브라우저는 화면이 느려 화면 시계가 늦게 감 → 넉넉히 기다리고,
    // 보이는 순간 바로 위치·색을 잼 (몇 초 뒤 사라지므로)
    let hs = null;
    const hintOk = await waitFor(async () => {
      hs = await A.evaluate((HINT) => { const e = document.getElementById('sky-hint'); if (!e || e.textContent !== HINT) return null; const r = e.getBoundingClientRect(); return { top: r.top, h: innerHeight, color: getComputedStyle(e).color }; }, HINT);
      return !!hs;
    }, 15000, 100);
    if (!hintOk) console.log('  (안내 못 봄: ' + JSON.stringify(await A.evaluate(() => ({ seen: localStorage.getItem('coop-survival.skyHintSeen'), shown: window.__game.game.scene.getScene('game').skyView?.shown, stage: window.__game.room.state.run.sky.stage }))) + ')');
    check('④ 용이 처음 나오면 화면 아래 작은 안내', hintOk && !!hs && hs.top > hs.h * 0.6 && hs.color === 'rgb(255, 243, 176)', JSON.stringify(hs));
    await A.screenshot({ path: OUT + 'hint.png' });
    const code = await A.evaluate(() => window.__game.room.roomId);
    const B = await open(browser, '균형채집', `${URL}&room=${code}`, 'gatherer');
    await dbg(A, { action: 'god' }); await dbg(B, { action: 'god' });
    await sleep(9000); // 들어온 뒤 무적이 끝날 때까지

    // 땅에 내려온 앞발을 똑같이 세 번씩 침: 전사(근접 ×1.5) vs 채집가(근접 ×1 · 용에게 ×2)
    let a = await me(A);
    await info(A, { ground: 'L', x: a.x + 46, y: a.y });
    await sleep(400);
    const hitPaw = async (p) => {
      const h0 = (await info(A)).paws.L.hp;
      for (let i = 0; i < 3; i++) { await send(p, 'attack', { ax: 1, ay: 0 }); await sleep(750); }
      return h0 - (await info(A)).paws.L.hp;
    };
    const dA = await hitPaw(A);
    await dbg(A, { action: 'tp', x: a.x - 300, y: a.y + 200 });
    await dbg(B, { action: 'tp', x: a.x, y: a.y }); await sleep(800);
    const dB = await hitPaw(B);
    const ratio = dB / Math.max(1, dA);
    /* 61단계: 채집가 기본 공격이 새총(9)이 됨 → 9 × 2 = 18 vs 전사 12 × 1.5 = 18 (멀리서 같은 힘) */
    check('③ 채집가는 용에게 피해 ×2 (새총 9 × 2 = 전사 근접 12 × 1.5)', dA > 0 && Math.abs(ratio - (9 * 2) / (12 * 1.5)) < 0.12, `전사 ${dA} · 채집가 ${dB} · ${ratio.toFixed(2)}`);

    // 운영자 [보스] 탭: 별가루 놓기 · 노포 바로 짓기
    await send(A, 'adminLogin', { key: KEY }); await sleep(500);
    const admin = async (m) => { await A.evaluate(() => (window.__m = window.__m.filter(x => x.t !== 'adminResult'))); await send(A, 'admin', m); await waitFor(async () => (await msgs(A, 'adminResult')).length > 0, 3000, 100); return (await msgs(A, 'adminResult'))[0]; };
    const d0 = (await info(A)).dust.length;
    let ar = await admin({ op: 'skyDust' });
    si = await info(A);
    check('③ 운영자 [별가루 놓기] → 내 둘레에 별가루', ar && ar.ok === true && si.dust.length === d0 + 3, JSON.stringify(ar));
    ar = await admin({ op: 'skyBallista' });
    await sleep(300);
    const L = await balls(A);
    check('③ 운영자 [노포 바로 짓기] → 다 지은 노포', ar && ar.ok === true && L.length === 1 && L[0].progress === 100, JSON.stringify(ar));
    await waitFor(async () => (await msgs(A, 'skyBolt')).length > 0, 4000, 200);
    check('③ 바로 지은 노포도 머리를 쏨', (await msgs(A, 'skyBolt')).length > 0);
    await A.evaluate(() => document.getElementById('admin-btn')?.click()); await sleep(300);
    const btns = await A.evaluate(() => [...document.querySelectorAll('button[data-op="skyDust"], button[data-op="skyBallista"]')].map(b => b.textContent.trim()));
    check('③ 운영자 창 [보스] 탭에 시험 버튼 2개', btns.length === 2 && btns[0].includes('별가루 놓기') && btns[1].includes('노포 바로 짓기'), btns.join(','));
    await A.screenshot({ path: OUT + 'admin.png' });
    await A.evaluate(() => document.getElementById('admin-btn')?.click()); await sleep(200);
    // 서버가 다시 확인: 보스가 없으면 거절
    await info(A, { reset: true }); await sleep(400);
    ar = await admin({ op: 'skyDust' });
    const ar2 = await admin({ op: 'skyBallista' });
    check('③ 서버가 다시 확인 (보스가 없으면 거절)', ar && ar.ok === false && ar2 && ar2.ok === false, `${ar && ar.reason} · ${ar2 && ar2.reason}`);
    // ④ 안내는 한 번만: 다시 불러도 안 나옴
    await waitFor(async () => !(await A.evaluate(() => !!document.getElementById('sky-hint'))), 9000, 300);
    await info(A, { spawn: 1, quick: true });
    await waitFor(async () => (await A.evaluate(() => window.__game.room.state.run.sky.stage)) === 2, 6000);
    await sleep(2500);
    check('④ 안내는 처음 한 번만 (다시 나와도 안 보임)', !(await A.evaluate(() => !!document.getElementById('sky-hint'))) && (await A.evaluate(() => localStorage.getItem('coop-survival.skyHintSeen'))) === '1');
    await info(A, { reset: true }); await sleep(300);
    // 운영자가 아니면 거절
    const br = await (async () => { await B.evaluate(() => (window.__m = window.__m.filter(x => x.t !== 'adminResult'))); await send(B, 'admin', { op: 'skyDust' }); await waitFor(async () => (await msgs(B, 'adminResult')).length > 0, 3000, 100); return (await msgs(B, 'adminResult'))[0]; })();
    check('③ 운영자가 아니면 거절', br && br.ok === false, JSON.stringify(br));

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
