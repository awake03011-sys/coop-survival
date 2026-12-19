// 8-B: 공성 몹 / 특수 몹 / 날짜별 조합 / 새 건물 / 특수 환생 스킬
// 서버: START_RESOURCES=60 DAY_SECONDS=300 NIGHT_SECONDS=120 DEBUG_COMMANDS=1 PORT=3100
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const SP = require(E2E.ROOT + '/server/dist/shared/src/rebirth.js').SPECIAL; /* 환생 숫자는 데이터에서 */
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const BASE = `http://localhost:${E2E.port(3100)}/`;
const SHOT = E2E.outDir();
const REPO = E2E.ROOT;
const T = 32;

const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, dead: q.dead, kills: q.kills, shield: q.shield, buffed: q.buffed, poisoned: q.poisoned, secondLife: q.secondLife }; });
const st = (p) => p.evaluate(() => { const s = window.__game.room.state; const o = {}; for (const k of ['phase', 'day', 'wood', 'stone', 'ore', 'food', 'meal', 'storageCap', 'featured', 'gameOver']) o[k] = s[k]; o.monsters = s.monsters.size; return o; });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const ev = (p, name) => p.evaluate((n) => window.__ev[n] ?? [], name);
const clearEv = (p) => p.evaluate(() => { for (const k in window.__ev) window.__ev[k] = []; });
const monsters = (p, kind) => p.evaluate((k) => { const out = []; window.__game.room.state.monsters.forEach((m, id) => { if (!k || m.kind === k) out.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, burrowed: m.burrowed, slowed: m.slowed }); }); return out; }, kind);
const buildingsOf = (p, kind) => p.evaluate((k) => { const out = []; window.__game.room.state.buildings.forEach((b, id) => { if (!k || b.kind === k) out.push({ id, kind: b.kind, tx: b.tx, ty: b.ty, hp: b.hp, maxHp: b.maxHp, progress: b.progress, link: b.link, owner: b.owner }); }); return out; }, kind);
async function waitFor(fn, timeout = 8000, step = 100) { const t0 = Date.now(); while (Date.now() - t0 < timeout) { const v = await fn(); if (v) return v; await sleep(step); } return null; }

const NEW_EMOJI = [[0x1FA70, 0x1FAFF], [0x1F7E0, 0x1F7EB], [0x1F90C, 0x1F90F], [0x1F971, 0x1F972], [0x1F976, 0x1F978], [0x1F97B, 0x1F97B], [0x1F9A3, 0x1F9AA], [0x1F9AB, 0x1F9AF], [0x1F9BA, 0x1F9BF], [0x1F9C3, 0x1F9CC], [0x1F9CD, 0x1F9CF], [0x1F6D5, 0x1F6D7], [0x1F6FA, 0x1F6FC], [0x1F7F0, 0x1F7F0]];
const isNew = (cp) => NEW_EMOJI.some(([a, b]) => cp >= a && cp <= b);
function scanSources() {
  const bad = [];
  const walkDir = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); const s = fs.statSync(p);
    if (s.isDirectory()) { if (f !== 'node_modules' && f !== 'dist') walkDir(p); }
    else if (/\.(ts|html|css)$/.test(f)) { fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
      if (line.includes('최신 이모지는 윈도우')) return;
      for (const ch of line) if (isNew(ch.codePointAt(0))) bad.push(`${path.relative(REPO, p)}:${i + 1} ${ch}`); }); } } };
  for (const d of ['client/src', 'shared/src', 'server/src']) walkDir(path.join(REPO, d));
  return [...new Set(bad)];
}

(async () => {
  await E2E.startServer(E2E.port(3100), { DEBUG_COMMANDS: '1', NO_NESTS: '1', NO_SPAWN_SAFE: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '60' }); // 옛 테스트: 서버를 직접 띄움
  const walk = async (p, tx, ty, stopDist = 30, timeout = 20000) => { const t0 = Date.now(); const held = new Set();
    const set = async (k, on) => { if (on && !held.has(k)) { held.add(k); await p.keyboard.down(k); } if (!on && held.has(k)) { held.delete(k); await p.keyboard.up(k); } };
    while (Date.now() - t0 < timeout) { const m = await me(p); const dx = tx - m.x, dy = ty - m.y; if (Math.hypot(dx, dy) < stopDist) break;
      const th = Math.max(2, stopDist / 3);
      await set('ArrowRight', dx > th); await set('ArrowLeft', dx < -th); await set('ArrowDown', dy > th); await set('ArrowUp', dy < -th); await sleep(stopDist < 10 ? 15 : 40); }
    for (const k of [...held]) await p.keyboard.up(k); await sleep(200); };

  // 아침 능력 선택 창은 "나중에" 로 접기 (능력을 고르면 피해 수치가 바뀜)
  let A, B;
  const collapsePerks = async () => { await sleep(300); for (const p of [A, B]) if (await p.isVisible('#perk-later')) { await p.click('#perk-later'); await sleep(200); } };
  const bad = scanSources();
  check('새 아이콘 포함: 윈도우 10 에서 깨지는 이모지 없음', bad.length === 0, bad.slice(0, 8).join(' '));

  const browser = await chromium.launch();
  const errors = [];
  const open = async (opts, url, cls) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage(); await p.addInitScript(() => { try { const k = 'coop-survival.settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); if (s.advancedKeys === undefined) { s.advancedKeys = true; s.spaceAttack = true; s.softScreen = false; localStorage.setItem(k, JSON.stringify(s)); } } catch {} }); /* 35단계: 옛 테스트는 R·F 등 고급 단축키를 씀 */
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url);
    await p.evaluate(() => localStorage.removeItem('coop-survival.seenMonsters'));
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView);
    await p.evaluate(() => {
      window.__ev = {}; const r = window.__game.room;
      for (const n of ['monsterHit', 'monsterAttack', 'blast', 'poison', 'monsterHeal', 'moleSurface', 'repairBeam', 'flame', 'teleport', 'shot', 'buildError', 'skill', 'secondLife']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } r.onMessage('monsterAttacks', (a) => { for (const e of a) window.__ev.monsterAttack.push(e); });
    });
    await p.click(`.class-card[data-cls="${cls}"]`); await E2E.confirmPick(p);
    await sleep(300);
    return p;
  };
  A = await open({ viewport: { width: 1200, height: 760 } }, BASE + '?debug=1&quick=1', 'warrior');
  await dbg(A, { action: 'altar', aggro: false, god: true }); // 55단계: 이 테스트는 몹이 사람을 쫓는 동작을 봄 (제단 노리기는 t55a)
  const code = await A.evaluate(() => window.__game.room.roomId);
  B = await open({ ...devices['Galaxy S24'] }, `${BASE}?room=${code}&debug=1&quick=1`, 'gatherer');
  for (const p of [A, B]) await dbg(p, { action: 'god' });

  // A 를 칸 가운데로, B 는 A 옆으로
  let a0 = await me(A);
  const tx0 = Math.floor(a0.x / T), ty0 = Math.floor(a0.y / T);
  const CX = (tx0 + 0.5) * T, CY = (ty0 + 0.5) * T;
  await dbg(A, { action: 'tp', x: CX, y: CY }); await sleep(300);
  await walk(B, CX, CY + 40, 12);
  a0 = await me(A);
  console.log(`   A (${a0.x.toFixed(1)}, ${a0.y.toFixed(1)}) 칸 (${tx0}, ${ty0})`);

  await dbg(A, { action: 'give', res: { wood: 900, stone: 900, iron: 300, copper: 300, gold: 100, crystal: 50, food: 200 } });
  const tile = (dx, dy) => ({ tx: tx0 + dx, ty: ty0 + dy });
  // 짓기 (멀면 잠깐 걸어가서). 지은 건물 id
  let hadWorkbench = false;
  const build = async (kind, dx, dy, finish = true, again = false) => {
    const before = new Set((await buildingsOf(A)).map(b => b.id));
    await clearEv(A);
    await send(A, 'build', { kind, ...tile(dx, dy) }); await sleep(200);
    let errs = await ev(A, 'buildError');
    // 66단계: 느린 환경에선 3일차 밤 몹이 작업대를 부수기도 함 → 다시 짓고 한 번 더
    if (!again && kind !== 'workbench' && hadWorkbench && errs.some(e => e.reason.includes('작업대를 먼저'))) {
      console.log('   작업대가 부서져 있음 → 다시 지음');
      await build('workbench', -2, -2);
      return build(kind, dx, dy, finish, true);
    }
    if (errs.some(e => e.reason.includes('멀어요'))) {
      await dbg(A, { action: 'tp', x: (tx0 + dx * 0.5 + 0.5) * T, y: (ty0 + dy * 0.5 + 0.5) * T }); await sleep(200);
      await send(A, 'build', { kind, ...tile(dx, dy) }); await sleep(200);
      await dbg(A, { action: 'tp', x: CX, y: CY }); await sleep(200);
    }
    if (finish) { await dbg(A, { action: 'finishBuilds' }); await sleep(150); }
    const made = (await buildingsOf(A)).find(b => !before.has(b.id));
    if (made && kind === 'workbench') hadWorkbench = true;
    if (!made) console.log(`   ⚠️ ${kind} (${dx},${dy}) 못 지음: ${JSON.stringify(await ev(A, 'buildError'))}`);
    return made;
  };

  // ───────── 기지 + 기술 단계 ─────────
  const lock = (k) => A.evaluate((k) => window.__game.game.scene.getScene('game').validate.call(Object.assign(window.__game.game.scene.getScene('game'), { selectedKind: k }), { tx: 50, ty: 47 }), k);
  check('가시 벽·우물·회복 토템: 작업대 전엔 잠김', (await lock('spike_wall') ?? '').includes('작업대') && (await lock('well') ?? '').includes('작업대') && (await lock('heal_totem') ?? '').includes('작업대'));
  check('바리케이드: 처음부터 지을 수 있음 (잠금 없음)', !((await lock('barricade')) ?? '').includes('먼저'));
  await build('workbench', -2, -2);
  check('화염·얼음 포탑·수리 로봇: 화로 전엔 잠김', (await lock('flame_turret') ?? '').includes('화로') && (await lock('frost_turret') ?? '').includes('화로') && (await lock('repair_workshop') ?? '').includes('화로'));
  await build('furnace', 0, -3);
  check('버프 깃발·텔레포트: 대장간 전엔 잠김', (await lock('war_banner') ?? '').includes('대장간') && (await lock('teleport_pad') ?? '').includes('대장간'));
  await build('blacksmith', 1, -3);
  for (const [dx, dy] of [[-1, 2], [0, 2], [1, 2], [0, 3]]) await build('storage', dx, dy);
  check('대장간 뒤 버프 깃발 잠금 해제', !((await lock('war_banner')) ?? '').includes('먼저'));

  // 바리케이드: 목재 2, 체력 70
  const w0 = (await st(A)).wood;
  const bar = await build('barricade', 3, -3);
  check('바리케이드: 목재 2 · 체력 70', bar && w0 - (await st(A)).wood === 2 && bar.maxHp === 70, JSON.stringify(bar));

  // ───────── 날짜별 몹 조합 + 우물 (밤에도 농장) ─────────
  const farm = await build('farm', -3, -2);
  const well = await build('well', -3, -3);
  await dbg(A, { action: 'setDay', day: 3 });
  await dbg(A, { action: 'skipPhase' });
  await waitFor(async () => (await st(A)).phase === 'night', 3000);
  const s3 = await st(A);
  const ann = await A.textContent('#announce');
  check('3일차 밤: 많이 나오는 몹 지정 (featured)', !!s3.featured, s3.featured);
  check('밤 시작 안내에 많이 나오는 몹 이름', ann.includes('무리가 많아요'), JSON.stringify(ann));
  const food0 = (await st(A)).food;
  await sleep(7000);
  const food1 = (await st(A)).food;
  check('우물 옆 농장: 밤에도 식량 생산', food1 > food0, `${food0} → ${food1}`);
  // 밤 몹 수집 (스폰 대기열 → 몇 초)
  const kinds3 = new Set((await monsters(A)).map(m => m.kind));
  console.log('   3일차 밤 등장:', [...kinds3].join(','));
  await A.screenshot({ path: SHOT + 's8b_night3.png' });
  await dbg(A, { action: 'nuke' }); await sleep(200);
  await dbg(A, { action: 'skipPhase' });
  await waitFor(async () => (await st(A)).phase === 'day', 3000);
  await collapsePerks();
  await dbg(A, { action: 'nuke' }); await sleep(300);

  // ───────── 독 거미 ─────────
  // 66단계 안정화: 가끔 실패하던 원인 — ① 거미가 B 를 노려 장판이 A 발밑이 아님 ② 거미가 다가와 때린 넉백으로 A 가 장판·토템 범위 밖으로 밀림
  // ③ 남은 거미가 또 뱉음 → B 는 멀리 보내고, A 는 가운데로, 뱉으면 거미를 바로 없앰 (장판은 남음). 장판이 A 발밑이 아니면 다시
  const spit = async () => {
    for (let k = 0; k < 3; k++) {
      await dbg(A, { action: 'nuke' }); await sleep(200);
      await dbg(B, { action: 'tp', x: CX - 600, y: CY + 300 });
      await dbg(A, { action: 'tp', x: CX, y: CY }); await sleep(300);
      await clearEv(A);
      await dbg(A, { action: 'spawn', kind: 'spider', dx: 140, dy: 0 });
      const e = await waitFor(async () => (await ev(A, 'poison'))[0], 8000);
      await dbg(A, { action: 'nuke' }); // 뱉은 거미는 바로 없앰 → 넉백·다음 침 없음
      const m = await me(A);
      if (e && Math.hypot(e.x - m.x, e.y - m.y) < 20) return e;
      console.log('   독 장판이 A 발밑이 아님 → 다시', JSON.stringify({ e, a: [Math.round(m.x), Math.round(m.y)] }));
      await sleep(5200); // 남은 장판 사라지게
    }
    return null;
  };
  const pz = await spit();
  check('독 거미: 독 뱉기 (장판)', !!pz, pz ? `r ${pz.radius}, ${pz.durationMs}ms` : '');
  const poisoned = await waitFor(async () => (await me(A)).poisoned, 3000);
  check('독 장판 위: 중독 표시', !!poisoned);
  await dbg(A, { action: 'god' }); // 실제 피해
  const hpP0 = (await me(A)).hp; await sleep(1600); const hpP1 = (await me(A)).hp;
  await dbg(A, { action: 'god' });
  check('독 장판: 체력이 깎임', hpP1 < hpP0, `${hpP0} → ${hpP1}`);
  // 회복 토템 근처: 독 면역
  await sleep(4500); // 남은 장판 사라지게
  const totem = await build('heal_totem', 2, -1);
  const pz2 = await spit();
  await sleep(1500); // 장판이 켜지고(0.6초) 피해 틱(0.5초)이 지나도록
  const imm = await me(A);
  check('회복 토템 근처: 독 면역', totem && !!pz2 && !imm.poisoned, `poisoned=${imm.poisoned}`);
  await dbg(A, { action: 'nuke' }); await sleep(300);
  await dbg(B, { action: 'tp', x: CX - 20, y: CY + 30 }); await sleep(200);

  // ───────── 방패병 ─────────
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'shield', dx: 50, dy: 0 }); // 처음엔 동쪽(등을 A 쪽)을 봄
  await sleep(120);
  await send(A, 'attack', { ax: 1, ay: 0 }); await sleep(250);
  const back = (await ev(A, 'monsterHit')).filter(h => h.by === a0.id);
  await sleep(2200); // A 쪽으로 돌아섬
  await clearEv(A);
  await send(A, 'attack', { ax: 1, ay: 0 }); await sleep(250);
  const front = (await ev(A, 'monsterHit')).filter(h => h.by === a0.id);
  check('방패병: 뒤에서 치면 그대로 (18)', back.length > 0 && !back[0].blocked && back[0].damage === 18, JSON.stringify(back));
  check('방패병: 정면에서 치면 막음 (피해 ×0.25)', front.length > 0 && front[0].blocked && front[0].damage <= 5, JSON.stringify(front));
  await dbg(A, { action: 'nuke' }); await sleep(300);

  // ───────── 치유 주술사 ─────────
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: -220, dy: 60 });
  await dbg(A, { action: 'spawn', kind: 'shaman', dx: -280, dy: 60 });
  await sleep(300);
  await dbg(A, { action: 'nuke', amount: 40 }); await sleep(200);
  const z0 = (await monsters(A, 'zombie'))[0];
  const heal = await waitFor(async () => (await ev(A, 'monsterHeal'))[0], 5000);
  const z1 = (await monsters(A, 'zombie')).find(m => m.id === z0?.id);
  check('치유 주술사: 주변 몬스터 회복', heal && z1 && z1.hp > z0.hp, `${z0?.hp} → ${z1?.hp}/${z1?.maxHp}`);
  const sh = (await monsters(A, 'shaman'))[0];
  const dsh = sh ? Math.hypot(sh.x - a0.x, sh.y - a0.y) : 0;
  await sleep(1500);
  const sh2 = (await monsters(A, 'shaman'))[0];
  const dsh2 = sh2 ? Math.hypot(sh2.x - a0.x, sh2.y - a0.y) : 0;
  check('치유 주술사: 플레이어와 거리 유지 (110px 이상)', sh2 && dsh2 >= 110, `${dsh.toFixed(0)} → ${dsh2.toFixed(0)}`);
  await dbg(A, { action: 'nuke' }); await sleep(300);

  // ───────── 분열 슬라임 ─────────
  await dbg(A, { action: 'spawn', kind: 'slime', dx: 80, dy: 60 }); await sleep(300);
  await dbg(A, { action: 'nuke' }); await sleep(300);
  const smalls = await monsters(A, 'slime_small');
  check('분열 슬라임: 죽으면 꼬마 슬라임 2마리', smalls.length === 2, `${smalls.length}`);
  await dbg(A, { action: 'nuke' }); await sleep(300);

  // ───────── 파괴 트롤 (건물 우선) ─────────
  const wallT = await build('stone_wall', 4, 0);
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'troll', dx: 250, dy: 0 });
  await sleep(4500);
  const wallT1 = (await buildingsOf(A)).find(b => b.id === wallT?.id);
  const trollAtk = (await ev(A, 'monsterAttack'));
  const troll = (await monsters(A, 'troll'))[0];
  check('파괴 트롤: 플레이어 대신 가까운 벽을 공격', wallT && (!wallT1 || wallT1.hp < wallT.hp) && trollAtk.length > 0 && trollAtk.every(e => Math.abs(e.x - (tx0 + 4.5) * T) < 20),
    `벽 ${wallT?.hp} → ${wallT1?.hp ?? '부서짐'}, 공격 ${trollAtk.length}회`);
  check('파괴 트롤: 벽 피해가 큼 (한 방 60×배율)', wallT1 ? wallT.hp - wallT1.hp >= 60 : true, `${wallT.hp - (wallT1?.hp ?? 0)}`);
  await dbg(A, { action: 'nuke' }); await sleep(300);

  // ───────── 자폭 박쥐 ─────────
  const wallB = await build('stone_wall', 4, 2);
  await clearEv(A);
  const kills0 = (await me(A)).kills;
  await dbg(A, { action: 'spawn', kind: 'bomb_bat', dx: 330, dy: 80 });
  const bomb = await waitFor(async () => (await ev(A, 'blast')).find(b => b.kind === 'bomb'), 8000);
  await sleep(200);
  const wallB1 = (await buildingsOf(A)).find(b => b.id === wallB?.id);
  check('자폭 박쥐: 벽으로 날아와 폭발', !!bomb && (await monsters(A, 'bomb_bat')).length === 0, bomb ? `(${bomb.x}, ${bomb.y}) r${bomb.radius}` : '');
  check('자폭 박쥐: 벽에 큰 피해 (≥150)', wallB && (!wallB1 || wallB.hp - wallB1.hp >= 150), `${wallB?.hp} → ${wallB1?.hp ?? '부서짐'}`);
  check('자폭 박쥐: 터지면 처치 보상 없음', (await me(A)).kills === kills0);
  if (wallB1) await dbg(A, { action: 'finishBuilds' });

  // ───────── 벽으로 둘러싸기 → 두더지 / 거대 박쥐 ─────────
  for (let i = -3; i <= 3; i++) for (const [dx, dy] of [[4, i], [-4, i], [i, 4], [i, -4]]) {
    const occ = (await buildingsOf(A)).some(b => b.tx === tx0 + dx && b.ty === ty0 + dy);
    if (!occ) await build('stone_wall', dx, dy, false);
  }
  await dbg(A, { action: 'finishBuilds' }); await sleep(200);
  const ring = (await buildingsOf(A)).filter(b => Math.max(Math.abs(b.tx - tx0), Math.abs(b.ty - ty0)) === 4);
  check('기지 둘레 벽 (28칸)', ring.length >= 28, `${ring.length}`);
  await dbg(A, { action: 'tp', x: CX, y: CY }); await dbg(B, { action: 'tp', x: CX - 20, y: CY + 30 }); await sleep(300);
  const inside = (x, y) => Math.abs(x - CX) < 4 * T && Math.abs(y - CY) < 4 * T;

  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'mole', dx: 420, dy: 30 });
  await sleep(500);
  const mole0 = (await monsters(A, 'mole'))[0];
  check('땅굴 두더지: 땅속으로 이동 (burrowed)', mole0?.burrowed === true);
  await dbg(A, { action: 'nuke' }); await sleep(200);
  check('땅속 두더지는 공격받지 않음', (await monsters(A, 'mole'))[0]?.hp === mole0?.hp);
  const surf = await waitFor(async () => (await ev(A, 'moleSurface'))[0], 12000);
  await sleep(300);
  const mole1 = (await monsters(A, 'mole'))[0];
  check('땅굴 두더지: 벽 아래로 파고들어 기지 안에서 등장', surf && inside(surf.x, surf.y) && mole1 && !mole1.burrowed, surf ? `(${(surf.x - CX).toFixed(0)}, ${(surf.y - CY).toFixed(0)})` : '');
  await A.screenshot({ path: SHOT + 's8b_mole.png' });
  await dbg(A, { action: 'nuke' }); await sleep(300);

  const ringHp0 = new Map((await buildingsOf(A)).map(b => [b.id, b.hp]));
  await dbg(A, { action: 'spawn', kind: 'giant_bat', dx: -420, dy: -40 });
  const batIn = await waitFor(async () => { const b = (await monsters(A, 'giant_bat'))[0]; return b && inside(b.x, b.y) ? b : null; }, 10000);
  check('거대 박쥐: 벽 위로 날아서 기지 안으로', !!batIn, batIn ? `(${(batIn.x - CX).toFixed(0)}, ${(batIn.y - CY).toFixed(0)})` : '');
  const ringAfter = (await buildingsOf(A)).filter(b => Math.max(Math.abs(b.tx - tx0), Math.abs(b.ty - ty0)) === 4);
  check('거대 박쥐: 벽을 부수지 않음', ringAfter.every(b => b.hp >= ringHp0.get(b.id)), ringAfter.filter(b => b.hp < ringHp0.get(b.id)).length + '개 손상');

  // 스크린샷: 새 몹 모음 (밤)
  await dbg(A, { action: 'skipPhase' });
  await waitFor(async () => (await st(A)).phase === 'night', 3000);
  await dbg(A, { action: 'nuke' }); await sleep(200);
  // 앞에서 이미 다 만나 봤으니, 처음 보는 상태로 되돌린 뒤 확인
  await A.evaluate(() => { localStorage.removeItem('coop-survival.seenMonsters'); window.__game.game.scene.getScene('game').seenMonsters.clear(); });
  for (const [k, dx, dy] of [['troll', 200, -60], ['shield', 200, 20], ['spider', 230, 90], ['shaman', 280, 0], ['slime', -200, 40], ['giant_bat', -200, -60], ['bomb_bat', -230, 100], ['mole', 0, 230]]) await dbg(A, { action: 'spawn', kind: k, dx, dy });
  await sleep(1300);
  await A.screenshot({ path: SHOT + 's8b_monsters.png' });
  await B.screenshot({ path: SHOT + 's8b_monsters_phone.png' });
  const toast = await waitFor(async () => { const t = await A.evaluate(() => document.getElementById('toast').textContent); return t.includes('🆕') ? t : null; }, 6000, 100);
  check('처음 보는 몹: 설명 알림', !!toast, JSON.stringify(toast));
  await dbg(A, { action: 'nuke' }); await sleep(200);
  await dbg(A, { action: 'skipPhase' });
  await waitFor(async () => (await st(A)).phase === 'day', 3000);
  await collapsePerks();
  await dbg(A, { action: 'nuke' }); await sleep(300);

  // ───────── 가시 벽 ─────────
  const spike = await build('spike_wall', 2, 0);
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 3 * T + 4, dy: 0 });
  const thorn = await waitFor(async () => (await ev(A, 'monsterHit')).find(h => h.by === spike?.id), 4000);
  check('가시 벽: 닿은 몬스터에게 피해', !!thorn, thorn ? `피해 ${thorn.damage}` : '');
  await dbg(A, { action: 'nuke' }); await sleep(300);

  // ───────── 얼음 포탑 ─────────
  const frost = await build('frost_turret', 3, -1);
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: 200, dy: -120 });
  const fshot = await waitFor(async () => (await ev(A, 'shot')).find(s => s.by === frost?.id), 4000);
  await sleep(200);
  const zs = (await monsters(A, 'zombie'))[0];
  check('얼음 포탑: 얼음 발사 + 감속', fshot?.kind === 'frost' && zs?.slowed, `kind ${fshot?.kind}, slowed ${zs?.slowed}`);
  await dbg(A, { action: 'nuke' }); await sleep(300);

  // ───────── 화염 포탑 ─────────
  const flame = await build('flame_turret', -2, 1);
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: -2 * T, dy: 3 * T - 10 });
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: -3 * T, dy: 2 * T });
  await sleep(1300);
  const fl = await ev(A, 'flame');
  const flHits = new Set((await ev(A, 'monsterHit')).filter(h => h.by === flame?.id).map(h => h.id));
  check('화염 포탑: 주변 몬스터 여럿을 한꺼번에 태움', fl.length > 0 && flHits.size >= 2, `불길 ${fl.length}회, 맞은 몹 ${flHits.size}`);
  await dbg(A, { action: 'nuke' }); await sleep(300);

  // ───────── 수리 로봇 작업장 ─────────
  const rw = await build('repair_workshop', -3, 0);
  await dbg(A, { action: 'hurtBuildings' }); await sleep(200);
  const woodR0 = (await st(A)).wood;
  const hpSum = async () => (await buildingsOf(A)).reduce((s, b) => s + b.hp, 0);
  const hs0 = await hpSum();
  await clearEv(A);
  const beam = await waitFor(async () => (await ev(A, 'repairBeam'))[0], 3500);
  await sleep(100);
  check('수리 로봇: 부서진 건물 자동 수리 (13-A: 재료 소모 없음)', rw && beam && (await hpSum()) > hs0 && (await st(A)).wood === woodR0, `체력 합 ${hs0} → ${await hpSum()}, 목재 ${woodR0} → ${(await st(A)).wood}`);

  // ───────── 텔레포트 패드 ─────────
  const pad1 = await build('teleport_pad', -3, 2);
  const pad2 = await build('teleport_pad', 3, 2);
  await sleep(200);
  const pads = await buildingsOf(A, 'teleport_pad');
  check('텔레포트 패드 2개 연결', pads.length === 2 && pads[0].link === pads[1].id && pads[1].link === pads[0].id, JSON.stringify(pads.map(p => [p.id, p.link])));
  await clearEv(A);
  // 패드 1 위로 (디버그 순간이동 = 걸어 올라선 것과 같음: 서버가 매 틱 패드 위인지 확인)
  await dbg(A, { action: 'tp', x: (tx0 - 3 + 0.5) * T, y: (ty0 + 2 + 0.5) * T });
  await waitFor(async () => (await ev(A, 'teleport')).length > 0, 2000);
  await sleep(400);
  const tp = await me(A);
  const tpe = (await ev(A, 'teleport'))[0];
  check('패드에 올라서면 짝 패드로 이동', tpe && Math.abs(tp.x - (tx0 + 3.5) * T) < 12 && Math.abs(tp.y - (ty0 + 2.5) * T) < 12, `(${tp.x.toFixed(0) - CX}, ${tp.y.toFixed(0) - CY})`);
  await sleep(500);
  const tp2 = await me(A);
  check('도착한 패드에서 바로 되돌아가지 않음', Math.abs(tp2.x - (tx0 + 3.5) * T) < 16);
  const localPos = await A.evaluate(() => { const v = window.__game.game.scene.getScene('game').localView.container; return { x: v.x, y: v.y }; });
  check('화면(예측)도 순간이동 위치로', Math.hypot(localPos.x - tp2.x, localPos.y - tp2.y) < 20, `${Math.hypot(localPos.x - tp2.x, localPos.y - tp2.y).toFixed(1)}px`);
  await dbg(A, { action: 'tp', x: CX, y: CY }); await sleep(300);

  // ───────── 버프 깃발 ─────────
  await collapsePerks();
  let banner;
  for (const [dx, dy] of [[1, -1], [-1, 1], [2, 1], [-1, -2]]) { banner = await build('war_banner', dx, dy); if (banner) break; }
  await sleep(300);
  check('버프 깃발 근처: 버프 표시', (await me(A)).buffed);
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: -45, dy: 0 }); await sleep(250);
  await send(A, 'attack', { ax: -1, ay: 0 }); await sleep(250);
  const bh = (await ev(A, 'monsterHit')).filter(h => h.by === a0.id);
  check('버프 깃발: 공격력 +25% (18 → 23)', bh.some(h => h.damage === 23), JSON.stringify(bh.map(h => h.damage)));
  await dbg(A, { action: 'nuke' }); await sleep(200);
  await A.screenshot({ path: SHOT + 's8b_base.png' });
  // 건설 메뉴 스크린샷 (생존·지원)
  await A.keyboard.press('b'); await sleep(300);
  await A.click('#build-tabs button[data-cat="survival"]'); await sleep(300);
  const tabNames = await A.evaluate(() => [...document.querySelectorAll('#build-tabs button')].map(b => b.textContent));
  check('건설 카테고리 이름: 생산·편의 / 생존·지원', tabNames.some(t => t.includes('생산·편의')) && tabNames.some(t => t.includes('생존·지원')), tabNames.join(' | '));
  await A.screenshot({ path: SHOT + 's8b_buildmenu.png' });
  await A.keyboard.press('b'); await sleep(200);

  // ───────── 특수 환생 스킬 ─────────
  const L = { hp: 0, speed: 0, damage: 0, gather: 0, discount: 0, startRes: 0, boss_slayer: 3, skill_master: 3, execute: 2, second_life: 1, night_shield: 3, tough: 3, free_building: 2, quick_build: 3, sturdy: 3, bounty: 3, treasure: 3, lunchbox: 2 };
  await dbg(A, { action: 'god' }); await dbg(B, { action: 'god' }); // 둘 다 끄기
  await dbg(A, { action: 'suicide' }); await dbg(B, { action: 'suicide' });
  await waitFor(async () => (await st(A)).gameOver, 3000);
  await send(A, 'setStats', { levels: L }); await sleep(200);
  const lv = await A.evaluate(() => { const r = window.__game.room; return Array.from(r.state.players.get(r.sessionId).levels); });
  check('특수 스킬 레벨 동기화 (18칸 → 21단계 확장으로 더 늘어남)', lv.length >= 18 && lv[9] === 1, JSON.stringify(lv));
  // 환생 화면: 카테고리 탭
  await A.waitForSelector('#gameover-rebirth .stat-tabs button', { timeout: 3000 });
  const tabs = await A.evaluate(() => [...document.querySelectorAll('#gameover-rebirth .stat-tabs button')].map(b => b.textContent));
  check('환생 화면: 전투/생존/건설/경제 탭 (+ 뒤 단계에 펫·꾸미기·봇 탭)', tabs.length >= 4 && ['전투', '생존', '건설', '경제'].every((n, i) => tabs[i].includes(n)), tabs.join(' | '));
  await A.click('#gameover-rebirth .stat-tabs button[data-cat="survival"]'); await sleep(200);
  const rows = await A.evaluate(() => [...document.querySelectorAll('#gameover-rebirth .stat-row')].map(r => r.textContent));
  check('생존 탭: 불굴(즉시 부활) 설명', rows.some(t => t.includes('불굴') && t.includes('즉시 부활')), rows.length + '줄');
  await A.screenshot({ path: SHOT + 's8b_rebirth.png' });
  await B.click('#gameover-rebirth .stat-tabs button[data-cat="economy"]'); await sleep(200);
  await B.screenshot({ path: SHOT + 's8b_rebirth_phone.png' });
  const counts = await A.evaluate(() => [...document.querySelectorAll('#gameover-rebirth .stat-tabs button')].map(b => b.dataset.cat));
  console.log('   탭', counts.join(','));

  await send(A, 'ready'); await send(B, 'ready');
  await waitFor(async () => !(await st(A)).gameOver, 5000);
  await sleep(500);
  const ng = await st(A); const am = await me(A);
  check(`도시락: 판 시작 회복식 ${Math.round(2 * SP.lunchboxPerLv)}개`, ng.meal === Math.round(2 * SP.lunchboxPerLv), `${ng.meal}`);
  const fb = (await buildingsOf(A)).filter(b => b.owner === am.id);
  check('시작 건물: 랜덤 건물 2개 완성된 채로', fb.length === 2 && fb.every(b => b.progress === 100), fb.map(b => b.kind).join(','));
  check('불굴: 판 시작 때 준비됨', am.secondLife === true);

  // 단단한 몸: 30 → 26
  const h0 = (await me(A)).hp;
  await dbg(A, { action: 'hurt', amount: 100 }); await sleep(150);
  const h1 = (await me(A)).hp;
  // 시작 건물이 회복 토템일 수 있어 2~3 정도 회복될 수 있음
  const tough = Math.round(100 * (1 - 3 * SP.toughPerLv));
  check(`단단한 몸: 받는 피해 -${Math.round(300 * SP.toughPerLv)}% (100 → ${tough})`, h0 - h1 <= tough && h0 - h1 >= tough - 4, `${h0} → ${h1}`);
  // 밤의 보호막
  await dbg(A, { action: 'skipPhase' });
  await waitFor(async () => (await st(A)).phase === 'night', 3000);
  await dbg(A, { action: 'nuke' });
  await sleep(200);
  const n0 = await me(A);
  const NS = Math.round(3 * SP.nightShieldPerLv);
  check(`밤의 보호막: 밤마다 ${NS}`, n0.shield === NS, `${n0.shield}`);
  await dbg(A, { action: 'hurt', amount: 20 }); await sleep(200);
  const n1 = await me(A);
  check('보호막이 먼저 막음 (체력 그대로)', n1.hp >= n0.hp && n1.shield === NS - Math.round(20 * (1 - 3 * SP.toughPerLv)), `hp ${n0.hp}→${n1.hp}, 보호막 ${n1.shield}`);
  // 불굴
  await clearEv(A);
  await dbg(A, { action: 'hurt', amount: 254 }); await sleep(300);
  const r1 = await me(A);
  check('불굴: 쓰러질 피해 → 체력 50%로 즉시 부활', !r1.dead && Math.abs(r1.hp - Math.round(r1.maxHp / 2)) <= 6 && !r1.secondLife && (await ev(A, 'secondLife')).length === 1, `hp ${r1.hp}/${r1.maxHp}`);
  await dbg(A, { action: 'god' });
  await dbg(A, { action: 'nuke' }); await sleep(200);

  // 튼튼한 건물: 돌 벽 400 → 520
  await dbg(A, { action: 'give', res: { wood: 300, stone: 300 } });
  a0 = await me(A);
  const tA = { tx: Math.floor(a0.x / T), ty: Math.floor(a0.y / T) };
  let sw;
  for (const [dx, dy] of [[2, 0], [0, 2], [-2, 0], [0, -2], [2, 2]]) {
    const before = new Set((await buildingsOf(A)).map(b => b.id));
    await send(A, 'build', { kind: 'stone_wall', tx: tA.tx + dx, ty: tA.ty + dy }); await sleep(250);
    sw = (await buildingsOf(A)).find(b => !before.has(b.id));
    if (sw) break;
  }
  const SW = Math.round(400 * (1 + 3 * SP.sturdyPerLv));
  check(`튼튼한 건물: 내가 지은 벽 체력 +${Math.round(300 * SP.sturdyPerLv)}% (400 → ${SW})`, sw?.maxHp === SW, `${sw?.maxHp}`);
  // 빠른 건설: 61단계 돌 벽 7초 → 전사 기준 ×1.45 (1초에 약 14% → 21%)
  if (sw) {
    const pr0 = sw.progress; await sleep(1000);
    const pr1 = (await buildingsOf(A)).find(b => b.id === sw.id)?.progress;
    console.log(`   돌 벽 건설 진행 1초: ${pr0} → ${pr1}`);
    check('빠른 건설: 1초에 19% 이상 (기본 14%)', pr1 - pr0 >= 19, `${pr1 - pr0}%`);
  }
  // 숙련: 스킬 쿨타임 -24%
  await clearEv(A);
  await A.keyboard.press('q'); await sleep(300);
  const sk = (await ev(A, 'skill')).find(s => s.id === a0.id);
  const SKC = Math.round(15000 * (1 - 3 * SP.skillCooldownPerLv));
  check(`숙련: 직업 스킬 쿨타임 -${Math.round(300 * SP.skillCooldownPerLv)}% (전사 가시 함성 15초 → ${SKC / 1000}초)`, sk?.cooldownMs === SKC, `${sk?.cooldownMs}`);
  // 28단계: 밤에는 빛 밖 능력치 -50% → 피해 숫자 확인은 낮에
  if ((await st(A)).phase === 'night') { await dbg(A, { action: 'skipPhase' }); await waitFor(async () => (await st(A)).phase === 'day', 5000); await dbg(A, { action: 'nuke' }); await sleep(300); }
  // 보스 사냥꾼: 18 × 1.45 = 26
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'golem', dx: 52, dy: 0 }); await sleep(400);
  /* 64단계: 골렘이 밀려나 한 번에 안 맞을 때가 있어 골렘 쪽을 보고 몇 번 휘두름 */
  let gh = [];
  for (let i = 0; i < 5 && !gh.length; i++) {
    const g = (await monsters(A, 'golem'))[0]; const me0 = await me(A);
    const d = g ? Math.hypot(g.x - me0.x, g.y - me0.y) || 1 : 1;
    await send(A, 'attack', g ? { ax: (g.x - me0.x) / d, ay: (g.y - me0.y) / d } : { ax: 1, ay: 0 }); await sleep(450);
    gh = (await ev(A, 'monsterHit')).filter(h => h.by === a0.id);
  }
  const BH = Math.round(18 * (1 + 3 * SP.bossDamagePerLv));
  check(`보스 사냥꾼: 보스 피해 +${Math.round(300 * SP.bossDamagePerLv)}% (18 → ${BH})`, gh.some(h => Math.abs(h.damage - BH) <= 1), JSON.stringify(gh.map(h => h.damage)));
  await dbg(A, { action: 'nuke' }); await sleep(500);
  // 처형: 체력 30% 이하 → 18 × 1.5 = 27
  await clearEv(A);
  await dbg(A, { action: 'spawn', kind: 'zombie', dx: -45, dy: 0 }); await sleep(300);
  const zz = (await monsters(A, 'zombie'))[0];
  await dbg(A, { action: 'nuke', amount: zz.maxHp - 15 }); await sleep(200);
  await send(A, 'attack', { ax: -1, ay: 0 }); await sleep(250);
  const eh = (await ev(A, 'monsterHit')).filter(h => h.by === a0.id);
  const EX = Math.round(18 * (1 + 2 * SP.execute.perLv));
  check(`처형: 약한 적(30% 이하) 피해 +${Math.round(200 * SP.execute.perLv)}% (18 → ${EX})`, eh.some(h => Math.abs(h.damage - EX) <= 1), JSON.stringify(eh.map(h => h.damage)));
  await dbg(A, { action: 'nuke' }); await sleep(200);
  // 현상금 (창고가 꽉 차 있으면 못 받으니 먼저 비움)
  await dbg(A, { action: 'give', res: { wood: -9999, stone: -9999, ore: -9999 } }); await sleep(150);
  const sb = await st(A);
  for (let i = 0; i < 12; i++) await dbg(A, { action: 'spawn', kind: 'zombie', dx: 60 + i * 10, dy: 120 });
  await sleep(300);
  await dbg(A, { action: 'nuke' }); await sleep(300);
  const sa = await st(A);
  const gained = (sa.wood - sb.wood) + (sa.stone - sb.stone) + (sa.ore - sb.ore);
  check('현상금: 처치 시 자원 획득 (12마리)', gained >= 6, `+${gained}`);
  // 보물 발견: 채집하다 보면 희귀 광석
  const cu0 = await A.evaluate(() => window.__game.room.state.copper_ore + window.__game.room.state.gold_ore);
  const wT0 = (await st(A)).wood;
  const trees = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); const out = []; r.state.resources.forEach((n) => { if (n.alive && n.kind === 'tree') out.push({ x: n.x, y: n.y, d: Math.hypot(n.x - q.x, n.y - q.y) }); }); return out.sort((a, b) => a.d - b.d).slice(0, 14); });
  let swings = 0;
  for (const t of trees) {
    await dbg(A, { action: 'tp', x: t.x, y: t.y + 30 }); await sleep(250);
    for (let i = 0; i < 6; i++) { await send(A, 'attack', { ax: 0, ay: -1 }); swings++; await sleep(420); }
  }
  const cu1 = await A.evaluate(() => window.__game.room.state.copper_ore + window.__game.room.state.gold_ore);
  console.log(`   보물 발견: 나무 ${trees.length}그루, 목재 +${(await st(A)).wood - wT0}, ${swings}번 휘두름 → 희귀 광석 +${cu1 - cu0}`);
  check('보물 발견: 채집 중 희귀 광석 발견 (12%, 나무 14그루)', cu1 > cu0, `+${cu1 - cu0}`);

  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails === 0 ? '\nALL OK' : `\n${fails} FAILED`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
