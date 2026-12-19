// 33단계 1: 몬스터가 건물을 부수는가 (생존 둥지·일반·공성·포탑 반격 / 모험 들판)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3391), BASE = `http://localhost:${PORT}/`;
const SAVES = E2E.outDir('s33') + 'saves_a';
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
const bHp = (p, id) => p.evaluate((id) => window.__game.room.state.buildings.get(id)?.hp ?? -1, id);
const mons = (p) => p.evaluate(() => { const o = []; window.__game.room.state.monsters.forEach((m, id) => o.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp })); return o; });
async function put(p, kind, tx, ty) {
  await p.evaluate(() => (window.__put = null));
  await dbg(p, { action: 'putBuilding', kind, tx, ty });
  await p.waitForFunction(() => window.__put, null, { timeout: 4000 });
  return p.evaluate(() => window.__put.id);
}
async function start(browser, q) {
  const A = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  A.on('pageerror', e => console.log('pageerror', e.message));
  await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await A.goto(BASE + '?debug=1&quick=1' + q); await inGame(A);
  await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(500);
  await dbg(A, { action: 'god' }); await dbg(A, { action: 'bots', on: false });
  // 55단계: 밤 몹은 제단이 1순위 — 이 테스트는 "제단 말고 가까운 건물" 규칙을 보므로 제단 노리기를 끔 (제단 순서는 t55a)
  await dbg(A, { action: 'altar', aggro: false, god: true });
  await A.evaluate(() => { window.__put = null; window.__game.room.onMessage('putBuilding', (e) => (window.__put = e)); window.__shots = []; window.__game.room.onMessage('shot', (e) => window.__shots.push(e)); });
  return A;
}
(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  try {
    // ───────── 생존 ─────────
    const A = await start(browser, '');
    await dbg(A, { action: 'setDay', day: 3 });
    check('생존 낮에 시험', (await A.evaluate(() => window.__game.room.state.phase)) === 'day');
    const home = await me(A);
    // 1) 화염 둥지 (불꽃 불새 + 바위곰·다람쥐·풍선 박쥐) 옆 창고, 플레이어는 멀리
    const ms0 = await mons(A);
    const fire = ms0.find(m => m.kind === 'fire_guardian');
    const ftx = Math.floor(fire.x / 32) + 5, fty = Math.floor(fire.y / 32) + 3;
    const st = await put(A, 'storage', ftx, fty);
    await dbg(A, { action: 'tp', x: home.x, y: home.y });
    const h0 = await bHp(A, st);
    await sleep(6000);
    const h1 = await bHp(A, st);
    check('둥지 옆 창고: 플레이어가 멀면 불꽃 불새·졸개가 부숨', h1 < h0, `${h0} → ${h1 < 0 ? '부서짐' : h1}`);
    const fireNow = (await mons(A)).find(m => m.kind === 'fire_guardian');
    check('둥지 몬스터는 둥지 범위를 벗어나 따라오지 않음', Math.hypot(fireNow.x - fire.x, fireNow.y - fire.y) < 520, `${Math.round(Math.hypot(fireNow.x - fire.x, fireNow.y - fire.y))}px`);
    // 둥지 범위 밖 건물은 안 건드림 (둥지에서 20칸)
    const far = await put(A, 'storage', Math.floor(fire.x / 32) + 20, Math.floor(fire.y / 32) + 20);
    await sleep(4000);
    check('둥지 범위 밖(20칸) 창고는 둥지 몬스터가 안 건드림', (await bHp(A, far)) === 250);

    // 2) 일반 몬스터: 플레이어가 멀면 옆 건물 (창고·포탑·생산 건물 모두)
    const tx0 = Math.floor(home.x / 32), ty0 = Math.floor(home.y / 32);
    for (const [kind, dx] of [['storage', 0], ['farm', 6], ['arrow_turret', 12]]) {
      const id = await put(A, kind, tx0 + 14 + dx, ty0 + 10);
      const before = await bHp(A, id);
      await dbg(A, { action: 'tp', x: (tx0 + 14 + dx + 0.5) * 32, y: (ty0 + 10 + 0.5 + 2) * 32 }); await sleep(250);
      await dbg(A, { action: 'spawn', kind: 'wolf', dx: 0, dy: 0 }); await sleep(150);
      await dbg(A, { action: 'tp', x: home.x - 32 * 14, y: home.y - 32 * 14 });
      await sleep(3500);
      const after = await bHp(A, id);
      check(`일반 몬스터(다람쥐): 플레이어가 멀면 가까운 ${kind} 를 침`, after < before, `${before} → ${after < 0 ? '부서짐' : after}`);
    }
    // 3) 플레이어가 가까이 있으면 플레이어 먼저 (일반 몬스터)
    await dbg(A, { action: 'tp', x: home.x, y: home.y }); await sleep(200);
    const ny = Math.floor(home.y / 32) - 12;
    const near = await put(A, 'storage', tx0, ny);
    await dbg(A, { action: 'tp', x: (tx0 + 0.5) * 32, y: (ny + 3.5) * 32 }); await sleep(250);
    await dbg(A, { action: 'spawn', kind: 'zombie', dx: 0, dy: -40 }); await sleep(3000);
    check('플레이어가 가까이 있으면 일반 몬스터는 플레이어를 노림 (창고 그대로)', (await bHp(A, near)) === 250);
    // 4) 공성 몹: 플레이어가 가까이 있어도 건물 먼저
    const sy = Math.floor(home.y / 32) + 12;
    const sid = await put(A, 'storage', tx0, sy);
    await dbg(A, { action: 'tp', x: (tx0 + 0.5) * 32, y: (sy - 2.5) * 32 }); await sleep(250);
    await dbg(A, { action: 'spawn', kind: 'troll', dx: 50, dy: 30 }); await sleep(4000);
    check('공성 몹(바위곰)은 플레이어가 옆에 있어도 건물 먼저', (await bHp(A, sid)) < 250, String(await bHp(A, sid)));
    await dbg(A, { action: 'tp', x: home.x, y: home.y }); await sleep(1500);

    // 5) 포탑 반격: 가까운 몬스터 B 보다 자기를 때린 A 를 먼저
    const ttx = tx0 - 18, tty = ty0 + 2;
    const tur = await put(A, 'arrow_turret', ttx, tty);
    const wall = await put(A, 'stone_wall', ttx + 3, tty);
    await A.evaluate(() => (window.__shots = []));
    await dbg(A, { action: 'tp', x: (ttx + 0.5) * 32, y: (tty + 0.5 + 4) * 32 }); await sleep(250);
    await dbg(A, { action: 'spawn', kind: 'troll', dx: 2.2 * 32, dy: -4 * 32 }); // B: 벽 옆 (포탑에서 2.2칸)
    await dbg(A, { action: 'spawn', kind: 'troll', dx: -2.6 * 32, dy: -4 * 32 }); // A: 포탑 왼쪽 (2.6칸)
    await dbg(A, { action: 'tp', x: home.x, y: home.y + 32 * 20 });
    await sleep(500);
    const trolls = (await mons(A)).filter(m => m.kind === 'troll' && Math.abs(m.y - (tty + 0.5) * 32) < 64 && Math.abs(m.x - (ttx + 0.5) * 32) < 160);
    const tA = trolls.find(m => m.x < (ttx + 0.5) * 32), tB = trolls.find(m => m.x > (ttx + 0.5) * 32);
    await sleep(4500);
    const shots = await A.evaluate((id) => window.__shots.filter(s => s.by === id), tur);
    const toA = shots.filter(s => s.x2 < (ttx + 0.5) * 32).length, toB = shots.filter(s => s.x2 > (ttx + 0.5) * 32).length;
    const turHp = await bHp(A, tur);
    check('포탑 실험 준비: 왼쪽 바위곰은 포탑, 오른쪽은 벽을 침', !!tA && !!tB && turHp < 250 && (await bHp(A, wall)) < 400, `포탑 ${turHp}`);
    const firstA = shots.findIndex(s => s.x2 < (ttx + 0.5) * 32);
    const after = firstA < 0 ? [] : shots.slice(firstA);
    check('포탑: 맞기 전에는 가장 가까운 몬스터, 맞은 뒤로는 자기를 때린 몬스터를 쏨', firstA >= 0 && after.length >= 3 && after.every(s => s.x2 < (ttx + 0.5) * 32), `처음 ${firstA}발은 가까운 쪽 · 그 뒤 ${after.length}발 모두 때린 쪽 (왼쪽 ${toA} · 오른쪽 ${toB})`);
    await A.close();

    // ───────── 모험 ─────────
    const B = await start(browser, '&adv=1');
    await sleep(1500);
    const bh = await me(B);
    const atx = Math.floor(bh.x / 32) + 2, aty = Math.floor(bh.y / 32) + 3;
    const ast = await put(B, 'storage', atx, aty);
    await dbg(B, { action: 'spawn', kind: 'wolf', dx: 3 * 32, dy: 1.5 * 32, wild: true }); await sleep(150);
    await dbg(B, { action: 'tp', x: bh.x + 40 * 32, y: bh.y });
    const ah0 = await bHp(B, ast);
    await sleep(4000);
    const ah1 = await bHp(B, ast);
    check('모험: 잠든 들판 몬스터도 바로 옆 창고는 부숨 (플레이어 40칸 밖)', ah1 < ah0, `${ah0} → ${ah1 < 0 ? '부서짐' : ah1}`);
    await dbg(B, { action: 'tp', x: bh.x, y: bh.y }); await sleep(300);
    const ast2 = await put(B, 'farm', atx, aty + 14);
    await dbg(B, { action: 'tp', x: (atx + 0.5) * 32, y: (aty + 14 + 4.5) * 32 }); await sleep(250);
    await dbg(B, { action: 'spawn', kind: 'zombie', dx: 0, dy: -64, wild: true }); await sleep(150);
    await dbg(B, { action: 'tp', x: (atx + 0.5) * 32 + 15 * 32, y: (aty + 14) * 32 });
    await sleep(4000);
    const fh = await bHp(B, ast2);
    check('모험: 깨어 있는 들판 몬스터도 플레이어가 멀면(15칸) 가까운 건물', fh < 80, `80 → ${fh < 0 ? '부서짐' : fh}`);
  } catch (e) { fails++; console.log('❌ 예외', e.message); }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
})();
