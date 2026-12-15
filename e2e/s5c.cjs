const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  await E2E.startServer(3100, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120' }); // 옛 테스트: 서버를 직접 띄움
  const browser = await chromium.launch();
  const p = await (await browser.newContext({ viewport: { width: 900, height: 600 } })).newPage();
  await p.goto('http://localhost:3100/?debug=1');
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView);
  const res = await p.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms));
    const r = window.__game.room; r.send('chooseClass', { cls: 'builder' }); await wait(300);
    const q = r.state.players.get(r.sessionId);
    const floats = []; r.onMessage('float', (e) => floats.push(e.text));
    const tx = Math.floor(q.x / 32) + 1, ty = Math.floor(q.y / 32) - 1;
    r.send('build', { kind: 'wood_wall', tx, ty }); await wait(300);
    let id; r.state.buildings.forEach((b, k) => { if (b.tx === tx && b.ty === ty) id = k; });
    const b = r.state.buildings.get(id);
    const during = { hp: b.hp, progress: b.progress };
    // 짓는 중에 두드리면 건설이 빨라짐
    r.send('attack', { ax: 0.7, ay: -0.7 }); await wait(400);
    const afterHit = { hp: b.hp, progress: b.progress };
    await wait(1500);
    // 좀비로 벽 손상
    r.send('debug', { action: 'spawn', kind: 'zombie', dx: 32 + 40, dy: -32 - 40 });
    let i = 0; while (b.hp >= b.maxHp && i++ < 60) await wait(100);
    const damaged = b.hp;
    // 좀비 처리 후 수리
    const wood0 = r.state.wood;
    r.send('attack', { ax: 0.7, ay: -0.7 }); await wait(400);
    return { during, afterHit, damaged, repaired: b.hp, maxHp: b.maxHp, woodUsed: wood0 - r.state.wood, floats };
  });
  console.log(JSON.stringify(res));
  await browser.close();
})();
