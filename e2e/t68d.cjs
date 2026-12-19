// 68단계 ④: 배고픔 0일 때 피해를 난이도별로 (3초마다 쉬움 0.5 · 보통 1 · 어려움 1.5 · 악몽 2 · 헬 3)
//   - shared/src/data/hunger.ts 의 HUNGER.starveDamage 에서 바꿀 수 있음 · 체력 1 까지만
//   - 운영자 [나] 탭: 배고픔 0으로 (난이도별 피해 시험) · [시간] 탭 난이도 바꾸기
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3684), OUT = E2E.outDir('t68d');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const H = require(E2E.ROOT + '/server/dist/shared/src/data/hunger.js');
const errors = [];
const WANT = { easy: 0.5, normal: 1, hard: 1.5, nightmare: 2, hell: 3 };

(async () => {
  check('데이터: 3초마다 쉬움 0.5 · 보통 1 · 어려움 1.5 · 악몽 2 · 헬 3', H.HUNGER.starveEveryMs === 3000 && Object.entries(WANT).every(([d, v]) => H.starveDamage(d) === v), JSON.stringify(H.HUNGER.starveDamage));
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  try {
    const p = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '배고파'); });
    await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await p.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(400);
    await p.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(p); await sleep(800);
    await p.evaluate(() => { const r = window.__game.room; r.send('debug', { action: 'bots', on: false }); r.send('debug', { action: 'nuke' }); });
    await p.evaluate(() => { window.__ar = []; window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e)); document.getElementById('settings-modal').hidden = false; });
    await p.fill('#set-admin-key', KEY); await p.click('#set-admin-go'); await sleep(600);
    await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    const me = () => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { hp: m.hp, maxHp: m.maxHp, hunger: m.hunger, dead: m.dead }; });
    const admin = (m) => p.evaluate((m) => window.__game.room.send('admin', m), m);

    // 운영자 [나] 탭 버튼으로 한 번
    await p.click('#admin-btn'); await sleep(300);
    await p.click('#admin-panel [data-tab="me"]'); await sleep(200);
    await p.click('#admin-panel button[data-op="hungerZero"]'); await sleep(500);
    await p.evaluate(() => { document.getElementById('admin-panel').hidden = true; });
    const ar = await p.evaluate(() => window.__ar.find(a => a.op === 'hungerZero'));
    check('운영자 [배고픔 0으로] → 배고픔 0 · 안내에 "3초마다 체력 1"', !!ar?.ok && (await me()).hunger === 0 && /3초마다 체력 1/.test(ar.text), JSON.stringify(ar));

    for (const d of ['normal', 'easy', 'hard', 'nightmare', 'hell']) {
      if (d !== 'normal') await admin({ op: 'setDiff', d });
      await sleep(300);
      const diff = await p.evaluate(() => window.__game.room.state.difficulty);
      await p.evaluate(() => window.__game.room.send('debug', { action: 'heal' }));
      await sleep(300);
      await admin({ op: 'hungerZero' });
      await sleep(200);
      const a = await me();
      await sleep(4 * 3000 + 400);
      const b = await me();
      const lost = a.hp - b.hp;
      const lo = Math.floor(4 * WANT[d]), hi = Math.floor(5 * WANT[d]);
      check(`${d}: 12초(3초 × 4) 동안 체력 ${lo}~${hi} 닳음`, diff === d && lost >= lo && lost <= hi, `${a.hp} → ${b.hp} (−${lost})`);
    }
    // 체력 1 까지만 (헬)
    await p.evaluate(() => window.__game.room.send('debug', { action: 'heal' }));
    await sleep(300);
    const hp0 = (await me()).hp;
    await p.evaluate((n) => window.__game.room.send('debug', { action: 'hurt', amount: n }), hp0 - 2);
    await sleep(3 * 3000 + 400);
    const end = await me();
    check('헬에서도 배고픔으로는 체력 1 까지만 (죽지 않음)', end.hp === 1 && !end.dead, JSON.stringify(end));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
    await browser.close();
    console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
