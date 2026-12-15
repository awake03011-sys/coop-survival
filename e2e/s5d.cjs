const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
(async () => {
  await E2E.startServer(3100, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120' }); // 옛 테스트: 서버를 직접 띄움
  const browser = await chromium.launch();
  const p = await (await browser.newContext({ viewport: { width: 900, height: 600 } })).newPage();
  await p.goto('http://localhost:3100/?debug=1');
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView);
  const res = await p.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    const r = window.__game.room; r.send('chooseClass', { cls: 'builder' }); await wait(300);
    r.send('debug', { action: 'give', res: { wood: 100 } });
    const q = r.state.players.get(r.sessionId);
    const cx = Math.floor(q.x / 32), cy = Math.floor(q.y / 32);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) r.send('build', { kind: 'wood_wall', tx: cx + dx, ty: cy + dy });
    await wait(300); r.send('debug', { action: 'finishBuilds' }); await wait(200);
    const n = r.state.buildings.size;
    r.send('debug', { action: 'hurtBuildings' }); await wait(300);
    let hurt; r.state.buildings.forEach((b, id) => { const d = Math.hypot((b.tx + 0.5) * 32 - q.x, (b.ty + 0.5) * 32 - q.y); if (!hurt || d < hurt.d) hurt = { id, b, d }; });
    if (!hurt) return { n, error: 'no damage' };
    const dmg = hurt.b.hp;
    const bx = (hurt.b.tx + 0.5) * 32 - q.x, by = (hurt.b.ty + 0.5) * 32 - q.y, d = Math.hypot(bx, by);
    const wood0 = r.state.wood;
    r.send('attack', { ax: bx / d, ay: by / d }); await wait(400);
    return { n, kind: hurt.b.kind, damaged: dmg, repaired: hurt.b.hp, max: hurt.b.maxHp, woodUsed: wood0 - r.state.wood };
  });
  console.log(JSON.stringify(res));
  await browser.close();
})();
