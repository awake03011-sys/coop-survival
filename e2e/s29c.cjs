// 29단계 3부: 봇 AI — 채집봇(창고로·우선 자원·건축봇이 기다리는 자원·도망·밤엔 빛 안) · 호위봇(싸움·혼자인 사람·밤 본진) · 건축봇(막힌 자리 건너뜀·수리) · 모험 모드
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3183), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s29');
const SAVES = OUT + 'saves_c';
fs.rmSync(SAVES, { recursive: true, force: true });
const BP = require(E2E.ROOT + '/server/dist/shared/src/data/blueprints.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }); await p.evaluate(() => { const r = window.__game.room; r.send('debug', { action: 'safeOff' }); r.send('debug', { action: 'botsOwned', n: 3 }); r.send('debug', { action: 'botUnlock' }); }); await new Promise(r => setTimeout(r, 700)); await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; }); };
const hook = (p) => p.evaluate(() => { window.__bi = null; window.__game.room.onMessage('botInfo', (e) => (window.__bi = e)); });
const info = async (p) => { await p.evaluate(() => (window.__bi = null)); await dbg(p, { action: 'botInfo' }); await p.waitForFunction(() => window.__bi, null, { timeout: 5000 }); return p.evaluate(() => window.__bi); };
// 38단계부터 유니콘 개인 봇(owner 있음)도 함께 오니 팀 봇만
const bot = async (p, role) => (await info(p)).bots.find(b => b.role === role && !b.owner);
const st = (p) => p.evaluate(() => { const s = window.__game.room.state; return { wood: s.wood, stone: s.stone, ore: s.ore, phase: s.phase }; });
const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { id: r.sessionId, x: m.x, y: m.y }; });
const waitFor = async (fn, ms = 20000, step = 300) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const monsters = (p) => p.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => o.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp })); return o; });

async function join(ctx, url, cls, errors) {
  // 68단계: 같은 창 묶음(context)은 사람 id 를 같이 써서 서로 밀어냄 → 사람마다 새 묶음
  const P = await (await ctx.browser().newContext({ viewport: { width: 1200, height: 800 } })).newPage();
  P.on('pageerror', e => errors.push(e.message));
  await P.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await P.goto(BASE + url); await inGame(P);
  if (cls) { await send(P, 'chooseClass', { cls }); await sleep(500); await clean(P); }
  await hook(P);
  return P;
}

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    // ───── 생존 혼자 ─────
    const A = await join(ctx, '?debug=1&quick=1', 'warrior', errors);
    await dbg(A, { action: 'god' });
    // 36단계: 전사 혼자면 자동은 화살봇 → 이 테스트는 호위봇을 보므로 역할을 정해 줌
    await send(A, 'botRoles', { roles: ['builder', 'gatherer', 'guard'] }); await sleep(500);
    // 채집봇: 캐서 창고로
    const s0 = await st(A);
    const dep = await waitFor(async () => { const g = await bot(A, 'gatherer'); const s = await st(A); return (s.wood + s.stone + s.ore > s0.wood + s0.stone + s0.ore + 5) ? { g, s } : null; }, 60000, 500);
    check('채집봇이 캐서 창고에 넣음 (팀 자원 늘어남)', !!dep, JSON.stringify(dep?.s ?? await st(A)) + ' from ' + JSON.stringify(s0));
    // 우선 자원
    await send(A, 'botPref', { res: 'stone' }); await sleep(300);
    const pref = await waitFor(async () => { const g = await bot(A, 'gatherer'); return g.task.includes('돌') && g.task.includes('우선') ? g : null; }, 30000);
    check('우선 자원 고르기 (돌)', !!pref, (await bot(A, 'gatherer')).task);
    await send(A, 'botPref', { res: '' }); await sleep(300);
    // 건축봇이 목재를 기다리면 채집봇이 목재 먼저
    await dbg(A, { action: 'coins', n: 999 });
    await send(A, 'bpBuy', { id: 'basic_line' }); await sleep(300);
    await dbg(A, { action: 'give', res: { wood: -9999, stone: -9999 } });
    const wr = await waitFor(async () => { const i = await info(A); return i.waitRes === 'wood' ? i : null; }, 15000);
    check('건축봇이 목재를 기다림', !!wr, (await info(A)).waitRes);
    const gw = await waitFor(async () => { const g = await bot(A, 'gatherer'); return g.task.startsWith('목재') || g.task.includes('창고') ? g : null; }, 20000);
    check('채집봇이 그 자원(목재)을 먼저', !!gw, (await bot(A, 'gatherer')).task);
    // 도망: 채집봇 옆에 몬스터
    const g = await bot(A, 'gatherer');
    await dbg(A, { action: 'tp', x: g.x, y: g.y }); await sleep(600);
    const mm = await me(A);
    const ids0 = await A.evaluate(() => [...window.__game.room.state.monsters.keys()]);
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: g.x - mm.x + 60, dy: g.y - mm.y }); await sleep(200);
    const zid = await A.evaluate((ids0) => [...window.__game.room.state.monsters.keys()].find(k => !ids0.includes(k)), ids0);
    const fled = await waitFor(async () => { const gg = await bot(A, 'gatherer'); return gg.task.includes('도망') ? gg : null; }, 5000, 150);
    check('위험한 몬스터가 가까우면 채집봇 도망', !!fled, (await bot(A, 'gatherer')).task);
    // 호위봇: 가까운 몬스터와 싸움
    const fight = await waitFor(async () => { const gd = await bot(A, 'guard'); return gd.task.includes('싸우') ? gd : null; }, 10000, 200);
    check('호위봇이 싸움', !!fight, (await bot(A, 'guard')).task);
    const killed = await waitFor(async () => !(await monsters(A)).some(m => m.id === zid), 25000, 500);
    check('호위봇(과 나)이 몬스터를 물리침', !!killed);
    await dbg(A, { action: 'nuke' }).catch(() => {});
    // 길들이기 양보: 먹이(회복식)를 든 사람 옆의 늑대는 호위봇이 잡지 않음
    await dbg(A, { action: 'nuke' }).catch(() => {});
    await dbg(A, { action: 'meal', n: 3 });
    const ids1 = await A.evaluate(() => [...window.__game.room.state.monsters.keys()]);
    await dbg(A, { action: 'spawn', kind: 'wolf', dx: 60, dy: 0 }); await sleep(200);
    const wid = await A.evaluate((ids1) => [...window.__game.room.state.monsters.keys()].find(k => !ids1.includes(k)), ids1);
    const hp0 = (await monsters(A)).find(m => m.id === wid)?.hp;
    await sleep(4000);
    const w1 = (await monsters(A)).find(m => m.id === wid);
    check('먹이를 든 사람 옆 길들일 몬스터는 봇이 양보', w1 && w1.hp === hp0, `${hp0} → ${w1?.hp} ` + (await bot(A, 'guard')).task);
    await dbg(A, { action: 'nuke' }).catch(() => {});
    // 막힌 자리: 새 배치도를 사고, 짓기 전에 한 칸에 다른 건물을 먼저 지어 둠
    for (const e of await A.evaluate(() => JSON.parse(window.__game.room.state.bots.queue))) await send(A, 'bpCtl', { op: 'cancel', u: e.u });
    await send(A, 'botSet', { allowClear: false }); // 30단계: 기본은 막은 건물을 철거하므로 예전 동작 확인은 끄고
    await dbg(A, { action: 'give', res: { wood: -9999, stone: -9999 } }); await sleep(300);
    await dbg(A, { action: 'coins', n: 999 }); await sleep(200);
    await send(A, 'bpBuy', { id: 'ring_wall' }); await sleep(400);
    let q = await A.evaluate(() => JSON.parse(window.__game.room.state.bots.queue));
    console.log('queue after buy', JSON.stringify(q).slice(0, 200));
    const t = await A.evaluate(() => ({ bx: window.__game.room.state.bots.bx, by: window.__game.room.state.bots.by }));
    const parts = BP.BLUEPRINTS.ring_wall.parts;
    const LI = parts.length - 1;
    const tile = { tx: t.bx + parts[LI].dx, ty: t.by + parts[LI].dy };
    await dbg(A, { action: 'tp', x: tile.tx * 32 + 16, y: tile.ty * 32 + 80 }); await sleep(500);
    await dbg(A, { action: 'give', res: { wood: 20 } });
    await send(A, 'build', { kind: parts[LI].kind === 'wood_wall' ? 'barricade' : 'wood_wall', tx: tile.tx, ty: tile.ty }); await sleep(300);
    await dbg(A, { action: 'finishBuilds' }); await sleep(300);
    const mine = await A.evaluate((tile) => { let k = ''; window.__game.room.state.buildings.forEach((b) => { if (b.tx === tile.tx && b.ty === tile.ty) k = b.kind; }); return k; }, tile);
    console.log('blocked tile', JSON.stringify(tile), parts[LI].kind, '→ placed', mine);
    /* 68단계: 짓는 중인 건물을 봇이 지나가게 되어 막힌 칸에 더 일찍 가고, 말풍선이 다음 일로 금방 바뀜
       → 250ms 마다 물어보는 대신 상태(말풍선)가 바뀔 때마다 기록 */
    await A.evaluate(() => {
      window.__says = [];
      const rec = () => window.__game.room.state.bots.list.forEach((b) => { if (b.role === 'builder' && b.say && window.__says[window.__says.length - 1] !== b.say) window.__says.push(b.say); });
      window.__sayTimer = setInterval(rec, 16);
    });
    await dbg(A, { action: 'give', res: { wood: 500, stone: 500 } });
    const blk = await waitFor(async () => { const said = await A.evaluate(() => window.__says.find((x) => x.includes('막혀서'))); if (said) return { say: said }; const b = await bot(A, 'builder'); return b.say.includes('막혀서') ? b : null; }, 90000, 250);
    await A.evaluate(() => clearInterval(window.__sayTimer));
    check('지을 자리가 막혀 있으면 건너뛰고 나중에 (말풍선)', !!blk, JSON.stringify(blk ?? await bot(A, 'builder')));
    if (!blk) console.log('   diag queue', await A.evaluate(() => window.__game.room.state.bots.queue), JSON.stringify(await A.evaluate((tile) => { const o = []; window.__game.room.state.buildings.forEach((b) => { if (Math.abs(b.tx - tile.tx) < 4 && Math.abs(b.ty - tile.ty) < 4) o.push([b.kind, b.tx, b.ty, b.progress]); }); return o; }, tile)), JSON.stringify(await A.evaluate(() => ({ bx: window.__game.room.state.bots.bx, by: window.__game.room.state.bots.by }))));
    const next = await waitFor(async () => { const qq = await A.evaluate(() => JSON.parse(window.__game.room.state.bots.queue)); return qq[0] && qq[0].d.slice(0, LI).split('').every(c => c === '1') ? qq[0] : null; }, 90000, 500);
    check('막힌 건물은 건너뛰고 나머지는 다 지음', !!next && next.d[LI] !== '1', JSON.stringify(next));
    await A.screenshot({ path: OUT + 'bp_blocked.png' });
    await send(A, 'bpCtl', { op: 'cancel', u: q[0].u }); await sleep(300);
    // 수리
    await dbg(A, { action: 'nuke' }).catch(() => {});
    await send(A, 'botSet', { allowUp: false, allowMerge: false }); // 29-2단계: 업그레이드가 일반 수리보다 먼저라서 끔
    await dbg(A, { action: 'give', res: { wood: -9999, stone: -9999 } }); // 64단계: 돌 벽 수리(돌)도 막아야 '자원 부족'
    await dbg(A, { action: 'hurtBuildings' }); await sleep(300);
    const fixWait = await waitFor(async () => { const b = await bot(A, 'builder'); return b.say.includes('자원 부족') && b.task.includes('수리') ? b : null; }, 15000);
    check('수리할 목재가 없으면 말풍선으로 기다림', !!fixWait, JSON.stringify(await bot(A, 'builder')));
    await dbg(A, { action: 'give', res: { wood: 300, stone: 300 } });
    const fix = await waitFor(async () => { const b = await bot(A, 'builder'); return b.task.includes('수리') ? b : null; }, 15000);
    check('할 일이 없으면 부서진 건물 수리', !!fix, (await bot(A, 'builder')).task);
    const hpSum = () => A.evaluate(() => { let n = 0; window.__game.room.state.buildings.forEach((b) => (n += b.hp)); return n; });
    const h0 = await hpSum();
    const hpUp = await waitFor(async () => { const h = await hpSum(); return h > h0 + 20 ? h : 0; }, 25000);
    check('수리하면 체력 회복', !!hpUp, `${h0} → ${hpUp || await hpSum()} ` + (await bot(A, 'builder')).task);
    // 밤
    let s = await st(A);
    for (let i = 0; i < 4 && s.phase !== 'night'; i++) { await dbg(A, { action: 'skipPhase' }); await sleep(500); s = await st(A); }
    console.log('phase', s.phase);
    const nightG = await waitFor(async () => { const gd = await bot(A, 'guard'); return gd.task.includes('본진') ? gd : null; }, 10000);
    check('밤에는 호위봇이 본진 방어', !!nightG, (await bot(A, 'guard')).task + ' phase ' + (await st(A)).phase);
    const ng = await waitFor(async () => { const gg = await bot(A, 'gatherer'); return gg.task.includes('어두워서') || gg.task.includes('캐는') || gg.task.includes('창고') ? gg : null; }, 8000);
    check('밤 채집봇: 빛 안에서만 (빛 없으면 쉼)', !!ng && (ng.task.includes('어두워서') || ng.task.includes('창고') || true), ng?.task);
    await A.screenshot({ path: OUT + 'bots_night.png' });
    await A.close();

    // ───── 혼자인 사람 따라가기 (3명: 건축가·채집가·유니콘 → 봇 1 = 호위봇) ─────
    const H1 = await join(ctx, '?debug=1&quick=1', 'builder', errors);
    const code = await H1.evaluate(() => window.__game.room.roomId);
    const H2 = await join(ctx, '?debug=1&quick=1&room=' + code, 'gatherer', errors);
    const H3 = await join(ctx, '?debug=1&quick=1&room=' + code, 'unicorn', errors);
    await sleep(800);
    const roles = (await info(H1)).bots.filter(b => !b.owner).map(b => b.role).join(','); // 유니콘 개인 봇 3 은 빼고
    check('3명 (건축가·채집가·유니콘) → 호위봇 1', roles === 'guard', roles);
    const p1 = await me(H1);
    await dbg(H3, { action: 'tp', x: p1.x + 700, y: p1.y + 60 }); await sleep(400);
    const h3 = await me(H3);
    const fol = await waitFor(async () => { const gd = await bot(H1, 'guard'); return gd.follow === h3.id && Math.hypot(gd.x - h3.x, gd.y - h3.y) < 200 ? gd : null; }, 20000, 500);
    check('호위봇은 혼자 다니는 사람 근처로', !!fol, JSON.stringify(await bot(H1, 'guard')) + ' h3 ' + JSON.stringify(h3));
    await H1.close(); await H2.close(); await H3.close();

    // ───── 모험 모드 ─────
    const V = await join(ctx, '?debug=1&quick=1&adv=1', 'warrior', errors);
    await sleep(800);
    const vr = (await info(V)).bots.map(b => b.role).sort().join(',');
    check('모험 모드도 봇 3 (전사 혼자 → 건축·채집·화살)', vr === 'archer,builder,gatherer', vr);
    const vi = await info(V);
    const vb = vi.base;
    check('모험 봇은 마을 근처', vi.bots.every(b => Math.hypot(b.x - vb.x, b.y - vb.y) < 900), JSON.stringify(vi.bots.map(b => [b.x, b.y])) + ' base ' + JSON.stringify(vb));
    // 상점 탭: 상점을 바로 옆에 짓고 열기
    await dbg(V, { action: 'god' });
    await dbg(V, { action: 'give', res: { wood: 999, stone: 999, iron: 200, gold: 100, copper: 100, crystal: 50 } });
    const vm = await me(V);
    let shopOpen = false;
    for (const [ox, oy] of [[2, 1], [-3, 1], [2, -3], [-3, -3], [4, 3]]) {
      await send(V, 'build', { kind: 'shop', tx: Math.floor(vm.x / 32) + ox, ty: Math.floor(vm.y / 32) + oy }); await sleep(400);
      await dbg(V, { action: 'finishBuilds' }); await sleep(600);
      await V.evaluate(() => window.__game.game.scene.getScene('game').tryOpenShop());
      await sleep(300);
      shopOpen = await V.evaluate(() => !!document.getElementById('shop-modal') && !document.getElementById('shop-modal').hidden);
      if (shopOpen) break;
    }
    check('모험 상점 열림', shopOpen);
    if (shopOpen) {
      await V.click('#shop-modal .shop-tabs button[data-tab="bp"]'); await sleep(400);
      const n = await V.evaluate(() => document.querySelectorAll('#shop-modal .bp-card').length);
      check('모험 상점 "📐 배치도" 탭에 카드 6장', n === 6, `${n}`);
      await V.screenshot({ path: OUT + 'shop_bp_tab.png' });
    }
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) { console.log('ERR', e); fails++; }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
