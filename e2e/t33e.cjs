// 33단계 5: 건설 단축키 B / V / N(37단계) (데이터 겹침 검사 · 메뉴 · 글자 · Shift 계속 · Esc · 단축키 목록 · 폰 그대로)
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3395), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s33');
const SAVES = OUT + 'saves_e';
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const st = (p) => p.evaluate(() => { const s = window.__game.game.scene.getScene('game'); const m = document.getElementById('hk-menu'); return { build: s.buildMode, kind: s.selectedKind, hand: s.hotkeyHand, menu: s.controls.hotkeyMenu, menuShown: !m.hidden, keys: [...m.querySelectorAll('kbd')].map(k => k.textContent).join('') }; });
const myBuildings = (p, kind) => p.evaluate((kind) => { let n = 0; window.__game.room.state.buildings.forEach(b => { if (b.kind === kind) n++; }); return n; }, kind);

(async () => {
  // ── 0) 데이터 검사: 메뉴 안 글자 겹침 없음, B/V 안 씀, 모든 건물 종류가 있음, 꾸미기 아닌 건물은 모두 단축키 있음 ──
  const H = require(E2E.ROOT + '/server/dist/shared/src/data/hotkeys.js');
  const Bd = require(E2E.ROOT + '/server/dist/shared/src/data/buildings.js');
  const menuKeys = H.BUILD_MENUS.map(m => m.key);
  check('메뉴 글자 B · V · N (37단계)', menuKeys.join(',') === 'B,V,N', menuKeys.join(','));
  const seenKind = new Map();
  for (const m of H.BUILD_MENUS) {
    const letters = H.BUILD_HOTKEYS[m.id].map(([k]) => k);
    const dup = letters.filter((k, i) => letters.indexOf(k) !== i);
    check(`${m.name}(${m.key}) 안에서 글자 겹침 없음`, dup.length === 0, dup.join(','));
    const bad = letters.filter(k => !/^[A-Z]$/.test(k) || menuKeys.includes(k));
    check(`${m.name}: 글자는 A~Z 한 글자, B·V·N 아님`, bad.length === 0, bad.join(','));
    for (const [k, kind] of H.BUILD_HOTKEYS[m.id]) {
      if (!Bd.BUILDINGS[kind]) check(`없는 건물 ${kind}`, false);
      if (seenKind.has(kind)) check(`건물이 두 메뉴에: ${kind}`, false);
      seenKind.set(kind, m.key + k);
    }
  }
  const missing = Bd.BUILDING_KINDS.filter(k => Bd.BUILDINGS[k].category !== 'decor' && !seenKind.has(k));
  check('꾸미기 빼고 모든 건물에 단축키 (54단계: 화가 이젤 N → P)', missing.length === 0, missing.join(','));
  check('예: B→O 창고, B→L 나무 벽, V→T 포탑 (37단계 새 글자)', H.hotkeyKind('basic', 'O') === 'storage' && H.hotkeyKind('basic', 'l') === 'wood_wall' && H.hotkeyKind('advanced', 'T') === 'arrow_turret');

  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    await send(A, 'chooseClass', { cls: 'builder' }); await sleep(500);
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'give', res: { wood: 500, stone: 500, iron: 100 } }); await sleep(300);
    await A.click('canvas', { position: { x: 640, y: 300 } }).catch(() => {}); await sleep(200);
    await A.mouse.move(700, 260);

    // 건설 바 버튼에 단축키 글자
    await A.keyboard.press('b'); await sleep(250);
    let s = await st(A);
    check('B: 건설 모드 + 기본 건물 메뉴', s.build && s.menu === 'basic' && s.menuShown, JSON.stringify(s));
    const tag = await A.evaluate(() => [...document.querySelectorAll('#build-items button .hk')].map(e => e.textContent));
    check('건설 바 버튼에 단축키 글자 (B·L …)', tag.includes('B·L'), tag.join(' '));
    await A.screenshot({ path: OUT + 'hotkey_menu_b.png' });

    // B → O = 창고가 손에 잡힘, 움직임 없음
    const p0 = await A.evaluate(() => ({ ...window.__game.game.scene.getScene('game').prediction.position }));
    await A.keyboard.down('o'); await sleep(250); await A.keyboard.up('o'); await sleep(100);
    s = await st(A);
    const p1 = await A.evaluate(() => ({ ...window.__game.game.scene.getScene('game').prediction.position }));
    check('B → O: 창고가 손에 (메뉴 닫힘)', s.build && s.kind === 'storage' && s.hand && !s.menuShown, JSON.stringify(s));
    check('메뉴 글자 O 로는 움직이지 않음', Math.hypot(p1.x - p0.x, p1.y - p0.y) < 2, `${p0.y.toFixed(1)}→${p1.y.toFixed(1)}`);

    // 한 번 놓으면 손에서 놓음
    const n0 = await myBuildings(A, 'storage');
    await A.mouse.click(760, 250); await sleep(600);
    s = await st(A);
    const n1 = await myBuildings(A, 'storage');
    check('Shift 없이 놓으면 한 번 짓고 건설 끝', n1 === n0 + 1 && !s.build, `${n0}→${n1} ${JSON.stringify(s)}`);

    // B → L, Shift 누른 채 3번 놓기 → 계속
    await A.keyboard.press('b'); await sleep(150); await A.keyboard.press('l'); await sleep(150);
    s = await st(A);
    check('B → L: 나무 벽', s.kind === 'wood_wall' && s.hand, JSON.stringify(s));
    const w0 = await myBuildings(A, 'wood_wall');
    await A.keyboard.down('Shift');
    for (const x of [560, 592, 624]) { await A.mouse.click(x, 420); await sleep(450); }
    await A.keyboard.up('Shift'); await sleep(300);
    s = await st(A);
    const w1 = await myBuildings(A, 'wood_wall');
    check('Shift 누른 채 놓기: 같은 건물 계속 (2개 이상, 건설 모드 유지)', w1 >= w0 + 2 && s.build && s.kind === 'wood_wall', `${w0}→${w1} ${JSON.stringify(s)}`);
    // Esc 로 취소
    await A.keyboard.press('Escape'); await sleep(200);
    s = await st(A);
    check('Esc: 건설 취소', !s.build && !s.menuShown, JSON.stringify(s));

    // V → T = 화살 포탑 (고급 단축키 T=이모티콘 으로 새지 않음)
    await A.evaluate(() => { const st = JSON.parse(localStorage.getItem('coop-survival.settings') || '{}'); st.advancedKeys = true; localStorage.setItem('coop-survival.settings', JSON.stringify(st)); });
    await A.evaluate(() => document.getElementById('set-advkeys').click()); await sleep(100);
    const adv = await A.evaluate(() => document.getElementById('set-advkeys').checked);
    await A.keyboard.press('v'); await sleep(200);
    s = await st(A);
    check('V: 고급 건물 메뉴', s.build && s.menu === 'advanced' && s.keys.startsWith('TCFZM'), JSON.stringify(s));
    await A.screenshot({ path: OUT + 'hotkey_menu_v.png' });
    await A.keyboard.press('t'); await sleep(200);
    s = await st(A);
    const emo = await A.evaluate(() => { const e = document.getElementById('emote-picker'); return !!e && !e.hidden; });
    check('V → T: 화살 포탑 (고급 단축키 켜도 이모티콘 창 안 열림)', s.kind === 'arrow_turret' && s.hand && !emo, `adv=${adv} emote=${emo} ${JSON.stringify(s)}`);
    // 메뉴 열린 채 B ↔ V 바꾸기, 같은 키 두 번 = 끄기
    await A.keyboard.press('v'); await sleep(150);
    s = await st(A); check('건물을 든 채 V: 고급 메뉴 다시 열림', s.menu === 'advanced' && s.build, JSON.stringify(s));
    await A.keyboard.press('b'); await sleep(150);
    s = await st(A); check('메뉴가 열린 채 B: 기본 메뉴로 바뀜', s.menu === 'basic' && s.build, JSON.stringify(s));
    await A.keyboard.press('b'); await sleep(150);
    s = await st(A); check('B 한 번 더: 건설 모드 끄기 (예전 B 동작)', !s.build && !s.menuShown, JSON.stringify(s));
    // 고급 단축키 상점은 O, V 로 상점 안 열림
    const shopTxt = await A.evaluate(() => document.getElementById('set-advkeys').closest('label').textContent);
    check('고급 단축키 안내: 상점 = O', shopTxt.includes('O 상점') && !shopTxt.includes('V 상점'), '');
    // 건설 바에서 고른 건물은 예전처럼 계속 지음
    await A.keyboard.press('b'); await sleep(150); await A.keyboard.press('Escape'); await sleep(100);
    await A.keyboard.press('b'); await sleep(150);
    await A.evaluate(() => document.querySelector('#build-tabs [data-cat="defense"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await sleep(100);
    await A.evaluate(() => document.querySelector('#build-items button[data-kind="stone_wall"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await sleep(150);
    s = await st(A);
    const sw0 = await myBuildings(A, 'stone_wall');
    for (const [x, y] of [[560, 470], [624, 470], [688, 470], [752, 470]]) { await A.mouse.click(x, y); await sleep(450); }
    const sw1 = await myBuildings(A, 'stone_wall');
    const s2 = await st(A);
    check('건설 바 버튼으로 고르면 예전처럼 계속 짓기 (메뉴 닫힘)', s.kind === 'stone_wall' && !s.hand && !s.menuShown && sw1 >= sw0 + 2 && s2.build, `${sw0}→${sw1} ${JSON.stringify(s)} ${JSON.stringify(s2)}`);
    await A.keyboard.press('Escape'); await sleep(150);
    // K 배치도 창 그대로
    await A.keyboard.press('k'); await sleep(300);
    const bp = '';
    const bpOpen = await A.evaluate(() => { const e = document.getElementById('bp-panel'); return !!e && !e.hidden; });
    check('K: 배치도 창 그대로 열림', bpOpen === true, `${bp} ${bpOpen}`);
    await A.keyboard.press('Escape'); await sleep(200);

    // 설정 → 단축키 목록
    await A.evaluate(() => document.querySelector('[data-open-settings]')?.click()); await sleep(200);
    await A.click('#set-hotkeys'); await sleep(200);
    const list = await A.evaluate(() => { const el = document.getElementById('hotkey-list'); return { shown: !el.hidden, text: el.textContent }; });
    check('설정 → ⌨️ 단축키 목록', list.shown && list.text.includes('B → O') && list.text.includes('창고') && list.text.includes('V → T') && list.text.includes('F9') && list.text.includes('F10'), list.text.slice(0, 80));
    await A.screenshot({ path: OUT + 'hotkey_list.png' });
    await A.keyboard.press('Escape'); await sleep(150);
    const closed = await A.evaluate(() => document.getElementById('hotkey-list').hidden);
    check('Esc 로 단축키 목록 닫힘', closed);

    // ── 폰: 단축키 메뉴·글자 없음, 🔨 버튼은 그대로 ──
    const pctx = await browser.newContext({ ...devices['iPhone 13'] });
    const P = await pctx.newPage();
    P.on('pageerror', e => errors.push('phone: ' + e.message));
    await P.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await P.goto(BASE + '?debug=1&quick=1'); await inGame(P);
    await send(P, 'chooseClass', { cls: 'builder' }); await sleep(500);
    await P.tap('#btn-build'); await sleep(300);
    const ph = await P.evaluate(() => { const s = window.__game.game.scene.getScene('game'); const hk = document.querySelector('#build-items button .hk'); return { build: s.buildMode, menuVis: getComputedStyle(document.getElementById('hk-menu')).display, hkVis: hk ? getComputedStyle(hk).display : 'none' }; });
    check('폰: 🔨 건설 버튼 그대로, 단축키 메뉴·글자 안 보임', ph.build && ph.menuVis === 'none' && ph.hkVis === 'none', JSON.stringify(ph));
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
