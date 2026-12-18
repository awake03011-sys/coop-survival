// 51단계 1: 게임 → 타이틀로 나간 뒤에도 타이틀 버튼이 다 되는지
//   게임 시작 → 타이틀로 나가기 → 📐 배치도 만들기 열기(보이고 눌림)·닫기 → ⚙️ 설정·키 설정 → 📖 도감 → 🏕️ 방 만들기(새 게임)
//   이걸 3번 반복. 마지막엔 이어하기 목록도 보이는지
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3452), OUT = E2E.outDir('s51');

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const A = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    // 겉으로 보이고 가운데를 누르면 그 창이 잡히는지
    const shown = (sel) => A.evaluate((sel) => {
      const el = document.querySelector(sel); if (!el || el.hidden) return false;
      const r = el.getBoundingClientRect(); if (r.width < 50 || r.height < 50 || getComputedStyle(el).display === 'none') return false;
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return !!top && el.contains(top);
    }, sel);
    for (let round = 1; round <= 3; round++) {
      // (새로 불러온 페이지는 ?debug 가 없어 window.__game 이 없음 → 화면의 방 코드로 확인)
      await A.waitForFunction(() => !document.getElementById('hud').hidden && /^[A-Z0-9]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
      await sleep(800);
      const room1 = await A.evaluate(() => document.getElementById('room-code').textContent);
      // 타이틀로 나가기 (설정 창의 나가기 버튼 — 두 번 눌러 확인)
      // 3회째는 💾 저장하고 나가기 (→ 이어하기 확인용)
      if (round === 3) await A.evaluate(() => document.getElementById('pause-save').click());
      else await A.evaluate(() => { const b = document.querySelector('#set-exit'); b.hidden = false; b.click(); b.click(); });
      await A.waitForFunction(() => document.body.classList.contains('at-title') && !document.getElementById('title').hidden, null, { timeout: 5000 });
      await sleep(400);
      check(`${round}회: 타이틀 보임`, await shown('#title .title-card, #title'));
      // 📐 배치도 만들기
      await A.click('#title [data-open-bp-editor]');
      await sleep(500);
      const ed = await shown('#bp-editor');
      check(`${round}회: 배치도 만들기 열림 (보이고 눌림)`, ed);
      const cv = await A.evaluate(() => { const c = document.querySelector('#bp-editor canvas'); const r = c?.getBoundingClientRect(); return r ? Math.round(r.width) + 'x' + Math.round(r.height) : null; });
      check(`${round}회: 배치도 격자 그려짐`, !!cv && !cv.startsWith('0'), cv);
      if (round === 1) await A.screenshot({ path: `${OUT}/t51_bp_after_title.png` });
      await A.click('#bp-editor .bpe-close'); await sleep(300);
      check(`${round}회: 배치도 닫힘`, !(await shown('#bp-editor')));
      // ⚙️ 설정 → 🎮 키 설정
      await A.click('#title [data-open-settings]'); await sleep(300);
      check(`${round}회: 설정 열림`, await shown('#settings-modal'));
      const hasKeys = await A.evaluate(() => { const b = document.getElementById('set-keys'); return !!b && b.offsetParent !== null; });
      if (hasKeys) {
        await A.click('#set-keys'); await sleep(300);
        check(`${round}회: 키 설정 열림`, await shown('#key-settings'));
        await A.keyboard.press('Escape'); await sleep(200);
        await A.evaluate(() => { const k = document.getElementById('key-settings'); if (k && !k.hidden) k.querySelector('button')?.click(); });
      }
      await A.evaluate(() => { const m = document.getElementById('settings-modal'); if (!m.hidden) (document.getElementById('set-close') || m.querySelector('[data-close]'))?.click(); });
      await sleep(200);
      await A.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
      // 📖 도감
      await A.click('#title [data-open-collection="dex"]'); await sleep(300);
      check(`${round}회: 도감 열림`, await shown('#collection-modal'));
      await A.click('#collection-close'); await sleep(200);
      if (round === 3) {
        // 💾 이어하기: 방금 저장한 판이 목록에 있고, 누르면 그 판으로 들어감
        await A.waitForFunction(() => !document.getElementById('title-saves').hidden && document.querySelector('#title-save-list .save-item'), null, { timeout: 8000 }).catch(() => undefined);
        const n = await A.evaluate(() => document.getElementById('title-saves').hidden ? 0 : document.querySelectorAll('#title-save-list .save-item').length);
        check('3회: 이어하기 목록 보임', n > 0, `버튼 ${n}개`);
        if (n > 0) {
          await A.click('#title-save-list .save-item');
          await A.waitForFunction(() => !document.body.classList.contains('at-title') && !document.getElementById('hud').hidden && /^[A-Z0-9]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
          check('3회: 이어하기 → 게임 들어감', true, await A.evaluate(() => document.getElementById('room-code').textContent));
        }
      }
      if (round < 3) {
        // 🏕️ 방 만들기 → 새 페이지에서 바로 게임
        await A.click('#title-create');
        await A.waitForFunction((old) => !document.body.classList.contains('at-title') && !document.getElementById('hud').hidden && /^[A-Z0-9]{4}$/.test(document.getElementById('room-code').textContent) && document.getElementById('room-code').textContent !== old, room1, { timeout: 30000 });
        check(`${round}회: 방 만들기 → 새 게임 들어감`, true, await A.evaluate(() => document.getElementById('room-code').textContent));
      }
    }
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.message);
  } finally {
    await browser.close();
    console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
    process.exit(fails ? 1 : 0);
  }
})();
