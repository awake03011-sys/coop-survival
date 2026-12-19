// 68단계 1: 짓기 전·짓는 중인 유령 건물은 사람이 지나감 → 다 지어진 순간부터 막음 (그 자리에 있던 사람은 바깥으로 밀려남)
// 운영자 [마을] [👻 발밑에 짓는 중인 벽] · [🏗️ 모든 건물 바로 완성]
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3681), OUT = E2E.outDir('t68a');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const T = 32, R = 13;
const errors = [];
const me = (p) => p.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { x: q.x, y: q.y }; });
const walls = (p) => p.evaluate(() => [...window.__game.room.state.buildings.values()].filter(b => b.owner === window.__game.room.sessionId && b.kind === 'wood_wall').map(b => ({ tx: b.tx, ty: b.ty, progress: b.progress })));
const hits = (pos, ws) => ws.some(w => { const cx = Math.max(w.tx * T, Math.min(pos.x, w.tx * T + T)), cy = Math.max(w.ty * T, Math.min(pos.y, w.ty * T + T)); return Math.hypot(pos.x - cx, pos.y - cy) < R - 0.5; });
async function hold(p, key, ms) { await p.keyboard.down(key); await sleep(ms); await p.keyboard.up(key); await sleep(250); }

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', ADMIN_KEY: KEY, DAY_SECONDS: '1500' });
  const browser = await chromium.launch();
  try {
    const p = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '유령'); });
    await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(800);
    await p.evaluate(() => { window.__game.room.send('debug', { action: 'god' }); window.__game.room.send('debug', { action: 'bots', on: false }); });
    await p.evaluate(() => { window.__ar = []; window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e)); document.getElementById('settings-modal').hidden = false; });
    await p.fill('#set-admin-key', KEY); await p.click('#set-admin-go'); await sleep(600);
    await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    // 빈 들판으로 (가로 9칸 · 세로 3칸에 자원 · 건물이 없는 곳)
    const spot = await p.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'), w = g.world, r = window.__game.room;
      const q = r.state.players.get(r.sessionId);
      const free = (tx, ty) => {
        for (let x = tx - 4; x <= tx + 5; x++) for (let y = ty - 1; y <= ty + 1; y++) if (w.isSolidTile(x, y, 'monster')) return false;
        let ok = true;
        w.forEachObstacleNear((tx + 0.5) * 32, (ty + 0.5) * 32, 180, () => { ok = false; });
        return ok;
      };
      const t0x = Math.floor(q.x / 32), t0y = Math.floor(q.y / 32);
      for (let d = 3; d < 80; d++) for (let i = -d; i <= d; i++) for (const [tx, ty] of [[t0x + i, t0y - d], [t0x + i, t0y + d], [t0x - d, t0y + i], [t0x + d, t0y + i]]) if (free(tx, ty)) return { x: (tx + 0.5) * 32, y: (ty + 0.5) * 32 };
      return null;
    });
    check('빈 들판 찾음', !!spot, JSON.stringify(spot));
    await p.evaluate((s) => window.__game.room.send('debug', { action: 'tp', x: s.x, y: s.y }), spot);
    await sleep(800);

    // ① 운영자 버튼: 발밑 + 오른쪽 칸에 짓는 중인 벽
    await p.click('#admin-btn'); await sleep(300);
    await p.click('#admin-panel [data-tab="town"]'); await sleep(200);
    await p.click('#admin-panel button[data-op="ghostWall"]'); await sleep(600);
    await p.evaluate(() => { document.getElementById('admin-panel').hidden = true; });
    let ws = await walls(p);
    const ar = await p.evaluate(() => window.__ar.map(a => a.op + ':' + a.ok));
    check('① 운영자 [👻 발밑에 짓는 중인 벽] → 짓는 중인 벽 2개', ws.length === 2 && ws.every(w => w.progress < 100), JSON.stringify(ws) + ' ' + ar.join(','));
    const p0 = await me(p);
    check('① 벽 위에 서 있어도 밀려나지 않음 (짓는 중)', hits(p0, ws), JSON.stringify(p0));
    await p.screenshot({ path: OUT + 'ghost.png' });

    // ② 오른쪽으로 걸어서 두 칸을 지나감
    const right = Math.max(...ws.map(w => w.tx)) * T + T + R;
    await hold(p, 'ArrowRight', 1300);
    const p1 = await me(p);
    check('② 짓는 중인 벽을 걸어서 지나감', p1.x > right, `x ${Math.round(p0.x)} → ${Math.round(p1.x)} (벽 끝 ${right})`);
    // 다시 벽 위로 (오른쪽 칸 가운데에서 살짝 위 — 몸이 벽에 걸침)
    await p.evaluate(([x, y]) => window.__game.room.send('debug', { action: 'tp', x, y }), [Math.max(...ws.map(w => w.tx)) * T + T / 2, ws[0].ty * T + T / 2 - 4]);
    await sleep(700);
    const p2 = await me(p);
    check('② 되돌아와서 벽 위에 섬', hits(p2, ws), JSON.stringify(p2));

    // ③ 다 지으면 → 바깥으로 밀려남
    await p.evaluate(() => window.__game.room.send('admin', { op: 'finishAll' }));
    await sleep(800);
    ws = await walls(p);
    const p3 = await me(p);
    check('③ 다 지어짐', ws.every(w => w.progress >= 100), JSON.stringify(ws));
    check('③ 그 자리에 있던 사람은 바깥으로 밀려남 (조금만)', !hits(p3, ws) && Math.hypot(p3.x - p2.x, p3.y - p2.y) < 60, `${JSON.stringify(p2)} → ${JSON.stringify(p3)}`);

    // ④ 이제는 막힘: 벽 왼쪽에서 오른쪽으로 걸어도 못 지나감
    const left = Math.min(...ws.map(w => w.tx)) * T;
    const rowY = ws[0].ty * T + T / 2;
    await p.evaluate(([x, y]) => window.__game.room.send('debug', { action: 'tp', x, y }), [left - 40, rowY]);
    await sleep(600);
    await hold(p, 'ArrowRight', 1300);
    const p4 = await me(p);
    check('④ 다 지어진 벽은 막음', p4.x < left - R + 2, `x ${Math.round(p4.x)} (벽 왼쪽 끝 ${left})`);
    const solid = await p.evaluate(([tx, ty]) => window.__game.game.scene.getScene('game').world.isSolidTile(tx, ty, 'player'), [ws[0].tx, ws[0].ty]);
    check('④ 화면 쪽 충돌도 같은 규칙 (완성 = 막힘)', solid === true);
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 2).join(' | '));
  } catch (e) { console.error(e); fails++; }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
