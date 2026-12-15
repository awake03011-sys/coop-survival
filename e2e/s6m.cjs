const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  await E2E.startServer(3100, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '300', NIGHT_SECONDS: '120', START_RESOURCES: '60' }); // 옛 테스트: 서버를 직접 띄움
  const b = await chromium.launch();
  const p = await (await b.newContext({ ...devices['Galaxy S24'] })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:3100/?debug=1');
  await p.fill('#title-name', '폰유저');
  await p.tap('#title-create');
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView);
  await p.tap('.class-card[data-cls="hunter"]');
  await sleep(800);
  await p.screenshot({ path: E2E.outDir() + 's6_tutorial_m.png' });
  await p.tap('#btn-settings');
  await sleep(300);
  await p.screenshot({ path: E2E.outDir() + 's6_settings_m.png' });
  console.log('errors', errs);
  await b.close();
})();
