// 27단계 3부: 장비 드롭 — 촌장 집 확정 (세기 · 꼬마용 영웅 이상) · 각자 따로 · 줍기 · 전설 빛기둥 · 재건(모험) · 생존 본부 등급 하락
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3195), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s30');
const SAVES = OUT + 'saves_c';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const hook = (p) => p.evaluate(() => {
  const r = window.__game.room; window.__ev = { drop: [], gone: [], got: [], ri: null, gi: null, rb: [] };
  r.onMessage('gearDrop', (e) => window.__ev.drop.push(e)); r.onMessage('gearGone', (e) => window.__ev.gone.push(e)); r.onMessage('gearGot', (e) => window.__ev.got.push(e));
  r.onMessage('rivalInfo', (e) => (window.__ev.ri = e)); r.onMessage('gearInfo', (e) => (window.__ev.gi = e)); r.onMessage('rivalRebuild', (e) => window.__ev.rb.push(e));
});
const info = async (p) => { await p.evaluate(() => (window.__ev.ri = null)); await dbg(p, { action: 'rivalInfo' }); await p.waitForFunction(() => window.__ev.ri, null, { timeout: 5000 }); return p.evaluate(() => window.__ev.ri); };
const gi = async (p) => { await p.evaluate(() => (window.__ev.gi = null)); await dbg(p, { action: 'gearInfo' }); await p.waitForFunction(() => window.__ev.gi, null, { timeout: 5000 }); return p.evaluate(() => window.__ev.gi); };
const team = (p, t) => p.evaluate((t) => { const out = []; window.__game.room.state.monsters.forEach((m, id) => { if (m.team === t) out.push({ id, kind: m.kind, x: m.x, y: m.y }); }); return out; }, t);
const drops = (p) => p.evaluate(() => window.__ev.drop);
const clearEv = (p) => p.evaluate(() => { window.__ev.drop = []; window.__ev.gone = []; window.__ev.got = []; });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const open = async (url) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await p.goto(BASE + url); await inGame(p); await hook(p);
    return { ctx, p };
  };
  try {
    // ───────── 모험: 2명, 촌장 집 → 각자 확정 장비 ─────────
    let { ctx, p: A } = await open('?debug=1&quick=1&adv=1');
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await dbg(A, { action: 'god' }); await clean(A);
    const code = await A.evaluate(() => window.__game.room.roomId);
    const { ctx: ctxB, p: B } = await open(`?room=${code}&debug=1&quick=1`);
    await send(B, 'chooseClass', { cls: 'hunter' }); await sleep(800); await dbg(B, { action: 'god' }); await clean(B);
    let ri = await info(A);
    const P = ri.find(v => v.key === 'penguin');
    await dbg(A, { action: 'tp', x: P.cx, y: P.cy + 420 }); await dbg(B, { action: 'tp', x: P.cx + 60, y: P.cy + 420 }); await sleep(2000);
    let hall = (await team(A, P.team)).find(m => m.kind === 'rv_hall');
    await dbg(A, { action: 'nuke', amount: 99999999, id: hall.id }); await sleep(1200);
    let dA = await drops(A), dB = await drops(B);
    check('펭귄(×2) 촌장 집: 두 사람 각자 1개 · 고급 이상 확정', dA.length === 1 && dB.length === 1 && dA[0].r >= 1 && dB[0].r >= 1, `A ${JSON.stringify(dA.map(d => d.r))} B ${JSON.stringify(dB.map(d => d.r))}`);
    check('각자 따로: A 는 B 몫을 못 봄', dA[0].id !== dB[0].id);
    await clean(A);
    await dbg(A, { action: 'tp', x: dA[0].x, y: dA[0].y - 120 }); await sleep(900);
    await A.screenshot({ path: OUT + 'drop_hall.png' });
    // A 가 B 몫 위를 지나가도 못 주움 · 자기 것은 주움
    await dbg(A, { action: 'tp', x: dB[0].x, y: dB[0].y }); await sleep(800);
    let gB = await gi(B);
    check('남의 것 위를 지나가도 안 주워짐', gB.drops.length === 1);
    await dbg(A, { action: 'tp', x: dA[0].x, y: dA[0].y }); await sleep(800);
    let gA = await gi(A);
    const got = await A.evaluate(() => window.__ev.got);
    check('내 것은 다가가면 주움 → 가방', gA.drops.length === 0 && gA.bag.length === 1 && got.length === 1 && got[0].name.length > 2, got[0]?.name);
    ri = await info(A);
    const P2 = ri.find(v => v.key === 'penguin');
    const sites = await A.evaluate(() => { const o = {}; window.__game.room.state.rivals.forEach((r, k) => (o[k] = { reviveDay: r.reviveDay, mult10: r.mult10 })); return o; });
    const day = await A.evaluate(() => window.__game.room.state.day);
    check('항복 → 5일 뒤 재건 예약 · 안전 구역', P2.quietUntilDay === day + 5 && P2.safe && sites.penguin.reviveDay === day + 5, JSON.stringify([P2.quietUntilDay, day, P2.safe]));
    await A.click('#minimap'); await sleep(1200);
    await A.screenshot({ path: OUT + 'rebuild_map.png' });
    const mapLabel = await A.evaluate(() => true);
    await A.click('#minimap'); await sleep(300);
    // 하루 전 알림 → 재건
    await clearEv(A);
    await dbg(A, { action: 'setDay', day: day + 4 }); await sleep(800);
    let rb = await A.evaluate(() => window.__ev.rb);
    check('재건 하루 전 알림 (×3)', rb.some(e => e.soon && e.key === 'penguin' && e.mult === 3), JSON.stringify(rb));
    await dbg(A, { action: 'setDay', day: day + 5 }); await sleep(1500);
    rb = await A.evaluate(() => window.__ev.rb);
    ri = await info(A);
    const P3 = ri.find(v => v.key === 'penguin');
    check('재건: 세기 ×2 → ×3 · 안전 구역 사라짐 · 다시 짓기', rb.some(e => !e.soon && e.key === 'penguin') && P3.mult === 3 && !P3.surrendered && !P3.safe && P3.rebuilds === 1, JSON.stringify({ mult: P3.mult, s: P3.surrendered, safe: P3.safe }));
    await sleep(1200); await clean(A);
    await A.screenshot({ path: OUT + 'rebuild_announce.png' });
    // 다시 정복 → 확정 등급 +1 (희귀 이상)
    await clearEv(A); await clearEv(B);
    await dbg(A, { action: 'tp', x: P.cx, y: P.cy + 420 }); await sleep(2000);
    hall = (await team(A, P.team)).find(m => m.kind === 'rv_hall');
    await dbg(A, { action: 'nuke', amount: 99999999, id: hall.id }); await sleep(1200);
    dA = await drops(A); dB = await drops(B);
    check('재건한 마을을 다시 정복: 희귀 이상 확정', dA.length === 1 && dA[0].r >= 2 && dB.length === 1 && dB[0].r >= 2, `${dA.map(d => d.r)} ${dB.map(d => d.r)}`);
    // 꼬마용 금빛 요새: 영웅 이상
    await clearEv(A); await clearEv(B);
    const D = ri.find(v => v.key === 'dragon');
    await dbg(A, { action: 'tp', x: D.cx, y: D.cy + 900 }); await dbg(B, { action: 'tp', x: D.cx, y: D.cy + 900 }); await sleep(2500);
    hall = (await team(A, D.team)).find(m => m.kind === 'rv_hall');
    await dbg(A, { action: 'nuke', amount: 999999999, id: hall.id }); await sleep(1500);
    dA = await drops(A); dB = await drops(B);
    check('꼬마용 금빛 요새 촌장 집: 영웅 이상 확정', dA.length === 1 && dA[0].r >= 3 && dB.length === 1 && dB[0].r >= 3, `${dA.map(d => d.r)} ${dB.map(d => d.r)}`);
    // 벽·포탑 (낮은 확률 → 배율 100) · 정예 · 보스
    await clearEv(A); await clearEv(B);
    await dbg(A, { action: 'gearLuck', mul: 100 });
    const S = ri.find(v => v.key === 'sheep');
    await dbg(A, { action: 'tp', x: S.cx, y: S.cy + 700 }); await dbg(B, { action: 'tp', x: S.cx, y: S.cy + 700 }); await sleep(2500);
    const wall = (await team(A, S.team)).find(m => m.kind === 'rv_wall' || m.kind === 'rv_turret');
    if (wall) { await dbg(A, { action: 'nuke', amount: 99999999, id: wall.id }); await sleep(1000); }
    dA = await drops(A);
    check('AI 벽·포탑도 장비 (확률)', !!wall && dA.length >= 1, `${dA.length}`);
    await clearEv(A);
    await dbg(A, { action: 'tp', x: P.cx - 2000, y: P.cy + 1500 }); await sleep(1500);
    await dbg(A, { action: 'spawn', kind: 'wolf', dx: 80, dy: 0, elite: true }); await sleep(600);
    await dbg(A, { action: 'nuke', amount: 99999 }); await sleep(1000);
    dA = await drops(A);
    check('정예 몬스터도 장비 (확률)', dA.length >= 1, `${dA.length}`);
    await dbg(A, { action: 'gearLuck', mul: 1 });
    // 전설 빛기둥 (그림)
    await clearEv(A);
    await dbg(A, { action: 'gearGive', r: 4, drop: true, dx: 0, dy: -90 });
    await dbg(A, { action: 'gearGive', r: 3, drop: true, dx: -90, dy: -40 });
    await dbg(A, { action: 'gearGive', r: 2, drop: true, dx: 90, dy: -40 });
    await dbg(A, { action: 'gearGive', r: 1, drop: true, dx: -60, dy: 50 });
    await dbg(A, { action: 'gearGive', r: 0, drop: true, dx: 60, dy: 50 });
    await sleep(1600); await clean(A);
    const shown = await A.evaluate(() => window.__game.game.scene.getScene('game').gearDrops.count());
    check('떨어진 장비 5등급이 그림으로 (전설 빛기둥)', shown >= 5, `${shown}`);
    await A.screenshot({ path: OUT + 'drop_rarities.png' });
    await ctxB.close(); await ctx.close();

    // ───────── 생존 악몽: 본부 부활마다 확정 등급 한 단계씩 ─────────
    ({ ctx, p: A } = await open('?debug=1&quick=1&diff=nightmare'));
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await dbg(A, { action: 'god' }); await clean(A);
    const want = [3, 2, 1, 1];
    for (let k = 0; k < 3; k++) {
      ri = (await info(A))[0];
      await clearEv(A);
      await dbg(A, { action: 'tp', x: ri.cx, y: ri.cy + 400 }); await sleep(1500);
      hall = (await team(A, ri.team)).find(m => m.kind === 'rv_hall');
      await dbg(A, { action: 'nuke', amount: 999999999, id: hall.id }); await sleep(1200);
      dA = await drops(A);
      const r2 = (await info(A))[0];
      check(`생존 악몽 본부 ${k + 1}번째: ${['영웅', '희귀', '고급'][k]} 이상 확정`, dA.length === 1 && dA[0].r >= want[k] && r2.hallDowns === k + 1, `r ${dA.map(d => d.r)} downs ${r2.hallDowns}`);
      // 부활 (조용한 날 지나기)
      await dbg(A, { action: 'setDay', day: r2.quietUntilDay }); await sleep(1500);
    }
    // 확률 분포: 1000번 굴려서 최소 등급 지킴 (공유 함수)
    const EQ = require(E2E.ROOT + '/server/dist/shared/src/data/equipment.js');
    let okMin = true; const hist = [0, 0, 0, 0, 0];
    for (let i = 0; i < 2000; i++) { const r = EQ.rollRarity(12, 3); if (r < 3) okMin = false; }
    for (let i = 0; i < 4000; i++) hist[EQ.rollRarity(2, 0)]++;
    const hist12 = [0, 0, 0, 0, 0]; for (let i = 0; i < 4000; i++) hist12[EQ.rollRarity(12, 0)]++;
    check('등급 굴리기: 센 곳일수록 높은 등급', okMin && hist12[3] + hist12[4] > (hist[3] + hist[4]) * 3, `×2 ${hist} / ×12 ${hist12}`);
    await ctx.close();
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('ERROR', e); fails++;
  } finally {
    await browser.close(); server.kill();
    console.log(fails === 0 ? 'ALL PASS' : `${fails} FAIL`);
  }
})();
