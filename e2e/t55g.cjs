// 55단계 (10): 짓기 안내 글자 → 화면 위쪽 가장자리 작은 한 줄 · 몇 초 뒤 흐려짐
//   ① 짓기 모드: 안내가 위쪽 가장자리 한 줄 (위 HUD 바로 아래) (가운데·짓는 자리 위에 안 뜸) · 미리보기 옆 글자는 숨김
//   ② 글이 바뀌면 또렷 → 3초 뒤 흐려짐 (깜박임 없이 천천히) · 짓기 끝내면 사라짐
//   ③ 폰 화면에서도 맨 위 한 줄
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3464), OUT = E2E.outDir('t55g');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const errors = [];

async function open(browser, opts) {
  const p = await (await browser.newContext(opts)).newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
  await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await send(p, 'chooseClass', { cls: 'builder' }); await sleep(500);
  return p;
}
const hint = (p) => p.evaluate(() => {
  const el = document.getElementById('place-hint'); const s = window.__game.game.scene.getScene('game');
  if (!el) return null;
  const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
  // 안내 줄 자리에 다른 HUD 글(캔버스 아님)이 겹치나
  const over = [];
  if (!el.hidden) for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fy of [0.3, 0.7]) { const e = document.elementsFromPoint(r.left + r.width * fx, r.top + r.height * fy).find(e => e !== el && e.tagName !== 'CANVAS' && e !== document.body && e !== document.documentElement && !e.closest('#game')); if (e) over.push(e.id || e.className); }
  return { shown: !el.hidden, top: r.top, h: r.height, cx: r.left + r.width / 2, text: el.textContent, dim: el.classList.contains('dim'), op: +cs.opacity, tr: cs.transitionProperty, vw: innerWidth, vh: innerHeight, ptVis: s.previewText.visible, ptText: s.previewText.text, over };
});
const build = (p, on, tile) => p.evaluate(([on, tile]) => {
  const s = window.__game.game.scene.getScene('game');
  if (on) { s.selectKind('stone_wall'); if (tile) { s.mouseActive = true; s.mouseTile = tile; } }
  else s.setBuildMode(false);
}, [on, tile]);

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1200', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  try {
    const A = await open(browser, { viewport: { width: 1280, height: 820 } });
    const me = await A.evaluate(() => { const r = window.__game.room; const q = r.state.players.get(r.sessionId); return { tx: Math.floor(q.x / 32), ty: Math.floor(q.y / 32) }; });
    // 자원 없이 돌 벽 → "자원이 부족해요" 같은 안내가 뜨는 자리
    await build(A, true, { tx: me.tx + 2, ty: me.ty }); await sleep(400);
    const h1 = await hint(A);
    check('짓기 모드: 안내가 화면 위쪽 한 줄 (HUD 바로 아래, HUD와 안 겹침)', !!h1 && h1.shown && h1.top < h1.vh * 0.2 && h1.over.length === 0 && h1.h <= 24 && h1.text.length > 0, JSON.stringify(h1));
    check('안내 = 미리보기 글 · 짓는 자리 옆 글자는 숨김', !!h1 && h1.text === h1.ptText && !h1.ptVis);
    check('가운데(커서·짓는 자리)를 가리지 않음', !!h1 && h1.top + h1.h < h1.vh * 0.25);
    check('처음엔 또렷 · 천천히 흐려지는 효과(opacity)', !!h1 && !h1.dim && h1.op > 0.9 && /opacity|all/.test(h1.tr), JSON.stringify(h1 && h1.tr));
    await A.screenshot({ path: `${OUT}t55g_pc.png` });
    await sleep(3600);
    const h2 = await hint(A);
    check('3초 지나면 흐려짐', !!h2 && h2.shown && h2.dim && h2.op < 0.6, JSON.stringify(h2));
    // 다른 자리 → 글이 바뀌면 다시 또렷
    await A.evaluate(() => { const r = window.__game.room; window.__game.game.scene.getScene('game').mouseTile = { tx: -5, ty: -5 }; });
    await sleep(300);
    const h3 = await hint(A);
    check('글이 바뀌면 다시 또렷', !!h3 && h3.shown && !h3.dim && h3.text !== h2.text, JSON.stringify(h3));
    await build(A, false); await sleep(300);
    const h4 = await hint(A);
    check('짓기 끝내면 사라짐', !!h4 && !h4.shown);

    // ③ 폰
    const P = await open(browser, { ...devices['iPhone 13'] });
    await build(P, true); await sleep(500);
    const hp = await hint(P);
    check('폰: 위쪽 한 줄 · HUD와 안 겹침 · 화면 안 넘침', !!hp && hp.shown && hp.top < hp.vh * 0.2 && hp.over.length === 0 && hp.h <= 24 && Math.abs(hp.cx - hp.vw / 2) < 4, JSON.stringify(hp));
    await P.screenshot({ path: `${OUT}t55g_phone.png` });
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  console.log(`fails=${fails}`);
  process.exit(fails ? 1 : 0);
})();
