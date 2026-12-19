const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const BASE = `http://localhost:${E2E.port(3100)}/`;
const SHOT = E2E.outDir();

const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, dead: q.dead, perks: Array.from(q.perks), opts: Array.from(q.perkOptions), pending: q.perkPending, kills: q.kills }; });
const st = (p) => p.evaluate(() => { const s = window.__game.room.state; const o = {}; for (const k of ['phase', 'day', 'wood', 'stone', 'ore', 'iron', 'copper_ore', 'copper', 'gold_ore', 'gold', 'crystal_ore', 'crystal', 'weaponLevel', 'gameOver', 'food']) o[k] = s[k]; o.monsters = s.monsters.size; o.buildings = s.buildings.size; return o; });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const ev = (p, name) => p.evaluate((n) => window.__ev[n] ?? [], name);
const clearEv = (p) => p.evaluate(() => { for (const k in window.__ev) window.__ev[k] = []; });
const monsters = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, slowed: m.slowed })); return out; });
const buildingsOf = (p, kind) => p.evaluate((k) => { const out = []; window.__game.room.state.buildings.forEach((b, id) => { if (!k || b.kind === k) out.push({ id, kind: b.kind, tx: b.tx, ty: b.ty, hp: b.hp, progress: b.progress }); }); return out; }, kind);
async function waitFor(fn, timeout = 8000, step = 100) { const t0 = Date.now(); while (Date.now() - t0 < timeout) { const v = await fn(); if (v) return v; await sleep(step); } return null; }

(async () => {
  await E2E.startServer(E2E.port(3100), { DEBUG_COMMANDS: '1', NO_NESTS: '1', NO_SPAWN_SAFE: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '60' }); // 옛 테스트: 서버를 직접 띄움
  const walk = async (p, tx, ty, stopDist = 30, timeout = 20000) => { const t0 = Date.now(); const held = new Set();
    const set = async (k, on) => { if (on && !held.has(k)) { held.add(k); await p.keyboard.down(k); } if (!on && held.has(k)) { held.delete(k); await p.keyboard.up(k); } };
    while (Date.now() - t0 < timeout) { const m = await me(p); const dx = tx - m.x, dy = ty - m.y; if (Math.hypot(dx, dy) < stopDist) break;
      await set('ArrowRight', dx > 6); await set('ArrowLeft', dx < -6); await set('ArrowDown', dy > 6); await set('ArrowUp', dy < -6); await sleep(40); }
    for (const k of [...held]) await p.keyboard.up(k); await sleep(200); };
  const browser = await chromium.launch();
  const errors = [];
  const open = async (opts, url, cls) => {
    const p = await (await browser.newContext(opts)).newPage(); await p.addInitScript(() => { try { const k = 'coop-survival.settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); if (s.advancedKeys === undefined) { s.advancedKeys = true; s.spaceAttack = true; s.softScreen = false; localStorage.setItem(k, JSON.stringify(s)); } } catch {} }); /* 35단계: 옛 테스트는 R·F 등 고급 단축키를 씀 */
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView);
    await p.evaluate(() => {
      window.__ev = {}; const r = window.__game.room;
      for (const n of ['harvest', 'shot', 'projectile', 'projectileEnd', 'bossCast', 'blast', 'bossSpawn', 'bossDefeated', 'monsterHit', 'weaponUpgraded', 'buildError']) {
        window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e));
      }
      r.onMessage('projectiles', (arr) => { for (const e of arr) window.__ev.projectile?.push(e); }); // 25단계: 한 틱에 여러 발은 묶어서 옴
    });
    await p.click(`.class-card[data-cls="${cls}"]`); await E2E.confirmPick(p);
    await sleep(300);
    return p;
  };
  const A = await open({ viewport: { width: 1200, height: 760 } }, BASE + '?debug=1&quick=1', 'warrior');
  await dbg(A, { action: 'altar', aggro: false, god: true }); // 55단계: 이 테스트는 몹이 사람을 쫓는 동작을 봄 (제단 노리기는 t55a)
  const code = await A.evaluate(() => window.__game.room.roomId);
  const B = await open({ ...devices['Galaxy S24'] }, `${BASE}?room=${code}&debug=1&quick=1`, 'builder');
  const C = await open({ viewport: { width: 900, height: 650 } }, `${BASE}?room=${code}&debug=1&quick=1`, 'hunter');
  for (const p of [A, B, C]) await dbg(p, { action: 'god' });

  // ───────── 광석 분포 ─────────
  const ores = await A.evaluate(() => { const s = window.__game.room.state; const half = s.mapWidth / 2; const out = {};
    s.resources.forEach(n => { const d = Math.hypot(n.x - half, n.y - half) / half; const o = (out[n.kind] ??= { n: 0, min: 9, sum: 0 }); o.n++; o.min = Math.min(o.min, d); o.sum += d; });
    for (const k in out) out[k].avg = +(out[k].sum / out[k].n).toFixed(2), out[k].min = +out[k].min.toFixed(2), delete out[k].sum; return out; });
  console.log('   광석 분포 (중앙~가장자리 비율):', JSON.stringify(ores));
  check('새 광석 배치 (구리/금/수정)', ores.copper_vein?.n >= 40 && ores.gold_vein?.n >= 25 && ores.crystal_node?.n >= 15);
  check('바깥쪽일수록 희귀 (최소 거리: 구리 ≥0.35, 금 ≥0.6, 수정 ≥0.8)', ores.copper_vein.min >= 0.35 && ores.gold_vein.min >= 0.6 && ores.crystal_node.min >= 0.8 && ores.crystal_node.avg > ores.gold_vein.avg && ores.gold_vein.avg > ores.copper_vein.avg);
  const hiddenStock = await A.evaluate(() => ['copper', 'gold', 'crystal'].every(id => document.querySelector(`[data-res="${id}"]`).hidden));
  check('창고 줄: 0개인 상위 자원은 숨김', hiddenStock);

  // ───────── 기술 단계 ─────────
  const lock = (k) => A.evaluate((k) => window.__game.game.scene.getScene('game').validate.call(Object.assign(window.__game.game.scene.getScene('game'), { selectedKind: k }), { tx: 50, ty: 47 }), k);
  check('대장간: 화로 전엔 잠김', (await lock('blacksmith') ?? '').includes('화로'), await lock('blacksmith'));
  check('금 벽: 대장간 전엔 잠김', (await lock('gold_wall') ?? '').includes('대장간'));
  check('감시탑: 작업대 전엔 잠김', (await lock('watchtower') ?? '').includes('작업대'));

  // 재료 주고 기지 짓기 (A 위치 주변)
  await dbg(A, { action: 'give', res: { wood: 600, stone: 600, iron: 200, copper: 200, gold: 100, crystal: 100, food: 100 } });
  const a0 = await me(A);
  const tx0 = Math.floor(a0.x / 32), ty0 = Math.floor(a0.y / 32);
  // 자리가 막혔으면(동료가 서 있음 등) 근처 다른 칸
  const place = async (kind, dx, dy) => {
    const tries = [[dx, dy], [dx, dy + 1], [dx + 1, dy], [dx - 1, dy], [dx, dy - 1], [dx + 1, dy + 1], [dx - 1, dy - 1], [dx + 2, dy], [dx - 2, dy], [dx, dy + 2], [dx + 2, dy + 2], [dx - 2, dy + 2]]; /* 64단계: 나무·바위가 막으면 조금 더 먼 칸도 */
    for (const [x, y] of tries) {
      const n0 = (await buildingsOf(A, kind)).length; await clearEv(A);
      await send(A, 'build', { kind, tx: tx0 + x, ty: ty0 + y });
      // 지어졌거나(개수 늘어남) 거절(buildError)될 때까지 기다림 — 늦게 보이는 건물을 또 짓지 않게
      const ok = await waitFor(async () => ((await buildingsOf(A, kind)).length > n0 ? 'ok' : (await ev(A, 'buildError')).length ? 'err' : null), 1500, 50);
      if (ok === 'ok') break;
      if (!ok) console.log(`   place ${kind} (${x},${y}): 응답 없음`);
    }
    if ((await buildingsOf(A, kind)).length === 0) console.log(`   place ${kind}: 못 지음 ${JSON.stringify(await ev(A, 'buildError'))}`);
    await dbg(A, { action: 'finishBuilds' }); await sleep(150);
  };
  await place('workbench', -2, -2);
  await place('furnace', 0, -3);
  check('화로 뒤 대장간 잠금 해제', (await lock('blacksmith')) === null || !(await lock('blacksmith')).includes('먼저'));
  await place('blacksmith', 1, -3);
  // 8-A: 창고 기본 한도가 100 으로 줄어서, 넉넉히 준 자원이 한도에 막히지 않게 창고 4개 (+400)
  for (const [dx, dy] of [[-1, 2], [0, 2], [1, 2], [0, 3]]) await place('storage', dx, dy);
  console.log('   창고 한도', await A.evaluate(() => window.__game.room.state.storageCap));
  const built = await buildingsOf(A);
  check('작업대 → 화로 → 대장간 건설', ['workbench', 'furnace', 'blacksmith'].every(k => built.some(b => b.kind === k && b.progress === 100)), built.map(b => b.kind).join(','));
  check('금 벽 잠금 해제', !((await lock('gold_wall')) ?? '').includes('먼저'));

  // ───────── 대장간: 무기 강화 ─────────
  await A.waitForSelector('#btn-forge:not([hidden])', { state: 'attached', timeout: 3000 }).catch(() => {});
  check('대장간 근처: 강화 버튼 켜짐 (20단계부터 PC 는 버튼 줄을 숨기고 F/E 로 강화)', await A.$eval('#btn-forge', e => !e.hidden), await A.textContent('#btn-forge small'));
  const sBefore = await st(A);
  // 39단계부터 F 는 네 번째 스킬 — 강화는 E(상호작용)·강화 버튼. 화로와 붙어 있어 E 가 화로를 고를 수 있으니 버튼으로
  await A.$eval('#btn-forge', e => e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await waitFor(async () => (await st(A)).weaponLevel === 1, 3000);
  const sAfter = await st(A);
  check('강화 버튼 → 무기 1강 (철 10, 구리 5 소모)', sAfter.weaponLevel === 1 && (sBefore.iron - sAfter.iron) + (sBefore.ore - sAfter.ore) === 10 && sBefore.copper - sAfter.copper === 5, `iron ${sBefore.iron}→${sAfter.iron}, 화로가 제련한 철광석 ${sBefore.ore - sAfter.ore}`);
  check('HUD 무기 단계 표시', (await A.textContent('#weapon-level')).includes('1강'));
  // 피해 확인: 전사 (12+3)×1.5 = 23
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 40, dy: 0 });
  await sleep(400);
  await send(A, 'attack', { ax: 1, ay: 0 });
  await sleep(300);
  const hits = (await ev(A, 'monsterHit')).filter(h => h.by === a0.id);
  check('강화된 근접 피해 23 (=(12+3)×1.5)', hits.some(h => h.damage === 23 || h.damage === 46), JSON.stringify(hits.map(h => h.damage)));
  await dbg(A, { action: 'nuke' });
  await sleep(300);

  // ───────── 해골 궁수 ─────────
  for (const p of [A, B, C]) await dbg(p, { action: 'god' }); // 실제로 맞아 보기
  const hpSum = async () => A.evaluate(() => { let s = 0; window.__game.room.state.players.forEach(q => (s += q.hp)); return s; });
  const hp0 = await hpSum();
  const c0 = await me(C);
  await clearEv(C);
  await dbg(C, { action: 'spawn', kind: 'skeleton', dx: 0, dy: -320 });
  let shotAt = await waitFor(async () => { const p = await ev(C, 'projectile'); return p.length ? p[0] : null; }, 12000);
  if (!shotAt) {
    // 66단계: 북쪽 작업대·화로·대장간을 돌아오느라 늦을 때가 있음 → 열린 서쪽에서 한 마리 더
    console.log('   해골이 12초 안에 안 쏨 → 서쪽에서 다시', JSON.stringify((await monsters(C)).filter(m => m.kind === 'skeleton')));
    await dbg(C, { action: 'spawn', kind: 'skeleton', dx: -320, dy: 0 });
    shotAt = await waitFor(async () => { const p = await ev(C, 'projectile'); return p.length ? p[0] : null; }, 12000);
  }
  const shootDist = shotAt ? await C.evaluate((p) => { let d = 1e9; window.__game.room.state.players.forEach(q => { if (!q.dead) d = Math.min(d, Math.hypot(q.x - p.x1, q.y - p.y1)); }); return d; }, shotAt) : -1;
  check('해골 궁수: 다가와서 사거리(170) 안에서 쏨', !!shotAt && shootDist <= 185 && shootDist > 100, `쏜 거리 ${shootDist.toFixed(0)}px (사냥꾼 활 300)`);
  await sleep(800);
  const hp1 = await hpSum();
  check('해골 화살에 맞음 (피해 9)', hp1 <= hp0 - 7, `팀 체력 합 ${hp0}→${hp1}`);
  if (hp1 > hp0 - 7) console.log('   diag', JSON.stringify({ proj: await ev(C, 'projectile'), end: await ev(C, 'projectileEnd'), players: await A.evaluate(() => { const o = []; window.__game.room.state.players.forEach((q, id) => o.push([id, q.x, q.y, q.hp])); return o; }), b: await buildingsOf(A) }));
  for (const p of [A, B]) await dbg(p, { action: 'god' });
  // 가까이 가면 도망
  const sk = (await monsters(C)).find(m => m.kind === 'skeleton');
  if (!sk) console.log('   (궁수가 없음)', JSON.stringify(await monsters(C)));
  const cP = await me(C);
  await walk(C, sk.x, sk.y, 60, 4000);
  const cClose = await me(C);
  const skBefore = (await monsters(C)).find(m => m.kind === 'skeleton');
  const d1 = Math.hypot(skBefore.x - cClose.x, skBefore.y - cClose.y);
  await sleep(1200);
  const skAfter = (await monsters(C)).find(m => m.kind === 'skeleton');
  const d2 = skAfter ? Math.hypot(skAfter.x - cClose.x, skAfter.y - cClose.y) : 0;
  // 다가가는 동안 이미 도망치므로(105px 안이면 도망, 약 137px 까지 벌어지면 멈춤) 거리를 유지했는지 + 처음 자리에서 물러났는지로 확인
  const moved = skAfter ? Math.hypot(skAfter.x - sk.x, skAfter.y - sk.y) : 0;
  check('가까이 가면 도망감 (거리 유지)', d2 >= 120 && moved > 30, `${d1.toFixed(0)}px → ${d2.toFixed(0)}px · 궁수 이동 ${moved.toFixed(0)}px`);
  await C.screenshot({ path: SHOT + 'b7_skeleton.png' });
  await dbg(C, { action: 'god' });
  await dbg(A, { action: 'nuke' });

  // ───────── 제련 ─────────
  await dbg(A, { action: 'give', res: { ore: 0 } });
  const s1 = await st(A);
  await dbg(A, { action: 'give', res: { copper_ore: 2, gold_ore: 1, crystal_ore: 1 } });
  await sleep(16000);
  const s2 = await st(A);
  check('화로: 구리·금·수정 광석 제련', s2.copper - s1.copper >= 1 && s2.gold - s1.gold >= 1 && s2.crystal - s1.crystal >= 1 && s2.copper_ore < s1.copper_ore + 2,
    `copper ${s1.copper}→${s2.copper}, gold ${s1.gold}→${s2.gold}, crystal ${s1.crystal}→${s2.crystal}, ore ${s1.ore}→${s2.ore} iron ${s1.iron}→${s2.iron}`);
  const cap = await A.evaluate(() => window.__game.room.state.storageCap);
  if (s1.iron >= cap) check('화로: 철이 가득(한도 초과)이면 철광석은 제련하지 않고 둠', s2.ore === s1.ore && s2.iron === s1.iron, `ore ${s1.ore}→${s2.ore}, iron ${s1.iron} (한도 ${cap})`);
  else check('화로: 철 자리가 있으면 철광석도 번갈아 제련', s2.ore < s1.ore && s2.iron > s1.iron, `ore ${s1.ore}→${s2.ore}, iron ${s1.iron}→${s2.iron} (한도 ${cap})`);
  // 한도 초과 상황: 철을 한도 위로 채우면 철광석은 그대로
  await dbg(A, { action: 'give', res: { iron: cap, ore: 3 } });
  await sleep(400);
  const s3 = await st(A);
  await sleep(12000);
  const s4 = await st(A);
  check('화로: 철이 가득(한도 초과)이면 철광석은 제련하지 않고 둠', s4.ore === s3.ore && s4.iron === s3.iron, `ore ${s3.ore}→${s4.ore}, iron ${s3.iron} (한도 ${cap})`);

  // ───────── 새 건물 전부 짓기 ─────────
  for (const [k, dx, dy] of [['gold_wall', -3, 2], ['slow_trap', 3, 0], ['explosive_trap', 4, 1], ['cannon_turret', -2, 3], ['magic_turret', 2, 3], ['watchtower', -4, -1], ['lamp_tower', 4, -2], ['auto_harvester', 0, 4]]) await place(k, dx, dy);
  const kinds = ['gold_wall', 'slow_trap', 'explosive_trap', 'cannon_turret', 'magic_turret', 'watchtower', 'lamp_tower', 'auto_harvester'];
  // 66단계: 느린 환경에선 마지막 건물의 "완성(100)" 이 화면 상태에 0.15초 넘게 늦게 옴 → 다 완성될 때까지 조금 기다림
  await waitFor(async () => { const bs = await buildingsOf(A); return kinds.every(k => bs.some(b => b.kind === k && b.progress === 100)); }, 3000, 100);
  const all = await buildingsOf(A);
  const missing = kinds.filter(k => !all.some(b => b.kind === k && b.progress === 100));
  check('새 건물 8종 건설', missing.length === 0, missing.length ? `없음: ${missing}, err=${JSON.stringify(await ev(A, 'buildError'))}` : '');
  const gw = all.find(b => b.kind === 'gold_wall');
  check('금 벽 체력 1800', gw?.hp === 1800, `${gw?.hp}`);

  // 감속 함정
  const slowT = all.find(b => b.kind === 'slow_trap');
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: (slowT.tx - tx0) * 32 + (a0.x % 32 < 16 ? 16 : 16) - (a0.x % 32) + 0, dy: (slowT.ty - ty0) * 32 + 16 - (a0.y % 32) });
  const slowed = await waitFor(async () => (await monsters(A)).some(m => m.slowed), 3000);
  check('감속 함정: 밟은 좀비가 느려짐 (slowed)', !!slowed);
  await sleep(300);
  await A.screenshot({ path: SHOT + 'b7_base.png' });
  await dbg(A, { action: 'nuke' });
  await sleep(200);

  // 폭발 함정
  await clearEv(A);
  const exT = all.find(b => b.kind === 'explosive_trap');
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: (exT.tx - tx0) * 32 + 16 - (a0.x % 32), dy: (exT.ty - ty0) * 32 + 16 - (a0.y % 32) });
  await waitFor(async () => (await ev(A, 'blast')).some(b => b.kind === 'explosion'), 3000);
  const blasts = await ev(A, 'blast');
  const exGone = !(await buildingsOf(A, 'explosive_trap')).length;
  check('폭발 함정: 밟으면 폭발 + 함정 사라짐(1회용)', blasts.some(b => b.kind === 'explosion') && exGone, JSON.stringify(blasts));
  const exHit = (await ev(A, 'monsterHit')).find(h => h.by === exT.id);
  check('폭발 피해 70', exHit?.damage === 70, JSON.stringify(exHit));
  await A.screenshot({ path: SHOT + 'b7_explosion.png' });

  // 대포 / 마법 포탑
  await clearEv(A);
  for (let i = 0; i < 4; i++) await dbg(A, { action: 'spawn', kind: 'zombie', dx: -60 + i * 30, dy: 220 });
  await waitFor(async () => { const s = await ev(A, 'shot'); return s.some(x => x.kind === 'cannon') && s.some(x => x.kind === 'magic'); }, 6000);
  const shots = await ev(A, 'shot');
  const magicSegs = shots.filter(s => s.kind === 'magic');
  check('대포 포탑: 포탄 + 범위 피해', shots.some(s => s.kind === 'cannon') && (await ev(A, 'blast')).some(b => b.kind === 'cannon'));
  await sleep(2500);
  const mt = all.find(b => b.kind === 'magic_turret');
  const magicAll = (await ev(A, 'shot')).filter(s => s.kind === 'magic' && s.by === mt.id);
  const fromTurret = magicAll.filter(s => Math.abs(s.x1 - (mt.tx + 0.5) * 32) < 2).length;
  check('마법 포탑: 번개가 여러 마리에게 튐', magicAll.length - fromTurret >= 1, `발사 ${fromTurret}번, 튄 번개 ${magicAll.length - fromTurret}개`);
  await sleep(150);
  await A.screenshot({ path: SHOT + 'b7_turrets.png' });
  await dbg(A, { action: 'nuke' });

  // 자동 채집기: 주변에 자원이 없으면 아무 일 없음 → 나무를 찾아 옆에 하나 더 짓기
  await clearEv(A);
  const tree = await A.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); let best = null, bd = 1e9;
    r.state.resources.forEach((n, id) => { if (!n.alive) return; const d = Math.hypot(n.x - m.x, n.y - m.y); if (d < bd) { bd = d; best = { id, x: n.x, y: n.y, kind: n.kind }; } }); return best; });
  // 플레이어를 나무 근처로 (디버그 순간이동이 없으니 걷기)

  await dbg(A, { action: 'tp', x: tree.x, y: tree.y + 115 }); await sleep(300);
  for (const [ox, oy] of [[0, 56], [56, 0], [-56, 0], [0, -56], [56, 56], [-56, 56]]) {
    const n0 = (await buildingsOf(A, 'auto_harvester')).length;
    await send(A, 'build', { kind: 'auto_harvester', tx: Math.floor((tree.x + ox) / 32), ty: Math.floor((tree.y + oy) / 32) });
    await sleep(200);
    if ((await buildingsOf(A, 'auto_harvester')).length > n0) break;
  }
  await sleep(150); await dbg(A, { action: 'finishBuilds' });
  const ah = (await buildingsOf(A, 'auto_harvester')).map(b => b.id);
  await waitFor(async () => (await ev(A, 'harvest')).some(h => ah.includes(h.by)), 10000); // 8-A: 6초마다
  const ahHarv = (await ev(A, 'harvest')).filter(h => ah.includes(h.by));
  if (!ahHarv.length) console.log('   diag', JSON.stringify({ tree, me: await me(A), ah: await buildingsOf(A, 'auto_harvester'), err: await ev(A, 'buildError') }));
  check('자동 채집기: 주변 자원을 주기적으로 캠', ahHarv.length >= 1, JSON.stringify(ahHarv.slice(0, 2)));

  // 감시탑 시야
  await walk(A, a0.x, a0.y, 20);
  const wt = (await buildingsOf(A, 'watchtower'))[0];
  await dbg(A, { action: 'tp', x: (wt.tx + 0.5) * 32, y: (wt.ty + 1.5) * 32 });
  await sleep(1500);
  const zoomNear = await A.evaluate(() => window.__game.game.scene.getScene('game').cameras.main.zoom);
  await walk(A, a0.x + 200, a0.y, 20);
  await sleep(1500);
  const zoomFar = await A.evaluate(() => window.__game.game.scene.getScene('game').cameras.main.zoom);
  console.log('   diag wt', JSON.stringify(wt), JSON.stringify(await me(A)));
  check('감시탑 근처: 시야 확장 (줌 아웃) / 멀어지면 원래대로', zoomNear < 0.75 && zoomFar > 0.97, `near ${zoomNear.toFixed(2)} far ${zoomFar.toFixed(2)}`);
  await walk(A, a0.x, a0.y, 20);

  // ───────── 보스 (5일차: 골렘) ─────────
  for (const p of [A, B, C]) await clearEv(p);
  await dbg(A, { action: 'setDay', day: 5 });
  await sleep(300);
  check('보스 날 낮: 경고 표시', await A.isVisible('#boss-warning'), await A.textContent('#boss-warning'));
  await dbg(A, { action: 'skipPhase' });
  const spawn = await waitFor(async () => (await ev(A, 'bossSpawn'))[0], 10000);
  check('5일차 밤: 보스(골렘) 등장', spawn?.kind === 'golem', JSON.stringify(spawn));
  await sleep(500);
  const barA = await A.isVisible('#boss-bar'), barB = await B.isVisible('#boss-bar');
  check('보스 체력바 (PC/폰)', barA && barB, await A.textContent('#boss-name'));
  const boss = (await monsters(A)).find(m => m.kind === 'golem');
  console.log(`   골렘 체력 ${boss?.hp}/${boss?.maxHp} (3명, 5일차)`);
  // 보스가 다가오게 기다리며 패턴 수집
  await waitFor(async () => new Set((await ev(A, 'bossCast')).map(c => c.pattern)).size >= 3, 40000, 500);
  const casts = await ev(A, 'bossCast');
  const pats = [...new Set(casts.map(c => c.pattern))];
  check('골렘 패턴 2~3개 (내려찍기/바위/돌진)', pats.length >= 2, pats.join(','));
  await A.screenshot({ path: SHOT + 'b7_boss_golem.png' });
  await B.screenshot({ path: SHOT + 'b7_boss_golem_m.png' });
  // 처치 → 보상
  const sb = await st(A); const kb = (await me(A)).kills;
  for (const p of [A, B, C]) await clearEv(p);
  await dbg(A, { action: 'nuke' });
  const def = await waitFor(async () => (await ev(A, 'bossDefeated'))[0], 3000);
  await sleep(400);
  const sa = await st(A); const ma = await me(A); const mb = await me(B);
  check('골렘 처치: 큰 보상 (금+12, 수정+4)', def && sa.gold - sb.gold === 12 && sa.crystal - sb.crystal === 4, `gold ${sb.gold}→${sa.gold}`);
  check('처치 보상: 모두 처치 수 +15, 능력 선택 +1', ma.kills - kb >= 15 && mb.opts.length === 3, `kills ${kb}→${ma.kills}, B opts ${mb.opts}`);
  check('보스 체력바 사라짐', !(await A.isVisible('#boss-bar')));
  await A.screenshot({ path: SHOT + 'b7_boss_dead.png' });

  // ───────── 능력 선택 ─────────
  check('능력 선택 창 표시 (PC/폰)', await A.isVisible('#perk-modal') && await B.isVisible('#perk-modal'));
  await B.screenshot({ path: SHOT + 'b7_perk_m.png' });
  await A.screenshot({ path: SHOT + 'b7_perk.png' });
  // A: 클릭
  const optA = (await me(A)).opts;
  await A.click(`.perk-card[data-perk="${optA[0]}"]`);
  await sleep(400);
  const pa = await me(A);
  // 14단계: 보스 경험치로 레벨업 선택이 더 남아 있을 수 있음 → 고른 만큼 기록되고 선택지가 바뀌면 OK
  check('PC: 카드 클릭으로 선택 → 중첩 기록', pa.perks.reduce((a, b) => a + b, 0) === 1 && (pa.opts.length === 0 || pa.opts.join() !== optA.join()), optA[0]);
  for (let i = 0; i < 20 && (await me(A)).opts.length; i++) { await send(A, 'choosePerk', { id: (await me(A)).opts[0] }); await sleep(150); }
  check('다 고르면 창 닫힘', !(await A.isVisible('#perk-modal')));
  check('내 능력 아이콘 표시', await A.isVisible('#perk-row'), await A.textContent('#perk-row'));
  // C: 숫자키 2
  const optC = (await me(C)).opts;
  await C.keyboard.press('2');
  await waitFor(async () => (await me(C)).opts.length === 0, 3000);
  const pc = await me(C);
  check('키보드 2 → 두 번째 능력 선택', pc.perks.reduce((a, b) => a + b, 0) === 1, `${optC[1]}`);
  // B: 나중에 → 다시 열기 → 터치로 선택
  await B.tap('#perk-later');
  await sleep(200);
  check('폰: "나중에" 로 접기 → 다시 열기 버튼', !(await B.isVisible('#perk-modal')) && await B.isVisible('#perk-reopen'));
  await B.screenshot({ path: SHOT + 'b7_perk_later_m.png' });
  await B.tap('#perk-reopen');
  await sleep(200);
  const optB = (await me(B)).opts;
  await B.tap(`.perk-card[data-perk="${optB[2]}"]`);
  await waitFor(async () => (await me(B)).opts.length === 0, 3000);
  check('폰: 다시 열어 터치로 선택', (await me(B)).perks.reduce((a, b) => a + b, 0) === 1);

  // 아침 보상 (밤을 버팀) + 효과 검증: 튼튼한 몸 / 날카로운 날 고를 때까지
  const xpBefore = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { lv: q.lv, xp: q.xp }; });
  await dbg(A, { action: 'skipPhase' }); // 밤 → 6일차 아침
  await sleep(800);
  const xpAfter = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { lv: q.lv, xp: q.xp }; });
  /* 앞에서 무작위로 고른 능력에 "경험치 +%" 가 섞이면 60 × (1 + 보너스) */
  check('14단계 아침: 능력 대신 경험치 (+60, 경험치 능력이 있으면 그만큼 더)', xpAfter.lv > xpBefore.lv || (xpAfter.xp - xpBefore.xp >= 60 && xpAfter.xp - xpBefore.xp <= 60 * 1.6), `${JSON.stringify(xpBefore)} → ${JSON.stringify(xpAfter)}`);
  if ((await me(A)).opts.length === 0) await dbg(A, { action: 'xp', n: 1000 }); // 레벨업으로 선택지 받기
  await waitFor(async () => (await me(A)).opts.length === 3, 5000);
  const morning = await me(A);
  check('레벨업: 능력 3개 중 선택', morning.opts.length === 3, morning.opts.join(','));
  check('보상 창 제목: Lv (14단계: 아침 경험치로 레벨업)', (await A.textContent('#perk-title')).includes('Lv'), await A.textContent('#perk-title'));
  let hpBoost = false, dmgBoost = false, guard = 0;
  await dbg(A, { action: 'perk', n: 15 });
  while ((!hpBoost || !dmgBoost) && guard++ < 16) {
    const m = await me(A);
    if (!m.opts.length) break;
    const pick = m.opts.find(o => (o === 'tough_body' && !hpBoost) || (o === 'sharp_blade' && !dmgBoost)) ?? m.opts[0];
    const before = m.maxHp;
    await send(A, 'choosePerk', { id: pick });
    await sleep(250);
    const after = await me(A);
    if (pick === 'tough_body') { hpBoost = after.maxHp === before + 20; check('튼튼한 몸: 최대 체력 +20', hpBoost, `${before}→${after.maxHp}`); }
    if (pick === 'sharp_blade') dmgBoost = true;
  }
  // 피해 확인: (12 + 3강? 1강=3 + 날카로운 날 3×n) × 1.5
  const pk = await me(A);
  const sharp = pk.perks[await A.evaluate(() => 1)]; // sharp_blade index 1
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 40, dy: 0 });
  await sleep(400);
  await send(A, 'attack', { ax: 1, ay: 0 });
  await sleep(300);
  const h2 = (await ev(A, 'monsterHit')).filter(h => h.by === pk.id)[0];
  // 14단계: 레벨업으로 고른 다른 피해 능력(힘찬 한 방 · 불끈 힘 등)도 합산
  const { PERKS: PK, PERK_IDS: PIDS } = require(E2E.ROOT + '/server/dist/shared/src/data/perks.js');
  const perkDmg = pk.perks.reduce((sum, n, i) => sum + n * (PK[PIDS[i]]?.effect.damage ?? 0), 0);
  const expect = Math.round((12 + 3 + perkDmg) * 1.5);
  check('능력 + 강화가 피해에 중첩 (환생과 별개)', h2 && (h2.damage === expect || h2.damage === expect * 2), `날카로운 날 ×${sharp}: ${h2?.damage} (기대 ${expect})`);
  console.log('   A 능력:', JSON.stringify(pk.perks), await A.textContent('#perk-row'));
  await dbg(A, { action: 'nuke' });
  await A.screenshot({ path: SHOT + 'b7_perks_row.png' });

  // ───────── 보스 (10일차: 해골 군주) ─────────
  // 남은 선택은 정리
  for (const p of [A, B, C]) { for (let i = 0; i < 20; i++) { const m = await me(p); if (!m.opts.length) break; await send(p, 'choosePerk', { id: m.opts[0] }); await sleep(120); } }
  for (const p of [A, B, C]) await clearEv(p);
  await dbg(A, { action: 'setDay', day: 10 });
  await dbg(A, { action: 'skipPhase' });
  const spawn2 = await waitFor(async () => (await ev(A, 'bossSpawn'))[0], 10000);
  check('10일차 밤: 두 번째 보스(해골 군주)', spawn2?.kind === 'lich', JSON.stringify(spawn2));
  await waitFor(async () => new Set((await ev(A, 'bossCast')).map(c => c.pattern)).size >= 3, 45000, 500);
  const pats2 = [...new Set((await ev(A, 'bossCast')).map(c => c.pattern))];
  check('해골 군주 패턴 (탄막/소환/순간이동)', pats2.length >= 2, pats2.join(','));
  await sleep(2500); // 탄막은 시전 0.5초 뒤부터 2번
  const orbs = (await ev(A, 'projectile')).filter(p => p.kind === 'orb').length;
  if (pats2.includes('barrage')) check('탄막: 사방으로 구슬', orbs >= 14, `${orbs}발`);
  if (pats2.includes('summon')) check('소환: 해골 궁수', (await monsters(A)).filter(m => m.kind === 'skeleton').length >= 1);
  await A.screenshot({ path: SHOT + 'b7_boss_lich.png' });
  await B.screenshot({ path: SHOT + 'b7_boss_lich_m.png' });
  await dbg(A, { action: 'nuke' });
  await waitFor(async () => (await ev(A, 'bossDefeated'))[0], 3000);

  // ───────── 새 판: 능력/강화 초기화 ─────────
  const keepLevels = await A.evaluate(() => Array.from(window.__game.room.state.players.get(window.__game.room.sessionId).levels));
  for (const p of [A, B, C]) await dbg(p, { action: 'god' });
  for (const p of [A, B, C]) await dbg(p, { action: 'suicide' });
  await waitFor(async () => (await st(A)).gameOver, 3000);
  for (const p of [A, B, C]) await send(p, 'ready');
  await waitFor(async () => !(await st(A)).gameOver, 5000);
  await sleep(400);
  const ns = await st(A); const nm = await me(A);
  check('새 판: 능력·무기 강화·희귀 자원 초기화', nm.perks.every(v => v === 0) && ns.weaponLevel === 0 && ns.gold === 0 && ns.crystal === 0 && nm.opts.length === 0, `perks ${nm.perks} wl ${ns.weaponLevel}`);
  const lv2 = await A.evaluate(() => Array.from(window.__game.room.state.players.get(window.__game.room.sessionId).levels));
  check('환생 능력치는 그대로 (별개)', JSON.stringify(keepLevels) === JSON.stringify(lv2));
  check('능력 아이콘 줄 사라짐', !(await A.isVisible('#perk-row')));

  check('페이지 오류 없음', errors.length === 0, JSON.stringify(errors.slice(0, 3)));
  console.log(fails ? `\n${fails} FAILED` : '\nALL OK');
  await browser.close();
})();
