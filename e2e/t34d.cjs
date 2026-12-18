// 34단계 4: 타이틀 로고 그림 (NEAREST · 데스크톱/폰 세로에서 잘리지 않음) + 35단계: PC 는 원본 크기 595×289 그대로
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3404), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s34');
(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, PORT: String(PORT), SAVE_DIR: OUT + 'saves_d' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const cases = [
    ['데스크톱 1100×800', { viewport: { width: 1100, height: 800 }, deviceScaleFactor: 2 }, 'title_logo_desktop.png'],
    ['PC 1920×1080', { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }, 'title_logo_pc1080.png'],
    ['노트북 1366×768', { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }, 'title_logo_laptop.png'],
    ['아이폰 13 세로', devices['iPhone 13'], 'title_logo_iphone.png'],
    ['갤럭시 S9+ 세로', devices['Galaxy S9+'], 'title_logo_galaxy.png'],
    ['작은 폰 320×568', { viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 'title_logo_small.png'],
  ];
  try {
    for (const [name, opt, shot] of cases) {
      const ctx = await browser.newContext(opt);
      const A = await ctx.newPage();
      A.on('pageerror', e => errors.push(e.message));
      const bad = [];
      A.on('response', r => { if (r.url().includes('logo') && r.status() >= 400) bad.push(r.status()); });
      await A.goto(BASE); await A.waitForSelector('#title:not([hidden])', { timeout: 20000 });
      await A.waitForFunction(() => document.querySelector('.title-logo-img')?.complete, null, { timeout: 10000 });
      await sleep(400);
      const r = await A.evaluate(() => {
        const img = document.querySelector('.title-logo-img');
        const card = document.querySelector('.title-card');
        const ir = img.getBoundingClientRect();
        const cr = card.getBoundingClientRect();
        const cs = getComputedStyle(card);
        const inner = cr.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        return {
          nat: [img.naturalWidth, img.naturalHeight], w: Math.round(ir.width * 10) / 10, h: Math.round(ir.height * 10) / 10,
          left: ir.left, right: ir.right, top: ir.top, vw: innerWidth, inner: Math.round(inner * 10) / 10,
          render: getComputedStyle(img).imageRendering, alt: img.alt, inH1: img.parentElement.tagName,
          hscroll: card.scrollWidth > card.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth + 1,
          oldText: !!document.querySelector('.title-fire, .game-name-ko'),
        };
      });
      check(`[${name}] 로고 그림 불러옴 (1190×578)`, r.nat[0] === 1190 && r.nat[1] === 578 && !bad.length, JSON.stringify(r.nat));
      check(`[${name}] NEAREST (image-rendering: pixelated)`, r.render === 'pixelated', r.render);
      check(`[${name}] 화면·카드 안에 다 보임 (잘리지 않음, 가로 스크롤 없음)`, r.left >= 0 && r.right <= r.vw && r.w <= r.inner + 0.5 && !r.hscroll && r.top >= 0, JSON.stringify(r));
      check(`[${name}] 비율 유지`, Math.abs(r.h / r.w - 578 / 1190) < 0.01, `${r.w}×${r.h}`);
      check(`[${name}] 글자 제목 대신 로고 (alt 로 이름)`, r.inH1 === 'H1' && r.alt.includes('Goodnight Critters') && r.alt.includes('굿나잇 크리터즈') && !r.oldText, r.alt);
      if (!opt.isMobile && r.vw >= 680) check(`[${name}] PC: 로고 원본 크기 595×289 그대로 (줄이지 않음)`, r.w === 595 && r.h === 289, `${r.w}×${r.h}`);
      else check(`[${name}] 폰: 화면 폭에 맞춤 (595 보다 작게)`, r.w < 595 && r.w >= r.inner - 0.5, `${r.w} / 안쪽 ${r.inner}`);
      console.log(`ℹ️ ${name}: 로고 ${r.w}×${r.h}px (카드 안쪽 ${r.inner}px)`);
      await A.screenshot({ path: OUT + shot });
      await ctx.close();
    }
  } catch (e) { fails++; console.log('❌ 예외', e.stack); }
  finally { await browser.close(); server.kill(); }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
})();
