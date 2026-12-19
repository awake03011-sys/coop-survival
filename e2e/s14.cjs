// 14단계: 판 안 레벨업 (경험치·능력 선택·직업 보너스) + 15일 엔딩
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3108), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s14');
const T = 32;
const BOSS_WAIT = 9000; // 일반 보스는 밤 시작 BOSS_DELAY_MS 뒤 → 그보다 오래 기다려도 안 나와야 함
require('fs').mkdirSync(OUT, { recursive: true });
const D = E2E.ROOT + '/server/dist/shared/src/data/';
const { PERKS, PERK_IDS } = require(D + 'perks.js');
const { xpToNext, killXp, LEVEL, personalCostMul, buildXpFor } = require(D + 'leveling.js');
const { BUILDINGS } = require(D + 'buildings.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const st = (p, k) => p.evaluate((k) => window.__game.room.state[k], k);
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { id: r.sessionId, x: q.x, y: q.y, hp: q.hp, maxHp: q.maxHp, cls: q.cls, lv: q.lv, xp: q.xp, opts: Array.from(q.perkOptions), pending: q.perkPending, perks: Array.from(q.perks).reduce((a, b) => a + b, 0) }; });
const ev = (p, n) => p.evaluate((n) => window.__ev[n] ?? [], n);
const clearEv = (p) => p.evaluate(() => { for (const k in window.__ev) window.__ev[k] = []; });
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.hidden && e.offsetParent !== null; }, sel);
const totalXp = (q) => { let t = q.xp; for (let l = 1; l < q.lv; l++) t += xpToNext(l); return t; };

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '300', START_RESOURCES: '200', NO_NESTS: '1', NO_SPAWN_SAFE: '1', PORT: String(PORT), SAVE_DIR: OUT + 'saves' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const open = async (cls, name, url = BASE + '?debug=1&quick=1', vp = { width: 1200, height: 760 }) => {
    const ctx = await browser.newContext({ viewport: vp }); const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url);
    await p.evaluate((n) => localStorage.setItem('coop-survival.name', n), name);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 15000 });
    if (cls === 'picker') return p;
    await p.evaluate((c) => window.__game.room.send('chooseClass', { cls: c }), cls); await sleep(300);
    await p.evaluate(() => window.__game.room.send('debug', { action: 'safeOff' })); // 35단계: 입장 10초 무적(28단계) 끄기
    await p.evaluate(() => { window.__ev = {}; const r = window.__game.room; for (const n of ['levelUp', 'harvest', 'monsterHit', 'finalSummon', 'bossSpawn', 'gameClear', 'bossInfo', 'buildError', 'float']) { window.__ev[n] = []; r.onMessage(n, (e) => window.__ev[n].push(e)); } });
    const c = await p.$('#perk-later'); if (c && await c.isVisible()) await c.click();
    return p;
  };

  // ───────── 1. 능력 종류 2배 이상 + 직업 전용 ─────────
  const general = PERK_IDS.filter(id => !PERKS[id].classes);
  const byClass = {}; for (const c of ['warrior', 'hunter', 'builder', 'gatherer', 'unicorn']) byClass[c] = PERK_IDS.filter(id => PERKS[id].classes?.includes(c)).length;
  check('능력 종류: 중복 정리 후 22종 (+ 뒤 단계 추가 2종 = 24종)', PERK_IDS.length === 24, `${PERK_IDS.length}종 (모두 ${general.length})`);
  check('직업 전용 능력이 직업마다 1개 이상', Object.values(byClass).every(n => n >= 1), JSON.stringify(byClass));
  const emoji12 = /[\u{1FA70}-\u{1FAFF}\u{1F971}\u{1F97B}\u{1F7E0}-\u{1F7EB}\u{1F90D}-\u{1F90F}\u{1F93F}\u{1F9A5}-\u{1F9AA}\u{1F9AE}\u{1F9AF}\u{1F9BA}-\u{1F9BF}\u{1F9C3}-\u{1F9CA}\u{1F9CD}-\u{1F9CF}\u{1F9FF}]/u;
  check('새 능력 아이콘에 Emoji 12+ 없음', PERK_IDS.every(id => !emoji12.test(PERKS[id].icon + PERKS[id].name + PERKS[id].description)));

  // ───────── 2. 직업 선택 화면: 레벨업 보너스 표시 ─────────
  const P = await open('picker', '구경');
  await P.waitForSelector('.class-card .c-level', { state: 'attached', timeout: 10000 }); // 41단계: 자세한 설명은 접힌 칸에 (화면엔 설명 칸으로)
  const lvTexts = await P.evaluate(() => [...document.querySelectorAll('.class-card:not(.locked)')].map(c => c.dataset.cls + ':' + c.querySelector('.c-level')?.textContent));
  check('직업 카드에 레벨업 보너스', lvTexts.length === 5 && ['공격력 +1', '방어력 +1', '채집량 +1', '건설 비용 1%', '오라 회복량 +1'].every(t => lvTexts.some(x => x.includes(t))), lvTexts.join(' | '));
  await P.screenshot({ path: OUT + 'class_picker.png' });
  await P.context().close();

  // ───────── 3. HUD: 레벨 · 경험치 바 · 끝판왕까지 N일 ─────────
  const A = await open('warrior', '철수');
  await dbg(A, { action: 'god' });
  let a = await me(A);
  check('처음엔 Lv1 · 경험치 0', a.lv === 1 && a.xp === 0, JSON.stringify({ lv: a.lv, xp: a.xp }));
  check('HUD 레벨 배지', (await txt(A, '#lv-badge')) === 'Lv 1' && await vis(A, '.xp-bar'));
  check('HUD 끝판왕까지 14일', (await txt(A, '#final-days')).includes('끝판왕까지 14일'), await txt(A, '#final-days'));

  // ───────── 4. 경험치: 채집 · 건설 · 처치 · 하루 ─────────
  await dbg(A, { action: 'tp', x: 1600, y: 1700 }); await sleep(300);
  // 채집: 가장 가까운 나무를 친다
  const tree = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); let best = null; r.state.resources.forEach((n, id) => { if (!n.alive || n.kind !== 'tree') return; const d = Math.hypot(n.x - q.x, n.y - q.y); if (!best || d < best.d) best = { id, x: n.x, y: n.y, d }; }); return best; });
  await dbg(A, { action: 'tp', x: tree.x - 24, y: tree.y }); await sleep(300);
  let x0 = totalXp(await me(A));
  await clearEv(A);
  for (let i = 0; i < 3; i++) { await send(A, 'attack', { ax: 1, ay: 0 }); await sleep(450); }
  const hv = (await ev(A, 'harvest')).filter(e => e.by === a.id && e.nodeId === tree.id).length;
  let x1 = totalXp(await me(A));
  check('채집하면 경험치 (한 번에 1)', hv > 0 && x1 - x0 === hv * LEVEL.gatherXp, `채집 ${hv}번 → +${x1 - x0}`);
  // 건설
  a = await me(A);
  let built = false;
  for (const [dx, dy] of [[3, 0], [0, 3], [-3, 0], [0, -3], [4, 2], [-4, 2]]) {
    await clearEv(A);
    const tx = Math.floor(a.x / T) + dx, ty = Math.floor(a.y / T) + dy;
    x0 = totalXp(await me(A));
    await send(A, 'build', { kind: 'wood_wall', tx, ty }); await sleep(300);
    if ((await ev(A, 'buildError')).length === 0) { built = true; break; }
  }
  x1 = totalXp(await me(A));
  check('건설하면 경험치 (재료 비례)', built && x1 - x0 === buildXpFor(BUILDINGS.wood_wall.cost), `+${x1 - x0}`);
  // 처치: 다람쥐를 근접으로
  await dbg(A, { action: 'spawn', kind: 'wolf', dx: 30, dy: 0 }); await sleep(200);
  x0 = totalXp(await me(A));
  for (let i = 0; i < 6; i++) { await send(A, 'attack', { ax: 1, ay: 0 }); await sleep(420); if ((await A.evaluate(() => window.__game.room.state.monsters.size)) === 0) break; }
  x1 = totalXp(await me(A));
  check('몬스터를 잡으면 경험치 (체력 비례, 26단계 연속 처치 콤보 보너스 포함 가능)', x1 - x0 >= killXp('wolf', false) && x1 - x0 <= killXp('wolf', false) * 2, `+${x1 - x0} (기대 ${killXp('wolf', false)})`);
  // 하루: 밤 → 아침
  a = await me(A);
  const perksBefore = a.opts.length > 0 ? 1 + a.pending : 0;
  const lvBefore = a.lv;
  x0 = totalXp(a);
  await dbg(A, { action: 'skipPhase' }); await A.waitForFunction(() => window.__game.room.state.phase === 'night');
  await dbg(A, { action: 'nuke' }); await sleep(300);
  await dbg(A, { action: 'skipPhase' }); await A.waitForFunction(() => window.__game.room.state.phase === 'day' && window.__game.room.state.day === 2);
  await sleep(400);
  a = await me(A);
  x1 = totalXp(a);
  // 경험치를 한 번에 많이 받으면 레벨업 알림 1번에 2레벨이 오를 수 있음 → 오른 레벨 수로 셈
  const lvUps = a.lv - lvBefore;
  check('하루가 지나면 경험치 +60', x1 - x0 >= LEVEL.dayXp && x1 - x0 <= LEVEL.dayXp + 40, `+${x1 - x0}`);
  const offered = a.opts.length > 0 ? 1 + a.pending : 0;
  const bossN = (await ev(A, 'bossSpawn')).length; // 34단계: 밤 웨이브에 보스가 섞이면 nuke 처치 보상으로 능력 선택 +1
  check('아침마다 능력 고르기 없음: 능력 선택 = 레벨업 횟수 (+보스 처치 보상)', offered - perksBefore >= lvUps && offered - perksBefore <= lvUps + bossN, `레벨업 ${lvUps}번, 보스 ${bossN}, 선택 ${offered} (전 ${perksBefore})`);
  check('끝판왕까지 13일', (await txt(A, '#final-days')).includes('13일'), await txt(A, '#final-days'));

  // ───────── 5. 레벨업: 능력 3개 중 1개 + 귀여운 연출 ─────────
  // 남은 선택 다 고르기
  for (let i = 0; i < 20; i++) { a = await me(A); if (!a.opts.length) break; await send(A, 'choosePerk', { id: a.opts[0] }); await sleep(150); }
  a = await me(A);
  await clearEv(A);
  await dbg(A, { action: 'xp', n: xpToNext(a.lv) - a.xp }); await sleep(250);
  const b = await me(A);
  check('경험치가 차면 레벨업', b.lv === a.lv + 1 && b.xp === 0, `Lv${a.lv} → Lv${b.lv}`);
  check('레벨업하면 능력 3개 선택지', b.opts.length === 3, b.opts.join(','));
  check('레벨업 안내 연출 (귀여운 팝업 + 배지)', !(await A.evaluate(() => document.getElementById('levelup-pop').hidden)) && (await txt(A, '#levelup-text')).includes(`Lv ${b.lv}`) && (await txt(A, '#levelup-sub')).includes('방어력 +1'), await txt(A, '#levelup-pop'));
  await sleep(150);
  await A.screenshot({ path: OUT + 'levelup.png' });
  await sleep(700);
  check('능력 선택 창 제목 Lv', (await txt(A, '#perk-title')).includes(`Lv ${b.lv}`), await txt(A, '#perk-title'));
  await A.screenshot({ path: OUT + 'perk_picker.png' });
  await send(A, 'choosePerk', { id: b.opts[0] }); await sleep(250);
  check('HUD 배지 갱신', (await txt(A, '#lv-badge')) === `Lv ${b.lv}`, await txt(A, '#lv-badge'));
  // 여러 레벨 한 번에 → 선택도 그만큼
  await dbg(A, { action: 'xp', n: xpToNext(b.lv) + xpToNext(b.lv + 1) + xpToNext(b.lv + 2) }); await sleep(250);
  const c3 = await me(A);
  check('한 번에 3레벨 → 능력 선택 3번', c3.lv === b.lv + 3 && c3.opts.length === 3 && c3.pending === 2, `Lv${c3.lv} pending ${c3.pending}`);

  // ───────── 6. 직업별 레벨업 보너스 ─────────
  // 전사: 받는 피해 1 감소 (레벨마다). 능력 고르지 않은 새 방에서
  const W = await open('warrior', '전사');
  await dbg(W, { action: 'xp', n: [1, 2, 3, 4, 5].reduce((s, l) => s + xpToNext(l), 0) }); await sleep(250);
  let w = await me(W);
  const hp0 = w.hp; await dbg(W, { action: 'hurt', amount: 20 }); await sleep(200); w = await me(W);
  check('전사 Lv6: 받는 피해 20 → 15', hp0 - w.hp === 15, `Lv${w.lv} 피해 ${hp0 - w.hp}`);
  await W.context().close();
  // 사냥꾼: 공격력 +1
  const H = await open('hunter', '사냥꾼');
  await dbg(H, { action: 'god' });
  const arrowDmg = async () => { await dbg(H, { action: 'spawn', kind: 'troll', dx: 150, dy: 0 }); await sleep(250); await clearEv(H); await send(H, 'attack', { ax: 1, ay: 0 }); await sleep(500); const e = (await ev(H, 'monsterHit')).find(x => x.damage > 0); await dbg(H, { action: 'nuke' }); await sleep(200); return e?.damage ?? -1; };
  await dbg(H, { action: 'tp', x: 1600, y: 1700 }); await sleep(300);
  const d1 = await arrowDmg();
  await dbg(H, { action: 'xp', n: [1, 2, 3, 4, 5].reduce((s, l) => s + xpToNext(l), 0) }); await sleep(600);
  const d6 = await arrowDmg();
  check('사냥꾼 Lv6: 공격력 +5', d6 - d1 === 5, `${d1} → ${d6}`);
  await H.context().close();
  // 채집가: 채집량 +1 (한 번 칠 때마다)
  const G = await open('gatherer', '채집가');
  await dbg(G, { action: 'god' });
  const gatherOnce = async () => {
    const t = await G.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); let best = null; r.state.resources.forEach((n, id) => { if (!n.alive || n.kind !== 'rock' || n.hp < 3) return; const d = Math.hypot(n.x - q.x, n.y - q.y); if (!best || d < best.d) best = { id, x: n.x, y: n.y, d }; }); return best; });
    await dbg(G, { action: 'tp', x: t.x - 28, y: t.y }); await sleep(350); await clearEv(G);
    let sum = 0, n = 0;
    for (let i = 0; i < 2; i++) { await send(G, 'attack', { ax: 1, ay: 0 }); await sleep(450); }
    for (const e of await ev(G, 'harvest')) if (e.nodeId === t.id) { sum += e.amount; n++; }
    return n ? sum / n : -1;
  };
  await dbg(G, { action: 'give', res: { stone: -9999 } });
  const g1 = await gatherOnce();
  await dbg(G, { action: 'xp', n: [1, 2, 3, 4, 5].reduce((s, l) => s + xpToNext(l), 0) }); await sleep(300);
  await dbg(G, { action: 'give', res: { stone: -9999 } });
  const g6 = await gatherOnce();
  check('채집가 Lv6: 한 번에 채집량 +5', g6 - g1 >= 4.5 && g6 - g1 <= 5.5, `${g1} → ${g6}`);
  await G.context().close();
  // 건축가: 건설 비용 1% 감소 (Lv31 → 30%)
  const Bd = await open('builder', '건축가');
  await dbg(Bd, { action: 'god' });
  await dbg(Bd, { action: 'tp', x: 1600, y: 1700 }); await sleep(300);
  const buildDoor = async () => {
    const q = await me(Bd);
    for (const [dx, dy] of [[2, 0], [0, 2], [-2, 0], [0, -2], [3, 3], [-3, 3], [3, -3]]) {
      await clearEv(Bd);
      const w0 = await st(Bd, 'wood');
      await send(Bd, 'build', { kind: 'door', tx: Math.floor(q.x / T) + dx, ty: Math.floor(q.y / T) + dy }); await sleep(300);
      if ((await ev(Bd, 'buildError')).length === 0) return w0 - await st(Bd, 'wood');
    }
    return -1;
  };
  const c1 = await buildDoor();
  let need = 0; for (let l = 1; l < 31; l++) need += xpToNext(l);
  await dbg(Bd, { action: 'xp', n: need }); await sleep(300);
  const bl = await me(Bd);
  const c31 = await buildDoor();
  const expect31 = Math.max(1, Math.round(8 * personalCostMul(0.75, 'builder', 31, 0)));
  check('건축가 Lv31: 문 비용 6 → 4 (건설 비용 30% 감소)', c1 === 6 && c31 === expect31 && bl.lv === 31, `Lv${bl.lv}: ${c1} → ${c31} (기대 ${expect31})`);
  await Bd.context().close();
  // 유니콘: 오라 회복 +1 (레벨마다)
  const U = await open('unicorn', '유니콘');
  await dbg(U, { action: 'xp', n: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].reduce((s, l) => s + xpToNext(l), 0) }); await sleep(300);
  await dbg(U, { action: 'hurt', amount: 120 }); await sleep(150);
  const u0 = (await me(U)).hp; await sleep(3100); const u1 = await me(U);
  // Lv11: 1초에 3~5 + 10 = 13~15, 3초 → 39~45 (타이밍 따라 2~4번)
  const per = (u1.hp - u0);
  check('유니콘 Lv11: 오라 회복 초당 13~15 (3~5 + 10)', per >= 26 && per <= 60 && per % 1 === 0, `Lv${u1.lv} 3초에 +${per}`);
  await U.context().close();

  // ───────── 7. 15일 엔딩 ─────────
  await dbg(A, { action: 'altar', god: true }); // 55단계: 끝판왕을 기다리는 동안 몹이 제단을 부수지 않게 (제단 체력은 t55a)
  await dbg(A, { action: 'setDay', day: 14 }); await sleep(300);
  check('14일차: 끝판왕까지 1일', (await txt(A, '#final-days')).includes('끝판왕까지 1일'), await txt(A, '#final-days'));
  await dbg(A, { action: 'setDay', day: 15 }); await sleep(300);
  check('15일차 낮: 오늘 밤 끝판왕!', (await txt(A, '#final-days')).includes('오늘 밤 끝판왕'), await txt(A, '#final-days'));
  await clearEv(A);
  await dbg(A, { action: 'skipPhase' });
  await A.waitForFunction(() => window.__game.room.state.phase === 'night');
  await sleep(500);
  const fs = await ev(A, 'finalSummon');
  check('15일차 밤: 끝판왕이 저절로 소환', fs.length === 1 && fs[0].auto === true, JSON.stringify(fs));
  check('안내: 15일째 밤 + 피해량 3배', (await txt(A, '#announce')).includes('15일째') && (await txt(A, '#announce')).includes('3배'), await txt(A, '#announce'));
  await A.waitForFunction(() => { let f = false; window.__game.room.state.monsters.forEach(m => { if (m.kind === 'overlord') f = true; }); return f; }, null, { timeout: 10000 });
  await dbg(A, { action: 'bossInfo' }); await sleep(300);
  const info = (await ev(A, 'bossInfo')).pop() ?? [];
  const ov = info.find(i => i.kind === 'overlord');
  /* 63단계: 혼자 판 인원 배율(×1.2)이 피해에 더 곱해짐 */
  const PB1 = require(E2E.ROOT + '/server/dist/shared/src/data/difficulty.js').PARTY_BOOST.damageMul[0];
  const near = (v, w) => Math.abs(v - w) <= 1;
  check(`저절로 온 끝판왕: 몸통 피해 60 → ${Math.round(180 * PB1)} (3배 × 혼자 ${PB1})`, ov && near(ov.damage, 180 * PB1), JSON.stringify(ov));
  const baseOv = require(D + 'difficulty.js').BOSSES.overlord.patterns.map(p => p.damage ?? p.dps ?? 0);
  check('패턴 피해도 3배', ov && ov.patterns.every((d, i) => near(d, baseOv[i] * 3 * PB1)), `${baseOv.join(',')} → ${ov?.patterns.join(',')}`);
  check('HUD: 끝판왕 등장!', (await txt(A, '#final-days')).includes('끝판왕 등장'), await txt(A, '#final-days'));
  const ovPos = await A.evaluate(() => { let o; window.__game.room.state.monsters.forEach(m => { if (m.kind === 'overlord') o = { x: m.x, y: m.y }; }); return o; });
  await sleep(BOSS_WAIT);
  const bs = (await ev(A, 'bossSpawn')).map(e => e.kind);
  check('15일차 밤은 일반 보스 대신 끝판왕만', bs.length === 1 && bs[0] === 'overlord', bs.join(','));
  for (let i = 0; i < 12; i++) { a = await me(A); if (!a.opts.length) break; await send(A, 'choosePerk', { id: a.opts[0] }); await sleep(150); }
  await dbg(A, { action: 'tp', x: ovPos.x, y: ovPos.y + 200 }); await sleep(1800);
  await A.screenshot({ path: OUT + 'day15_final.png' });
  // 페이즈가 바뀔 때 잠깐 무적이라, 클리어될 때까지 몇 번 더 (55단계: 끝판왕이 더 튼튼)
  for (let i = 0; i < 30 && (await st(A, 'victory')) !== true; i++) { await dbg(A, { action: 'nuke' }); await sleep(800); }
  await A.waitForFunction(() => window.__game.room.state.victory === true, null, { timeout: 8000 }).catch(() => {});
  check('끝판왕을 잡으면 클리어', (await st(A, 'victory')) === true && (await ev(A, 'gameClear')).length === 1);
  if ((await st(A, 'victory')) !== true) console.log('   diag', JSON.stringify(await A.evaluate(() => { const s = window.__game.room.state; const ov = []; s.monsters.forEach(m => { if (m.kind === 'overlord') ov.push({ x: m.x, y: m.y, hp: m.hp, invuln: m.invuln, phase: m.phase }); }); return { gameOver: s.gameOver, victory: s.victory, altarHp: s.run?.altarHp, endlessFrom: s.endlessFrom, ov, players: [...s.players.values()].map(p => ({ hp: p.hp, dead: p.dead })) }; })));

  // ───────── 8. 핵 4개로 먼저 부르면 기존 세기 ─────────
  const E = await open('warrior', '제단');
  await dbg(E, { action: 'god' });
  await dbg(E, { action: 'cores', n: 4 });
  const altar = require(D + 'guardians.js').ALTAR;
  await dbg(E, { action: 'tp', x: altar.x, y: altar.y + 60 }); await sleep(300);
  await send(E, 'summonFinal', {});
  await E.waitForFunction(() => { let f = false; window.__game.room.state.monsters.forEach(m => { if (m.kind === 'overlord') f = true; }); return f; }, null, { timeout: 10000 });
  await dbg(E, { action: 'bossInfo' }); await sleep(300);
  const ov2 = ((await ev(E, 'bossInfo')).pop() ?? []).find(i => i.kind === 'overlord');
  check(`핵 4개 제단 소환은 기존 세기 (피해 60 × 혼자 ${PB1})`, ov2 && near(ov2.damage, 60 * PB1) && ov2.patterns.every((d, i) => near(d, baseOv[i] * PB1)), JSON.stringify(ov2));
  await E.context().close();

  // ───────── 9. 판이 끝나면 레벨 초기화 ─────────
  const R = await open('gatherer', '초기화');
  await dbg(R, { action: 'xp', n: 500 }); await sleep(300);
  const r0 = await me(R);
  await dbg(R, { action: 'suicide' });
  await R.waitForFunction(() => window.__game.room.state.gameOver === true);
  await sleep(500);
  await send(R, 'overChoice', { go: 'restart' }); // 55-6단계: 저절로 새 판 없음 → 방장이 [다시 시작]
  await R.waitForFunction(() => window.__game.room.state.gameOver === false, null, { timeout: 40000 });
  await sleep(500);
  const r1 = await me(R);
  check('판이 끝나면 Lv1 로 초기화', r0.lv > 1 && r1.lv === 1 && r1.xp === 0 && r1.perks === 0, `Lv${r0.lv} → Lv${r1.lv}, 능력 ${r1.perks}`);

  check('페이지 에러 없음', errors.length === 0, errors.join(' | '));
  await browser.close(); server.kill();
  console.log(fails === 0 ? '\n모두 통과' : `\n실패 ${fails}개`);
  process.exit(fails ? 1 : 0);
})();
