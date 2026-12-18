// 62단계 2: 수호자 보스가 보스 구역(사정거리) 안 건물도 부숨 · 사람이 가까이 있으면 사람 먼저
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3392), BASE = `http://localhost:${PORT}/`;
const SAVES = E2E.outDir('t62b') + 'saves';
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const bHp = (p, id) => p.evaluate((id) => window.__game.room.state.buildings.get(id)?.hp ?? -1, id);
const mons = (p) => p.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => o.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, nest: m.nest })); return o; });
async function kill(p, id) { const b = await p.evaluate((id) => { const b = window.__game.room.state.buildings.get(id); return b && { tx: b.tx, ty: b.ty }; }, id); if (b) await dbg(p, { action: 'hitBld', tx: b.tx, ty: b.ty, dmg: 99999 }); await sleep(200); }
async function put(p, kind, tx, ty) {
  await p.evaluate(() => (window.__put = null));
  await dbg(p, { action: 'putBuilding', kind, tx, ty });
  await p.waitForFunction(() => window.__put, null, { timeout: 4000 });
  return p.evaluate(() => window.__put.id);
}
(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', ADMIN_KEY: KEY, PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  try {
    const A = await browser.newPage({ viewport: { width: 1000, height: 700 } });
    A.on('pageerror', e => console.log('pageerror', e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(500);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'bots', on: false });
    await dbg(A, { action: 'altar', aggro: false, god: true });
    await A.evaluate(() => { window.__put = null; window.__game.room.onMessage('putBuilding', (e) => (window.__put = e)); });
    await dbg(A, { action: 'setDay', day: 3 });
    const ms = await mons(A);
    const g = ms.find(m => m.kind === 'frost_guardian');
    check('서리 둥지 수호자가 있음', !!g);
    // 졸개는 치워 둠 (수호자만 보려고)
    for (const m of ms) if (!m.kind.endsWith('_guardian') && Math.hypot(m.x - g.x, m.y - g.y) < 1200) await dbg(A, { action: 'nuke', id: m.id, amount: 99999, nest: m.nest >= 0 ? true : undefined });
    const nest = { x: g.x, y: g.y };
    const sign = nest.x > 2000 ? -1 : 1; // 맵 안쪽 방향
    // 1) 둥지 끈(470px) 밖 · 보스 구역(560px) 안 건물 — 사람은 멀리
    const edge = await put(A, 'stone_wall', Math.floor((nest.x + sign * 505) / 32), Math.floor(nest.y / 32) + 3);
    await dbg(A, { action: 'tp', x: nest.x + sign * 1400, y: nest.y + 600 });
    const e0 = await bHp(A, edge);
    let e1 = e0;
    for (let i = 0; i < 50 && e1 === e0; i++) { await sleep(500); e1 = await bHp(A, edge); }
    { const gg = (await mons(A)).find(m => m.kind === 'frost_guardian'); const bd = await A.evaluate((id) => { const b = window.__game.room.state.buildings.get(id); return b && { x: b.tx * 32 + 16, y: b.ty * 32 + 16 }; }, edge);
      check('구역 끝(둥지 끈 밖) 건물도 보스가 가서 부숨', e1 < e0, `${e0} → ${e1 < 0 ? '부서짐' : e1} · 보스 둥지에서 ${Math.round(Math.hypot(gg.x - nest.x, gg.y - nest.y))} · 건물까지 ${bd ? Math.round(Math.hypot(gg.x - bd.x, gg.y - bd.y)) : '-'} · 건물 둥지에서 ${bd ? Math.round(Math.hypot(bd.x - nest.x, bd.y - nest.y)) : '-'}`); }
    // 2) 사람이 구역 안에 있어도 멀면(7칸 넘게) 가까운 건물부터
    await kill(A, edge); // 앞 건물은 치움 (더 가까워서 계속 때릴 수 있음)
    const g2 = (await mons(A)).find(m => m.kind === 'frost_guardian');
    const t1 = await put(A, 'stone_wall', Math.floor((g2.x - sign * 100) / 32), Math.floor((g2.y - 40) / 32));
    await dbg(A, { action: 'tp', x: g2.x + sign * 330, y: g2.y + 120 });
    const b0 = await bHp(A, t1);
    let b1 = b0;
    for (let i = 0; i < 16 && b1 === b0; i++) { await sleep(500); b1 = await bHp(A, t1); }
    { const gg = (await mons(A)).find(m => m.kind === 'frost_guardian'); const bd = await A.evaluate((id) => { const b = window.__game.room.state.buildings.get(id); return b && { x: b.tx * 32 + 16, y: b.ty * 32 + 16 }; }, t1);
      const me = await A.evaluate(() => { const q = window.__game.room.state.players.get(window.__game.room.sessionId); return { x: q.x, y: q.y }; });
      check('사람이 멀리(구역 안) 있어도 보스가 가까운 건물을 부숨', b1 < b0, `${b0} → ${b1 < 0 ? '부서짐' : b1} · id ${t1} · 보스→건물 ${bd ? Math.round(Math.hypot(gg.x - bd.x, gg.y - bd.y)) : '-'} · 보스→사람 ${Math.round(Math.hypot(gg.x - me.x, gg.y - me.y))} · 보스 둥지에서 ${Math.round(Math.hypot(gg.x - nest.x, gg.y - nest.y))} · 처음 ${Math.round(Math.hypot(g2.x - nest.x, g2.y - nest.y))}`); }
    await kill(A, t1);
    // 3) 사람이 바로 옆이면 사람 먼저 — 반대쪽 건물은 그대로
    await sleep(800);
    const g3 = (await mons(A)).find(m => m.kind === 'frost_guardian');
    for (const m of await mons(A)) if (!m.kind.endsWith('_guardian') && Math.hypot(m.x - g.x, m.y - g.y) < 1200) await dbg(A, { action: 'nuke', id: m.id, amount: 99999, nest: m.nest >= 0 ? true : undefined }); /* 다시 나온 졸개 치움 */
    const far = await put(A, 'stone_wall', Math.floor((g3.x - sign * 300) / 32), Math.floor(g3.y / 32));
    await dbg(A, { action: 'tp', x: g3.x + sign * 60, y: g3.y });
    const hits0 = await A.evaluate(() => window.__game.room.state.players.get(window.__game.room.sessionId).hp);
    const f0 = await bHp(A, far);
    await A.evaluate(() => { window.__atk = 0; window.__game.room.onMessage('monsterAttack', () => window.__atk++); });
    for (let i = 0; i < 6; i++) { await sleep(500); for (const m of await mons(A)) if (!m.kind.endsWith('_guardian') && Math.hypot(m.x - g.x, m.y - g.y) < 1200) await dbg(A, { action: 'nuke', id: m.id, amount: 99999, nest: m.nest >= 0 ? true : undefined }); }
    const f1 = await bHp(A, far);
    const g4 = (await mons(A)).find(m => m.kind === 'frost_guardian');
    const me = await A.evaluate(() => { const q = window.__game.room.state.players.get(window.__game.room.sessionId); return { x: q.x, y: q.y }; });
    check('사람이 바로 옆이면 사람 먼저 (반대쪽 건물은 그대로 · 보스가 사람 곁에 있음)', f1 === f0 && Math.hypot(g4.x - me.x, g4.y - me.y) < 200, `건물 ${f0} → ${f1} · 거리 ${Math.round(Math.hypot(g4.x - me.x, g4.y - me.y))} · 체력 ${hits0}`);
    await kill(A, far);
    // 4) 운영자 [보스] 탭 버튼: 수호자 곁에 돌벽 → 보스가 부숨
    await A.evaluate(() => { window.__ar = null; window.__game.room.onMessage('adminResult', (e) => (window.__ar = e)); });
    await send(A, 'adminLogin', { key: KEY }); await sleep(500);
    await dbg(A, { action: 'tp', x: nest.x + sign * 1400, y: nest.y + 600 }); await sleep(300);
    await A.evaluate(() => (window.__ar = null));
    await send(A, 'admin', { op: 'bossWall' });
    await A.waitForFunction(() => window.__ar && window.__ar.op === 'bossWall', null, { timeout: 4000 });
    const ar = await A.evaluate(() => window.__ar);
    let w1 = ar.id ? await bHp(A, ar.id) : -1; const w0 = w1;
    for (let i = 0; i < 30 && ar.id && w1 === w0; i++) { await sleep(500); w1 = await bHp(A, ar.id); }
    check('운영자 [🧱 수호자 곁에 돌벽 놓기] → 보스가 부숨', ar.ok && !!ar.id && w1 < w0, `${ar.text || ar.reason} · ${w0} → ${w1}`);
    await A.close();
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    await browser.close();
    server.kill();
    console.log(fails === 0 ? '모두 통과' : `실패 ${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
