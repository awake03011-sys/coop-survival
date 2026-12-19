// 68단계 ⑦: F9 = 화면 위 UI 숨기기 / 다시 누르면 보이기
//   - 게임 중 F9 → 버튼·정보 줄·미니맵 등 UI 가 모두 안 보임 · 게임 그림(#game)은 그대로
//   - 다시 F9 → 원래대로 · 키 설정에 "UI 숨기기" 줄이 있고 바꾸면 그 키로 (F8)
//   - 운영자 도구 [나] "UI 숨기기 시험" 버튼
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3687), OUT = E2E.outDir('t68g');
const errors = [];

// 보이는 UI 요소 (게임 캔버스 밖, 화면 안에 실제로 그려지는 것)
const visibleUi = (p) => p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('#game') || el.id === 'photo-saved' || el.closest('#photo-saved')) continue;
    if (el.children.length && !/BUTTON|CANVAS|IMG/.test(el.tagName) && !el.textContent.trim()) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) continue;
    const top = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
    if (top !== el && !el.contains(top)) continue;
    out.push(el.id || el.className || el.tagName);
  }
  return out;
});

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', ADMIN_KEY: 'k68g' });
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '사진'); });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await p.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(400);
    await p.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(p); await sleep(900);
    await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    await sleep(600);
    // 캔버스에 초점 (실제 플레이처럼)
    await p.mouse.click(683, 300); await sleep(300);
    const before = await visibleUi(p);
    check('처음엔 UI 가 보임', before.length >= 5, before.length + '');
    await p.keyboard.press('F9'); await sleep(400);
    const hid = await visibleUi(p);
    const st = await p.evaluate(() => ({ body: document.body.className, game: document.getElementById('game')?.getBoundingClientRect().width }));
    check('F9 → UI 가 모두 숨겨짐', hid.length === 0 && /photo-mode/.test(st.body), JSON.stringify({ hid: hid.slice(0, 12), body: st.body }));
    check('게임 그림은 그대로', st.game > 1000);
    await p.screenshot({ path: OUT + 't68g_hidden.png' });
    await p.keyboard.press('F9'); await sleep(400);
    const back = await visibleUi(p);
    check('다시 F9 → 원래대로 보임', back.length >= before.length - 2 && !(await p.evaluate(() => document.body.classList.contains('photo-mode'))), `${back.length} vs ${before.length}`);
    // 입력칸에서 F9 도 (채팅 중이어도 F 키는 글자가 아님)
    await p.keyboard.press('F9'); await sleep(200);
    await p.keyboard.press('F9'); await sleep(200);
    check('두 번 더 → 보임 (한 번에 한 번만 바뀜)', !(await p.evaluate(() => document.body.classList.contains('photo-mode'))));
    // 키 설정에 "UI 숨기기" 줄 · F8 로 바꾸기
    await p.click('#btn-settings'); await sleep(250);
    await p.click('#set-keys'); await sleep(250);
    const row = await p.$('#key-settings .ks-row[data-action="photo"]');
    check('키 설정에 "UI 숨기기" 줄', !!row && /UI 숨기기/.test(await row.textContent()) && /F9/.test(await row.textContent()));
    await p.click('#key-settings .ks-row[data-action="photo"] .ks-key'); await sleep(150);
    await p.keyboard.press('F8'); await sleep(200);
    const ask = await p.evaluate(() => { const a = document.querySelector('#key-settings .ks-ask'); return a && !a.hidden; });
    if (ask) { await p.click('#key-settings .ks-swap'); await sleep(200); }
    await p.click('#key-settings .ks-close'); await sleep(150);
    await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    await sleep(300);
    await p.mouse.click(683, 300); await sleep(200);
    await p.keyboard.press('F8'); await sleep(300);
    check('F8 로 바꾸면 F8 이 UI 숨기기', await p.evaluate(() => document.body.classList.contains('photo-mode')));
    await p.keyboard.press('F8'); await sleep(300);
    check('F8 다시 → 보임', !(await p.evaluate(() => document.body.classList.contains('photo-mode'))));
    // 운영자 도구 버튼
    await p.evaluate(() => { document.getElementById('settings-modal').hidden = false; });
    await p.fill('#set-admin-key', 'k68g'); await p.click('#set-admin-go'); await sleep(700);
    await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    await p.click('#admin-btn'); await sleep(300);
    await p.click('#admin-panel [data-tab="me"]'); await sleep(200);
    const btn = await p.$('#admin-panel button[data-local="photo"]');
    check('운영자 도구 [나]: UI 숨기기 시험 버튼', !!btn);
    if (btn) {
      await btn.click(); await sleep(400);
      check('버튼을 누르면 운영자 창은 닫힘', await p.evaluate(() => document.getElementById('admin-panel').hidden));
      check('버튼 → UI 숨겨짐 (3초 뒤 다시 보임)', await p.evaluate(() => document.body.classList.contains('photo-mode')));
      await sleep(3300);
      check('3초 뒤 다시 보임', !(await p.evaluate(() => document.body.classList.contains('photo-mode'))));
    }
    // 실제 게임처럼 ?debug 없이 (예전엔 debug 일 때만 F9 가 켜졌음)
    const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx2.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '보통'); });
    const q = await ctx2.newPage();
    q.on('pageerror', e => errors.push(e.message));
    await q.goto(`http://localhost:${PORT}/?quick=1`);
    await q.waitForSelector('#class-cards .class-card', { timeout: 30000 }); await sleep(400);
    await q.click('#class-cards .class-card[data-cls="warrior"]'); await E2E.confirmPick(q); await sleep(1200);
    await q.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    await q.mouse.click(683, 300); await sleep(300);
    check('debug 없이: 게임 화면', await q.evaluate(() => !document.getElementById('controls').hidden && !window.__game));
    await q.keyboard.press('F9'); await sleep(400);
    const hid2 = await visibleUi(q);
    check('debug 없이: F9 → UI 숨겨짐', hid2.length === 0 && await q.evaluate(() => document.body.classList.contains('photo-mode')), JSON.stringify(hid2.slice(0, 8)));
    await q.keyboard.press('F9'); await sleep(400);
    check('debug 없이: 다시 F9 → 보임', !(await q.evaluate(() => document.body.classList.contains('photo-mode'))) && (await visibleUi(q)).length >= 5);
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    await browser.close();
    console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
