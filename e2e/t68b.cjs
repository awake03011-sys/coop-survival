// 68단계 ②: 직업 고르기 순서 · 같은 직업 막기 · [직업 바꾸기] 단축키
//   - 카드를 눌러도 바로 시작하지 않음 (① 주 직업 → ② 보조 직업 → ③ [▶ 시작])
//   - 보조 직업 줄에서 주 직업과 같은 칸은 회색 · 못 누름 · 서버도 같은 직업이면 거절
//   - [직업 바꾸기] 단축키 T (키 설정에서 바꿀 수 있음 · 이모티콘 고급 단축키는 X 로)
//   - 운영자 [나] 탭: 직업 고르기 다시 열기
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3682), OUT = E2E.outDir('t68b');
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const H = require(E2E.ROOT + '/server/dist/shared/src/data/hotkeys.js');
const errors = [];
const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { cls: m.cls, cls2: m.cls2, onSub: m.onSub, picking: m.picking }; });
const step = (p) => p.evaluate(() => window.__classStep?.());

(async () => {
  check('키 데이터: 직업 바꾸기 = T · 이모티콘(고급) = X · 기본 키 겹침 없음',
    H.KEY_ACTION_BY_ID.swapClass?.code === 'KeyT' && H.KEY_ACTION_BY_ID.advEmote?.code === 'Backquote' && H.allClashes({}).length === 0, JSON.stringify(H.allClashes({})));
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900', ADMIN_KEY: KEY });
  const browser = await chromium.launch();
  try {
    const p = await (await browser.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '고르기'); });
    await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await p.waitForSelector('#class-cards .class-card', { timeout: 15000 }); await sleep(500);
    await p.evaluate(() => { window.__err = []; window.__game.room.onMessage('classError', (e) => window.__err.push(e.reason)); });

    // ① 처음: 시작 버튼 꺼짐
    let s = await step(p);
    check('처음: ① 단계 · [▶ 시작] 꺼짐', s?.step === '1' && await p.$eval('#class-start', b => b.disabled), JSON.stringify(s));
    // 카드 누르기 → 아직 시작 안 함
    await p.click('#class-cards .class-card[data-cls="warrior"]'); await sleep(700);
    s = await step(p);
    let m = await me(p);
    check('카드를 눌러도 바로 시작하지 않음 (주 직업만 고름 · ② 단계)', m.picking && s.main === 'warrior' && s.step === '2' && !s.ready, JSON.stringify({ m, s }));
    check('고른 카드 표시 · 설명 칸은 고른 직업으로 고정', await p.evaluate(() => document.querySelector('#class-cards .class-card.selected')?.dataset.cls === 'warrior' && document.getElementById('class-detail').dataset.cls === 'warrior'));
    // 같은 직업 회색
    const same = await p.evaluate(() => { const b = document.querySelector('#class-sub button[data-sub="warrior"]'); return { same: b.classList.contains('same'), dis: b.disabled, op: Number(getComputedStyle(b).opacity) }; });
    check('보조 직업 줄: 주 직업(전사) 칸은 회색 · 못 누름', same.same && same.dis && same.op < 0.6, JSON.stringify(same));
    await p.click('#class-start', { force: true }); await sleep(400);
    check('보조 직업을 안 고르면 [▶ 시작] 을 눌러도 시작 안 함', (await me(p)).picking);
    // 서버도 같은 직업 거절
    await p.evaluate(() => window.__game.room.send('chooseClass', { cls: 'warrior', cls2: 'warrior' })); await sleep(500);
    m = await me(p);
    const err = await p.evaluate(() => window.__err.slice());
    check('서버: 주·보조 같은 직업이면 거절', m.picking && err.some(r => /달라야/.test(r)), JSON.stringify({ m, err }));
    // ② 보조 직업 → ③ 시작
    await p.click('#class-sub button[data-sub="hunter"]'); await sleep(200);
    s = await step(p);
    const sum = await p.$eval('#class-start-row', r => r.innerText);
    check('보조 직업 고르면 ③ 단계 · 요약 "주 직업: 전사 · 보조: 사냥꾼"', s.step === '3' && s.ready && /전사/.test(sum) && /사냥꾼/.test(sum), sum);
    // 주 직업을 사냥꾼으로 바꾸면 보조가 비워짐
    await p.click('#class-cards .class-card[data-cls="hunter"]'); await sleep(300);
    s = await step(p);
    check('주 직업을 보조와 같은 직업으로 바꾸면 보조가 비워짐 (다시 ② 단계)', s.main === 'hunter' && s.sub === null && s.step === '2', JSON.stringify(s));
    await p.click('#class-cards .class-card[data-cls="warrior"]'); await sleep(200);
    await p.click('#class-sub button[data-sub="hunter"]'); await sleep(200);
    await p.screenshot({ path: OUT + 't68b_picker.png' });
    await p.click('#class-start'); await sleep(800);
    m = await me(p);
    check('[▶ 시작] → 주 전사 · 보조 사냥꾼으로 시작', !m.picking && m.cls === 'warrior' && m.cls2 === 'hunter', JSON.stringify(m));

    // T 단축키로 직업 바꾸기
    await p.evaluate(() => { window.__game.room.send('debug', { action: 'god' }); window.__game.room.send('debug', { action: 'bots', on: false }); window.__game.room.send('debug', { action: 'nuke' }); });
    await sleep(500);
    const keyTxt = await p.evaluate(() => document.querySelector('#btn-swap-class .key')?.textContent);
    check('[직업 바꾸기] 버튼에 단축키 T 표시', keyTxt === 'T', keyTxt);
    await p.mouse.click(683, 384); await sleep(100);
    await p.keyboard.press('KeyT'); await sleep(900);
    m = await me(p);
    check('T 키 → 보조 직업(사냥꾼)으로 바뀜', m.cls === 'hunter' && m.onSub, JSON.stringify(m));

    // 운영자 로그인 (쿨타임 0 · 직업 고르기 다시 열기 시험용)
    await p.evaluate(() => { window.__ar = []; window.__game.room.onMessage('adminResult', (e) => window.__ar.push(e)); document.getElementById('settings-modal').hidden = false; });
    await p.fill('#set-admin-key', KEY); await p.click('#set-admin-go'); await sleep(600);
    await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    // 키 설정에서 바꾸기 (T → ; · ` 는 고급 단축키 이모티콘)
    await p.click('#btn-settings'); await sleep(250);
    await p.click('#set-keys'); await sleep(250);
    const kt = () => p.evaluate(() => document.querySelector('#key-settings .ks-row[data-action="swapClass"] .ks-key')?.textContent.trim());
    check('키 설정에 "직업 바꾸기" 줄 (T)', (await kt()) === 'T', await kt());
    await p.click('#key-settings .ks-row[data-action="swapClass"] .ks-key'); await sleep(150);
    await p.keyboard.press('Semicolon'); await sleep(200);
    check('키 설정: 직업 바꾸기 → ; 로 바뀜 · 버튼 글자도', (await kt()) === ';' && await p.evaluate(() => document.querySelector('#btn-swap-class .key')?.textContent) === ';', await kt());
    await p.click('#key-settings .ks-close'); await sleep(150);
    await p.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    await p.evaluate(() => window.__game.room.send('admin', { op: 'swapCd' }));
    await p.mouse.click(683, 384); await sleep(100);
    await p.keyboard.press('Semicolon'); await sleep(900);
    m = await me(p);
    check('바꾼 키(;)로 다시 바꾸기 → 주 직업(전사)', m.cls === 'warrior' && !m.onSub, JSON.stringify(m));

    // 운영자 [나] 탭: 직업 고르기 다시 열기
    await p.click('#admin-btn'); await sleep(300);
    await p.click('#admin-panel [data-tab="me"]'); await sleep(200);
    await p.click('#admin-panel button[data-op="repick"]'); await sleep(700);
    await p.evaluate(() => { document.getElementById('admin-panel').hidden = true; });
    m = await me(p);
    s = await step(p);
    const ar = await p.evaluate(() => window.__ar.slice());
    check('운영자 [직업 고르기 다시 열기] → 고르기 화면 · ① 단계부터', m.picking && s.step === '1' && !(await p.isHidden('#class-modal')), JSON.stringify({ m, s, ar }));
    await p.click('#class-cards .class-card[data-cls="builder"]'); await E2E.confirmPick(p, 'gatherer'); await sleep(800);
    m = await me(p);
    check('다시 고르기: 주 건축가 · 보조 채집가', !m.picking && m.cls === 'builder' && m.cls2 === 'gatherer', JSON.stringify(m));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.message);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
    await browser.close();
    console.log(fails ? `\n실패 ${fails}개` : '\n모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
