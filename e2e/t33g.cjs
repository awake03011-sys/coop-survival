// 33단계 7: 게임 이름 (타이틀 · 탭 제목)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3397), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s33');
(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, PORT: String(PORT), SAVE_DIR: OUT + 'saves_g' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  try {
    const A = await (await browser.newContext({ viewport: { width: 1100, height: 800 }, deviceScaleFactor: 2 })).newPage();
    await A.goto(BASE); await A.waitForSelector('#title:not([hidden])', { timeout: 20000 }); await sleep(500);
    const r = await A.evaluate(() => ({ tab: document.title, h1: document.querySelector('.title-logo h1 img')?.alt ?? document.querySelector('.title-logo h1').textContent, body: document.body.innerText.includes('Coop Survival') }));
    check('탭 제목', r.tab === 'Goodnight Critters · 굿나잇 크리터즈', r.tab);
    check('타이틀: Goodnight Critters / 굿나잇 크리터즈 (34단계부터 로고 그림의 alt)', r.h1.includes('Goodnight Critters') && r.h1.includes('굿나잇 크리터즈'), JSON.stringify(r));
    check('옛 이름 Coop Survival 없음', !r.body);
    await A.screenshot({ path: OUT + 'title_name.png' });
    const readme = fs.readFileSync(E2E.ROOT + '/README.md', 'utf8').split('\n')[0];
    check('README 첫 줄', readme.includes('Goodnight Critters') && readme.includes('굿나잇 크리터즈'), readme);
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
