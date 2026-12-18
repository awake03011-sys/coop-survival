const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const check = (name, ok, extra = '') => console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`);
const BASE = `http://localhost:${E2E.port(3100)}/`;
const RES = require(E2E.ROOT + '/server/dist/shared/src/data/resources.js'); // 35단계: 숫자는 게임 데이터에서
(async () => {
  await E2E.startServer(E2E.port(3100), { DEBUG_COMMANDS: '1', NO_NESTS: '1', NO_SPAWN_SAFE: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '60' }); // 옛 테스트: 서버를 직접 띄움
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts, url) => {
    const p = await (await browser.newContext(ctxOpts)).newPage(); await p.addInitScript(() => { try { const k = 'coop-survival.settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); if (s.advancedKeys === undefined) { s.advancedKeys = true; s.spaceAttack = true; s.softScreen = false; localStorage.setItem(k, JSON.stringify(s)); } } catch {} }); /* 35단계: 옛 테스트는 R·F 등 고급 단축키를 씀 */
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView);
    return p;
  };
  const A = await open({ viewport: { width: 1000, height: 700 } }, BASE + '?debug=1&quick=1');
  const code = await A.evaluate(() => window.__game.room.roomId);
  const B = await open({ ...devices['Galaxy S24'] }, `${BASE}?room=${code}&debug=1&quick=1`);
  const send = (p, type, msg) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [type, msg]);
  const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, cls: q.cls, picking: q.picking, dead: q.dead, kills: q.kills }; });
  const st = (p) => p.evaluate(() => { const s = window.__game.room.state; const o = { cap: s.storageCap, phase: s.phase, monsters: s.monsters.size }; for (const k of ['wood', 'stone', 'ore', 'iron', 'food', 'meal']) o[k] = s[k]; return o; });
  const buildings = (p) => p.evaluate(() => { const out = []; window.__game.room.state.buildings.forEach((b, id) => out.push({ id, kind: b.kind, tx: b.tx, ty: b.ty, hp: b.hp, maxHp: b.maxHp, progress: b.progress, owner: b.owner })); return out; });
  const lastError = (p) => p.evaluate(() => document.getElementById('toast').textContent);
  const errs = { A: [], B: [] };
  for (const [n, p] of [['A', A], ['B', B]]) await p.evaluate((n) => { window.__errs = []; window.__game.room.onMessage('buildError', (e) => window.__errs.push(e.reason)); window.__game.room.onMessage('classError', (e) => window.__errs.push(e.reason)); window.__game.room.onMessage('skillError', (e) => window.__errs.push(e.reason)); }, n);
  const popErr = (p) => p.evaluate(() => { const e = window.__errs.slice(); window.__errs.length = 0; return e; });

  // ── 1. 직업 선택 ──
  await A.click('.class-card[data-cls=builder]'); await E2E.confirmPick(A);
  await B.tap('.class-card[data-cls=warrior]'); await E2E.confirmPick(B);
  await sleep(400);
  let a = await me(A), b = await me(B);
  check('직업 선택 (A 건축가, B 전사 체력 160 · 64단계)', a.cls === 'builder' && !a.picking && b.cls === 'warrior' && b.maxHp === 160 && b.hp === 160, JSON.stringify({ a: [a.cls, a.maxHp], b: [b.cls, b.maxHp, b.hp] }));
  const modalHidden = await B.evaluate(() => document.getElementById('class-modal').hidden);
  check('선택 후 모달 닫힘', modalHidden);
  const nameTag = await A.evaluate(() => { const s = window.__game.game.scene.getScene('game'); for (const [id, v] of s.players) if (id !== window.__game.room.sessionId) return v.label.text; });
  check('이름 옆 직업 아이콘', nameTag.includes('🗡️'), nameTag);
  await send(B, 'chooseClass', { cls: 'hunter' }); await sleep(300);
  check('판 도중 직업 변경 거부', (await me(B)).cls === 'warrior', JSON.stringify(await popErr(B)));

  // 빈 자리 찾아 짓기 helper (A 주변)
  const place = async (p, kind, offsets) => {
    for (const [dx, dy] of offsets) {
      const m = await me(p);
      const tx = Math.floor(m.x / 32) + dx, ty = Math.floor(m.y / 32) + dy;
      const before = (await buildings(p)).length;
      await send(p, 'build', { kind, tx, ty }); await sleep(250);
      const errsNow = await popErr(p);
      const after = await buildings(p);
      if (after.length > before) return { ...after.find(b => b.tx === tx && b.ty === ty), errs: errsNow };
      if (errsNow.some(e => e.includes('먼저') || e.includes('부족') || e.includes('가득'))) return { failed: errsNow };
    }
    return { failed: 'no spot' };
  };
  const ring = []; for (let r = 2; r <= 4; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) ring.push([dx, dy]);

  // ── 2. 기술 단계 ──
  const f0 = await place(A, 'furnace', ring);
  check('작업대 없이 화로 → 잠김', !!f0.failed && String(f0.failed).includes('작업대'), JSON.stringify(f0.failed));
  const s0 = await st(A);
  const wb = await place(A, 'workbench', ring);
  const s1 = await st(A);
  check('건축가 비용 -25% (작업대 목재 20→15, 돌 5→4)', s0.wood - s1.wood === 15 && s0.stone - s1.stone === 4, `${s0.wood - s1.wood}/${s0.stone - s1.stone}`);
  check('짓는 중 (progress < 100, 체력 낮음)', wb.progress < 100 && wb.hp < wb.maxHp, JSON.stringify(wb));
  const f1 = await place(A, 'furnace', ring);
  check('작업대 짓는 중에는 아직 잠김', !!f1.failed, JSON.stringify(f1.failed));
  // 61단계 건설 시간: 작업대 20초 / 건축가 1.5배 → 약 13.3초
  await sleep(14200);
  const wb2 = (await buildings(A)).find(x => x.id === wb.id);
  check('건축가 건설 속도 (20초 → 13.3초 안에 완성)', wb2.progress === 100 && wb2.hp === wb2.maxHp, JSON.stringify(wb2));
  // 전사(B)는 같은 작업대를 20초
  const wbB = await place(B, 'workbench', ring);
  await sleep(4000);
  const wbB2 = (await buildings(B)).find(x => x.id === wbB.id);
  check('전사는 4초 뒤에도 짓는 중 (약 20%)', wbB2 && wbB2.progress < 40 && wbB2.progress > 8, JSON.stringify(wbB2 && wbB2.progress));
  const furnace = await place(A, 'furnace', ring);
  check('작업대 완성 후 화로 건설 가능', !furnace.failed, JSON.stringify(furnace.failed || furnace.kind));
  const iw0 = await place(A, 'iron_wall', ring);
  check('화로 짓는 중엔 철 벽 잠김', !!iw0.failed, JSON.stringify(iw0.failed));

  // ── 3. 제련 / 농장 ── (61단계: 건설이 길어져 바로 완성)
  await send(A, 'debug', { action: 'finishBuilds' }); await sleep(600);
  const sBefore = await st(A);
  await sleep(5200);
  const sAfter = await st(A);
  check('화로: 철광석 → 철 (5초에 2개)', sBefore.ore - sAfter.ore >= 2 && sAfter.iron - sBefore.iron >= 2, `ore ${sBefore.ore}→${sAfter.ore}, iron ${sBefore.iron}→${sAfter.iron}`);
  const iw = await place(A, 'iron_wall', ring);
  check('화로 완성 후 철 벽 건설', !iw.failed && iw.kind === 'iron_wall', JSON.stringify(iw.failed || iw.kind));
  const farm = await place(A, 'farm', ring);
  await send(A, 'debug', { action: 'finishBuilds' });
  await sleep(600 + 5200);
  const sFarm = await st(A);
  check('농장: 낮에 식량 생산', sFarm.food > sAfter.food, `food ${sAfter.food}→${sFarm.food}`);

  // ── 4. 창고 보관 한도 ──
  check(`기본 보관량 ${RES.BASE_STORAGE}`, sFarm.cap === RES.BASE_STORAGE, sFarm.cap);
  await send(A, 'debug', { action: 'give', res: { wood: 60, stone: 30 } }); /* 35단계: 시작 자원이 적어 창고 재료를 줌 */
  const stor = await place(A, 'storage', ring);
  await send(A, 'debug', { action: 'finishBuilds' }); await sleep(600);
  check(`창고 완성 → 보관량 ${RES.BASE_STORAGE + 100}`, (await st(A)).cap === RES.BASE_STORAGE + 100, (await st(A)).cap);

  // ── 5. 채집가 / 요리 / 먹기 ──
  // (B 가 게임 오버 뒤에 바꾸는 대신, 세 번째 플레이어 C 를 채집가로)
  const C = await open({ viewport: { width: 800, height: 600 } }, `${BASE}?room=${code}&debug=1&quick=1`);
  await C.evaluate(() => { window.__errs = []; window.__game.room.onMessage('buildError', (e) => window.__errs.push(e.reason)); });
  await C.click('.class-card[data-cls=gatherer]'); await E2E.confirmPick(C); await sleep(300);
  // 뒤 단계부터 요리는 누구나 (채집가는 식량 3 → 회복식 2, 다른 직업은 식량 5 → 1)
  const sc0 = await st(C);
  await send(C, 'cook'); await sleep(300);
  const sc1 = await st(C);
  check(`채집가 요리: 식량 ${RES.MEAL_RECIPE_GATHERER.food} → 회복식 ${RES.MEAL_YIELD_GATHERER}`, /* 65단계: 0.3초 사이 밭·채집 식량이 들어올 수 있어 ±2 허용 */ Math.abs(sc0.food - sc1.food - RES.MEAL_RECIPE_GATHERER.food) <= 2 && sc0.food > sc1.food && sc1.meal - sc0.meal === RES.MEAL_YIELD_GATHERER, `food ${sc0.food}→${sc1.food}, meal ${sc0.meal}→${sc1.meal}`);
  const sa0 = await st(A);
  await send(A, 'cook'); await sleep(300);
  const sa1 = await st(A);
  check(`건축가도 요리 가능: 식량 ${RES.MEAL_RECIPE.food} → 회복식 1`, Math.abs(sa0.food - sa1.food - RES.MEAL_RECIPE.food) <= 2 && sa0.food > sa1.food && sa1.meal - sa0.meal === 1, `food ${sa0.food}→${sa1.food}, meal ${sa0.meal}→${sa1.meal}`);
  // B 가 다쳤을 때 먹기
  await B.evaluate(() => 0);
  // 늑대 대신 debug: B 체력 깎기 위해 밤 몬스터 대신 자해는 없으니, C 의 힐 스킬 테스트와 함께 사용
  // ── 6. 스킬 ──
  // 밤으로 → 몬스터
  await send(A, 'debug', { action: 'skipPhase' });
  await sleep(1000);
  console.log('   night', JSON.stringify(await st(A)));
  /* 36단계: 밤 웨이브가 작업대를 부수거나 사람을 쓰러뜨리면 뒤 검사가 엉뚱하게 실패 → 첫 웨이브는 치우고, 필요한 몬스터만 불러서 씀 */
  await send(A, 'debug', { action: 'nuke' }); await sleep(200);
  /* 54단계: 채집가(C)·건축가(A)가 불려 온 좀비에게 쓰러지면 뒤의 먹기·스킬 검사가 엉뚱하게 실패 → 피해 안 받기 */
  /* 65단계: 전사(B)도 밤 몬스터에게 쓰러지면 회오리 검사가 [] 로 실패 → 무적 (먹기 검사 전에 끄고 일부러 다치게 함) */
  for (const p of [A, B, C]) await send(p, 'debug', { action: 'god', on: true });

  // 포탑/함정은 B 주변에 (B: 전사)
  await send(B, 'debug', { action: 'give', res: { iron: 20, wood: 50, stone: 50 } });
  await sleep(200);
  const turret = await place(A, 'arrow_turret', ring);
  const trap = await place(A, 'spike_trap', [[0, 1], [1, 1], [-1, 1], [0, -1]]);
  await send(A, 'debug', { action: 'finishBuilds' });
  check('포탑/함정 건설 (작업대 필요 → 열림)', !turret.failed && !trap.failed, JSON.stringify([turret.failed || turret.kind, trap.failed || trap.kind]));
  await A.evaluate(() => { window.__shots = 0; window.__trapHits = 0; window.__game.room.onMessage('shot', (e) => { if (e.by.startsWith('b')) window.__shots++; }); window.__game.room.onMessage('monsterHit', (e) => { if (e.by.startsWith('b')) window.__trapHits++; }); });

  // 사냥꾼 D
  const D = await open({ viewport: { width: 800, height: 600 } }, `${BASE}?room=${code}&debug=1&quick=1`);
  /* 65단계: 이 테스트는 입장 무적(NO_SPAWN_SAFE)을 끄고 밤에 들어오므로, 직업 고르기 전에 바로 무적을 켠다 (가끔 고르는 사이 쓰러져 화살 0발이던 원인) */
  await send(D, 'debug', { action: 'god', on: true });
  await D.click('.class-card[data-cls=hunter]'); await E2E.confirmPick(D); await sleep(300);
  await send(A, 'debug', { action: 'nuke' }); /* 36단계: 사냥꾼이 밤 몬스터에게 쓰러지지 않게 */
  await D.evaluate(() => { window.__arrows = 0; window.__hits = []; const mine = (e) => { if (e.by === window.__game.room.sessionId) window.__arrows++; }; window.__game.room.onMessage('shot', mine); window.__game.room.onMessage('projectile', mine); window.__game.room.onMessage('projectiles', (arr) => arr.forEach(mine)); /* 25단계: 화살은 projectile(s) 로 옴 */ window.__game.room.onMessage('monsterHit', (e) => { if (e.by === window.__game.room.sessionId) window.__hits.push(e.damage); }); });

  await D.evaluate(() => { window.__errs = []; window.__game.room.onMessage('buildError', (e) => window.__errs.push(e.reason)); });
  /* 35단계: 밤 몬스터를 기다리지 않고 200px 앞에 한 마리 불러서 활 쏘기 (화살은 projectile 메시지) */
  let hunterFirstHitDist = null;
  await send(D, 'debug', { action: 'spawn', kind: 'zombie', dx: 200, dy: 0, elite: true }); await sleep(200);
  for (let i = 0; i < 8 && hunterFirstHitDist === null; i++) {
    const tgt = await D.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); let best = null; r.state.monsters.forEach((m) => { const d = Math.hypot(m.x - q.x, m.y - q.y); if (!best || d < best.d) best = { d, ax: (m.x - q.x) / d, ay: (m.y - q.y) / d }; }); return best; });
    /* 65단계: 포탑·다른 사람이 먼저 잡아 과녁이 없으면 다시 불러 옴 (가끔 화살 0발이던 원인) */
    if (!tgt) { await send(D, 'debug', { action: 'spawn', kind: 'zombie', dx: 200, dy: 0, elite: true }); await sleep(250); continue; }
    const before = await D.evaluate(() => window.__hits.length);
    await send(D, 'attack', { ax: tgt.ax, ay: tgt.ay }); await sleep(600);
    if ((await D.evaluate(() => window.__hits.length)) > before) hunterFirstHitDist = tgt.d;
  }
  const hunterInfo = await D.evaluate(() => ({ arrows: window.__arrows, hits: window.__hits.length }));
  check('사냥꾼 활: 멀리 있는 몬스터 명중', hunterFirstHitDist !== null && hunterFirstHitDist > 80, `첫 명중 거리 ${hunterFirstHitDist && hunterFirstHitDist.toFixed(0)}px, 화살 ${hunterInfo.arrows}, 명중 ${hunterInfo.hits}`);
  // 화살 세례
  await D.keyboard.press('q'); await sleep(400);
  const volley = await D.evaluate(() => window.__arrows);
  check('화살 세례 (화살 7발)', volley - hunterInfo.arrows >= 7, `+${volley - hunterInfo.arrows}`);
  await D.keyboard.press('q'); await sleep(300);
  const cdToast = await lastError(D);
  check('쿨타임 중 스킬 → 안내', cdToast.includes('초 뒤'), cdToast);
  const cdUi = await D.evaluate(() => document.querySelector('#btn-skill .cd-text').textContent);
  check('스킬 버튼 쿨타임 숫자', /\d/.test(cdUi), cdUi);

  // 전사 회오리 (61단계: X 스킬2 · 한 번 10 × 2타)
  await B.evaluate(() => { window.__hits = []; window.__game.room.onMessage('monsterHit', (e) => { if (e.by === window.__game.room.sessionId) window.__hits.push(e.damage); }); });
  for (const [dx, dy] of [[40, 0], [-40, 0]]) await send(B, 'debug', { action: 'spawn', kind: 'zombie', dx, dy }); /* 35단계: 옆에 몬스터를 불러서 */
  await sleep(200);
  await B.tap('#btn-skill2'); await sleep(600);
  // 54단계: 가끔 몬스터가 막 생겨 밀려나거나 탭이 씹혀 한 대도 안 맞음 → 옆에 다시 불러 한 번 더 (쿨타임은 지움)
  for (let i = 0; i < 2 && !(await B.evaluate(() => window.__hits.length)); i++) {
    await send(B, 'debug', { action: 'skillReset' });
    for (const [dx, dy] of [[30, 0], [-30, 0]]) await send(B, 'debug', { action: 'spawn', kind: 'zombie', dx, dy });
    await sleep(250); await B.tap('#btn-skill2'); await sleep(600);
  }
  const ww = await B.evaluate(() => window.__hits);
  check('전사 회오리 베기 (2타 · 피해 5 이상, 밤 어둠이면 절반)', ww.length >= 2 && ww.some(d => d >= 5), JSON.stringify(ww));

  const turretShots = await A.evaluate(() => ({ shots: window.__shots, hits: window.__trapHits }));
  check('화살 포탑 자동 사격', turretShots.shots > 0, JSON.stringify(turretShots));

  // 채집가 치료
  await send(B, 'debug', { action: 'god', on: false }); await send(B, 'debug', { action: 'hurt', amount: 60 }); await send(B, 'debug', { action: 'god', on: true }); await sleep(200);
  const hurt = await Promise.all([me(B), me(C), me(A)]);
  console.log('   hp', hurt.map(h => `${h.cls}:${h.hp}/${h.maxHp}`).join(' '));
  await C.evaluate(() => { window.__floats = []; window.__game.room.onMessage('float', (e) => window.__floats.push(e.text)); });
  // C 를 B 근처로 이동시키기는 어려우니 C 본인 치료라도 확인: C 가 다쳤는지
  // 먹기 테스트: 가장 많이 다친 플레이어가 먹음
  const target = [[A, hurt[2]], [B, hurt[0]], [C, hurt[1]]].filter(x => !x[1].dead && x[1].hp > 0).sort((x, y) => (x[1].hp - x[1].maxHp) - (y[1].hp - y[1].maxHp))[0];
  if (target && target[1].hp < target[1].maxHp) {
    const m0 = (await st(A)).meal;
    // 20단계부터 E 는 상호작용 — 먹기는 빠른 칸(🍲) · 메뉴. 서버 "eat" 으로 바로 먹음
    await target[0].evaluate(() => window.__game.room.send('eat')); await sleep(300);
    const after = await me(target[0]);
    check('회복식 먹기 (체력 +40 까지, 회복식 -1)', after.hp > target[1].hp && (await st(A)).meal === m0 - 1, `${target[1].hp}→${after.hp}`);
  } else console.log('   (다친 사람이 없어 먹기 테스트 생략)');
  await C.keyboard.press('q'); await sleep(400);
  const healFloats = await C.evaluate(() => window.__floats);
  const cSkillOk = await C.evaluate(() => document.querySelector('#btn-skill .cd-text').textContent);
  check('채집가 약초 치료 사용 (쿨타임 시작)', /\d/.test(cSkillOk), `floats ${JSON.stringify(healFloats)}`);

  // 건축가: 손상된 건물 수리 + 긴급 보수
  const damaged = (await buildings(A)).filter(x => x.hp < x.maxHp && x.progress === 100);
  console.log('   손상된 건물', damaged.map(d => `${d.kind}:${d.hp}/${d.maxHp}`).join(', ') || '없음');
  await A.evaluate(() => { window.__floats = []; window.__game.room.onMessage('float', (e) => window.__floats.push(e.text)); });
  await A.keyboard.press('q'); await sleep(400);
  const repairFloats = await A.evaluate(() => window.__floats);
  /* 65단계: 쿨타임 숫자가 늦게 그려질 때가 있어, 🔧 수리 숫자가 떴으면 쓴 것으로 봄 */
  check('건축가 긴급 보수 사용', (await A.evaluate(() => document.querySelector('#btn-skill .cd-text').textContent)) !== '' || repairFloats.some(t => String(t).includes('🔧')), JSON.stringify(repairFloats));

  await A.screenshot({ path: E2E.outDir() + 's5_night_pc.png' });
  await B.screenshot({ path: E2E.outDir() + 's5_night_m.png' });

  // ── 7. 침대 부활 ──
  await send(A, 'debug', { action: 'nuke' }); await sleep(200); /* 36단계: 남은 밤 몬스터 치우기 (작업대가 부서지면 침대·치료소를 못 지음) */
  await send(D, 'debug', { action: 'give', res: { wood: 30 } });
  const bed = await place(D, 'bed', [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2]]);
  await send(D, 'debug', { action: 'finishBuilds' }); await sleep(200);
  await send(D, 'debug', { action: 'suicide' }); await sleep(200);
  // 유령으로 멀리 이동
  await D.keyboard.down('ArrowRight'); await sleep(1500); await D.keyboard.up('ArrowRight');
  const ghost = await me(D);
  await send(A, 'debug', { action: 'skipPhase' }); await sleep(600);
  const rev = await me(D);
  const bedPos = { x: (bed.tx + 0.5) * 32, y: (bed.ty + 0.5) * 32 };
  check('침대에서 부활', !rev.dead && Math.hypot(rev.x - bedPos.x, rev.y - bedPos.y) < 20, `유령 위치 (${ghost.x.toFixed(0)},${ghost.y.toFixed(0)}) → 부활 (${rev.x.toFixed(0)},${rev.y.toFixed(0)}), 침대 (${bedPos.x},${bedPos.y})`);

  // ── 8. 치료소 ──
  await send(A, 'debug', { action: 'give', res: { food: 20, wood: 30, stone: 20 } });
  const healer = await place(A, 'healer', ring);
  await send(A, 'debug', { action: 'finishBuilds' });
  check('치료소 건설', !healer.failed, JSON.stringify(healer.failed || healer.kind));

  // ── 9. 게임 오버 → 다음 판 직업 변경 ──
  for (const p of [A, B, C, D]) await send(p, 'debug', { action: 'suicide' });
  await sleep(600);
  const goRow = await B.evaluate(() => getComputedStyle(document.getElementById('gameover-class')).display !== 'none' && !document.getElementById('gameover').hidden);
  await B.tap('#gameover-class button[data-cls=hunter]'); await sleep(300);
  check('게임 오버 화면에서 다음 판 직업 변경', goRow && (await me(B)).cls === 'hunter');
  await B.screenshot({ path: E2E.outDir() + 's5_gameover_m.png' });
  for (const p of [A, B, C, D]) await send(p, 'ready');
  await sleep(800);
  const ng = await me(B);
  check('새 판: 사냥꾼 B 체력 115 (64단계)', ng.cls === 'hunter' && ng.maxHp === 115 && ng.hp === 115, JSON.stringify(ng));

  console.log('page errors:', errors);
  await browser.close();
})();
