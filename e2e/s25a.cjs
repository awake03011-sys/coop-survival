// 22단계 1부: AI 마을 (모험) — 6곳 위치·세기 · 숫자 성장 · 가까이 가면 기지/주민 · 멀어지면 사라짐 · 충돌 · 벽 부수기 · 촌장 집 → 항복
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3150), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s25');
const SAVES = OUT + 'saves_a';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const hook = (p) => p.evaluate(() => { window.__ri = null; window.__game.room.onMessage('rivalInfo', (e) => (window.__ri = e)); window.__sur = []; window.__game.room.onMessage('rivalSurrender', (e) => window.__sur.push(e)); });
const info = async (p) => { await p.evaluate(() => (window.__ri = null)); await dbg(p, { action: 'rivalInfo' }); await p.waitForFunction(() => window.__ri, null, { timeout: 5000 }); return p.evaluate(() => window.__ri); };
const rivalsState = (p) => p.evaluate(() => { const out = {}; window.__game.room.state.rivals.forEach((r, k) => (out[k] = { x: r.x, y: r.y, mult10: r.mult10, surrendered: r.surrendered, built: r.built, level: r.level, progress: r.progress, relation: r.relation })); return out; });
const teamMonsters = (p, team) => p.evaluate((team) => { const out = []; window.__game.room.state.monsters.forEach((m, id) => { if (m.team === team) out.push({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp, maxHp: m.maxHp, look: m.look, lv: m.lv }); }); return out; }, team);

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1&adv=1'); await inGame(A); await hook(A);
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await dbg(A, { action: 'god' }); await clean(A);

    // ── 6곳 위치 · 세기 ──
    const rs = await rivalsState(A);
    const W = await A.evaluate(() => window.__game.room.state.mapWidth);
    const c = W / 2;
    const clockOf = (r) => { let a = Math.atan2(r.x - c, -(r.y - c)) / (Math.PI * 2) * 12; if (a <= 0.5) a += 12; return Math.round(a); };
    const want = { penguin: [6, 2], redpanda: [3, 4], otter: [7, 6], sheep: [1, 8], hippo: [9, 10], dragon: [12, 12] };
    check('AI 마을 6곳', Object.keys(rs).length === 6, Object.keys(rs).join(','));
    check('위치(시계)·세기', Object.entries(want).every(([k, [cl, m]]) => rs[k] && clockOf(rs[k]) === cl && rs[k].mult10 === m * 10), JSON.stringify(Object.fromEntries(Object.entries(rs).map(([k, r]) => [k, [clockOf(r), r.mult10 / 10]]))));
    check('쉬움·보통은 라이벌 관계', Object.values(rs).every(r => r.relation === 'rival'));
    let ri = await info(A);
    check('처음엔 모두 숫자로만 (실제로 안 나타남) · 펭귄은 작게 시작 (25단계: 센 마을은 요새를 쌓은 채로)', ri.every(v => !v.loaded && v.ids === 0) && ri.find(v => v.key === 'penguin').built <= 6, JSON.stringify(ri.map(v => [v.key, v.built, v.level])));
    const anyRv = await A.evaluate(() => { let n = 0; window.__game.room.state.monsters.forEach((m) => { if (m.team > 0) n++; }); return n; });
    check('멀리 있으면 AI 몬스터 0', anyRv === 0);

    // ── 숫자 성장 (30분 빨리 감기) ──
    const before = ri.find(v => v.key === 'penguin');
    await dbg(A, { action: 'rivalGrow', key: 'penguin', ms: 30 * 60_000 }); await sleep(300);
    ri = await info(A);
    const pg = ri.find(v => v.key === 'penguin');
    check('멀리 있어도 숫자로 자람 (건물 수)', pg.built > before.built + 10 && !pg.loaded, `${before.built} → ${pg.built} (lv ${pg.level})`);
    await dbg(A, { action: 'rivalGrow', key: 'dragon', ms: 3 * 3600_000 }); await sleep(300);
    ri = await info(A);
    const dr = ri.find(v => v.key === 'dragon');
    check('세기가 큰 마을은 업그레이드도 (×12 → 최고 5단계)', dr.level >= 3, `built ${dr.built} lv ${dr.level}`);

    // ── 가까이 가면 기지 + 주민 ──
    const P = rs.penguin;
    await dbg(A, { action: 'tp', x: P.x, y: P.y + 420 }); await sleep(1800);
    ri = await info(A);
    const pl = ri.find(v => v.key === 'penguin');
    let ms = await teamMonsters(A, 1);
    const blds = ms.filter(m => m.kind !== 'rv_ai');
    const res = ms.filter(m => m.kind === 'rv_ai');
    check('가까이 가면 쌓인 만큼 기지가 나타남', pl.loaded && blds.length === pl.built - pl.destroyed, `건물 ${blds.length} / built ${pl.built}`);
    check('24단계: AI 플레이어 4명 (전사·사냥꾼·건축가·채집가)', res.length === 4 && ['warrior','hunter','builder','gatherer'].every(c => res.some(r => r.look === c)), res.map(r => r.look + ' Lv' + r.lv).join(','));
    check('AI 도 멀리서 숫자로 레벨업 (팀 정보 = 화면 레벨)', pl.members.every(mb => mb.level > 1 && res.some(r => r.id === mb.id && r.lv === mb.level) && mb.perks === mb.level - 1), JSON.stringify(pl.members));
    const hall = blds.find(m => m.kind === 'rv_hall');
    check('촌장 집 = 마을 가운데', hall && Math.hypot(hall.x - P.x, hall.y - P.y) < 2);
    const walls = blds.filter(m => m.kind === 'rv_wall');
    check('벽 · 포탑', walls.length > 5 && blds.some(m => m.kind === 'rv_turret'), `벽 ${walls.length}`);
    check('전사가 가장 튼튼함 (직업 체력)', res.find(r => r.look === 'warrior').maxHp > res.find(r => r.look === 'hunter').maxHp, res.map(r => r.look + ':' + r.maxHp).join(','));
    const view = await A.evaluate((id) => { const g = window.__game.game.scene.getScene('game'); const v = g.monsters.get(id); return v ? { key: v.spriteKey, rb: v.rivalBuilding } : null; }, walls[0].id);
    check('화면: 벽은 요새 그림 (25단계 · 마을 색)', view && view.rb && /^fort_t\d_wall__78beff$/.test(view.key) && walls[0].look.startsWith('fort:'), JSON.stringify(view) + walls[0].look);
    const hv = await A.evaluate((id) => window.__game.game.scene.getScene('game').monsters.get(id)?.spriteKey, hall.id);
    check('화면: 촌장 집 그림 (25단계 요새 촌장 집)', /^fort_t\d_hall__78beff$/.test(hv), hv);
    const hun = res.find(r => r.look === 'hunter');
    // 38단계부터 몬스터 그림은 프레임마다 몇 개씩 만들어서 — 생길 때까지 잠깐 기다림
    await A.waitForFunction((id) => window.__game.game.scene.getScene('game').monsters.get(id)?.aiLabel, hun.id, { timeout: 5000 }).catch(() => undefined);
    const rv = await A.evaluate((id) => { const v = window.__game.game.scene.getScene('game').monsters.get(id); return v ? { key: v.spriteKey, label: v.aiLabel?.text, color: v.aiLabel?.style.color, outline: !!v.outline } : null; }, hun.id);
    check('화면: 사냥꾼 그림 + 펭귄 색 테두리 + 이름표', rv && rv.key.startsWith('hunter_') && rv.outline && rv.label === `AI 사냥꾼 Lv${hun.lv}` && rv.color === '#78beff', JSON.stringify(rv));
    // 충돌 (클라이언트도 같게)
    const w0 = walls[0];
    const solid = await A.evaluate(([x, y]) => { const g = window.__game.game.scene.getScene('game'); return [g.world.isSolidTile(Math.floor(x / 32), Math.floor(y / 32), 'player'), g.world.isSolidTile(Math.floor(x / 32), Math.floor(y / 32) + 30, 'player')]; }, [w0.x, w0.y]);
    check('벽 칸은 막힘 (클라이언트 충돌)', solid[0] === true && solid[1] === false, JSON.stringify(solid));
    const door = blds.find(m => m.kind === 'rv_door');
    if (door) {
      const d = await A.evaluate(([x, y]) => { const g = window.__game.game.scene.getScene('game'); const tx = Math.floor(x / 32), ty = Math.floor(y / 32); return [g.world.isSolidTile(tx, ty, 'player'), g.world.isSolidTile(tx, ty, 'monster')]; }, [door.x, door.y]);
      check('문: 플레이어는 막히고 AI 는 지나감', d[0] === true && d[1] === false, JSON.stringify(d));
    }
    // 걸어서 벽을 지나가지 못함 (서버)
    await dbg(A, { action: 'tp', x: P.x, y: P.y + 7 * 32 + 60 }); await sleep(400);
    await A.keyboard.down('KeyW'); await sleep(1600); await A.keyboard.up('KeyW'); await sleep(300);
    const mePos = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
    const ringY = P.y + 6.5 * 32;
    check('벽 둘레 밖에서 막힘 (안으로 못 들어감)', mePos.y > ringY - 4 || Math.abs(mePos.x - P.x) < 40, JSON.stringify([mePos, ringY]));
    await dbg(A, { action: 'tp', x: P.x, y: P.y + 420 }); await sleep(800);
    await clean(A);
    await A.screenshot({ path: OUT + 'rival_base.png' });

    // ── 벽 부수기 → 다시 짓기 ──
    await dbg(A, { action: 'nuke', amount: 999999, id: w0.id }); await sleep(600);
    ri = await info(A);
    check('벽을 부수면 다시 지을 목록에', ri.find(v => v.key === 'penguin').destroyed === 1);
    const gone = !(await teamMonsters(A, 1)).some(m => m.id === w0.id);
    const open = await A.evaluate(([x, y]) => window.__game.game.scene.getScene('game').world.isSolidTile(Math.floor(x / 32), Math.floor(y / 32), 'player'), [w0.x, w0.y]);
    check('부서진 벽 칸은 열림', gone && open === false);

    // ── AI 처치 → 처치 수 · 본부에서 부활 대기 ──
    const k0 = await A.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).kills; });
    await dbg(A, { action: 'nuke', amount: 999999, id: res.find(r => r.look === 'warrior').id }); await sleep(500);
    const k1 = await A.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).kills; });
    check('AI 를 쓰러뜨리면 처치 +1', k1 === k0 + 1, `${k0} → ${k1}`);
    const dead = (await info(A)).find(v => v.key === 'penguin').members.find(mb => mb.cls === 'warrior');
    check('쓰러진 AI 는 부활 대기', dead.dead && dead.id === null, JSON.stringify(dead));

    // ── 촌장 집 → 항복 ──
    await dbg(A, { action: 'nuke', amount: 999999, id: hall.id }); await sleep(1000);
    const sur = await A.evaluate(() => window.__sur);
    const rs2 = await rivalsState(A);
    ms = await teamMonsters(A, 1);
    check('촌장 집을 무너뜨리면 항복 (알림)', sur.length === 1 && sur[0].key === 'penguin' && rs2.penguin.surrendered, JSON.stringify(sur));
    check('항복한 마을: 기지·AI 사라짐', ms.length === 0, `${ms.length}`);
    const ruined = await A.evaluate(() => (window.__game.game.scene.getScene('game').rivalDecor.get('penguin') ?? []).map(o => o.texture.key));
    check('무너진 촌장 집 그림 + 깃발', ruined.includes('rv_penguin_ruined') && ruined.filter(k => k === 'rv_penguin_flag').length === 8, ruined.join(','));
    await sleep(1500); await clean(A);
    await A.screenshot({ path: OUT + 'rival_surrender.png' });

    // ── 멀어지면 다시 숫자로 (다른 마을) ──
    const R = rs.redpanda;
    await dbg(A, { action: 'tp', x: R.x - 420, y: R.y }); await sleep(1800);
    const rpN = (await teamMonsters(A, 2)).length;
    await dbg(A, { action: 'tp', x: R.x - 3000, y: R.y }); await sleep(1800);
    const rpN2 = (await teamMonsters(A, 2)).length;
    ri = await info(A);
    check('멀어지면 사라지고 숫자로', rpN > 3 && rpN2 === 0 && !ri.find(v => v.key === 'redpanda').loaded, `${rpN} → ${rpN2}`);
    check('항복 상태는 그대로', ri.find(v => v.key === 'penguin').surrendered);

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
