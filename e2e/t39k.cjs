// 39단계 1·2: 키 설정 화면 + Space = 대시
//   기본 키 겹침 없음 · 항목 누르고 키 누르면 바뀜 · 이미 쓰는 키면 "서로 바꿀까요?" · 기본값으로 되돌리기
//   브라우저 저장(새로고침 뒤에도) · 버튼판 글자 · 도움말 표가 바꾼 키를 따라감 · 바꾼 키로 실제 동작 · Space/Shift 대시
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3391), OUT = E2E.outDir('s39');
const H = require(E2E.ROOT + '/server/dist/shared/src/data/hotkeys.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);

(async () => {
  // ── ① 데이터 ──
  check('기본 키 겹침 없음', H.allClashes({}).length === 0, JSON.stringify(H.allClashes({})));
  check('Space = 대시 · Shift = 대시(그대로) · 알림 카메라 없음', H.codesOf({}, 'dash')[0] === 'Space' && H.codesOf({}, 'dash2').includes('ShiftLeft') && !H.KEY_ACTION_BY_ID.camAlert);
  const groups = new Set(H.KEY_ACTIONS.map(a => a.group));
  check('바꿀 수 있는 동작: 이동·대시·스킬·건설 B/V/N·창 열기·카메라 등', ['move', 'basic', 'build', 'camera', 'screen', 'building', 'bot'].every(g => groups.has(g)) && ['up', 'dash', 'skill', 'skill2', 'buildBasic', 'buildDefense', 'buildSpecial', 'menu', 'camSelf'].every(id => H.KEY_ACTION_BY_ID[id]), [...groups].join(','));
  const c1 = H.keyClash({}, 'skill', 'KeyG');
  check('이미 쓰는 키 찾기 (Q 스킬 → G 는 상호작용 · 64단계)', c1 && c1.id === 'interact', JSON.stringify(c1));
  check('건물 고를 때만 쓰는 키(U)는 다른 동작과 따로', !H.keyClash({}, 'skill', 'KeyU') || H.keyClash({}, 'skill', 'KeyU').id === 'upgrade');

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(600);
    await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; });
    await dbg(A, { action: 'god' }); await sleep(200);
    const me = () => A.evaluate(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { dash: p.dashCharges, max: p.dashMax }; });
    const full = () => A.waitForFunction(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return p.dashCharges >= p.dashMax; }, null, { timeout: 8000 }).catch(() => {});
    const sent = () => A.evaluate(() => { const s = window.__sent || []; window.__sent = []; return s.map(([t]) => t); });
    await A.evaluate(() => { window.__sent = []; const r = window.__game.room; const o = r.send.bind(r); r.send = (t, m) => { window.__sent.push([t, m]); return o(t, m); }; });
    await A.click('canvas', { position: { x: 640, y: 300 } }).catch(() => {}); await sleep(200);

    // ── ② Space 대시 · Shift 대시 ──
    await full(); let d0 = (await me()).dash;
    await A.keyboard.press('Space'); await sleep(350);
    check('Space: 대시', (await me()).dash < d0);
    await full(); d0 = (await me()).dash;
    await A.keyboard.press('Shift'); await sleep(350);
    check('Shift: 대시 (그대로)', (await me()).dash < d0);

    // ── ③ 키 설정 화면 ──
    await A.click('#btn-settings'); await sleep(250);
    await A.click('#set-keys'); await sleep(250);
    const open = await A.evaluate(() => { const r = document.getElementById('key-settings'); return !!r && !r.hidden && r.querySelectorAll('.ks-row').length; });
    check('설정 → 🎮 키 설정 화면', open > 25, `동작 ${open}개`);
    await A.screenshot({ path: OUT + 'key_settings.png' });
    const keyText = (id) => A.evaluate((id) => document.querySelector(`#key-settings .ks-row[data-action="${id}"] .ks-key`)?.textContent.trim(), id);
    check('스킬 = Q 로 보임', (await keyText('skill')) === 'Q', await keyText('skill'));
    // 스킬 → [ (45단계: J 는 🧤 결투 신청 키라 빈 키 [ 로)
    await A.click('#key-settings .ks-row[data-action="skill"] .ks-key'); await sleep(150);
    const wait = await A.evaluate(() => document.querySelector('#key-settings .ks-row[data-action="skill"] .ks-key').classList.contains('waiting'));
    check('항목을 누르면 키 기다림', wait);
    await A.keyboard.press('['); await sleep(200);
    check('[ 를 누르면 스킬 = [', (await keyText('skill')) === '[', await keyText('skill'));
    // 이미 쓰는 키: 스킬 → G (상호작용 · 64단계)
    await A.click('#key-settings .ks-row[data-action="skill"] .ks-key'); await sleep(150);
    await A.keyboard.press('g'); await sleep(200);
    const ask = await A.evaluate(() => { const a = document.querySelector('#key-settings .ks-ask'); return a && !a.hidden ? a.textContent : ''; });
    check('이미 쓰는 키면 "이미 ○○에 쓰고 있어요, 서로 바꿀까요?"', /이미 "상호작용"에 쓰고 있어요, 서로 바꿀까요\?/.test(ask), ask.slice(0, 80));
    await A.screenshot({ path: OUT + 'key_swap_ask.png' });
    await A.click('#key-settings .ks-swap'); await sleep(200);
    check('서로 바꾸기: 스킬 = G · 상호작용 = [', (await keyText('skill')) === 'G' && (await keyText('interact')) === '[', `${await keyText('skill')} / ${await keyText('interact')}`);
    // 대시 → H: 건물을 골랐을 때 H(합치기 · 64단계)와 겹침 → 물어봄 → 그만두기 → 대시 → ; (43-2단계: L 은 고급 단축키 요리)
    await A.click('#key-settings .ks-row[data-action="dash"] .ks-key'); await sleep(150);
    await A.keyboard.press('h'); await sleep(200);
    const ask2 = await A.evaluate(() => { const a = document.querySelector('#key-settings .ks-ask'); return a && !a.hidden ? a.textContent : ''; });
    check('건물 버튼판 키(H 합치기)와 겹쳐도 물어봄', /합치기/.test(ask2), ask2.slice(0, 60));
    await A.click('#key-settings .ks-no'); await sleep(150);
    check('그만두기: 대시 그대로 Space', (await keyText('dash')) === 'Space');
    await A.click('#key-settings .ks-row[data-action="dash"] .ks-key'); await sleep(150);
    await A.keyboard.press(';'); await sleep(200);
    check('대시 = ;', (await keyText('dash')) === ';', await keyText('dash'));
    const saved = await A.evaluate(() => localStorage.getItem('coop-survival.keys.v1'));
    check('브라우저에 저장', /"skill":"KeyG"/.test(saved) && /"interact":"BracketLeft"/.test(saved) && /"dash":"Semicolon"/.test(saved), saved);
    await A.click('#key-settings .ks-close'); await sleep(150);
    await A.evaluate(() => { document.getElementById('settings-modal').hidden = true; });
    await A.click('canvas', { position: { x: 640, y: 300 } }).catch(() => {}); await sleep(200);

    // ── ④ 바꾼 키가 화면·동작에 반영 ──
    const card = await A.evaluate(() => Object.fromEntries([...document.querySelectorAll('#cmd-card .cmd-btn')].map(b => [b.dataset.id || b.title, b.dataset.key])));
    const cardTxt = await A.evaluate(() => [...document.querySelectorAll('#cmd-card .cmd-btn')].map(b => b.dataset.key).join(' '));
    check('명령 버튼판 글자가 바꾼 키를 따라감 (G 스킬 · [ 상호작용 · ; 대시)', ['G', '[', ';'].every(k => cardTxt.split(' ').includes(k)) && !cardTxt.split(' ').includes('Q'), cardTxt);
    void card;
    const help = await A.evaluate(() => document.getElementById('help')?.textContent || '');
    check('도움말 줄도 바꾼 키', /G 스킬/.test(help) && /\[ 상호작용/.test(help), help.slice(0, 140));
    const table = await A.evaluate(() => { const g = document.getElementById('controls-guide'); return g.querySelector('.guide-keys')?.innerText || ''; });
    check('도움말 단축키 표도 바꾼 키', /;/.test(table) && /\[/.test(table), table.slice(0, 160).replace(/\n/g, ' '));
    await sent();
    await A.keyboard.press('g'); await sleep(300);
    let s = await sent();
    check('G 를 누르면 스킬 (바뀐 키로 동작)', s.includes('skill') && !s.includes('interact'), s.join(','));
    await A.keyboard.press('q'); await sleep(300);
    s = await sent();
    check('Q 는 이제 스킬 아님', !s.includes('skill'), s.join(','));
    await full(); d0 = (await me()).dash;
    await A.keyboard.press(';'); await sleep(350);
    check('; 로 대시', (await me()).dash < d0);
    await full(); d0 = (await me()).dash;
    await A.keyboard.press('Space'); await sleep(350);
    check('Space 는 이제 대시 아님 (Shift 대시는 그대로 둠)', (await me()).dash >= d0);

    // ── ⑤ 새로고침 뒤에도 그대로 → 기본값으로 되돌리기 ──
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(600);
    const cardTxt2 = await A.evaluate(() => [...document.querySelectorAll('#cmd-card .cmd-btn')].map(b => b.dataset.key).join(' '));
    check('새로고침 뒤에도 바꾼 키 그대로', cardTxt2.split(' ').includes('G') && cardTxt2.split(' ').includes(';'), cardTxt2);
    await A.click('#btn-settings'); await sleep(250);
    await A.click('#set-keys'); await sleep(250);
    await A.click('#key-settings .ks-reset'); await sleep(200);
    check('기본값으로 되돌리기: 스킬 Q · 상호작용 G · 대시 Space', (await keyText('skill')) === 'Q' && (await keyText('interact')) === 'G' && (await keyText('dash')) === 'Space', `${await keyText('skill')} ${await keyText('interact')} ${await keyText('dash')}`);
    const after = await A.evaluate(() => localStorage.getItem('coop-survival.keys.v1'));
    check('저장도 비워짐', !after || after === '{}', String(after));
    // Esc: 키 설정 → 닫힘
    await A.keyboard.press('Escape'); await sleep(200);
    check('Esc 로 키 설정 닫기', await A.evaluate(() => document.getElementById('key-settings').hidden));
  } catch (e) {
    fails++; console.log('❌ 예외', e);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
  }
  console.log(fails ? `\n❌ 실패 ${fails}` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
