const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const check = (name, ok, extra = '') => console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`);
const BASE = `http://localhost:${E2E.port(3100)}/`;
(async () => {
  await E2E.startServer(E2E.port(3100), { DEBUG_COMMANDS: '1', NO_NESTS: '1', NO_SPAWN_SAFE: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '60' }); // 옛 테스트: 서버를 직접 띄움
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts, url, cls) => {
    const p = await (await browser.newContext(ctxOpts)).newPage(); await p.addInitScript(() => { try { const k = 'coop-survival.settings'; const s = JSON.parse(localStorage.getItem(k) || '{}'); if (s.advancedKeys === undefined) { s.advancedKeys = true; s.spaceAttack = true; s.softScreen = false; localStorage.setItem(k, JSON.stringify(s)); } } catch {} }); /* 35단계: 옛 테스트는 R·F 등 고급 단축키를 씀 */
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView);
    await p.evaluate(() => { window.__errs = []; window.__floats = []; window.__hits = []; const r = window.__game.room;
      for (const t of ['buildError', 'classError', 'skillError']) r.onMessage(t, (e) => window.__errs.push(e.reason));
      r.onMessage('float', (e) => window.__floats.push(e.text));
      r.onMessage('monsterHit', (e) => window.__hits.push({ by: e.by, d: e.damage })); });
    await p.evaluate((c) => window.__game.room.send('chooseClass', { cls: c }), cls);
    await sleep(300);
    return p;
  };
  const A = await open({ viewport: { width: 1000, height: 700 } }, BASE + '?debug=1&quick=1', 'warrior');
  const code = await A.evaluate(() => window.__game.room.roomId);
  const B = await open({ ...devices['Galaxy S24'] }, `${BASE}?room=${code}&debug=1&quick=1`, 'gatherer');
  const C = await open({ viewport: { width: 800, height: 600 } }, `${BASE}?room=${code}&debug=1&quick=1`, 'builder');
  const D = await open({ viewport: { width: 800, height: 600 } }, `${BASE}?room=${code}&debug=1&quick=1`, 'hunter');
  const send = (p, type, msg) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [type, msg]);
  /* 54단계: 39단계부터 Space 는 대시 → 가장 가까운 몬스터 쪽으로 공격 메시지를 직접 보냄 */
  const hitNearest = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); let b = null, bd = 1e9;
    r.state.monsters.forEach((m) => { const d = Math.hypot(m.x - q.x, m.y - q.y); if (d < bd) { bd = d; b = m; } });
    if (b) r.send('attack', { ax: (b.x - q.x) / (bd || 1), ay: (b.y - q.y) / (bd || 1) }); });
  const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, cls: q.cls, dead: q.dead, kills: q.kills }; });
  const st = (p) => p.evaluate(() => { const s = window.__game.room.state; const o = { cap: s.storageCap, monsters: s.monsters.size }; for (const k of ['wood', 'stone', 'ore', 'iron', 'food', 'meal']) o[k] = s[k]; return o; });
  const monsters = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp })); return out; });
  const buildings = (p) => p.evaluate(() => { const out = []; window.__game.room.state.buildings.forEach((b, id) => out.push({ id, kind: b.kind, tx: b.tx, ty: b.ty, hp: b.hp, maxHp: b.maxHp, progress: b.progress })); return out; });
  const pop = (p, k) => p.evaluate((k) => { const e = window[k].slice(); window[k].length = 0; return e; }, k);
  const place = async (p, kind, offsets) => {
    for (const [dx, dy] of offsets) {
      const m = await me(p);
      const tx = Math.floor(m.x / 32) + dx, ty = Math.floor(m.y / 32) + dy;
      const before = (await buildings(p)).length;
      await send(p, 'build', { kind, tx, ty }); await sleep(250);
      const e = await pop(p, '__errs');
      const after = await buildings(p);
      if (after.length > before) return after.find(b => b.tx === tx && b.ty === ty);
      if (e.some(x => x.includes('먼저') || x.includes('부족'))) return { failed: e };
    }
    return { failed: 'no spot' };
  };
  const ring = []; for (let r = 2; r <= 4; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) ring.push([dx, dy]);

  // 잠금 문구
  const f0 = await place(C, 'furnace', ring);
  check('잠금 안내 문구', JSON.stringify(f0.failed).includes('작업대를 먼저 지어야 해요'), JSON.stringify(f0.failed));

  // ── 전사 회오리: 옆에 좀비 3마리 ──
  for (const [dx, dy] of [[50, 0], [-50, 0], [0, 50]]) await send(A, 'debug', { action: 'spawn', kind: 'zombie', dx, dy });
  await sleep(150);
  await pop(A, '__hits');
  await A.keyboard.press('e'); await sleep(600); /* 64단계: 회오리는 E (2타) */
  const aid = (await me(A)).id;
  const ww = (await pop(A, '__hits')).filter(h => h.by === aid);
  check('전사 회오리 베기: 주변 3마리에 10 피해 (61단계 한 번 10 · 2타)', ww.length >= 3 && ww.every(h => h.d === 10), JSON.stringify(ww));
  // 근접 ×1.5: 일반 공격 18
  /* 35단계: 회오리가 밀쳐내서 멀어진 몬스터 대신 바로 옆에 한 마리 더 */
  await send(A, 'debug', { action: 'spawn', kind: 'zombie', dx: 34, dy: 0 }); await sleep(150);
  await pop(A, '__hits');
  await send(A, 'attack', { ax: 1, ay: 0 }); await sleep(300);
  const melee = (await pop(A, '__hits')).filter(h => h.by === aid);
  check('전사 근접 피해 18 (12 × 1.5)', melee.length > 0 && melee.every(h => h.d === 18), JSON.stringify(melee));
  // 남은 몬스터 처리
  await send(A, 'debug', { action: 'nuke' }); await sleep(200); /* 35단계: 밀려난 몬스터는 디버그로 정리 */

  // ── 사냥: 늑대 식량 (전사 3, 사냥꾼 ×2 = 6) ──
  let f1 = (await st(A)).food;
  await send(A, 'debug', { action: 'spawn', kind: 'wolf', dx: 40, dy: 0 }); await sleep(100);
  await pop(A, '__hits');
  for (let i = 0; i < 6 && (await monsters(A)).length > 0; i++) { await hitNearest(A); await sleep(380); }
  let f2 = (await st(A)).food;
  if (f2 - f1 !== 3) console.log('   diag 전사', JSON.stringify({ hits: await pop(A, '__hits'), mons: await monsters(A), me: await me(A), f1, f2 }));
  /* 61단계: 건물이 바로 지어져(finishBuilds) 화살을 막을 수 있어 바로 옆에 불러서 사냥 */
  await send(D, 'debug', { action: 'spawn', kind: 'wolf', dx: 60, dy: 0 }); await sleep(100);
  for (let i = 0; i < 16 && (await monsters(D)).length > 0; i++) { await hitNearest(D); await sleep(380); } /* 61단계: 여유 있게 */
  let f3 = (await st(A)).food;
  if (f3 - f2 !== 6) console.log('   diag 사냥꾼', JSON.stringify({ mons: await monsters(D), me: await me(D), f2, f3, errs: await pop(D, '__errs'), phase: await D.evaluate(() => window.__game.room.state.phase) }));
  check('늑대 사냥 식량: 전사 +3, 사냥꾼 +6', f2 - f1 === 3 && f3 - f2 === 6, `${f2 - f1}, ${f3 - f2}`);

  // ── 채집가 치료: B 옆으로 다친 A 를 데려오기 어렵기 때문에 B 근처에 C 를... → 모두 같은 스폰 근처라 거리 확인 ──
  await send(A, 'debug', { action: 'hurt', amount: 40 }); await sleep(300); /* 35단계: 좀비에게 맞기를 기다리지 않고 디버그로 다치게 */
  const aHurt = await me(A), bPos = await me(B);
  console.log(`   A 체력 ${aHurt.hp}/${aHurt.maxHp}, A-B 거리 ${Math.hypot(aHurt.x - bPos.x, aHurt.y - bPos.y).toFixed(0)}`);
  // B 를 A 쪽으로 이동 (조이스틱 대신 입력 메시지 직접)
  await B.evaluate(async (t) => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); let seq = q.lastSeq + 1000;
    for (let i = 0; i < 80; i++) { const dx = t.x - q.x, dy = t.y - q.y, d = Math.hypot(dx, dy); if (d < 60) break; r.send('input', { seq: seq++, x: dx / d, y: dy / d }); await new Promise(res => setTimeout(res, 50)); } }, aHurt);
  await sleep(300);
  await pop(B, '__floats');
  await B.tap('#btn-skill2'); await sleep(400); /* 61단계: 약초 치료는 X */
  const aHealed = await me(A);
  check('채집가 약초 치료: 주변 동료 회복', aHealed.hp > aHurt.hp, `A ${aHurt.hp} → ${aHealed.hp}, floats ${JSON.stringify(await pop(B, '__floats'))}`);

  // ── 함정 ──
  await send(C, 'debug', { action: 'give', res: { wood: 60, stone: 30 } });
  const wb = await place(C, 'workbench', ring);
  await send(C, 'debug', { action: 'finishBuilds' }); await sleep(600); /* 61단계: 작업대 20초 */
  const trap = await place(C, 'spike_trap', [[2, 0], [-2, 0], [0, 2], [0, -2], [3, 0]]);
  await send(C, 'debug', { action: 'finishBuilds' }); /* 35단계: 다 지어진 함정이어야 '수리' 가 됨 (짓는 중이면 건설 돕기) */
  await sleep(1000);
  const cpos = await me(C);
  const tc = { x: (trap.tx + 0.5) * 32, y: (trap.ty + 0.5) * 32 };
  await send(C, 'debug', { action: 'spawn', kind: 'zombie', dx: tc.x - cpos.x, dy: tc.y - cpos.y });
  await sleep(1500);
  const trapHits = (await pop(C, '__hits')).filter(h => h.by === trap.id);
  const trapAfter = (await buildings(C)).find(b => b.id === trap.id);
  check('가시 함정: 위의 몬스터에게 12 피해, 함정 닳음', trapHits.length > 0 && trapHits[0].d === 12 && trapAfter.hp < trapAfter.maxHp, `${trapHits.length}회, 함정 ${trapAfter && trapAfter.hp}/${trapAfter && trapAfter.maxHp} ${JSON.stringify(trap)} ${JSON.stringify(wb)}`);
  for (let i = 0; i < 12 && (await monsters(C)).length > 0; i++) { await hitNearest(A); await hitNearest(C); await sleep(380); }

  // ── 건축가 수리 (공격 버튼) ──
  await send(C, 'debug', { action: 'nuke' }); await sleep(300); /* 36단계: 남은 몬스터가 있으면 공격이 몬스터로 감 */
  /* 54단계: 위에서 건축가가 몬스터를 치다 함정을 이미 고쳤을 수 있음 → 함정 체력을 일부러 깎고 시작 */
  await send(C, 'debug', { action: 'hurtBld', tx: trap.tx, ty: trap.ty, hp: 60 }); await send(C, 'debug', { action: 'give', res: { wood: 5 } }); await sleep(200);
  await C.evaluate(() => (window.__errs = []));
  /* 54단계: 몬스터와 싸우며 함정에서 멀어졌을 수 있음 → 함정 바로 옆으로 */
  await send(C, 'debug', { action: 'tp', x: tc.x - 30, y: tc.y }); await sleep(300);
  const damaged = (await buildings(C)).find(b => b.id === trap.id);
  const w0 = (await st(C)).wood;
  // 함정 쪽 조준해서 공격 (35단계: 바로 전 공격 쿨타임이 끝나게 잠깐 쉼)
  await sleep(800);
  await C.evaluate((t) => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); const dx = t.x - q.x, dy = t.y - q.y, d = Math.hypot(dx, dy); r.send('attack', { ax: dx / d, ay: dy / d }); }, tc);
  await sleep(300);
  const repaired = (await buildings(C)).find(b => b.id === trap.id);
  check('건축가 공격 버튼으로 수리 (목재 1 소모)', repaired.hp > damaged.hp && w0 - (await st(C)).wood === 1, `${damaged.hp} → ${repaired.hp} · 거리 ${await C.evaluate((t) => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return Math.round(Math.hypot(t.x - q.x, t.y - q.y)); }, tc)} · ${JSON.stringify(await C.evaluate(() => window.__errs))}`);

  // ── 창고 가득 ──
  await send(C, 'debug', { action: 'give', res: { wood: 400 } }); await sleep(200);
  const full = await st(C);
  // 나무 채집 (C 근처 나무로 이동 후)
  const harvestRes = await C.evaluate(async () => {
    const r = window.__game.room; const q = r.state.players.get(r.sessionId);
    let best, bd = 1e9; r.state.resources.forEach((n) => { if (n.alive && n.kind === 'tree') { const d = Math.hypot(n.x - q.x, n.y - q.y); if (d < bd) { bd = d; best = n; } } });
    let seq = q.lastSeq + 3000;
    for (let i = 0; i < 200; i++) { const dx = best.x - q.x, dy = best.y - q.y, d = Math.hypot(dx, dy); if (d < 32) break; r.send('input', { seq: seq++, x: dx / d, y: dy / d }); await new Promise(res => setTimeout(res, 50)); }
    const got = []; r.onMessage('harvest', (e) => got.push(e));
    r.send('attack', { ax: best.x - q.x, ay: best.y - q.y }); await new Promise(res => setTimeout(res, 400));
    return got;
  });
  check('창고 가득이면 채집해도 안 늘어남 (안내)', harvestRes[0] && harvestRes[0].full && (await st(C)).wood === full.wood, `${full.wood}/${full.cap}, ${JSON.stringify(harvestRes)}`);

  // ── 치료소 ──
  await send(C, 'debug', { action: 'give', res: { food: 20, stone: 20 } });
  const healer = await place(C, 'healer', ring);
  await send(C, 'debug', { action: 'finishBuilds' });
  await send(C, 'debug', { action: 'spawn', kind: 'zombie', dx: 25, dy: 0 });
  await sleep(2200);
  for (let i = 0; i < 10 && (await monsters(C)).length > 0; i++) { await hitNearest(C); await sleep(380); }
  // C 를 치료소 옆으로
  const hc = { x: (healer.tx + 0.5) * 32, y: (healer.ty + 0.5) * 32 };
  await C.evaluate(async (t) => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); let seq = q.lastSeq + 5000;
    for (let i = 0; i < 80; i++) { const dx = t.x - q.x, dy = t.y - q.y, d = Math.hypot(dx, dy); if (d < 50) break; r.send('input', { seq: seq++, x: dx / d, y: dy / d }); await new Promise(res => setTimeout(res, 50)); } }, hc);
  const h0 = await me(C); await sleep(3100); const h1 = await me(C);
  check('치료소: 초당 4 + 낮 회복 2', h0.hp < h0.maxHp && h1.hp - h0.hp >= 15, `${h0.hp} → ${h1.hp} (3초)`);

  // ── 침대 부활 ──
  await send(D, 'debug', { action: 'give', res: { wood: 30 } });
  const bed = await place(D, 'bed', [[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [3, 0]]);
  await send(D, 'debug', { action: 'finishBuilds' }); await sleep(200);
  await send(D, 'debug', { action: 'suicide' }); await sleep(200);
  await D.keyboard.down('ArrowRight'); await sleep(1500); await D.keyboard.up('ArrowRight');
  const ghost = await me(D);
  await send(A, 'debug', { action: 'skipPhase' }); await sleep(500);
  await send(A, 'debug', { action: 'skipPhase' }); await sleep(600);
  const rev = await me(D);
  const bp = { x: (bed.tx + 0.5) * 32, y: (bed.ty + 0.5) * 32 };
  check('침대에서 부활', !rev.dead && Math.hypot(rev.x - bp.x, rev.y - bp.y) < 20, `유령 (${ghost.x.toFixed(0)},${ghost.y.toFixed(0)}) → (${rev.x.toFixed(0)},${rev.y.toFixed(0)}), 침대 (${bp.x},${bp.y})`);
  await D.screenshot({ path: E2E.outDir() + 's5_day_pc.png' });

  // ── 게임 오버 → 직업 변경 ──
  for (const p of [A, B, C, D]) await send(p, 'debug', { action: 'suicide' });
  await sleep(700);
  await B.tap('#gameover-class button[data-cls=warrior]'); await sleep(300);
  await B.screenshot({ path: E2E.outDir() + 's5_gameover_m.png' });
  check('게임 오버 화면에서 다음 판 직업 변경', (await me(B)).cls === 'warrior');
  for (const p of [A, B, C, D]) await send(p, 'ready');
  await sleep(800);
  const ng = await me(B);
  const ngs = await st(B);
  check('새 판: 전사 체력 160 (64단계), 건물/자원 초기화, 보관량 100 (기본 보관량 BASE_STORAGE)', ng.maxHp === 160 && ng.hp === 160 && (await buildings(B)).length === 0 && ngs.cap === 100 && ngs.meal === 0, JSON.stringify({ hp: ng.hp, cap: ngs.cap, meal: ngs.meal }));
  console.log('page errors:', errors);
  await browser.close();
})();
