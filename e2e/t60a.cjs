// 60단계: 30일 히든 보스 직업 균형
//   ① 별가루: 앞발 자국 · 별똥 자리에 생김 · 누구나 캠 (채집가 2배 빠르고 2배 많이) · 최대 5개
//      · 머리 아래 빛나는 원 안에서 던지면 머리에 큰 피해 (1개 = 머리 최대 체력의 1.5%) · 앞발에도 던짐
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3600), OUT = E2E.outDir('t60a');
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
    for (const t of ['skyCast', 'skyPaw', 'skyDust', 'skyDustHit', 'skyDustGot', 'skyThrow', 'adminResult', 'skyHint'])
      r.onMessage(t, (e) => window.__m.push({ t, e, at: performance.now() }));
    r.onMessage('skyInfo', (e) => (window.__si = e));
  });
  await send(p, 'chooseClass', { cls }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  return p;
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    const Dd = SKY.dust;
    check('① 별가루 데이터: 몇 초 남음 · 최대 5개 · 1개 = 1.5% · 채집가 2배 빠르고 2배 많이',
      Dd.lifeMs >= 5000 && Dd.lifeMs <= 15000 && Dd.carryMax === 5 && Dd.throwFrac === 0.015 && Dd.gatherWork === 2 * 1 && Dd.gatherYield === 2 && Dd.work === 2);

    const A = await open(browser, '별줍기', URL, 'warrior');
    const code = await A.evaluate(() => window.__game.room.roomId);
    const B = await open(browser, '채집왕', `${URL}&room=${code}`, 'gatherer');
    await info(A, { spawn: 1, quick: true });
    await waitFor(async () => (await A.evaluate(() => window.__game.room.state.run.sky.stage)) === 2, 6000);
    let si = await info(A, { hold: true });
    check('용이 나옴', si.stage === 2 && !!si.circle && Array.isArray(si.dust), JSON.stringify(si.circle));
    await dbg(A, { action: 'god' }); await dbg(B, { action: 'god' });
    await sleep(9000); // 들어온 뒤 무적이 끝날 때까지

    // 두 사람이 멀리 떨어짐 → 원은 둘의 가운데 (둘 다 원 밖)
    const a0 = await me(A);
    await dbg(A, { action: 'tp', x: a0.x - 420, y: a0.y });
    await dbg(B, { action: 'tp', x: a0.x + 420, y: a0.y });
    await sleep(4500);
    let a = await me(A), b = await me(B);
    si = await info(A);
    check('머리 아래 원은 모두의 가운데 · 두 사람은 원 밖', Math.hypot(a.x - si.circle.x, a.y - si.circle.y) > si.circle.r && Math.hypot(b.x - si.circle.x, b.y - si.circle.y) > si.circle.r, JSON.stringify(si.circle));

    // 전사: 두 번 쳐야 1개
    await info(A, { dust: [a.x + 30, a.y] });
    si = await info(A);
    check('① 별가루 놓임 (skyDust 로 화면에도)', si.dust.length === 1 && (await msgs(A, 'skyDust')).some(e => e.list.length === 1));
    await attack(A);
    a = await me(A);
    check('① 전사: 한 번 치면 아직 (skyDustHit)', a.dust === 0 && (await msgs(A, 'skyDustHit')).length === 1);
    await attack(A);
    a = await me(A);
    const gotA = (await msgs(A, 'skyDustGot')).filter(e => e.id === a.id);
    check('① 전사: 두 번 치면 1개', a.dust === 1 && gotA.length === 1 && gotA[0].n === 1 && gotA[0].total === 1, JSON.stringify(gotA));
    si = await info(A);
    check('① 캔 별가루는 사라짐', si.dust.length === 0);

    // 채집가: 한 번에 2개
    await info(B, { dust: [b.x + 30, b.y] });
    await attack(B);
    b = await me(B);
    const gotB = (await msgs(B, 'skyDustGot')).filter(e => e.id === b.id);
    check('① 채집가: 한 번 치면 2개 (2배 빠르고 2배 많이)', b.dust === 2 && gotB.length === 1 && gotB[0].n === 2, JSON.stringify(gotB));

    // 최대 5개: 5개 들면 더 못 캠 · 원 밖이면 못 던짐
    await info(A, { carry: 5 });
    await info(A, { dust: [a.x + 30, a.y] });
    const hp0 = (await info(A)).hp;
    await attack(A); await attack(A); await attack(A);
    a = await me(A); si = await info(A);
    check('① 최대 5개 (더 못 캠) · 원 밖에서는 못 던짐', a.dust === 5 && si.dust.length === 1 && (await msgs(A, 'skyThrow')).length === 0 && si.hp === hp0, `${a.dust} ${si.dust.length}`);
    // 화면: 든 개수
    const ct = await A.evaluate(() => { const t = window.__game.game.scene.getScene('game').skyView.carryText; return t && t.visible ? t.text : ''; });
    check('① 화면에 든 별가루 "✨ 5/5"', ct.includes('5/5'), ct);

    // 원 안에서 던지면 머리에 큰 피해 (5개 = 7.5%)
    si = await info(A);
    await dbg(A, { action: 'tp', x: si.circle.x, y: si.circle.y + 40 });
    await dbg(B, { action: 'tp', x: si.circle.x + 60, y: si.circle.y + 40 });
    await sleep(800);
    const before = await info(A);
    await attack(A);
    a = await me(A);
    const th = (await msgs(A, 'skyThrow')).slice(-1)[0];
    const after = await info(A);
    const want = Math.round(before.max * Dd.throwFrac * 5);
    check('① 원 안에서 던지면 머리에 큰 피해 (5개 = 최대 체력의 7.5%)', !!th && th.part === 'head' && th.n === 5 && th.dealt === want && before.hp - after.hp === want && a.dust === 0,
      `${JSON.stringify(th)} ${before.hp}→${after.hp} want ${want}`);
    await A.screenshot({ path: OUT + 'throw.png' });

    // 앞발에도 던짐 (채집가 2개)
    b = await me(B);
    await info(B, { ground: 'L', x: b.x + 60, y: b.y });
    await sleep(300);
    const pl0 = (await info(B)).paws.L;
    await attack(B);
    b = await me(B);
    const thB = (await msgs(B, 'skyThrow')).filter(e => e.id === b.id).slice(-1)[0];
    const pl1 = (await info(B)).paws.L;
    check('① 땅에 내려온 앞발에도 던짐', !!thB && thB.part === 'L' && thB.n === 2 && thB.dealt > 0 && b.dust === 0, `${JSON.stringify(thB)} ${pl0.hp}→${pl1.hp}`);

    // 앞발이 내려친 자리 · 별똥 자리에 생김
    await waitFor(async () => { const k = await info(A); return k.tracks.length === 0 && !k.paws.L.ground && !k.paws.R.ground; }, 12000, 400);
    let n0 = (await info(A)).dust.length;
    const p0 = (await msgs(A, 'skyPaw')).length;
    await info(A, { cast: 'paws' });
    await waitFor(async () => (await msgs(A, 'skyPaw')).length > p0, 6000, 100);
    await sleep(200);
    si = await info(A);
    const pw = (await msgs(A, 'skyPaw')).slice(-1)[0];
    check('① 앞발이 내려친 자리에 별가루', si.dust.length > n0 && si.dust.some(d => Math.hypot(d[1] - pw.x, d[2] - pw.y) < 120), JSON.stringify(si.dust));
    await waitFor(async () => (await info(A)).tracks.length === 0, 12000, 400);
    let metDust = false;
    for (let k = 0; k < 6 && !metDust; k++) {
      n0 = (await info(A)).dust.length;
      await info(A, { cast: 'meteor' });
      await sleep(SKY.meteor.warnMs + 600);
      metDust = (await info(A)).dust.length > n0;
    }
    check('① 별똥이 떨어진 자리에도 (가끔) 별가루', metDust);
    // 몇 초 뒤 사라짐
    await sleep(Dd.lifeMs + 500);
    si = await info(A);
    check('① 별가루는 몇 초 뒤 사라짐', si.dust.length === 0, JSON.stringify(si.dust));
    await A.screenshot({ path: OUT + 'dust.png' });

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
