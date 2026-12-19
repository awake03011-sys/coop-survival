// 55단계 (5): 저주받은 상자 → 미스터리 상자
//   열면 30~40% 몬스터 · 나머지 자원 조금 · 1% 대박(모든 자원 창고 한도까지 + 큰 축하, 빨강 없음) · 확률·양은 데이터 파일
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3457), OUT = E2E.outDir('t55c');
const C = require(E2E.ROOT + '/server/dist/shared/src/constants.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const waitFor = async (fn, ms = 10000, step = 200) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } };

(async () => {
  const M = C.MYSTERY;
  check('데이터: 몬스터 30~40% · 대박 1% · 저주받은 상자 없음', M && M.mobChance >= 0.3 && M.mobChance <= 0.4 && M.jackpotChance === 0.01 && !C.CURSED && !C.LOOT.kinds.cursed && !!C.LOOT.kinds.mystery, JSON.stringify(M));
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1200', NIGHT_SECONDS: '1200' });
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
    const g = (fn, arg) => A.evaluate(fn, arg);
    await g(() => {
      const r = window.__game.room; window.__m = { mobs: [], loot: [], jack: [], placed: 0 };
      r.onMessage('mysteryMobs', (e) => window.__m.mobs.push(e)); r.onMessage('lootOpened', (e) => window.__m.loot.push(e));
      r.onMessage('mysteryJackpot', (e) => window.__m.jack.push(e)); r.onMessage('mysteryPlaced', () => window.__m.placed++);
      r.onMessage('eventInfo', (e) => (window.__ei = e));
    });
    const AL = C.ALTAR;
    const P = { x: AL.x + 900, y: AL.y + 200 };
    await dbg(A, { action: 'tp', x: P.x, y: P.y }); await sleep(300);
    const monN = () => g(() => window.__game.room.state.monsters.size);
    const evs = () => g(() => { const o = []; window.__game.room.state.events.forEach((e, id) => o.push({ id, type: e.type, x: e.x, y: e.y })); return o; });
    const stock = () => g(() => { const s = window.__game.room.state; return { wood: s.wood, stone: s.stone, ore: s.ore, food: s.food, cap: s.storageCap }; });

    // 상자를 놓고 걸어가서 열기
    const openBox = async (roll) => {
      await dbg(A, { action: 'tp', x: P.x, y: P.y }); await sleep(200);
      await dbg(A, { action: 'eventNow', type: 'mystery', dx: 200, dy: 0, roll });
      const ev = await waitFor(async () => (await evs()).find(e => e.type === 'mystery'), 3000, 100);
      if (!ev) return null;
      await dbg(A, { action: 'tp', x: ev.x, y: ev.y });
      await waitFor(async () => !(await evs()).some(e => e.id === ev.id), 3000, 100);
      return ev;
    };

    // 놓인 상자 (지도 · 그림) — 첫 상자는 열 때 몬스터가 나오지 않게 결과를 정해 둠 (아래 몬스터 상자 검사와 섞이지 않게)
    await dbg(A, { action: 'eventNow', type: 'mystery', dx: 200, dy: 0, roll: 'res' });
    await sleep(600);
    const ev0 = (await evs()).find(e => e.type === 'mystery');
    check('미스터리 상자가 놓임 (알림)', !!ev0 && await g(() => window.__m.placed) >= 1, JSON.stringify(ev0));
    await A.screenshot({ path: `${OUT}/box.png` }).catch(() => {});
    await dbg(A, { action: 'tp', x: ev0.x, y: ev0.y }); await sleep(800);

    // 몬스터
    await g(() => { window.__m.mobs = []; });
    const m0 = await monN();
    await openBox('mobs'); await sleep(500);
    const mobs = await g(() => window.__m.mobs);
    const m1 = await monN();
    check('몬스터가 나오는 상자: 무리가 나옴', mobs.length === 1 && m1 - m0 >= M.mobs - 2, JSON.stringify({ mobs, m0, m1 }));
    await dbg(A, { action: 'nuke' }); await sleep(300);

    // 자원 조금
    await g(() => { window.__m.loot = []; });
    const s0 = await stock();
    await openBox('res'); await sleep(500);
    const loot = await g(() => window.__m.loot.find((e) => e.kind === 'mystery'));
    const s1 = await stock();
    check('자원 상자: 자원 조금 (생존)', !!loot && s1.wood > s0.wood && s1.wood - s0.wood < s0.cap, JSON.stringify({ loot, s0, s1 }));

    // 대박
    await openBox('jackpot'); await sleep(800);
    const jack = await g(() => window.__m.jack);
    const s2 = await stock();
    const full = await g(() => { const s = window.__game.room.state; const ids = ['wood', 'stone', 'ore', 'food', 'copper_ore', 'gold_ore', 'crystal_ore', 'carrot']; return ids.every((k) => s[k] === s.storageCap); });
    check('대박: 모든 자원이 창고 한도까지', jack.length === 1 && full && s2.wood === s2.cap, JSON.stringify({ jack: jack[0]?.cap, s2 }));
    const ann = await g(() => document.querySelector('#announce')?.textContent || document.body.innerText.match(/대박[^\n]*/)?.[0] || '');
    check('큰 축하 (대박 안내 · 반짝이)', /대박/.test(ann) && await g(() => window.__jackpots) === 1, ann.slice(0, 80));
    await A.screenshot({ path: `${OUT}/jackpot.png` }).catch(() => {});

    // 확률: 무작위로 여러 번 열어 봄 (상자 300개는 오래 걸려서 서버 통계로) — 몬스터 비율이 30~40% 근처
    await dbg(A, { action: 'nuke' });
    for (let i = 0; i < 40; i++) { await openBox(); if (i % 8 === 7) { await dbg(A, { action: 'nuke' }); } }
    await g(() => (window.__ei = null)); await dbg(A, { action: 'eventInfo' });
    const ei = await waitFor(() => g(() => window.__ei), 3000, 100);
    const r = ei?.rolls; const tot = r ? r.mobs + r.res + r.jackpot : 0;
    check('무작위로 40번: 몬스터는 일부 (10~70%), 자원이 더 많음', tot >= 40 && r.mobs - 1 >= 4 && r.mobs - 1 <= 28 && r.res > r.mobs, JSON.stringify(r));

    check('오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack);
  } finally {
    await browser.close();
    console.log(`fails=${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
