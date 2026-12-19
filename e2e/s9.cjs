// 9단계: 수호자 둥지 / 끝판왕 / 아침 투표 / 건물 업그레이드 / 일시정지
// 서버: START_RESOURCES=60 DAY_SECONDS=300 NIGHT_SECONDS=120 DEBUG_COMMANDS=1 PAUSE_SECONDS=8 PORT=3100
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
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

// 35단계: 맵이 넓어져(21단계) 둥지·제단 자리가 바뀜 → 게임 데이터에서 바로 읽음
const GD = require(E2E.ROOT + '/server/dist/shared/src/data/guardians.js');
const NESTS = GD.NESTS.map(n => ({ g: n.guardian, x: n.x, y: n.y }));
const ALTAR = { x: GD.ALTAR.x, y: GD.ALTAR.y, tx: GD.ALTAR.tx, ty: GD.ALTAR.ty }; // 36단계: 칸 좌표도 (제단 칸 건설 검사)
const S = (p) => p.evaluate(() => { const s = window.__game.room.state; const o = {}; for (const k of ['phase', 'day', 'phaseLeft', 'hostiles', 'dawnVote', 'guardiansDown', 'cores', 'finalState', 'paused', 'pausedBy', 'pauseLeft', 'victory', 'gameOver', 'readyCount', 'readyNeeded', 'wood', 'stone', 'iron', 'gold', 'crystal', 'copper']) o[k] = s[k]; o.monsters = s.monsters.size; return o; });
const allMon = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, nest: m.nest, phase: m.phase, invuln: m.invuln, elite: m.elite })); return out; });
const bld = (p, id) => p.evaluate((id) => { const b = window.__game.room.state.buildings.get(id); return b ? { hp: b.hp, maxHp: b.maxHp, level: b.level, progress: b.progress } : null; }, id);
const vis = (p, sel) => p.isVisible(sel);
const txt = (p, sel) => p.textContent(sel);
const sceneOf = 'window.__game.game.scene.getScene("game")';
// 월드 좌표 → 화면 좌표
const toScreen = (p, x, y) => p.evaluate(([x, y]) => { const cam = window.__game.game.scene.getScene('game').cameras.main; const r = window.__game.game.canvas.getBoundingClientRect(); const sx = r.width / window.__game.game.scale.width; return { x: r.left + ((x - cam.worldView.x) * cam.zoom) * sx, y: r.top + ((y - cam.worldView.y) * cam.zoom) * sx }; }, [x, y]);

(async () => {
  await E2E.startServer(E2E.port(3100), { DEBUG_COMMANDS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '60', PAUSE_SECONDS: '8', NO_SPAWN_SAFE: '1' }); // 옛 테스트: 서버를 직접 띄움
  let A, B;
  const collapsePerks = async () => { await sleep(300); for (const p of [A, B]) if (p && !p.isClosed() && await p.isVisible('#perk-later')) { await p.click('#perk-later'); await sleep(200); } };
  const bad = scanSources();
  check('새 아이콘: 윈도우 10 에서 깨지는 이모지 없음', bad.length === 0, bad.slice(0, 8).join(' '));

  const browser = await chromium.launch();
  const errors = [];
  const open = async (opts, url, cls, name) => {
    const ctx = await browser.newContext(opts);
    const p = await ctx.newPage(); await p.addInitScript(() => { try { const k = 'coop-survival.settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); if (s.advancedKeys === undefined) { s.advancedKeys = true; s.spaceAttack = true; s.softScreen = false; localStorage.setItem(k, JSON.stringify(s)); } } catch {} }); /* 35단계: 옛 테스트는 R·F 등 고급 단축키를 씀 */
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url);
    await p.evaluate((n) => { localStorage.setItem('coop-survival.name', n); }, name);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView);
    await p.evaluate(() => {
      window.__ev = {}; const r = window.__game.room;
      for (const n of ['monsterHit', 'blast', 'buildError', 'guardianDefeated', 'bossPhase', 'finalSummon', 'gameClear', 'upgraded', 'pause', 'rebirthReward', 'bossCast', 'bossSpawn', 'projectile']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); }
    });
    await p.click(`.class-card[data-cls="${cls}"]`); await E2E.confirmPick(p);
    await sleep(300);
    return p;
  };
  A = await open({ viewport: { width: 1200, height: 760 } }, BASE + '?debug=1&quick=1', 'warrior', '철수');
  const code = await A.evaluate(() => window.__game.room.roomId);
  B = await open({ ...devices['Galaxy S24'] }, `${BASE}?room=${code}&debug=1&quick=1`, 'gatherer', '영희');
  for (const p of [A, B]) await dbg(p, { action: 'god' });
  const nameA = await A.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).name; });
  const nameB = await B.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).name; });
  console.log(`   A=${nameA} B=${nameB}`);

  // ───────── 둥지 배치 ─────────
  {
    const mons = await allMon(A);
    for (let i = 0; i < 4; i++) {
      const g = mons.find(m => m.nest === i && m.kind === NESTS[i].g);
      const minions = mons.filter(m => m.nest === i && m.kind !== NESTS[i].g);
      check(`둥지 ${i} (${NESTS[i].g}): 수호자 + 졸개 ${minions.length}마리`, !!g && Math.hypot(g.x - NESTS[i].x, g.y - NESTS[i].y) < 60 && minions.length >= 5, g ? `hp ${g.maxHp} @(${g.x | 0},${g.y | 0})` : 'none');
    }
    const g0 = mons.find(m => m.kind === 'fire_guardian');
    check('수호자 체력: 밤 보스(골렘 1200대)보다 훨씬 셈', g0.maxHp >= 14000, `${g0.maxHp}`);
    const s = await S(A);
    check('낮: 둥지 몹은 남은 몬스터 수에서 빠짐 (hostiles 0, HUD 숨김)', s.hostiles === 0 && s.monsters >= 24 && !(await vis(A, '#monster-count')), `hostiles ${s.hostiles}, monsters ${s.monsters}`);
    // 희귀 자원 → 65단계: 보스 구역은 처음엔 비어 있고, 수호자를 잡아야 고급 자원이 생김 (자세한 건 t65a)
    const rare = await A.evaluate((nests) => { const out = nests.map(() => ({ gold: 0, crystal: 0 })); window.__game.room.state.resources.forEach((n) => { nests.forEach((ne, i) => { const d = Math.hypot(n.x - ne.x, n.y - ne.y); if (d < 400) { if (n.kind === 'gold_vein') out[i].gold++; if (n.kind === 'crystal_node') out[i].crystal++; } }); }); return out; }, NESTS);
    check('둥지 주변: 처음엔 금·수정 없음 (65단계 보스 구역 비움)', rare.every(r => r.gold === 0 && r.crystal === 0), JSON.stringify(rare));
  }

  // ───────── 건물 업그레이드 ─────────
  let a0 = await me(A);
  const tx0 = Math.floor(a0.x / T), ty0 = Math.floor(a0.y / T);
  const CX = (tx0 + 0.5) * T, CY = (ty0 + 0.5) * T;
  await dbg(A, { action: 'tp', x: CX, y: CY }); await sleep(300);
  await dbg(B, { action: 'tp', x: CX - 3 * T, y: CY + 3 * T }); await sleep(300);
  await dbg(A, { action: 'give', res: { wood: 900, stone: 900, iron: 300, copper: 300, gold: 200, crystal: 100, food: 200 } });
  const tile = (dx, dy) => ({ tx: tx0 + dx, ty: ty0 + dy });
  const build = async (p, kind, dx, dy) => {
    const before = new Set((await buildingsOf(p)).map(b => b.id));
    await send(p, 'build', { kind, ...tile(dx, dy) }); await sleep(250);
    await dbg(p, { action: 'finishBuilds' }); await sleep(200);
    const made = (await buildingsOf(p)).find(b => !before.has(b.id));
    if (!made) console.log(`   ⚠️ ${kind} (${dx},${dy}) 못 지음: ${JSON.stringify(await ev(p, 'buildError'))}`);
    return made;
  };
  await build(A, 'workbench', -2, -2);
  const wall = await build(A, 'wood_wall', 2, 0);
  const base = wall.maxHp;
  await collapsePerks(); // 14단계: 건설 경험치로 레벨업 → 능력 창이 가운데를 가림
  await A.keyboard.press('b'); await sleep(200);
  const wpos = await toScreen(A, (tile(2, 0).tx + 0.5) * T, (tile(2, 0).ty + 0.5) * T);
  // 58단계: 짓기 모드에서 가리키기만 하면 창이 안 뜸 → 눌러서 고르면 뜸
  await A.mouse.move(wpos.x, wpos.y); await sleep(400);
  check('건설 모드에서 내 벽을 가리키기만 하면 창 없음 (58단계)', !(await vis(A, '#upgrade-panel')));
  await A.mouse.click(wpos.x, wpos.y); await sleep(400);
  check('건설 모드에서 내 벽을 누르면 업그레이드 창', await vis(A, '#upgrade-panel') && (await txt(A, '#upgrade-info')).includes('Lv1'), await txt(A, '#upgrade-info'));
  const prevText = await A.evaluate(() => window.__game.game.scene.getScene('game').previewText.text);
  check('미리보기 글자: "U: 업그레이드"', prevText.includes('U: 업그레이드'), prevText);
  const costs = [{ wood: 5 }, { wood: 10, iron: 4 }, { wood: 20, iron: 6, gold: 3 }, { wood: 40, gold: 6, crystal: 4 }];
  const mul = [1, 1.5, 2.2, 3.1, 4.3];
  let costOk = true, hpOk = true;
  /* 33단계: B 메뉴가 열린 동안 글자 키는 건물 고르기 (U = 화로). 한 번 골라 메뉴를 닫아야 U 가 업그레이드 */
  await A.keyboard.press('u'); await sleep(250); await A.mouse.move(wpos.x, wpos.y); await sleep(150);
  for (let lv = 1; lv < 5; lv++) {
    const s0 = await S(A);
    await A.keyboard.press('u'); await sleep(350);
    await collapsePerks(); await A.mouse.move(wpos.x, wpos.y); await sleep(150);
    const s1 = await S(A);
    const b1 = await bld(A, wall.id);
    const c = costs[lv - 1];
    for (const k of Object.keys(c)) if (s0[k] - s1[k] !== c[k]) { costOk = false; console.log(`   비용 ${lv}→${lv + 1} ${k}: ${s0[k] - s1[k]} (기대 ${c[k]})`); }
    if (b1.level !== lv + 1 || b1.maxHp !== Math.round(base * mul[lv])) { hpOk = false; console.log(`   Lv${b1.level} maxHp ${b1.maxHp} (기대 ${Math.round(base * mul[lv])})`); }
    if (lv === 1) await A.screenshot({ path: SHOT + 's9_upgrade_panel.png' });
  }
  check('U 키: 4번 업그레이드 → Lv5', (await bld(A, wall.id)).level === 5);
  check('업그레이드 비용: 2배씩 + 상위 재료 (철·금·수정)', costOk);
  check('업그레이드 체력: ×1.5 / 2.2 / 3.1 / 4.3', hpOk, `${base} → ${(await bld(A, wall.id)).maxHp}`);
  await A.mouse.click(wpos.x, wpos.y); await sleep(400);
  check('Lv5: "(최고)" 표시 + 업그레이드 버튼 숨김', (await txt(A, '#upgrade-info')).includes('최고') && !(await vis(A, '#btn-upgrade')));
  check('겉모습: BuildingView 레벨 5', await A.evaluate((id) => window.__game.game.scene.getScene('game').buildings.get(id).level, wall.id) === 5);
  // 레벨별 벽 한 줄 (스크린샷)
  const row = [];
  for (let i = 0; i < 5; i++) { const w = await build(A, i < 3 ? 'stone_wall' : 'wood_wall', -2 + i, 2); row.push(w); for (let k = 0; k < i; k++) { await send(A, 'upgrade', tile(-2 + i, 2)); await sleep(120); } }
  await sleep(300);
  check('레벨별 벽 Lv1~5', (await Promise.all(row.map(w => bld(A, w.id)))).map(b => b.level).join(',') === '1,2,3,4,5');
  // 업그레이드 못 하는 건물
  { const wb = await toScreen(A, (tile(-2, -2).tx + 0.5) * T, (tile(-2, -2).ty + 0.5) * T); await A.mouse.click(wb.x, wb.y); await sleep(300); }
  check('작업대: 업그레이드 불가 안내', (await txt(A, '#upgrade-info')).includes('방어 건물') && !(await vis(A, '#btn-upgrade')));
  await A.mouse.move((await toScreen(A, (tile(0, 2).tx + 0.5) * T, 0)).x, (await toScreen(A, 0, (tile(0, 2).ty + 0.5) * T)).y); await sleep(300);
  await A.screenshot({ path: SHOT + 's9_upgrade_walls.png' });
  // 다른 사람 건물
  /* 30단계: 건물은 팀 공용이라 '다른 사람 건물 업그레이드 불가' 검사는 없앰 */
  // 포탑 공격력
  const turret = await build(A, 'arrow_turret', -4, 0);
  const turretHits = async () => {
    await clearEv(A);
    await dbg(A, { action: 'spawn', kind: 'troll', dx: -6 * T, dy: 0 });
    await sleep(3500);
    const hits = (await ev(A, 'monsterHit')).map(e => e.damage).filter(d => d > 0);
    await dbg(A, { action: 'nuke' }); await sleep(300);
    return hits;
  };
  const h1 = await turretHits();
  for (let i = 0; i < 4; i++) { await send(A, 'upgrade', tile(-4, 0)); await sleep(150); }
  const tb = await bld(A, turret.id);
  const h5 = await turretHits();
  console.log(`   포탑 Lv1 피해 ${h1.join(',')} / Lv${tb.level} 피해 ${h5.join(',')}`);
  check('포탑 Lv5: 공격력 ×2.8', tb.level === 5 && h1.length > 0 && h5.length > 0 && Math.abs(Math.min(...h5) - Math.round(Math.min(...h1) * 2.8)) <= 1, `${Math.min(...h1)} → ${Math.min(...h5)}`);
  // 폰: 건설 모드에서 내 건물 탭 → 업그레이드 창
  {
    const b0 = await me(B);
    const btx = Math.floor(b0.x / T) + 2, bty = Math.floor(b0.y / T) - 2; // 건설 바·미니맵에 가리지 않는 곳
    await send(B, 'build', { kind: 'wood_wall', tx: btx, ty: bty }); await sleep(300);
    await dbg(B, { action: 'finishBuilds' }); await sleep(300);
    await B.tap('#btn-build'); await sleep(300);
    const pos = await toScreen(B, (btx + 0.5) * T, (bty + 0.5) * T);
    await B.touchscreen.tap(pos.x, pos.y); await sleep(500);
    check('폰: 건설 모드에서 내 건물 탭 → 업그레이드 창', await vis(B, '#upgrade-panel') && (await txt(B, '#upgrade-info')).includes('나무 벽'), await txt(B, '#upgrade-info'));
    await B.screenshot({ path: SHOT + 's9_upgrade_phone.png' });
    await B.tap('#btn-build'); await sleep(300);
  }

  // ───────── Esc: 건설 취소가 먼저, 그다음 일시정지 ─────────
  const buildModeA = () => A.evaluate(() => window.__game.game.scene.getScene('game').buildMode);
  await A.keyboard.press('Escape'); await sleep(400);
  check('Esc (건설 모드): 건설만 취소, 일시정지 안 됨', !(await buildModeA()) && !(await S(A)).paused);
  await clearEv(B);
  await A.keyboard.press('Escape'); await sleep(500);
  let s = await S(A);
  check('Esc: 일시정지', s.paused && s.pausedBy === nameA, JSON.stringify({ paused: s.paused, by: s.pausedBy }));
  check('A 게임 화면 멈춤 (scene paused)', await A.evaluate(() => window.__game.game.scene.isPaused('game')));
  check('B 화면: "○○님이 일시정지함" 표시', await vis(B, '#pause-overlay') && (await txt(B, '#pause-by')).includes(`${nameA} 님이 일시정지함`), await txt(B, '#pause-by'));
  check('B: 일시정지 알림 메시지', (await ev(B, 'pause')).some(e => e.on && e.by === nameA));
  check('2명: 자동 재개 카운트다운 표시', (await txt(B, '#pause-left')).includes('누를 때까지'), await txt(B, '#pause-left'));
  const pl0 = (await S(A)).phaseLeft;
  const mons0 = (await allMon(A)).filter(m => m.nest >= 0).map(m => `${m.x | 0},${m.y | 0}`).join(';');
  await send(A, 'build', { kind: 'wood_wall', ...tile(4, -2) }); await sleep(1500);
  const pl1 = (await S(A)).phaseLeft;
  const mons1 = (await allMon(A)).filter(m => m.nest >= 0).map(m => `${m.x | 0},${m.y | 0}`).join(';');
  check('일시정지 중: 시간 멈춤 (phaseLeft 그대로)', pl0 === pl1, `${pl0} → ${pl1}`);
  check('일시정지 중: 몬스터 멈춤', mons0 === mons1);
  check('일시정지 중: 건설 명령 무시', !(await buildingsOf(A)).some(b => b.tx === tile(4, -2).tx && b.ty === tile(4, -2).ty));
  // 설정·환생 화면
  await A.click('#pause-overlay [data-open-settings]'); await sleep(300);
  check('일시정지 중 설정 열림', await vis(A, '#settings-modal'));
  await A.keyboard.press('Escape'); await sleep(300);
  check('Esc: 설정만 닫고 일시정지 유지', !(await vis(A, '#settings-modal')) && (await S(A)).paused);
  await A.click('#pause-rebirth'); await sleep(300);
  check('일시정지 중 환생 화면 열림', await vis(A, '#rebirth-modal'));
  await A.keyboard.press('Escape'); await sleep(300);
  check('Esc: 환생 창만 닫고 일시정지 유지', !(await vis(A, '#rebirth-modal')) && (await S(A)).paused);
  await A.screenshot({ path: SHOT + 's9_pause.png' });
  await B.screenshot({ path: SHOT + 's9_pause_phone.png' });
  // 아무나 재개 (B)
  await B.tap('#pause-resume'); await sleep(600);
  s = await S(A);
  check('다른 사람(B)이 재개', !s.paused && !(await A.evaluate(() => window.__game.game.scene.isPaused('game'))) && !(await vis(B, '#pause-overlay')));
  await sleep(1200);
  check('재개 뒤 시간 흐름', (await S(A)).phaseLeft < pl1);
  // ⏸ 버튼 + 자동 재개 (PAUSE_SECONDS=8)
  await B.tap('#btn-pause'); await sleep(500);
  check('폰 ⏸ 버튼으로 일시정지', (await S(A)).paused && (await S(A)).pausedBy === nameB);
  await clearEv(A);
  await sleep(10000);
  check('13-A: 시간 제한 없이 계속 멈춰 있음 (자동 재개 없음)', (await S(A)).paused && !(await ev(A, 'pause')).some(e => !e.on));
  await B.tap('#pause-resume'); await sleep(600);
  check('누가 풀면 재개', !(await S(A)).paused);

  // ───────── 둥지 경고 / 끌어당김 제한 / 회복 / 얼음 ─────────
  await dbg(A, { action: 'tp', x: 480, y: 480 + 560 }); await sleep(600);
  check('둥지 근처: 경고 표시', await vis(A, '#nest-warning') && (await txt(A, '#nest-warning')).includes('화염'), await txt(A, '#nest-warning'));
  await dbg(A, { action: 'tp', x: 480 + 260, y: 480 }); await sleep(800);
  check('둥지 안: 강한 경고', await A.evaluate(() => document.getElementById('nest-warning').classList.contains('inside')));
  check('둥지 근처: 수호자 체력바', await vis(A, '#boss-bar') && (await txt(A, '#boss-name')).includes('불꽃 불새'), await txt(A, '#boss-name'));
  await sleep(2500);
  await A.screenshot({ path: SHOT + 's9_fire_nest.png' });
  const gFar = async () => { const g = (await allMon(A)).find(m => m.kind === 'fire_guardian'); return { d: Math.hypot(g.x - 480, g.y - 480), hp: g.hp, maxHp: g.maxHp }; };
  await dbg(A, { action: 'tp', x: 480 + 1100, y: 480 }); await sleep(300);
  let maxD = 0;
  for (let i = 0; i < 20; i++) { maxD = Math.max(maxD, (await gFar()).d); await sleep(250); }
  check('수호자는 둥지 밖으로 멀리 안 따라옴 (≤ 470 + α)', maxD <= 480, `최대 ${maxD | 0}px`);
  check('둥지 밖: 경고·체력바 사라짐', !(await vis(A, '#nest-warning')) && !(await vis(A, '#boss-bar')));
  const back = await waitFor(async () => (await gFar()).d < 60, 12000, 300);
  check('플레이어가 떠나면 둥지로 돌아감', !!back, `${(await gFar()).d | 0}px`);
  await dbg(A, { action: 'nuke', nest: 0, amount: 4000 }); await sleep(300);
  const hpHurt = (await gFar()).hp;
  await sleep(8000);
  const hpRegen = (await gFar()).hp;
  check('아무도 없으면 수호자 체력 회복', hpRegen > hpHurt, `${hpHurt} → ${hpRegen}`);
  // 서리 수호자: 얼음 (느려짐)
  await dbg(A, { action: 'tp', x: NESTS[1].x - 220, y: NESTS[1].y + 60 }); await sleep(300);
  const chilled = await waitFor(async () => (await A.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).chilled; })), 30000, 200);
  check('서리 수호자 공격: 얼어서 느려짐 (chilled)', !!chilled);
  if (chilled) {
    const sp = await A.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); return { speed: sc.prediction.getSpeed(), tint: sc.localView.body.tintTopLeft }; });
    console.log(`   얼음: 예측 속도 ${sp.speed} tint ${sp.tint.toString(16)}`);
    await A.screenshot({ path: SHOT + 's9_frost.png' });
  }
  const casts = (await ev(A, 'bossCast')).filter(e => e.fx === 'ice').map(e => e.pattern);
  check('서리 수호자 패턴 (얼음 테마)', casts.length > 0, [...new Set(casts)].join(','));
  await dbg(A, { action: 'tp', x: CX, y: CY }); await sleep(300);
  await sleep(3500);
  const spd = await A.evaluate(() => { const sc = window.__game.game.scene.getScene('game'); const r = window.__game.room; return { chilled: r.state.players.get(r.sessionId).chilled, speed: sc.prediction.getSpeed() }; });
  check('얼음은 잠시 뒤 풀림', !spd.chilled, JSON.stringify(spd));

  // ───────── 수호자 처치 ─────────
  const k0 = (await me(A)).kills;
  const r0 = await S(A);
  await clearEv(A);
  await dbg(A, { action: 'nuke', nest: 0 }); await sleep(800);
  const r1 = await S(A);
  const gd = await ev(A, 'guardianDefeated');
  check('화염 수호자 처치: 핵 1개 + 처치 표시', r1.cores === 1 && (r1.guardiansDown & 1) === 1 && gd.length === 1, JSON.stringify({ cores: r1.cores, down: r1.guardiansDown }));
  check('큰 보상: 금 +20 수정 +10 철 +30', r1.gold - r0.gold === 20 && r1.crystal - r0.crystal === 10 && r1.iron - r0.iron === 30, `금 +${r1.gold - r0.gold} 수정 +${r1.crystal - r0.crystal} 철 +${r1.iron - r0.iron}`);
  check('처치 보너스 +40', (await me(A)).kills - k0 >= 40, `+${(await me(A)).kills - k0}`);
  check('HUD 핵 표시 💠 1/4', (await txt(A, '#cores')).includes('1/4'));
  check('처치 안내', (await txt(A, '#announce')).includes('불꽃 불새 처치'), await txt(A, '#announce'));
  check('능력 선택 2번', await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return q.perkOptions.length > 0 && q.perkPending + 1 >= 2; }));
  await A.screenshot({ path: SHOT + 's9_guardian_down.png' });
  await A.locator('#minimap').click(); await sleep(400);
  await A.locator('#minimap').screenshot({ path: SHOT + 's9_minimap.png' });
  await A.locator('#minimap').click(); await sleep(200);
  await collapsePerks();
  check('둥지 이름에 (처치)', await A.evaluate(() => window.__game.game.scene.getScene('game').nestMarks[0].label.text.includes('처치')));

  // ───────── 밤 정리 후 아침 투표 ─────────
  await dbg(A, { action: 'skipPhase' });
  await waitFor(async () => (await S(A)).phase === 'night', 3000);
  await sleep(500);
  await clearEv(A);
  await A.keyboard.press('f'); await sleep(400);
  const blocked = (await ev(A, 'buildError')).map(e => e.reason).join(' / ');
  check('몬스터가 남았으면 아침 투표 불가', blocked.includes('아침 투표를 할 수 없어요') && !(await S(A)).dawnVote, blocked);
  await sleep(1500);
  let h = await S(A);
  const hudOk = await waitFor(async () => { h = await S(A); const t = await txt(A, '#monster-count'); return h.hostiles > 0 && t === `👹 ${h.hostiles}` && h.monsters > h.hostiles; }, 3000, 50);
  check('밤 HUD 몬스터 수 = 둥지 제외 (hostiles)', !!hudOk, `${h.hostiles} / 전체 ${h.monsters}`);
  const cleared = await waitFor(async () => { await dbg(A, { action: 'nuke' }); await sleep(400); return (await S(A)).dawnVote; }, 100000, 600);
  check('밤 몬스터 0 → 아침 투표 가능', !!cleared);
  await sleep(400);
  check('아침 투표 버튼 (☀️ 아침)', await vis(A, '#btn-ready-night') && (await txt(A, '#btn-ready-night')).includes('아침'), await txt(A, '#btn-ready-night'));
  await A.screenshot({ path: SHOT + 's9_dawn_vote.png' });
  await A.keyboard.press('f'); await sleep(400);
  s = await S(A);
  check('A 투표: 1/2, 아직 밤', s.phase === 'night' && s.readyCount === 1 && s.readyNeeded === 2, `${s.readyCount}/${s.readyNeeded}`);
  const day0 = s.day;
  /* 54단계: 40단계부터 폰은 아침 투표 버튼이 메뉴 안 상태 줄(.rs-ready)에 있음 → 메뉴를 열어 누르고 닫음 */
  if (await B.isVisible('#btn-ready-night')) await B.tap('#btn-ready-night');
  else {
    if (!(await B.isVisible('.rs-ready'))) { await B.tap('#btn-menu'); await B.waitForSelector('.rs-ready', { state: 'visible', timeout: 3000 }); }
    await B.tap('.rs-ready');
    const x = B.locator('.menu-close:visible').first(); if (await x.count()) await x.tap().catch(() => {});
  }
  await sleep(800);
  s = await S(A);
  check('전원 동의 → 바로 아침', s.phase === 'day' && s.day === day0 + 1, `${s.phase} ${s.day}`);
  check('아침에도 둥지는 그대로 (수호자 3마리)', (await allMon(A)).filter(m => m.kind.endsWith('_guardian')).length === 3);
  await collapsePerks();

  // ───────── 제단 → 끝판왕 → 클리어 ─────────
  await dbg(A, { action: 'tp', x: ALTAR.x, y: ALTAR.y + 70 }); await sleep(500);
  const altarBlock = await A.evaluate((at) => window.__game.game.scene.getScene('game').validate.call(window.__game.game.scene.getScene('game'), at), { tx: ALTAR.tx, ty: ALTAR.ty });
  check('제단 칸엔 건설 불가', (altarBlock ?? '').includes('제단'), altarBlock);
  await clearEv(A);
  await send(A, 'build', { kind: 'wood_wall', tx: ALTAR.tx + 1, ty: ALTAR.ty + 1 }); await sleep(300);
  check('서버도 제단 칸 건설 거부', (await ev(A, 'buildError')).some(e => e.reason.includes('제단')));
  check('제단 근처: 소환 버튼 (핵 1/4)', await A.evaluate(() => !document.getElementById('btn-altar').hidden) && (await txt(A, '#btn-altar')).includes('1/4'), await txt(A, '#btn-altar'));
  await clearEv(A);
  await A.keyboard.press('g'); await sleep(400);
  check('핵이 모자라면 소환 불가', (await S(A)).finalState === 0 && (await txt(A, '#toast')).includes('부족'), await txt(A, '#toast'));
  await dbg(A, { action: 'cores', n: 4 }); await sleep(300);
  await A.screenshot({ path: SHOT + 's9_altar.png' });
  await A.keyboard.press('g'); await sleep(500);
  check('핵 4개: 끝판왕 소환 시작', (await S(A)).finalState === 1 && (await ev(B, 'finalSummon')).length === 1);
  const ov = await waitFor(async () => (await allMon(A)).find(m => m.kind === 'overlord'), 9000, 200);
  check('5초 뒤 끝판왕 등장', !!ov && (await S(A)).finalState === 2, ov ? `hp ${ov.maxHp}` : '');
  await sleep(600);
  check('끝판왕 체력바 (1페이즈)', (await txt(A, '#boss-name')).includes('천둥 먹구름 왕 · 1페이즈'), await txt(A, '#boss-name'));
  await sleep(2500);
  await A.screenshot({ path: SHOT + 's9_overlord_p1.png' });
  const ovNow = async () => (await allMon(A)).find(m => m.kind === 'overlord');
  await dbg(A, { action: 'nuke', amount: Math.ceil(ov.maxHp * 0.36) }); await sleep(400);
  let o = await ovNow();
  check('체력 66% 아래 → 2페이즈 + 잠시 무적', o.phase === 1 && o.invuln && (await ev(A, 'bossPhase')).length === 1, JSON.stringify({ phase: o.phase, invuln: o.invuln, hp: o.hp }));
  const hpInv = o.hp;
  await dbg(A, { action: 'nuke', amount: 5000 }); await sleep(300);
  check('무적 중엔 피해 없음', (await ovNow()).hp === hpInv);
  await sleep(2200);
  check('무적 풀림', !(await ovNow()).invuln);
  await sleep(3000);
  await A.screenshot({ path: SHOT + 's9_overlord_p2.png' });
  o = await ovNow();
  await dbg(A, { action: 'nuke', amount: o.hp - Math.floor(ov.maxHp * 0.3) }); await sleep(400);
  o = await ovNow();
  check('체력 33% 아래 → 3페이즈', o.phase === 2 && (await txt(A, '#boss-name')).includes('3페이즈'), `${o.phase} ${await txt(A, '#boss-name')}`);
  await sleep(6000);
  await A.screenshot({ path: SHOT + 's9_overlord_p3.png' });
  await B.screenshot({ path: SHOT + 's9_overlord_phone.png' });
  const pats = new Set((await ev(A, 'bossCast')).filter(e => e.id === ov.id).map(e => e.pattern));
  console.log(`   끝판왕 패턴: ${[...pats].join(',')}`);
  // 3페이즈 무적이 풀릴 때까지 (느린 기계에서도) 기다린 뒤 처치
  for (let i = 0; i < 40 && (await ovNow())?.invuln; i++) await sleep(250);
  await clearEv(A);
  await dbg(A, { action: 'nuke' }); await sleep(1200);
  s = await S(A);
  const gc = await ev(A, 'gameClear');
  check('끝판왕 처치 → 게임 클리어', s.victory && s.gameOver && gc.length === 1);
  if (!(s.victory && s.gameOver)) console.log('   diag', JSON.stringify({ s, gc, ov: await ovNow(), run: await A.evaluate(() => { const r = window.__game.room.state; return { altarHp: r.run?.altarHp, endlessFrom: r.endlessFrom, asking: r.run?.asking }; }) }));
  check('클리어 화면: 제목 · 걸린 날 · 팀원 이름 · 처치 수', await vis(A, '#gameover') && (await txt(A, '#gameover-title')).includes('게임 클리어') && (await txt(A, '#gameover-big')).includes('걸린 날') && (await txt(A, '#clear-stats')).includes(nameA) && (await txt(A, '#clear-stats')).includes(nameB) && (await txt(A, '#clear-stats')).includes('처치'), await txt(A, '#clear-stats'));
  const rw = await waitFor(async () => (await ev(A, 'rebirthReward'))[0], 3000);
  check('큰 환생 포인트 보상 (클리어 +80)', rw && rw.clearBonus === 80 && rw.total >= 80, rw ? `+${rw.total}` : '');
  check('보상 화면에 클리어 보너스 줄', (await txt(A, '#reward')).includes('클리어 보너스'));
  await sleep(500);
  await A.screenshot({ path: SHOT + 's9_clear.png' });
  await B.screenshot({ path: SHOT + 's9_clear_phone.png' });
  // 새 판: 진행 상황 초기화
  /* 54단계: 53단계부터 클리어 뒤 방장이 "계속 살아남기 / 마을로 돌아가기"를 먼저 고름 → 마을로 돌아가기 */
  await send(A, 'endlessChoice', { go: false }); await sleep(300);
  await send(A, 'ready'); await send(B, 'ready');
  await waitFor(async () => !(await S(A)).gameOver, 8000);
  s = await S(A);
  const mons2 = await allMon(A);
  check('새 판: 핵·처치 표시·클리어 초기화, 수호자 4마리 다시', s.cores === 0 && s.guardiansDown === 0 && !s.victory && s.finalState === 0 && mons2.filter(m => m.kind.endsWith('_guardian')).length === 4 && !(await vis(A, '#gameover')), JSON.stringify({ cores: s.cores, down: s.guardiansDown }));
  await collapsePerks();
  for (const p of [A, B]) await dbg(p, { action: 'god' });

  // ───────── 혼자: 제한 없이 멈춤 ─────────
  await B.context().close(); await sleep(1000);
  await A.keyboard.press('Escape'); await sleep(400);
  check('혼자 일시정지', (await S(A)).paused && (await txt(A, '#pause-left')).includes('누를 때까지'), await txt(A, '#pause-left'));
  await sleep(10000);
  check('혼자일 땐 자동 재개 안 함 (10초 > 8초)', (await S(A)).paused);
  await A.keyboard.press('Escape'); await sleep(400);
  check('Esc 로 재개', !(await S(A)).paused);

  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(fails === 0 ? '\nALL OK' : `\n${fails} FAILED`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
