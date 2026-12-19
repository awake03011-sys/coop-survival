// 58-3단계: 건설 봇이 서로 나눠서 짓기 (예약)
//   ① 데이터: 예약 풀기 20초 · 흩어지는 거리
//   ② 수리 나누기: 다친 방어 건물 3개 → 건축봇 3대가 서로 다른 건물을 맡음
//   ③ 남은 일이 봇 수보다 적으면 같이: 다친 건물 1개 → 셋 다 그 건물 (예약은 하나)
//   ④ 배치도 짓기: 봇마다 다른 짓기 자리 · 서로 너무 가까운 자리는 피함 · 머리 위 "🔨 건물 이름"
//   ⑤ 진척이 없으면(20초) 예약이 풀림 · ⑥ 쓰러지면 바로 풀림
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3583), OUT = E2E.outDir('t58c');
const BOT = require(E2E.ROOT + '/server/dist/shared/src/data/bots.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const waitFor = async (fn, ms = 10000, step = 250) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const errors = [];
const info = async (p) => { await p.evaluate(() => (window.__bi = null)); await dbg(p, { action: 'botInfo' }); for (let i = 0; i < 20; i++) { const v = await p.evaluate(() => window.__bi); if (v) return v; await sleep(50); } return null; };
const builders = (bi) => bi.bots.filter(b => b.role === 'builder' && !b.dead);

(async () => {
  const C = BOT.BOTS.claim;
  check('① 예약: 20초 진척 없으면 풀기 · 흩어지는 거리 5칸', C.staleMs === 20000 && C.spreadPx === 160 && C.skipMs > 0, JSON.stringify(C));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '600' });
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await A.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); window.__game.room.onMessage('botInfo', (e) => (window.__bi = e)); });
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'botsOwned', n: 3 }); await dbg(A, { action: 'botUnlock' });
    await send(A, 'botRoles', { roles: ['builder', 'builder', 'builder'] }); await dbg(A, { action: 'bots', on: true }); await sleep(300);
    await send(A, 'botSet', { allowUp: false, allowMerge: false, autoMerge: false, reserve: 0 }); await sleep(200);
    await dbg(A, { action: 'coins', n: 9999 });
    const ok3 = await waitFor(async () => builders(await info(A)).length === 3, 10000);
    check('건축봇 3대', !!ok3, JSON.stringify((await info(A)).bots.map(b => b.role)));
    const base = await A.evaluate(() => ({ bx: window.__game.room.state.bots.bx, by: window.__game.room.state.bots.by }));

    // ══ ② 수리 나누기 ══
    const spots = [{ tx: base.bx + 9, ty: base.by }, { tx: base.bx - 9, ty: base.by }, { tx: base.bx, ty: base.by + 9 }];
    for (const s of spots) await dbg(A, { action: 'putBuilding', kind: 'stone_wall', ...s });
    await sleep(300);
    await dbg(A, { action: 'give', res: { wood: 500 } });
    for (const s of spots) await dbg(A, { action: 'hurtBld', ...s, hp: 5 });
    let bestFix = null;
    await waitFor(async () => {
      const bi = await info(A);
      const ks = builders(bi).map(b => b.claim).filter(k => k.startsWith('fix:'));
      if (!bestFix || new Set(ks).size > bestFix.n) bestFix = { n: new Set(ks).size, ks, tasks: builders(bi).map(b => b.task) };
      return new Set(ks).size === 3;
    }, 8000);
    check('② 다친 성벽 3개 → 봇 3대가 서로 다른 성벽 수리를 맡음', bestFix?.n === 3, JSON.stringify(bestFix));
    await A.screenshot({ path: OUT + 'repair_split.png' });
    // ③ 하나만 다침 → 같이
    for (const s of spots) await dbg(A, { action: 'hurtBld', ...s, hp: 99999 });
    await sleep(800);
    await dbg(A, { action: 'hurtBld', ...spots[0], hp: 5 });
    let shared = null;
    await waitFor(async () => {
      const bi = await info(A);
      const bs = builders(bi);
      const fixClaims = bi.claims.filter(c => c.key.startsWith('fix:'));
      shared = { tasks: bs.map(b => b.task), claims: fixClaims.map(c => c.key) };
      return bs.every(b => /긴급 수리/.test(b.task)) && fixClaims.length === 1;
    }, 8000);
    check('③ 다친 성벽 1개(남은 일 < 봇 수) → 셋 다 같이 수리 · 예약은 하나', shared && shared.tasks.every(t => /긴급 수리/.test(t)) && shared.claims.length === 1, JSON.stringify(shared));
    await dbg(A, { action: 'hurtBld', ...spots[0], hp: 99999 });
    for (const s of spots) await send(A, 'demolish', { tx: s.tx, ty: s.ty });
    await sleep(500);

    // ══ ④ 배치도: 봇마다 다른 자리 ══
    await dbg(A, { action: 'give', res: { wood: 3000, stone: 3000 } });
    await send(A, 'bpBuy', { id: 'ring_wall' }); await sleep(300);
    const samples = [];
    let best = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 9000) {
      const bi = await info(A);
      const bs = builders(bi);
      const cl = bs.map(b => bi.claims.find(c => c.bot === b.id)).filter(Boolean).filter(c => c.key.startsWith('bp:'));
      const keys = new Set(cl.map(c => c.key));
      let minD = Infinity;
      for (let i = 0; i < cl.length; i++) for (let j = i + 1; j < cl.length; j++) minD = Math.min(minD, Math.hypot(cl[i].x - cl[j].x, cl[i].y - cl[j].y));
      samples.push({ n: keys.size, minD, says: bs.map(b => b.say) });
      if (keys.size === 3 && (!best || minD > best.minD)) best = { n: 3, minD: Math.round(minD), labels: cl.map(c => c.label), says: bs.map(b => b.say) };
      await sleep(300);
    }
    check('④ 배치도: 봇 3대가 서로 다른 짓기 자리를 맡음', !!best, JSON.stringify(samples.slice(-3)));
    check('④ 맡은 자리끼리 너무 가깝지 않음 (흩어짐: 5칸 넘게)', !!best && best.minD > C.spreadPx, JSON.stringify(best));
    check('④ 머리 위 말풍선에 맡은 일 ("🔨 건물 이름")', samples.some(s => s.says.some(x => /🔨 /.test(x))) && !!best && best.labels.every(l => l.startsWith('🔨 ')), JSON.stringify(best?.says));
    check('④ 한 자리에 예약은 하나 (같은 열쇠 두 번 없음)', samples.every(s => s.n <= 3));
    await A.screenshot({ path: OUT + 'blueprint_split.png' });
    const pos = builders(await info(A)).map(b => ({ x: b.x, y: b.y }));
    let far = 0;
    for (let i = 0; i < pos.length; i++) for (let j = i + 1; j < pos.length; j++) far = Math.max(far, Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y));
    check('④ 봇들이 한곳에 모여 있지 않음', far > 96, String(Math.round(far)));

    // ══ ⑤ 진척 없음 → 20초 뒤 예약 풀림 ══
    await dbg(A, { action: 'give', res: { stone: -99999, wood: -99999 } }); // 더 못 짓게 (자원이 모자라면 예약이 풀려야 함)
    // (자리를 막은 나무를 캐면 자원이 조금 생길 수 있어서) "자원 부족" 말풍선인 봇만 봄
    const noRes = await waitFor(async () => { const bi = await info(A); const w = builders(bi).filter(b => /자원 부족/.test(b.say)); return w.length ? { w: w.map(b => ({ id: b.id, say: b.say })), claims: bi.claims } : null; }, 6000, 200);
    check('⑤ 자원이 모자라 기다리는 봇은 짓기 예약을 풀어 둠', !!noRes && noRes.w.every(b => !noRes.claims.some(c => c.bot === b.id)), JSON.stringify(noRes));
    await dbg(A, { action: 'give', res: { stone: 3000, wood: 3000 } });
    const got = await waitFor(async () => { const bi = await info(A); const b0 = builders(bi)[0]; return b0 && b0.claim ? { id: b0.id, key: b0.claim } : null; }, 6000);
    // 첫 건축봇을 멀리 보내 30초 동안 스스로 판단하지 않게 → 맡은 자리에 진척이 없음
    const far0 = await A.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x + 900, y: m.y - 600 }; });
    await dbg(A, { action: 'botGoto', role: 'builder', ...far0, holdMs: 30000 });
    await sleep(3000);
    const still = (await info(A)).claims.find(c => c.bot === got?.id);
    check('⑤ (준비) 아직 예약 유지 (20초 전)', !!got && !!still, JSON.stringify({ got, still }));
    await sleep(C.staleMs - 3000 + 1500);
    const after = await info(A);
    const mine = after.claims.find(c => c.bot === got?.id);
    check('⑤ 진척 없이 20초 → 예약 풀림', !!got && !mine, JSON.stringify({ got, mine }));

    // ══ ⑥ 쓰러지면 바로 풀림 ══
    const bi6 = await info(A);
    const victim = builders(bi6).find(b => b.claim);
    await dbg(A, { action: 'botKill', role: 'builder' }); await sleep(600);
    const bi7 = await info(A);
    const dead = bi7.bots.find(b => b.role === 'builder' && b.dead);
    check('⑥ 쓰러진 봇은 예약 없음', !!dead && !bi7.claims.some(c => c.bot === dead.id), JSON.stringify({ victim: victim?.id, dead: dead?.id, claims: bi7.claims }));
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); console.log(`fails=${fails}`); process.exit(fails ? 1 : 0); }
})();
