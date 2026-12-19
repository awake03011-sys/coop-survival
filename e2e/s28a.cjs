// 25단계 1부: AI 요새 — 단계 그림 · 마을 색 · 다중 성벽 · 함정 띠 · 성문 탑 · 포탑 수 · 경고 · 투사체 묶음 · 스크린샷
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3170), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s28');
const SAVES = OUT + 'saves_a';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const hook = (p) => p.evaluate(() => { window.__ri = null; window.__game.room.onMessage('rivalInfo', (e) => (window.__ri = e)); window.__proj = { one: 0, many: 0, shots: 0 }; window.__game.room.onMessage('projectiles', (l) => { window.__proj.many++; window.__proj.shots += l.length; }); window.__game.room.onMessage('projectile', () => { window.__proj.one++; window.__proj.shots++; }); });
const info = async (p) => { await p.evaluate(() => (window.__ri = null)); await dbg(p, { action: 'rivalInfo' }); await p.waitForFunction(() => window.__ri, null, { timeout: 5000 }); return p.evaluate(() => window.__ri); };
const rivalsState = (p) => p.evaluate(() => { const out = {}; window.__game.room.state.rivals.forEach((r, k) => (out[k] = { x: r.x, y: r.y, mult10: r.mult10, built: r.built, level: r.level, territory: r.territory, tier: r.tier, turrets: r.turrets })); return out; });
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
    await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(500);
    await dbg(A, { action: 'god' }); await clean(A);

    let rs = await rivalsState(A);
    check('세기가 클수록 요새가 큼 (영역 칸)', rs.penguin.territory < rs.otter.territory && rs.otter.territory < rs.dragon.territory, Object.entries(rs).map(([k, r]) => `${k}:${r.territory}`).join(' '));
    check('세기가 큰 마을은 이미 쌓은 요새로 시작', rs.dragon.built > rs.penguin.built + 50, `penguin ${rs.penguin.built} dragon ${rs.dragon.built}`);
    check('요새 단계: ×12 는 처음부터 3단계 이상', rs.dragon.tier >= 3 && rs.penguin.tier === 1, `penguin t${rs.penguin.tier} dragon t${rs.dragon.tier}`);

    // 다 짓도록 빨리 감기
    await dbg(A, { action: 'rivalGrow', ms: 6 * 3600_000 }); await sleep(400);
    await dbg(A, { action: 'rivalGrow', ms: 6 * 3600_000 }); await sleep(400);
    await dbg(A, { action: 'rivalGrow', ms: 6 * 3600_000 }); await sleep(1500);
    rs = await rivalsState(A);
    console.log(Object.entries(rs).map(([k, r]) => `${k}: built ${r.built} lv ${r.level} t${r.tier} 포탑 ${r.turrets}`).join('\n'));
    check('다 자라면 단계가 세기만큼 (×2 → 2단계, ×12 → 4단계)', rs.penguin.tier === 2 && rs.dragon.tier === 4 && rs.redpanda.tier === 3, Object.entries(rs).map(([k, r]) => `${k}:t${r.tier}`).join(' '));
    check('포탑은 세기만큼 많게', rs.penguin.turrets < rs.otter.turrets && rs.otter.turrets < rs.dragon.turrets && rs.dragon.turrets >= 50, Object.entries(rs).map(([k, r]) => `${k}:${r.turrets}`).join(' '));

    // ── 펭귄 (×2 한 겹) ──
    const look = async (key, team, name) => {
      const R = rs[key];
      await dbg(A, { action: 'tp', x: R.x, y: R.y + (R.territory + 14) * 32 }); await sleep(2500);
      const ms = await teamMonsters(A, team);
      const walls = ms.filter(m => m.kind === 'rv_wall');
      const towers = ms.filter(m => m.kind === 'rv_turret');
      const traps = ms.filter(m => m.kind === 'rv_trap');
      const doors = ms.filter(m => m.kind === 'rv_door');
      const hall = ms.find(m => m.kind === 'rv_hall');
      // 성벽 겹 수: 촌장 집 아래 세로줄의 벽/문/탑 칸
      const hx = Math.round(R.x / 32), hy = Math.round(R.y / 32);
      const col = ms.filter(m => ['rv_wall', 'rv_door', 'rv_turret'].includes(m.kind) && Math.floor(m.x / 32) === hx - 1 && Math.floor(m.y / 32) > hy + 5).length;
      const views = await A.evaluate((ids) => { const g = window.__game.game.scene.getScene('game'); return ids.map((id) => g.monsters.get(id)?.spriteKey ?? null); }, [walls[0]?.id, towers[0]?.id, doors[0]?.id, hall?.id]);
      return { ms, walls, towers, traps, doors, hall, rings: col, views };
    };
    const pg = await look('penguin', 1);
    console.log('penguin', pg.walls.length, pg.towers.length, pg.traps.length, pg.doors.length, pg.views.join(','));
    check('펭귄: 성벽 한 겹 (아래 성문 2칸)', pg.rings === 1 && pg.doors.length >= 2, `겹 ${pg.rings}, 문 ${pg.doors.length}`);
    check('펭귄: 요새 그림 (2단계 · 마을 색 하늘색)', pg.views[0] === 'fort_t2_wall__78beff' && pg.views[1] === 'fort_t2_tower__78beff' && /^fort_t2_gate_[lr]_78beff$/.test(pg.views[2]) && pg.views[3] === 'fort_t2_hall__78beff', pg.views.join(','));
    check('펭귄: 바깥 함정 띠', pg.traps.length >= 24, `함정 ${pg.traps.length}`);
    // 마을 색이 깃발에 입혀졌나 (그림 픽셀)
    const px = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const tex = g.textures.get('fort_t2_tower__78beff'); const c = tex.getSourceImage(); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let blue = 0, white = 0; for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; if (d[i] > 215 && d[i + 1] > 215 && d[i + 2] > 215) white++; if (d[i] < 130 && d[i + 1] > 160 && d[i + 2] > 230) blue++; } return { blue, white }; });
    check('깃발 흰 부분 → 마을 색', px.blue > 3 && px.white === 0, JSON.stringify(px));
    await A.screenshot({ path: OUT + 'fort_penguin.png' });

    // 경고 (가까이 가면 북소리 + 알림)
    const ann0 = await A.evaluate(() => document.getElementById('announce').textContent);
    const P = rs.penguin;
    await dbg(A, { action: 'tp', x: P.x, y: P.y + (P.territory + 6) * 32 }); await sleep(1500);
    const ann = await A.evaluate(() => ({ t: document.getElementById('announce').textContent + ' | ' + (document.getElementById('soft-notice').hidden ? '' : document.getElementById('soft-notice').textContent), hidden: document.getElementById('announce').hidden }));
    check('가까이 가면 "⚠️ 철벽 요새" 알림 (34단계: 부드러운 화면이면 연노랑 "🏰 철벽 요새 근처예요")', ann.t.includes('철벽 요새') && ann.t.includes('펭귄') && ann.t.includes('포탑') && !ann0.includes('철벽'), ann.t);

    // 포탑이 쏨 (묶음 메시지)
    await A.evaluate(() => (window.__proj = { one: 0, many: 0, shots: 0 }));
    await dbg(A, { action: 'tp', x: P.x + 3 * 32, y: P.y + (pg.rings ? 9 : 9) * 32 }); await sleep(4000);
    const pr = await A.evaluate(() => window.__proj);
    check('들어가면 여러 포탑이 쏨 (같은 틱 화살은 한 메시지로)', pr.shots >= 4 && pr.many >= 1, JSON.stringify(pr));
    const pool = await A.evaluate(() => window.__game.game.scene.getScene('game').effects.poolInfo);
    check('화살 그림 돌려 쓰기 (풀)', pool.free + pool.flying > 0, JSON.stringify(pool));
    await A.screenshot({ path: OUT + 'fort_penguin_fire.png' });

    // ── 꼬마용 (×12 삼중 성벽 · 금빛 요새) ──
    const dr = await look('dragon', 6);
    console.log('dragon', dr.walls.length, dr.towers.length, dr.traps.length, dr.doors.length, dr.views.join(','));
    check('꼬마용: 삼중 성벽', dr.rings === 3, `겹 ${dr.rings}`);
    check('꼬마용: 금빛 요새 그림 (4단계 · 금색)', dr.views[0] === 'fort_t4_wall__ffc83c' && dr.views[3] === 'fort_t4_hall__ffc83c', dr.views.join(','));
    check('꼬마용: 포탑이 빼곡 (펭귄의 3배 이상)', dr.towers.length >= pg.towers.length * 3, `${pg.towers.length} → ${dr.towers.length}`);
    // 성문 탑: 아래 성문 양옆
    const D = rs.dragon; const hx = Math.round(D.x / 32), hy = Math.round(D.y / 32);
    const gateTowers = dr.towers.filter(t => [hx - 2, hx + 1].includes(Math.floor(t.x / 32)) && [hy + 6, hy + 9, hy + 12].includes(Math.floor(t.y / 32)));
    check('성문 양옆에 탑 (겹마다)', gateTowers.length === 6, `${gateTowers.length}`);
    const dTurret = dr.towers[0];
    const pTurret = pg.towers.length ? pg.towers[0] : null;
    await A.evaluate(() => window.__game.game.scene.getScene('game').setUserZoom(0.5));
    await dbg(A, { action: 'tp', x: D.x + 64, y: D.y + 5 * 32 }); await sleep(1800);
    await A.screenshot({ path: OUT + 'fort_dragon.png' });

    // ── 다른 마을 그림 ──
    for (const [key, team] of [['redpanda', 2], ['otter', 3], ['sheep', 4], ['hippo', 5]]) {
      const R = rs[key];
      await dbg(A, { action: 'tp', x: R.x + 64, y: R.y + 4 * 32 }); await sleep(3000);
      await A.screenshot({ path: OUT + `fort_${key}.png` });
    }
    check('에러 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    console.log('❌ 예외', e); fails++;
  } finally {
    await browser.close();
    server.kill();
    console.log(fails === 0 ? 'ALL PASS' : `${fails} FAIL`);
  }
})();
