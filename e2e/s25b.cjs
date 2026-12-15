// 22단계 2부: 항복 보상 · 순간이동 돌 · 저장/이어하기 · 라이벌(몬스터 무리) · 적(경고 → 부대 습격) · 지도/경쟁 표시
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3151, BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s25');
const SAVES = OUT + 'saves_b';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const hook = (p) => p.evaluate(() => {
  const r = window.__game.room; window.__ev = { sur: [], raid: [], reb: [], ri: null };
  r.onMessage('rivalSurrender', (e) => window.__ev.sur.push(e)); r.onMessage('rivalRaid', (e) => window.__ev.raid.push(e));
  r.onMessage('rebirthReward', (e) => window.__ev.reb.push(e)); r.onMessage('rivalInfo', (e) => (window.__ev.ri = e));
});
const info = async (p) => { await p.evaluate(() => (window.__ev.ri = null)); await dbg(p, { action: 'rivalInfo' }); await p.waitForFunction(() => window.__ev.ri, null, { timeout: 5000 }); return p.evaluate(() => window.__ev.ri); };
const rivalsState = (p) => p.evaluate(() => { const out = {}; window.__game.room.state.rivals.forEach((r, k) => (out[k] = { x: r.x, y: r.y, mult10: r.mult10, surrendered: r.surrendered, built: r.built, level: r.level, progress: r.progress, relation: r.relation })); return out; });
const mons = (p) => p.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => out.push({ id, kind: m.kind, team: m.team, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp })); return out; });
const st = (p) => p.evaluate(() => { const s = window.__game.room.state; return { coins: s.coins, wood: s.wood, iron: s.iron, vx: s.villageX, vy: s.villageY }; });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const open = async (url, ls) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((ls) => { localStorage.setItem('coop-survival.tutorialDone', '1'); if (ls) for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v); }, ls);
    await p.goto(BASE + url); await inGame(p); await hook(p);
    return { ctx, p };
  };
  try {
    // ───────── 보통: 라이벌 ─────────
    let { ctx, p: A } = await open('?debug=1&quick=1&adv=1');
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await dbg(A, { action: 'god' }); await clean(A);
    const code = await A.evaluate(() => window.__game.room.roomId);
    const rs = await rivalsState(A);
    const s0 = await st(A);
    // 몬스터 무리 (라이벌은 직접 오지 않음)
    await dbg(A, { action: 'rivalGrow', key: 'redpanda', ms: 30 * 60_000 }); await sleep(300);
    await dbg(A, { action: 'rivalRaid', key: 'redpanda' }); await sleep(800);
    let ev = await A.evaluate(() => window.__ev);
    let ms = await mons(A);
    const sent = ms.filter(m => !m.team && Math.hypot(m.x - s0.vx, m.y - s0.vy) < 900);
    check('라이벌: 몬스터 무리만 보냄 (주민 부대 X)', ev.raid.length === 1 && !ev.raid[0].squad && !ev.raid[0].warn && sent.length >= ev.raid[0].count && !ms.some(m => m.team === 2), JSON.stringify(ev.raid) + ` 근처 몬스터 ${sent.length}`);
    await sleep(1500); await clean(A);
    await A.screenshot({ path: OUT + 'rival_monsters_sent.png' });
    await dbg(A, { action: 'nuke', amount: 999999 }); await sleep(300);
    // 우리 마을에 아무도 없으면 안 보냄
    await dbg(A, { action: 'tp', x: s0.vx - 3000, y: s0.vy - 3000 }); await sleep(500);
    await A.evaluate(() => (window.__ev.raid = []));
    await dbg(A, { action: 'rivalRaid', key: 'redpanda' }); await sleep(800);
    check('우리 마을에 아무도 없으면 안 보냄', (await A.evaluate(() => window.__ev.raid.length)) === 0);

    // 큰 지도: AI 마을 · 경쟁
    await dbg(A, { action: 'tp', x: s0.vx, y: s0.vy - 200 }); await sleep(800);
    await clean(A);
    await A.click('#minimap'); await sleep(1500);
    await A.screenshot({ path: OUT + 'rival_bigmap.png' });
    const race = await A.evaluate(() => window.__game.game.scene.getScene('game').minimap.raceRows());
    check('경쟁 표시: 우리 + AI 6곳', race.length === 7 && race.some(r => r.me) && race.find(r => r.name === '레서판다 마을').pct > 0, JSON.stringify(race.map(r => [r.icon, r.pct])));
    await A.click('#minimap'); await sleep(400);

    // 항복 → 보상
    const P = rs.penguin;
    await dbg(A, { action: 'tp', x: P.x, y: P.y + 420 }); await sleep(1800);
    const hall = (await mons(A)).find(m => m.kind === 'rv_hall' && m.team === 1);
    const before = await st(A);
    const xp0 = await A.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).xp; });
    await dbg(A, { action: 'nuke', amount: 999999, id: hall.id }); await sleep(1000);
    ev = await A.evaluate(() => window.__ev);
    const after = await st(A);
    const sur = ev.sur[0];
    check('항복 보상: 코인 (×2)', sur && sur.coins === 120 && after.coins - before.coins === 120, JSON.stringify(sur));
    check('항복 보상: 자원 (보관 한도 무시)', after.wood - before.wood === 100 && after.iron - before.iron === 16, `${after.wood - before.wood} / ${after.iron - before.iron}`);
    { const rb = ev.reb.filter(r => /항복/.test(r.bonus || '')); check('항복 보상: 환생 포인트 (알림만)', rb.length === 1 && rb[0].total === 6, JSON.stringify(ev.reb)); }
    const progress = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.progress.v1') || '{}'));
    check('환생 포인트가 쌓임', JSON.stringify(progress).includes('rival-penguin'), JSON.stringify(progress).slice(0, 160));
    const reward = await A.$eval('#reward', e => e.hidden);
    check('게임 오버 보상 창은 안 뜸', reward === true);
    const stone = await A.evaluate(() => { const s = window.__game.room.state.sites.get('stone_rv_penguin'); return s ? { on: s.on, x: s.x, y: s.y, type: s.type } : null; });
    check('항복한 마을에 순간이동 돌 (켜짐)', stone && stone.on && stone.type === 'stone' && Math.abs(stone.x - P.x) < 2, JSON.stringify(stone));
    await sleep(1600); await clean(A);
    await A.screenshot({ path: OUT + 'rival_surrender_reward.png' });
    // 순간이동: 마을 돌 → 항복한 마을 돌
    await dbg(A, { action: 'tp', x: s0.vx, y: s0.vy }); await sleep(500);
    const vs = await A.evaluate(() => { const s = window.__game.room.state.sites.get('stone_village'); return { x: s.x, y: s.y }; });
    await dbg(A, { action: 'tp', x: vs.x, y: vs.y + 30 }); await sleep(500);
    await send(A, 'warp', { to: 'stone_rv_penguin' }); await sleep(800);
    const mp = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
    check('순간이동 돌로 항복한 마을에 감', Math.hypot(mp.x - stone.x, mp.y - stone.y) < 120, JSON.stringify(mp));
    // 안전 구역: 야생 몬스터 자리가 잡히지 않음 (둘레 여러 곳에서 800번씩)
    await A.evaluate(() => { window.__ev.probe = []; window.__game.room.onMessage('spawnProbe', (e) => window.__ev.probe.push(e)); });
    for (const [dx, dy] of [[0, 0], [400, -300], [-500, -200]]) await dbg(A, { action: 'spawnProbe', x: P.x + dx, y: P.y + dy, n: 800 });
    await sleep(800);
    const probe = await A.evaluate(() => window.__ev.probe);
    check('항복한 마을 둘레는 안전 (몬스터 자리 0)', probe.length === 3 && probe.every(q => q.inRival === 0) && probe.some(q => q.picked > 0), JSON.stringify(probe));
    // 저장 → 이어하기: 항복 상태 · 숫자 성장 상태
    const ri0 = await info(A);
    const ls = await A.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
    await send(A, 'saveAndExit', {}); await sleep(2500);
    await ctx.close(); await sleep(1500);
    ({ ctx, p: A } = await open(`?room=${code}&debug=1&quick=1`, ls));
    await sleep(1200);
    const rs2 = await rivalsState(A);
    const ri1 = await info(A);
    check('이어하기: 항복 상태 그대로', rs2.penguin.surrendered && ri1.find(v => v.key === 'penguin').surrendered);
    check('이어하기: 마을 성장 그대로', ri1.find(v => v.key === 'redpanda').built === ri0.find(v => v.key === 'redpanda').built, `${ri0.find(v => v.key === 'redpanda').built} → ${ri1.find(v => v.key === 'redpanda').built}`);
    const stone2 = await A.evaluate(() => window.__game.room.state.sites.get('stone_rv_penguin')?.on);
    check('이어하기: 순간이동 돌 그대로', stone2 === true);
    await ctx.close();

    // ───────── 어려움: 적 ─────────
    ({ ctx, p: A } = await open('?debug=1&quick=1&adv=1&diff=hard'));
    await send(A, 'chooseClass', { cls: 'builder' }); await sleep(500);
    await dbg(A, { action: 'god' }); await clean(A);
    const h0 = await st(A);
    const hs = await rivalsState(A);
    check('어려움: 적 관계', Object.values(hs).every(r => r.relation === 'enemy'), JSON.stringify(Object.values(hs).map(r => r.relation)));
    // 약할 때는 안 옴
    await dbg(A, { action: 'rivalRaid', key: 'penguin' }); await sleep(800);
    check('처음(약할 때)에는 쳐들어오지 않음', (await A.evaluate(() => window.__ev.raid.length)) === 0);
    // 강해지면: 경고 → 부대
    await dbg(A, { action: 'rivalGrow', key: 'penguin', ms: 40 * 60_000 }); await sleep(300);
    // 부대가 올 쪽에 우리 건물 (벽)
    const a = Math.atan2(hs.penguin.y - h0.vy, hs.penguin.x - h0.vx);
    const wx = Math.floor((h0.vx + Math.cos(a) * 220) / 32), wy = Math.floor((h0.vy + Math.sin(a) * 220) / 32);
    await dbg(A, { action: 'give', res: { wood: 500, stone: 500 } }); await sleep(200);
    for (let i = -2; i <= 2; i++) await send(A, 'build', { kind: 'wood_wall', tx: wx + i, ty: wy });
    await sleep(400); await dbg(A, { action: 'finishBuilds' }); await sleep(400);
    const walls0 = await A.evaluate(() => { const out = []; window.__game.room.state.buildings.forEach((b, id) => { if (b.kind === 'wood_wall') out.push({ id, hp: b.hp }); }); return out; });
    await dbg(A, { action: 'rivalRaid', key: 'penguin' }); await sleep(800);
    ev = await A.evaluate(() => window.__ev);
    check('적: 먼저 경고 알림', ev.raid.length === 1 && ev.raid[0].warn && ev.raid[0].squad && ev.raid[0].inMs === 20000, JSON.stringify(ev.raid));
    const ann = await A.evaluate(() => document.getElementById('announce')?.textContent ?? '');
    check('경고 화면 표시', ann.includes('펭귄 마을'), ann.slice(0, 80));
    await A.screenshot({ path: OUT + 'enemy_warning.png' });
    check('경고 중에는 아직 안 옴', !(await mons(A)).some(m => m.kind === 'rv_ai'));
    await dbg(A, { action: 'rivalRaid', key: 'penguin' }); await sleep(1000);
    ev = await A.evaluate(() => window.__ev);
    ms = await mons(A);
    const squad = ms.filter(m => m.kind === 'rv_ai' && m.team === 1);
    check('경고 뒤 AI 팀 4명이 우리 마을로', ev.raid.length === 2 && !ev.raid[1].warn && squad.length === ev.raid[1].count && squad.length === 4, `${squad.length}명 / ${JSON.stringify(ev.raid[1])}`);
    // 우리 건물을 공격
    let hit = false;
    for (let i = 0; i < 30 && !hit; i++) {
      await sleep(1000);
      const w = await A.evaluate(() => { const out = []; window.__game.room.state.buildings.forEach((b, id) => { if (b.kind === 'wood_wall') out.push({ id, hp: b.hp }); }); return out; });
      hit = w.length < walls0.length || w.some(x => x.hp < (walls0.find(y => y.id === x.id)?.hp ?? 0));
      if (hit) { await clean(A); await A.screenshot({ path: OUT + 'enemy_raid.png' }); }
    }
    check('AI 팀이 우리 건물을 공격', hit);
    await ctx.close();
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e);
  } finally {
    await browser.close();
    server.kill();
    console.log(fails === 0 ? 'ALL PASS' : `FAILS: ${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
