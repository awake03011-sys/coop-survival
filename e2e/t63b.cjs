// 63단계 2: 인원별 세기 — 혼자 ×1.2 · 4명 ×1.3 (2·3명은 그 사이). 몹 수는 그대로 (렉), 체력·공격력만.
//   밤 몹 · 밤 보스 (waveFor) · 수호자·최종 보스 (guardianHp + 공격) · 30일 히든 보스 (skyHp · skyDamageMul)
//   운영자 [몹] 탭 "👥 인원별 세기 보기" (읽기만 — 운영자 사용 표시 안 됨)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const crypto = require('crypto');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3632), BASE = `http://localhost:${PORT}/`;
const KEY = 'k' + crypto.randomBytes(12).toString('hex');
const OUT = E2E.outDir('t63b') + '/';
const D = require(E2E.ROOT + '/server/dist/shared/src/data/difficulty.js');
const S = require(E2E.ROOT + '/server/dist/shared/src/data/skyDragon.js');
const GD = require(E2E.ROOT + '/server/dist/shared/src/data/guardians.js');
const AD = require(E2E.ROOT + '/server/dist/shared/src/data/admin.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const near = (a, b, tol = 0.011) => Math.abs(a / b - 1) <= tol;

async function open(browser, url, errors) {
  const p = await (await browser.newContext({ viewport: { width: 1100, height: 760 } })).newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__ar = null; window.__bi = null;
    const r = window.__game.room;
    r.onMessage('adminResult', (e) => (window.__ar = e));
    r.onMessage('bossInfo', (e) => (window.__bi = e));
  });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await dbg(p, { action: 'god' });
  return p;
}
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 4000 });
  return p.evaluate(() => window.__ar);
}
/** 다음 밤 (startWave 가 지금 인원으로 다시 계산) */
async function nextNight(p) {
  for (let i = 0; i < 2; i++) {
    const ph = await p.evaluate(() => window.__game.room.state.phase);
    if (ph === 'night' && i > 0) break;
    const want = ph === 'night' ? 'day' : 'night';
    await admin(p, 'phase');
    await p.waitForFunction((w) => window.__game.room.state.phase === w, want, { timeout: 6000 });
    if (want === 'night') break;
  }
  await sleep(300);
}
async function spawnHp(p, kind) {
  const before = await p.evaluate(() => [...window.__game.room.state.monsters.keys()]);
  await dbg(p, { action: 'spawn', kind, dx: 90, dy: 0 });
  await sleep(500);
  return p.evaluate(([before, kind]) => { let hp = -1; window.__game.room.state.monsters.forEach((m, id) => { if (!before.includes(id) && m.kind === kind && !m.elite) hp = m.maxHp; }); return hp; }, [before, kind]);
}
async function guardian(p) {
  await dbg(p, { action: 'killAll' }).catch(() => {});
  for (const id of await p.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => { if (m.kind === 'fire_guardian') o.push(id); }); return o; })) await dbg(p, { action: 'nuke', id, amount: 999999 });
  await sleep(300);
  const r = await admin(p, 'bossSpawn', { which: 'fire_guardian', mul: 1, hp: 1 });
  await sleep(600);
  const hp = await p.evaluate(() => { let h = -1; window.__game.room.state.monsters.forEach((m) => { if (m.kind === 'fire_guardian') h = m.maxHp; }); return h; });
  await p.evaluate(() => (window.__bi = null));
  await dbg(p, { action: 'bossInfo' });
  await p.waitForFunction(() => window.__bi, null, { timeout: 3000 });
  const bi = await p.evaluate(() => window.__bi.find((b) => b.kind === 'fire_guardian'));
  return { ok: r.ok, hp, dmg: bi ? bi.damage : -1 };
}

(async () => {
  // ───────── 1. 데이터 ─────────
  const PB = D.PARTY_BOOST;
  check('인원별 세기: 혼자 ×1.2 · 4명 ×1.3 · 2·3명은 그 사이 (늘어남)', PB.hpMul[0] === 1.2 && PB.hpMul[3] === 1.3 && PB.hpMul.every((v, i) => i === 0 || v > PB.hpMul[i - 1]) && PB.damageMul[0] === 1.2 && PB.damageMul[3] === 1.3, `체력 ${PB.hpMul.join('/')} · 공격 ${PB.damageMul.join('/')}`);
  check('몹 수 표는 그대로 (×1 · 1.8 · 2.4 · 3) · 한 번에 최대 150', D.DIFFICULTY.players.countMul.join() === '1,1.8,2.4,3' && D.DIFFICULTY.maxAlive === 150);
  for (const n of [1, 2, 3, 4]) {
    const d = 4, w = D.waveFor(5, n);
    const oldHp = (1 + D.DIFFICULTY.hp.linear * d + D.DIFFICULTY.hp.quad * d * d) * D.DIFFICULTY.players.hpMul[n - 1];
    const oldDmg = 1 + D.DIFFICULTY.damage.linear * d + D.DIFFICULTY.damage.quad * d * d;
    check(`${n}명 밤 웨이브: 체력·공격 × ${PB.hpMul[n - 1]} (수는 그대로)`, near(w.hpMultiplier / oldHp, PB.hpMul[n - 1], 1e-9) && near(w.damageMultiplier / oldDmg, PB.damageMul[n - 1], 1e-9), `hp ×${(w.hpMultiplier / oldHp).toFixed(3)} · dmg ×${(w.damageMultiplier / oldDmg).toFixed(3)}`);
  }
  const sky1 = S.skyHp(1, 1, 1), sky4 = S.skyHp(4, 1, 1);
  check('30일 히든 보스: 혼자 ×1.2 · 4명 ×1.3 (체력·공격)', sky1 === Math.round(S.SKY.baseHp * S.SKY.hpMul.solo * 1.2) && sky4 === Math.round(S.SKY.baseHp * (1 + S.SKY.hpPerPlayer * 3) * S.SKY.hpMul.team * 1.3) && near(S.skyDamageMul(1, 1, 1), S.SKY.dmgMul.solo * 1.2, 1e-9) && near(S.skyDamageMul(4, 1, 1), S.SKY.dmgMul.team * 1.3, 1e-9), `${sky1} · ${sky4}`);
  const tbl = AD.partyTable();
  check('운영자 표 데이터 (1~4명)', tbl.length === 4 && tbl[0].mobHp === 1.2 && tbl[3].count === 3 && tbl[3].guardHp === Math.round((1 + GD.NEST.hpPerPlayer * 3) * 1.3 * 100) / 100, JSON.stringify(tbl[3]));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY, DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ───────── 2. 혼자 ─────────
    const A = await open(browser, BASE + '?debug=1&quick=1', errors);
    const roomId = await A.evaluate(() => window.__game.room.roomId);
    await send(A, 'adminLogin', { key: KEY }); await sleep(500);
    // 운영자 [몹] 탭: 인원별 세기 보기 (읽기만)
    const ar = await admin(A, 'partyInfo');
    await sleep(200);
    const pt = await A.evaluate(() => ({ rows: document.querySelectorAll('#admin-party tr').length, on: document.querySelector('#admin-party tr.on td')?.textContent || '', inMob: !!document.querySelector('#admin-panel [data-pane="mob"] [data-op="partyInfo"]'), used: window.__game.room.state.adminUsed }));
    check('운영자 [몹] 탭 [👥 인원별 세기 보기]: 표 1~4명 · 지금 인원 줄 강조 · 운영자 사용 표시 안 됨', ar.ok && ar.party.length === 4 && pt.inMob && pt.rows === 5 && pt.on === '1명' && !pt.used, `${ar.text} · ${JSON.stringify(pt)}`);
    await A.evaluate(() => { document.getElementById('admin-panel').hidden = false; document.querySelector('#admin-panel [data-tab="mob"]').click(); });
    await sleep(200);
    await A.screenshot({ path: OUT + 'admin_party.png' });
    await A.evaluate(() => (document.getElementById('admin-panel').hidden = true));

    await nextNight(A);
    const day = await A.evaluate(() => window.__game.room.state.day);
    const z1 = await spawnHp(A, 'zombie');
    check('혼자 밤: 좀비 체력 = 기본 × 웨이브 (혼자 ×1.2 포함)', z1 === Math.round(D.MONSTERS.zombie.hp * D.waveFor(day, 1).hpMultiplier) && near(z1 / D.MONSTERS.zombie.hp, D.waveFor(day, 1).hpMultiplier), `${z1}`);
    const g1 = await guardian(A);
    const expG1 = Math.round(D.MONSTERS.fire_guardian.hp * 1.2), expD1 = Math.round(D.MONSTERS.fire_guardian.damage * 1.2);
    check('혼자: 수호자 체력 ×1.2 · 몸통 공격 ×1.2', g1.ok && g1.hp === expG1 && g1.dmg === expD1, `${JSON.stringify(g1)} (기대 ${expG1} · ${expD1})`);

    // ───────── 3. 4명 ─────────
    const others = [];
    for (let i = 0; i < 3; i++) others.push(await open(browser, `${BASE}?debug=1&quick=1&room=${roomId}`, errors));
    const n = await A.evaluate(() => window.__game.room.state.players.size);
    check('같은 방 4명', n === 4, String(n));
    await sleep(500);
    const expG4 = Math.round(D.MONSTERS.fire_guardian.hp * (1 + GD.NEST.hpPerPlayer * 3) * 1.3);
    const g4b = await guardian(A);
    check('4명: 새로 부른 수호자 체력 ×2.8 × 1.3 · 몸통 공격 ×1.3', g4b.hp === expG4 && g4b.dmg === Math.round(D.MONSTERS.fire_guardian.damage * 1.3), JSON.stringify(g4b));
    await nextNight(A);
    const day4 = await A.evaluate(() => window.__game.room.state.day);
    const z4 = await spawnHp(A, 'zombie');
    const exp4 = Math.round(D.MONSTERS.zombie.hp * D.waveFor(day4, 4).hpMultiplier);
    check('4명 밤: 좀비 체력 = 기본 × 웨이브 (×1.6 × 1.3)', z4 === exp4, `${z4} (기대 ${exp4})`);
    const ar4 = await admin(A, 'partyInfo');
    await sleep(200);
    check('운영자 표: 지금 4명 줄 강조', ar4.ok && ar4.n === 4 && (await A.evaluate(() => document.querySelector('#admin-party tr.on td')?.textContent)) === '4명');
    check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    await browser.close();
    console.log(fails === 0 ? '모두 통과' : `실패 ${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
