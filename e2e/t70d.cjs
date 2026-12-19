// 70단계 5: 환생 상점 90레벨
//  - 공격력 · 직업 스킬 강화 · 체력 · 밤의 보호막 · 튼튼한 건물 · 포탑 정비는 별빛과 상관없이 90레벨까지
//  - 가격은 65단계 공식 그대로 이어서 (레벨이 오를수록 비싸짐 · 별빛 ×3 없음)
//  - 원래 최대치까지는 효과 그대로, 그 위로는 1레벨당 효과가 조금씩 줄어듦
//  - 별빛(최대 3) 등 다른 능력치는 그대로
//  - 운영자 [환생 90레벨 능력치 Lv30 / Lv90]
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3704), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t70d');
const RB = require(E2E.ROOT + '/server/dist/shared/src/rebirth.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
async function admin(p, op, extra = {}) {
  await p.evaluate(() => (window.__ar = null));
  await send(p, 'admin', { op, ...extra });
  await p.waitForFunction((op) => window.__ar && window.__ar.op === op, op, { timeout: 5000 });
  return p.evaluate(() => window.__ar);
}

(async () => {
  // ── 데이터 ──
  const IDS = ['damage', 'class_power', 'hp', 'night_shield', 'sturdy', 'turret_up'];
  check('90레벨 능력치 6가지', RB.DEEP.maxLevel === 90 && IDS.every(id => RB.isDeepStat(id)) && RB.DEEP.ids.length === 6);
  check('최대 90 (별빛 0에서도)', IDS.every(id => RB.maxLevelAt(id, 0) === 90 && RB.nextCost(id, 89, 0) !== null && RB.nextCost(id, 90, 3) === null));
  check('다른 능력치는 그대로 (이동속도 5 · 숙련 3 · 불굴 1 · 별빛 최대 3)', RB.maxLevelAt('speed', 0) === 5 && RB.maxLevelAt('skill_master', 0) === 3 && RB.maxLevelAt('second_life', 3) === 1 && RB.STAR.maxTier === 3);
  const f65 = (id, l) => Math.round(RB.STATS[id].baseCost * (l + 1) * RB.PRICE.mul * (1 + RB.PRICE.stepUp * l));
  check('가격: 65단계 공식 그대로 (레벨 0~89 모두 · 별빛 ×3 없음)', IDS.every(id => { for (let l = 0; l < 90; l++) if (RB.nextCost(id, l, 0) !== f65(id, l)) return false; return true; }));
  check('가격은 레벨이 오를수록 비싸짐', IDS.every(id => { for (let l = 1; l < 90; l++) if (RB.nextCost(id, l) <= RB.nextCost(id, l - 1)) return false; return true; }));
  check('원래 최대치까지 효과는 예전 그대로 (체력 10 → 200 · 공격 8 → +8)', RB.maxHpFor(10) === 200 && RB.damageBonusFor(8) === 8 && Math.abs(RB.classPowerFor(3) - 0.3) < 1e-9 && RB.nightShieldFor(3) === 45);
  const gain = (id, l) => RB.effLevel(id, l) - RB.effLevel(id, l - 1);
  check('그 위로는 1레벨당 효과가 조금씩 줄어듦', IDS.every(id => { const m = RB.STATS[id].maxLevel; for (let l = m + 2; l <= 90; l++) if (!(gain(id, l) < gain(id, l - 1))) return false; return gain(id, m) === 1 && gain(id, 90) < 0.15; }));
  // PR 표
  const total = (id, L) => { let s = 0; for (let l = 0; l < L; l++) s += RB.nextCost(id, l); return s; };
  const fx = {
    damage: (l) => `공격 +${RB.damageBonusFor(l)}`,
    class_power: (l) => `스킬 +${Math.round(RB.classPowerFor(l) * 100)}%`,
    hp: (l) => `최대 체력 ${RB.maxHpFor(l)}`,
    night_shield: (l) => `보호막 ${RB.nightShieldFor(l)}`,
    sturdy: (l) => `건물 체력 +${Math.round(RB.sturdyFor(l) * 100)}%`,
    turret_up: (l) => `포탑 피해 +${Math.round(RB.turretUpFor(l) * 100)}%`,
  };
  console.log('\n| 능력치 | 예전 최대 | Lv30 효과 · 누적 가격 | Lv60 효과 · 누적 가격 | Lv90 효과 · 누적 가격 |\n|---|---|---|---|---|');
  for (const id of IDS) {
    const m = RB.STATS[id].maxLevel;
    console.log(`| ${RB.STATS[id].icon} ${RB.STATS[id].name} | Lv${m}: ${fx[id](m)} | ${fx[id](30)} · ${total(id, 30).toLocaleString()} | ${fx[id](60)} · ${total(id, 60).toLocaleString()} | ${fx[id](90)} · ${total(id, 90).toLocaleString()} |`);
  }
  console.log('');

  // ── 게임: 운영자 [Lv90] → 최대 체력 · 밤 보호막 ──
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p.goto(BASE + '?debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(p, 'chooseClass', { cls: 'hunter' }); await sleep(700);
    await dbg(p, { action: 'bots', on: false });
    await p.evaluate(() => { window.__ar = null; window.__game.room.onMessage('adminResult', (e) => (window.__ar = e)); });
    await send(p, 'adminLogin', { key: KEY }); await sleep(400);
    const me = () => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { maxHp: m.maxHp, hp: m.hp, shield: m.shield, levels: [...m.levels] }; });
    const before = await me();
    const r90 = await admin(p, 'deepLv', { n: 90 });
    await sleep(300);
    const after = await me();
    const hpI = RB.STAT_IDS.indexOf('hp');
    check('운영자 [Lv90]: 이 판 체력 레벨 90 · 최대 체력 = 예전 + (maxHpFor(90) - maxHpFor(0))', r90.ok && after.levels[hpI] === 90 && after.maxHp - before.maxHp === RB.maxHpFor(90) - RB.maxHpFor(before.levels[hpI]), `${before.maxHp} → ${after.maxHp} · ${r90.text}`);
    await admin(p, 'phase'); await sleep(800);
    const n = await me();
    check('밤이 되면 보호막 = nightShieldFor(90)', n.shield === RB.nightShieldFor(90), `${n.shield}`);
    const r30 = await admin(p, 'deepLv', { n: 30 });
    check('운영자 [Lv30] 결과 글', r30.ok && /Lv30/.test(r30.text) && r30.fx.hp === RB.maxHpFor(30), r30.text);
    check('운영자 창에 [Lv30] · [Lv90] 버튼', await p.evaluate(() => document.querySelectorAll('[data-op="deepLv"]').length === 2));
    check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e);
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(fails ? `\n실패 ${fails}` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
