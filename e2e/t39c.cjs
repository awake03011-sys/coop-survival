// 39-2단계: 명령 버튼판은 게임 화면에서만 + 직업 칸 6개가 폰 · 아이패드 · PC 에서 가려지지 않음
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3395), OUT = E2E.outDir('s39');
const cardShown = (p) => p.evaluate(() => { const e = document.getElementById('cmd-card'); return !!e && !e.hidden && e.getClientRects().length > 0; });

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts, url) => {
    const ctx = await browser.newContext(ctxOpts);
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p.goto(`http://localhost:${PORT}/${url}`);
    return p;
  };
  try {
    // ── 명령 버튼판: 메뉴 화면에서는 숨김 (PC) ──
    const T = await open({ viewport: { width: 1280, height: 820 } }, '');
    await T.waitForSelector('#title:not([hidden])', { timeout: 30000 }).catch(() => {});
    await sleep(800);
    check('타이틀 화면: 명령 버튼판 안 보임', !(await cardShown(T)));
    await T.context().close();

    const P = await open({ viewport: { width: 1280, height: 820 } }, '?debug=1&quick=1');
    await P.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(600);
    check('직업 선택 화면: 명령 버튼판 안 보임', !(await cardShown(P)));
    await P.screenshot({ path: OUT + 'picker_pc.png' });
    const toastTxt = () => P.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; });
    const t0 = await toastTxt();
    check('직업 고르는 동안 "무적" 알림이 직업 칸·로고를 안 가림', !/무적/.test(t0), t0);
    await P.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(P); await sleep(500);
    const t1 = await toastTxt();
    check('직업을 고르면 "무적" 알림', /무적/.test(t1), t1);
    await sleep(200);
    check('게임 화면: 명령 버튼판 보임', await cardShown(P));
    await P.click('#btn-settings'); await sleep(400);
    const setOpen = await P.evaluate(() => !document.getElementById('settings-modal').hidden);
    check('설정 창(메뉴)을 열면 숨김', setOpen && !(await cardShown(P)));
    await P.keyboard.press('Escape'); await sleep(400);
    await P.evaluate(() => { const m = document.getElementById('settings-modal'); if (!m.hidden) m.querySelector('[data-close], .close, #set-close')?.click(); });
    await sleep(300);
    check('설정 창을 닫으면 다시 보임', await cardShown(P));
    await P.context().close();

    // ── 직업 칸 6개: 가려지지 않음 ──
    const DEV = [
      ['PC 1280×820', { viewport: { width: 1280, height: 820 } }],
      ['PC 1366×768', { viewport: { width: 1366, height: 768 } }],
      ['아이패드 가로', { ...devices['iPad (gen 7) landscape'] }],
      ['아이패드 세로', { ...devices['iPad (gen 7)'] }],
      ['폰 (iPhone 13)', { ...devices['iPhone 13'] }],
      ['폰 가로 (Galaxy S24)', { ...devices['Galaxy S24 landscape'] }],
    ];
    for (const [name, opts] of DEV) {
      const p = await open(opts, '?debug=1&quick=1');
      // 39-4단계: 해금은 방마다 — 6칸(달토끼 포함)을 보려고 테스트 명령으로 이 방 해금
      await p.waitForFunction(() => window.__game?.room, null, { timeout: 30000 });
      await p.evaluate(() => window.__game.room.send('debug', { action: 'hiddenOpen' }));
      await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
      await sleep(900);
      const res = await p.evaluate(async () => {
        const cards = [...document.querySelectorAll('#class-cards .class-card')];
        const out = [];
        for (const c of cards) {
          c.scrollIntoView({ block: 'center', inline: 'center' });
          await new Promise(r => setTimeout(r, 60));
          const r = c.getBoundingClientRect();
          const pts = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]];
          const bad = pts.filter(([fx, fy]) => { const x = r.left + r.width * fx, y = r.top + r.height * fy; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return true; const e = document.elementFromPoint(x, y); return !e || !c.contains(e); });
          out.push({ cls: c.dataset.cls, ok: bad.length === 0, w: Math.round(r.width), h: Math.round(r.height), cover: bad.length ? (() => { const [fx, fy] = bad[0]; const e = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); return e ? (e.id || e.className || e.tagName) : 'out'; })() : '' });
        }
        return out;
      });
      const okAll = res.length === 9 && res.every(x => x.ok);
      check(`${name}: 직업 칸 9개(잠긴 "?" 포함) 모두 가려지지 않음`, okAll, res.filter(x => !x.ok).map(x => `${x.cls}←${x.cover}`).join(' ') || res.map(x => `${x.w}×${x.h}`).join(' '));
      const safe = name.replace(/[^\w가-힣]+/g, '_');
      await p.evaluate(() => document.querySelector('#class-modal')?.scrollTo?.(0, 0));
      await p.screenshot({ path: OUT + `cards_${safe}.png` });
      await p.context().close();
    }
  } catch (e) {
    fails++; console.log('❌ 예외', e.message);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
    console.log(fails ? `\n실패 ${fails}` : '\n모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
