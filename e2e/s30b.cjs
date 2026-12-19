// 27단계 2부: 장비 — 장착·능력치 적용·직업 무기·분해·팔기·저장(모험 세계 · 생존은 69단계부터 판마다)·환생 끄고 시작
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3193), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s30');
const SAVES = OUT + 'saves_b';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const hook = (p) => p.evaluate(() => {
  const r = window.__game.room; window.__ev = { gi: null, st: null, done: [], err: [] };
  r.onMessage('gearInfo', (e) => (window.__ev.gi = e)); r.onMessage('gearState', (e) => (window.__ev.st = e));
  r.onMessage('gearDone', (e) => window.__ev.done.push(e)); r.onMessage('buildError', (e) => window.__ev.err.push(e.reason));
});
const gi = async (p) => { await p.evaluate(() => (window.__ev.gi = null)); await dbg(p, { action: 'gearInfo' }); await p.waitForFunction(() => window.__ev.gi, null, { timeout: 5000 }); return p.evaluate(() => window.__ev.gi); };
const lastErr = (p) => p.evaluate(() => window.__ev.err[window.__ev.err.length - 1] || '');

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const open = async (url, ls, keep) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(([ls, keep]) => { if (!keep && !sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); } localStorage.setItem('coop-survival.tutorialDone', '1'); if (ls) for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, [ls, keep]);
    await p.goto(BASE + url); await inGame(p); await hook(p);
    return { ctx, p };
  };
  try {
    // ───────── 생존: 장착 · 능력치 ─────────
    let { ctx, p: A } = await open('?debug=1&quick=1');
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(600); await clean(A);
    let g = await gi(A);
    const hp0 = g.maxHp, cost0 = g.costMul;
    await dbg(A, { action: 'gearGive', r: 3, base: 'helm' });
    await dbg(A, { action: 'gearGive', r: 4, base: 'sword', fx: 'life' });
    await dbg(A, { action: 'gearGive', r: 2, base: 'bow' });
    await dbg(A, { action: 'gearGive', r: 3, base: 'body' });
    await sleep(500);
    g = await gi(A);
    check('가방에 장비 4개 (이름 · 등급 · 줄 수)', g.bag.length === 4 && g.bag.find(i => i.b === 'sword').s.length === 5 && g.bag.find(i => i.b === 'helm').s.length === 4, JSON.stringify(g.bag.map(i => [i.b, i.r, i.s.length, i.fx])));
    const helm = g.bag.find(i => i.b === 'helm'), sword = g.bag.find(i => i.b === 'sword'), bow = g.bag.find(i => i.b === 'bow'), body = g.bag.find(i => i.b === 'body');
    await send(A, 'gearEquip', { id: helm.id }); await send(A, 'gearEquip', { id: sword.id }); await send(A, 'gearEquip', { id: body.id }); await sleep(500);
    g = await gi(A);
    const hpAdd = [helm, sword, body].reduce((a, it) => a + it.s.filter(l => l[0] === 'hp').reduce((x, l) => x + l[1], 0), 0);
    check('장착: 투구·검·갑옷 칸에 · 가방에서 빠짐', g.eq.helm?.id === helm.id && g.eq.weapon?.id === sword.id && g.eq.body?.id === body.id && g.bag.length === 1);
    check('체력 줄만큼 최대 체력이 오름', g.maxHp === hp0 + hpAdd, `${hp0} → ${g.maxHp} (+${hpAdd})`);
    check('전설 특별 효과가 합계에', g.totals.fx.includes('life') && g.totals.atk >= sword.s[0][1]);
    const buildCut = [helm, sword, body].reduce((a, it) => a + it.s.filter(l => l[0] === 'build').reduce((x, l) => x + l[1], 0), 0);
    check('건설 비용 줄 → 비용 배율', Math.abs(g.costMul - cost0 * (1 - buildCut / 100)) < 1e-6, `${cost0} → ${g.costMul} (-${buildCut}%)`);
    const pub = await A.evaluate(() => { const s = window.__game.room.state; return s.players.get(s.players.keys().next().value).gear; });
    check('다른 사람도 보는 장비 (Player.gear)', JSON.parse(pub).length === 3);
    // 다른 직업 무기는 장착 불가
    await A.evaluate(() => (window.__ev.err = []));
    await send(A, 'gearEquip', { id: bow.id }); await sleep(400);
    g = await gi(A);
    check('사냥꾼 활은 전사가 못 씀', g.eq.weapon.id === sword.id && /다른 직업/.test(await lastErr(A)), await lastErr(A));
    // 분해 → 재료
    const iron0 = await A.evaluate(() => window.__game.room.state.iron);
    await send(A, 'gearSalvage', { id: bow.id }); await sleep(500);
    const iron1 = await A.evaluate(() => window.__game.room.state.iron);
    g = await gi(A);
    check('분해: 가방에서 사라지고 철 +6 (희귀)', g.bag.length === 0 && iron1 - iron0 === 6, `${iron0} → ${iron1}`);
    await A.evaluate(() => (window.__ev.err = []));
    await dbg(A, { action: 'gearGive', r: 0, base: 'ring' }); await sleep(300); g = await gi(A);
    await send(A, 'gearSell', { id: g.bag[0].id }); await sleep(400);
    check('생존: 팔기 없음 (상점 없음)', /상점이 없어요/.test(await lastErr(A)), await lastErr(A));
    // 빼기
    await send(A, 'gearUnequip', { slot: 'helm' }); await sleep(400); g = await gi(A);
    check('빼기 → 가방으로', !g.eq.helm && g.bag.some(i => i.id === helm.id));
    await send(A, 'gearEquip', { id: helm.id }); await sleep(400);
    // 69단계: 생존 장비는 그 판에서만 — 브라우저에 저장하지 않음 · 다른 방(다음 판)에 가져가지 않음
    const saved = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.gear.v1')));
    check('생존: 브라우저에 장비 저장 안 함 (판이 끝나면 사라짐)', saved === null, JSON.stringify(saved));
    await sleep(300); g = await gi(A);
    const planted = { eq: g.eq ? Object.values(g.eq).filter(Boolean).map(({ id, ...it }) => it) : [], bag: [] };
    const ls = { ...(await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))), 'coop-survival.gear.v1': JSON.stringify(planted) };
    await ctx.close();

    // 새 방(생존): 예전에 저장된 장비가 있어도 가져오지 않음
    ({ ctx, p: A } = await open('?debug=1&quick=1', ls));
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(1200);
    g = await gi(A);
    check('다른 방에는 장비를 가져가지 않음', planted.eq.length === 3 && Object.values(g.eq).every(x => !x) && g.bag.length === 0, JSON.stringify(Object.values(g.eq).map(x => x && x.b)));
    await ctx.close();
    // 위조한 장비 (범위 밖 수치)는 버림 — 이어하기 저장에서 불러올 때 쓰는 검사
    const EQ = require(E2E.ROOT + '/server/dist/shared/src/data/equipment.js');
    const forged = JSON.parse(JSON.stringify(planted.eq[0]));
    forged.s[0][1] = 999;
    check('위조한 장비는 버림', EQ.sanitizeGear(forged) === null && !!EQ.sanitizeGear(planted.eq[0]));
    // 환생 끄고 시작: 장비도 끔
    ({ ctx, p: A } = await open('?debug=1&quick=1&norebirth=1', ls));
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(1200);
    g = await gi(A);
    const keep = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.gear.v1')));
    check('환생 끄고 시작: 장비 없이 · 저장은 그대로', Object.values(g.eq).every(x => !x) && g.bag.length === 0 && keep.eq.length === 3);
    await dbg(A, { action: 'gearGive', r: 1, base: 'ring' }); await sleep(500);
    const keep2 = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.gear.v1')));
    check('환생 끈 판에서 얻은 장비는 브라우저에 저장 안 함', keep2.bag.length === 0);
    await ctx.close();

    // ───────── 모험: 세계에 저장 · 상점에 팔기 ─────────
    ({ ctx, p: A } = await open('?debug=1&quick=1&adv=1', ls));
    await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(1200); await clean(A);
    g = await gi(A);
    check('모험: 브라우저 장비는 가져오지 않음 (세계마다)', Object.values(g.eq).every(x => !x) && g.bag.length === 0);
    const code = await A.evaluate(() => window.__game.room.roomId);
    await dbg(A, { action: 'gearGive', r: 2, base: 'bow' }); await dbg(A, { action: 'gearGive', r: 1, base: 'boots' }); await dbg(A, { action: 'gearGive', r: 3, base: 'amulet' }); await sleep(400);
    g = await gi(A);
    await send(A, 'gearEquip', { id: g.bag.find(i => i.b === 'bow').id }); await send(A, 'gearEquip', { id: g.bag.find(i => i.b === 'boots').id }); await sleep(400);
    g = await gi(A);
    const spd = await A.evaluate(() => { const s = window.__game.room.state; return s.players.get(s.players.keys().next().value).gearSpd; });
    check('신발 이동 속도 → gearSpd', spd === g.totals.spd && spd > 0, `${spd}`);
    // 상점 가까이에서 팔기
    await A.evaluate(() => (window.__ev.err = []));
    const am = g.bag.find(i => i.b === 'amulet');
    await send(A, 'gearSell', { id: am.id }); await sleep(400);
    check('상점에서 멀면 못 팖 (상점 없음)', /상점 가까이/.test(await lastErr(A)), await lastErr(A));
    const AD = require(E2E.ROOT + '/server/dist/shared/src/data/adventure.js');
    const sign = AD.signTile(AD.advGeometry(AD.ADV.mapTiles));
    const stx = sign.tx + 3, sty = sign.ty - 5;
    const shop = { x: (stx + 1) * 32, y: (sty + 1) * 32 };
    await dbg(A, { action: 'tp', x: shop.x, y: shop.y + 150 }); await sleep(800);
    await dbg(A, { action: 'give', res: { wood: 200, stone: 200 } }); await sleep(300);
    await send(A, 'build', { kind: 'shop', tx: stx, ty: sty }); await sleep(400);
    await dbg(A, { action: 'finishBuilds' }); await sleep(400);
    const c0 = await A.evaluate(() => window.__game.room.state.coins);
    await send(A, 'gearSell', { id: am.id }); await sleep(500);
    const c1 = await A.evaluate(() => window.__game.room.state.coins);
    const done = await A.evaluate(() => window.__ev.done);
    check('상점에서 팔면 코인 (영웅 280 + 수치)', !!shop && c1 - c0 >= 280 && done.some(d => d.op === 'sell'), `${c0} → ${c1}`);
    // 저장 → 이어하기
    await send(A, 'saveAndExit', {}); await sleep(2500);
    await ctx.close(); await sleep(1500);
    ({ ctx, p: A } = await open(`?room=${code}&debug=1&quick=1`, ls));
    await sleep(1500);
    g = await gi(A);
    check('모험 이어하기: 장비 그대로', g.eq.weapon?.b === 'bow' && g.eq.boots?.b === 'boots', JSON.stringify(Object.values(g.eq).map(x => x && x.b)));
    await ctx.close();
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('ERROR', e); fails++;
  } finally {
    await browser.close(); server.kill();
    console.log(fails === 0 ? 'ALL PASS' : `${fails} FAIL`);
  }
})();
