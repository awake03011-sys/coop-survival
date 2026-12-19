const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const BASE = `http://localhost:${E2E.port(3100)}/`;
const SHOT = E2E.outDir();

const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, dead: q.dead, ready: q.nightReady }; });
const st = (p) => p.evaluate(() => { const s = window.__game.room.state; return { phase: s.phase, day: s.day, readyCount: s.readyCount, readyNeeded: s.readyNeeded, wood: s.wood, stone: s.stone, ore: s.ore, monsters: s.monsters.size, resources: s.resources.size, mapW: s.mapWidth, buildings: s.buildings.size }; });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
async function walkTo(p, tx, ty, stopDist = 30, timeout = 20000) {
  const t0 = Date.now(); const held = new Set();
  const set = async (k, on) => { if (on && !held.has(k)) { held.add(k); await p.keyboard.down(k); } if (!on && held.has(k)) { held.delete(k); await p.keyboard.up(k); } };
  while (Date.now() - t0 < timeout) {
    const m = await me(p); const dx = tx - m.x, dy = ty - m.y;
    if (Math.hypot(dx, dy) < stopDist) break;
    await set('ArrowRight', dx > 6); await set('ArrowLeft', dx < -6);
    await set('ArrowDown', dy > 6); await set('ArrowUp', dy < -6);
    await sleep(40);
  }
  for (const k of [...held]) await p.keyboard.up(k);
  await sleep(200);
}
const nearest = (p, kind) => p.evaluate((kind) => {
  const r = window.__game.room; const m = r.state.players.get(r.sessionId); let best = null, bd = 1e9;
  r.state.resources.forEach((n, id) => { if (n.kind !== kind || !n.alive) return; const d = Math.hypot(n.x - m.x, n.y - m.y); if (d < bd) { bd = d; best = { id, x: n.x, y: n.y, hp: n.hp }; } });
  return best;
}, kind);

(async () => {
  await E2E.startServer(E2E.port(3100), { DEBUG_COMMANDS: '1', NO_NESTS: '1', NO_SPAWN_SAFE: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '60' }); // 옛 테스트: 서버를 직접 띄움
  const browser = await chromium.launch();
  const errors = [];
  const open = async (opts, url, cls) => {
    const p = await (await browser.newContext(opts)).newPage(); await p.addInitScript(() => { try { const k = 'coop-survival.settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); if (s.advancedKeys === undefined) { s.advancedKeys = true; s.spaceAttack = true; s.softScreen = false; localStorage.setItem(k, JSON.stringify(s)); } } catch {} }); /* 35단계: 옛 테스트는 R·F 등 고급 단축키를 씀 */
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView);
    await p.evaluate(() => { window.__harv = []; window.__perf = null; window.__spawns = []; const r = window.__game.room;
      r.onMessage('harvest', (e) => window.__harv.push(e)); r.onMessage('perf', (e) => (window.__perf = e));
      r.onMessage('buildError', (e) => (window.__berr = e.reason)); });
    await p.click(`.class-card[data-cls="${cls}"]`); await E2E.confirmPick(p);
    await sleep(300);
    return p;
  };
  const A = await open({ viewport: { width: 1200, height: 760 } }, BASE + '?debug=1&quick=1', 'warrior');
  await A.evaluate(() => window.__game.room.send('debug', { action: 'altar', god: true })); // 55단계: 긴 밤 동안 제단이 부서져 판이 끝나지 않게 (제단 체력은 t55a)
  const code = await A.evaluate(() => window.__game.room.roomId);
  const B = await open({ ...devices['Galaxy S24'] }, `${BASE}?room=${code}&debug=1&quick=1`, 'builder');
  const C = await open({ viewport: { width: 900, height: 650 } }, `${BASE}?room=${code}&debug=1&quick=1`, 'hunter');

  for (const p of [A, B, C]) await send(p, 'debug', { action: 'god' });
  // ── 맵 ──
  const s0 = await st(A);
  check('맵 넓힘 (7단계 3200px → 21단계 4160px = 130칸)', s0.mapW === 4160, `${s0.mapW}`);
  const dens = await A.evaluate(() => { const s = window.__game.room.state; const c = s.mapWidth / 2; let inner = 0, outer = 0;
    s.resources.forEach(n => { const d = Math.hypot(n.x - c, n.y - c); if (d < 150) inner += 1000; else if (d < 450) inner++; else if (d >= 640) outer++; });
    const innerArea = Math.PI * (450 * 450 - 150 * 150), outerArea = s.mapWidth * s.mapHeight - Math.PI * 640 * 640;
    return { total: s.resources.size, innerDensity: inner / innerArea * 1e6, outerDensity: outer / outerArea * 1e6, clear: inner < 1000 }; });
  check('시작 지점 150px 안엔 자원 없음', dens.clear);
  check('시작 지점 근처(150~450px)는 자원이 훨씬 적음', dens.innerDensity < dens.outerDensity * 0.5, `중앙 ${dens.innerDensity.toFixed(1)} vs 바깥 ${dens.outerDensity.toFixed(1)} (100만px²당), 총 ${dens.total}개`);
  check('미니맵 표시', await A.isVisible('#minimap') && await B.isVisible('#minimap'));

  // ── 자원 칸에 건설 → 자동 채집 후 치움 ──
  const tree = await nearest(A, 'tree');
  await walkTo(A, tree.x, tree.y + 70, 14);
  const ttx = Math.floor(tree.x / 32), tty = Math.floor(tree.y / 32);
  // 미리보기 안내 (클라이언트)
  const hint = await A.evaluate(([tx, ty]) => window.__game.game.scene.getScene('game').clearHint({ tx, ty }), [ttx, tty]);
  check('미리보기: 자원 칸 안내', hint.includes('나무') && hint.includes('캐고 짓기'), hint);
  const vErr = await A.evaluate(([tx, ty]) => { const sc = window.__game.game.scene.getScene('game'); sc.selectedKind = 'wood_wall'; return sc.validate({ tx, ty }); }, [ttx, tty]);
  check('자원 칸도 설치 가능 판정', vErr === null, String(vErr));
  const before = await st(A);
  await send(A, 'build', { kind: 'wood_wall', tx: ttx, ty: tty });
  await sleep(400);
  const after = await st(A);
  const harv = await A.evaluate(() => window.__harv.filter(h => h.cleared));
  const treeGone = await A.evaluate((id) => !window.__game.room.state.resources.has(id), tree.id);
  check('나무 칸에 벽 → 건설됨 + 나무 사라짐', after.buildings === before.buildings + 1 && treeGone, `buildings ${before.buildings}→${after.buildings}, err=${await A.evaluate(() => window.__berr)}`);
  check('남은 나무만큼 목재 획득 (4번×1.25 ≈ 5, 벽 -5)', harv.length === 1 && Math.abs(harv[0].amount - tree.hp * 1.25) < 1 && after.wood === before.wood + harv[0].amount - 5, `harvest ${JSON.stringify(harv)} wood ${before.wood}→${after.wood}`);
  // 반쯤 캔 돌
  const rock = await nearest(A, 'rock');
  { const m = await me(A); const d = Math.hypot(m.x - rock.x, m.y - rock.y) || 1; await walkTo(A, rock.x + (m.x - rock.x) / d * 44, rock.y + (m.y - rock.y) / d * 44, 6); }
  for (let i = 0; i < 2; i++) {
    await A.evaluate((r) => { const room = window.__game.room; const m = room.state.players.get(room.sessionId); const d = Math.hypot(r.x - m.x, r.y - m.y); room.send('attack', { ax: (r.x - m.x) / d, ay: (r.y - m.y) / d }); }, rock);
    await sleep(420);
  }
  const rock2 = await A.evaluate((id) => { const r = window.__game.room; const n = r.state.resources.get(id); const m = r.state.players.get(r.sessionId); return { hp: n.hp, dist: Math.round(Math.hypot(n.x - m.x, n.y - m.y)) }; }, rock.id);
  console.log('   rock', JSON.stringify(rock2));
  /* 36단계: 돌 바로 옆에 서 있으면 내 몸이 그 칸에 걸쳐 건설이 막힘 → 조금 물러나서 짓기 */
  { const m = await me(A); const d = Math.hypot(m.x - rock.x, m.y - rock.y) || 1; await walkTo(A, rock.x + (m.x - rock.x) / d * 70, rock.y + (m.y - rock.y) / d * 70, 6); }
  await A.evaluate(() => (window.__berr = ''));
  const b2 = await st(A);
  await A.evaluate(() => (window.__harv.length = 0));
  await send(A, 'build', { kind: 'wood_wall', tx: Math.floor(rock.x / 32), ty: Math.floor(rock.y / 32) });
  await sleep(400);
  const a2 = await st(A);
  const h2 = await A.evaluate(() => window.__harv.filter(h => h.cleared));
  check('돌 자리에 건설: 남은 체력만큼 돌 획득 후 치움', h2.length === 1 && Math.abs(a2.stone - b2.stone - rock2.hp * 1.2) < 1, `hp ${rock2.hp}, stone ${b2.stone}→${a2.stone}, err=${await A.evaluate(() => window.__berr)}`);
  // 그루터기 자리
  const stump = await A.evaluate(() => { let out = null; const r = window.__game.room; const m = r.state.players.get(r.sessionId);
    r.state.resources.forEach((n, id) => { if (!n.alive && !out && Math.hypot(n.x - m.x, n.y - m.y) < 600) out = { id, x: n.x, y: n.y }; }); return out; });
  if (stump) {
    await walkTo(A, stump.x, stump.y + 70, 14);
    await send(A, 'build', { kind: 'wood_wall', tx: Math.floor(stump.x / 32), ty: Math.floor(stump.y / 32) });
    await sleep(400);
    check('그루터기 자리도 치우고 건설 (다시 안 자람)', await A.evaluate((id) => !window.__game.room.state.resources.has(id), stump.id));
  }
  await A.screenshot({ path: SHOT + 's7_build_pc.png' });
  const fpsDay = await A.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }));
  console.log(`   PC 렌더 (낮, 몬스터 없음) ${fpsDay.toFixed(0)} fps (헤드리스)`);

  // ── 준비 완료 (낮 스킵) ──
  let s = await st(A);
  check('준비 0/3', s.readyCount === 0 && s.readyNeeded === 3, `${s.readyCount}/${s.readyNeeded}`);
  // 40단계: 폰은 준비 버튼이 위쪽 상태 줄(.rs-ready)로 옮김
  /* 54단계: 폰 준비 버튼은 메뉴(☰) 안 상태 줄(.rs-ready) → 메뉴를 열어서 확인 */
  const phoneMenu = async (open) => { const vis = await B.isVisible('.rs-ready'); if (open && !vis) { await B.tap('#btn-menu'); await B.waitForSelector('.rs-ready', { state: 'visible', timeout: 3000 }).catch(() => {}); } if (!open) { const x = B.locator('.menu-close:visible').first(); if (await x.count()) await x.tap().catch(() => {}); } };
  await phoneMenu(true);
  check('준비 버튼 보임 (PC/폰: 메뉴 안 상태 줄)', await A.isVisible('#btn-ready-night') && (await B.isVisible('#btn-ready-night') || await B.isVisible('.rs-ready')));
  await phoneMenu(false);
  await A.keyboard.press('f'); await sleep(300);
  s = await st(A);
  check('F → 준비 1/3', s.readyCount === 1 && (await A.textContent('#btn-ready-night')).includes('준비됨'), await A.textContent('#btn-ready-night'));
  check('동료 화면: 준비 1/3 + 알림', (await B.textContent('#ready-count')) === '1/3' && (await B.textContent('#toast')).includes('준비 완료'), `${await B.textContent('#ready-count')} / ${await B.textContent('#toast')}`);
  await A.keyboard.press('f'); await sleep(300);
  check('F 한 번 더 → 취소 0/3', (await st(A)).readyCount === 0);
  await A.keyboard.press('f');
  await phoneMenu(true); await B.tap((await B.isVisible('.rs-ready')) ? '.rs-ready' : '#btn-ready-night'); await phoneMenu(false); await sleep(300);
  s = await st(A);
  check('폰 버튼 → 2/3, 아직 낮', s.readyCount === 2 && s.phase === 'day');
  await B.screenshot({ path: SHOT + 's7_ready_m.png' });
  // 스폰 위치 기록
  await A.evaluate(() => { const r = window.__game.room; const ps = []; r.state.players.forEach(p => ps.push({ x: p.x, y: p.y }));
    window.__ps = ps; window.__spawnDist = [];
    const seen = new Set();
    setInterval(() => r.state.monsters.forEach((m, id) => { if (seen.has(id)) return; seen.add(id); let d = 1e9; r.state.players.forEach(p => { if (!p.dead) d = Math.min(d, Math.hypot(p.x - m.x, p.y - m.y)); }); window.__spawnDist.push(Math.round(d)); }), 30); });
  await C.keyboard.press('f'); await sleep(400);
  s = await st(A);
  check('3명 모두 준비 → 바로 밤', s.phase === 'night', JSON.stringify(s));
  check('밤이 되면 준비 버튼 숨김 + 초기화', !(await A.isVisible('#btn-ready-night')) && s.readyCount === 0);

  // ── 난이도: 1일차 3명 = 14마리 ──
  await sleep(41_000);
  s = await st(A);
  const spawnDist = await A.evaluate(() => window.__spawnDist);
  check('1일차 3명 웨이브 29마리 (12 × 2.4, 8-A 난이도)', spawnDist.length === 29, `spawned ${spawnDist.length}`);
  const SPAWN_MIN = require(E2E.ROOT + '/server/dist/shared/src/data/difficulty.js').DIFFICULTY.spawnDistance.min * 0.8 - 80; /* 35단계: 서버 규칙(최소 거리 × 0.8) - 무리가 퍼지는 여유 */
  check(`플레이어 주변 화면 밖에서 스폰 (최소 ~${Math.round(SPAWN_MIN)}px)`, spawnDist.length > 0 && Math.min(...spawnDist) >= SPAWN_MIN, `min ${Math.min(...spawnDist)} max ${Math.max(...spawnDist)}`);
  const hpMul = await A.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach(m => { if (!m.elite) out.push(m.kind + ':' + m.maxHp); }); return [...new Set(out)]; });
  /* 63단계: 인원 배율(3명 ×1.27)이 더 곱해짐 → 좀비 98·늑대 39 에 그 배율 */
  const PB = require(E2E.ROOT + '/server/dist/shared/src/data/difficulty.js').PARTY_BOOST.hpMul[2];
  const okHp = (base, v) => Math.abs(v - base * PB) <= 1;
  check(`3명 체력 보정 ×1.4 × 인원 ${PB} (좀비 ${Math.round(98 * PB)}, 늑대 ${Math.round(39 * PB)})`, hpMul.every(x => { const [k, v] = x.split(':'); return (k === 'zombie' && okHp(98, +v)) || (k === 'wolf' && okHp(39, +v)); }), hpMul.join(','));
  await sleep(1500);
  await A.screenshot({ path: SHOT + 's7_night_pc.png' });
  await B.screenshot({ path: SHOT + 's7_night_m.png' });
  // 미니맵에 몬스터(빨간 점)
  const red = await A.evaluate(() => { const c = document.getElementById('minimap'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 230 && d[i + 1] < 80 && d[i + 2] < 80) n++; return n; });
  check('미니맵에 몬스터 표시 (밤)', red > 5, `${red} red px`);
  // 미니맵 크게
  await A.click('#minimap'); await sleep(250);
  const bigW = await A.evaluate(() => document.getElementById('minimap').clientWidth);
  check('미니맵 누르면 크게', bigW > 200, `${bigW}px`);
  await A.screenshot({ path: SHOT + 's7_minimap_big.png' });
  await A.click('#minimap');

  // ── 성능: 몬스터 150마리 ──
  await send(A, 'debug', { action: 'spawn', kind: 'zombie', n: 136 });
  await sleep(1000);
  // 네트워크 측정 (B, 폰)
  const cdp = await B.context().newCDPSession(B);
  await cdp.send('Network.enable');
  let bytes = 0; cdp.on('Network.webSocketFrameReceived', (e) => { bytes += e.response.payloadData.length; });
  await send(A, 'debug', { action: 'perf' }); // 이전 기록 무시용
  await sleep(10_000);
  await send(A, 'debug', { action: 'perf' }); await sleep(300);
  const perf = await A.evaluate(() => window.__perf);
  const kbps = bytes / 10 / 1024;
  check('서버 틱 처리 (150마리, 100×100 길찾기) 평균 < 10ms', perf.avgMs < 10, JSON.stringify(perf));
  check('네트워크 수신 (150마리) < 60KB/s', kbps < 60, `${kbps.toFixed(1)} KB/s (base64 기준)`);
  const fps = await A.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }));
  console.log(`   PC 렌더 ${fps.toFixed(0)} fps (헤드리스)`);
  await A.screenshot({ path: SHOT + 's7_horde_pc.png' });

  // ── 새 판에서 다시 낮이면 준비 버튼 ──
  await send(A, 'debug', { action: 'skipPhase' }); await sleep(800);
  s = await st(A);
  check('아침: 몬스터 사라지고 준비 0/3', s.phase === 'day' && s.monsters === 0 && s.readyCount === 0 && s.readyNeeded === 3 && await A.isVisible('#btn-ready-night'), JSON.stringify(s));
  // 1명 쓰러지면 필요 인원 줄어듦: 밤에 C 쓰러뜨리기
  await send(C, 'debug', { action: 'god' });
  await send(C, 'debug', { action: 'suicide' }); await sleep(300);
  s = await st(A);
  check('쓰러진 사람은 준비 인원에서 빠짐 (낮)', s.readyNeeded === 2, `${s.readyCount}/${s.readyNeeded}`);

  console.log('errors:', errors.length ? errors : 'none');
  console.log(fails ? `${fails} FAILED` : 'ALL OK');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
