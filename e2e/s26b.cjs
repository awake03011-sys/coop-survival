// 23단계: 화면 밖 자원 빼기 — 화면 안 나무·돌은 모두 그려짐 · 멀리 순간이동해도 바로 보임
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3175), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s26');
(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '600', PORT: String(PORT), SAVE_DIR: OUT + 'saves_b' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  try {
    for (const [name, opt] of [['pc', { viewport: { width: 1200, height: 800 } }], ['phone', { ...devices['iPhone 13'] }]]) {
      const ctx = await browser.newContext(opt); const p = await ctx.newPage();
      await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
      await p.goto(BASE + '?debug=1&quick=1'); await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
      await p.evaluate(() => window.__game.room.send('chooseClass', { cls: 'warrior' })); await sleep(400);
      await p.evaluate(() => window.__game.room.send('debug', { action: 'god' }));
      const stat = () => p.evaluate(() => {
        const sc = window.__game.game.scene.getScene('game'); const v = sc.cameras.main.worldView;
        let inView = 0, inViewListed = 0, listed = 0, total = 0;
        sc.resources.forEach((r) => { total++; const on = r.main.displayList != null; if (on) listed++; if (r.x > v.x && r.x < v.right && r.y > v.y && r.y < v.bottom) { inView++; if (on) inViewListed++; } });
        return { inView, inViewListed, listed, total, display: sc.children.list.length };
      });
      await sleep(800);
      let s = await stat();
      check(`${name}: 화면 안 자원은 모두 그림 · 화면 밖은 빠짐`, s.inView === s.inViewListed && s.listed < s.total * 0.6, JSON.stringify(s));
      const W = await p.evaluate(() => window.__game.room.state.mapWidth);
      for (const [x, y] of [[300, 300], [W - 300, W - 300], [W / 2, 400]]) {
        await p.evaluate(([x, y]) => window.__game.room.send('debug', { action: 'tp', x, y }), [x, y]); await sleep(150);
        s = await stat();
        check(`${name}: 순간이동 (${x},${y}) 뒤에도 화면 안 자원 모두 그림`, s.inView === s.inViewListed, JSON.stringify(s));
      }
      await p.screenshot({ path: OUT + `cull_${name}.png` });
      await ctx.close();
    }
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); server.kill(); console.log(fails === 0 ? 'ALL PASS' : `FAILS: ${fails}`); process.exit(fails ? 1 : 0); }
})();
