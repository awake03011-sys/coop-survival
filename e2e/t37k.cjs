// 37단계 4: 단축키가 이동키(WASD)와 겹치지 않음 + N 메뉴 + 게임 전체 단축키 겹침 검사 + 메뉴 연 채로 WASD 이동 + 도움말
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const OUT = E2E.outDir('s37');
const H = require(E2E.ROOT + '/server/dist/shared/src/data/hotkeys.js');
const Bd = require(E2E.ROOT + '/server/dist/shared/src/data/buildings.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const st = (p) => p.evaluate(() => { const s = window.__game.game.scene.getScene('game'); const m = document.getElementById('hk-menu'); return { build: s.buildMode, kind: s.selectedKind, hand: s.hotkeyHand, menu: s.controls.hotkeyMenu, menuShown: !m.hidden, keys: [...m.querySelectorAll('kbd')].map(k => k.textContent).join('') }; });
const pos = (p) => p.evaluate(() => ({ ...window.__game.game.scene.getScene('game').prediction.position }));

(async () => {
  // ── 1) 데이터 검사 ──
  const menuKeys = H.BUILD_MENUS.map(m => m.key);
  check('메뉴 열기 키 B · V · N', menuKeys.join(',') === 'B,V,N', menuKeys.join(','));
  const forbid = new Set([...H.MOVE_KEYS, ...H.ALWAYS_KEYS, ...menuKeys]);
  check('이동키 = W A S D', H.MOVE_KEYS.join('') === 'WASD');
  const seen = new Map();
  for (const m of H.BUILD_MENUS) {
    const letters = H.BUILD_HOTKEYS[m.id].map(([k]) => k);
    const bad = letters.filter(k => !/^[A-Z]$/.test(k) || forbid.has(k));
    check(`${m.key} 메뉴: W A S D · Q E K X · B V N · 숫자 없음`, bad.length === 0, bad.join(',') || letters.join(''));
    const dup = letters.filter((k, i) => letters.indexOf(k) !== i);
    check(`${m.key} 메뉴: 메뉴 안에서 글자 겹침 없음`, dup.length === 0, dup.join(','));
    for (const [k, kind] of H.BUILD_HOTKEYS[m.id]) {
      if (!Bd.BUILDINGS[kind]) check(`없는 건물 ${kind}`, false);
      if (seen.has(kind)) check(`건물이 두 메뉴에 ${kind}`, false);
      seen.set(kind, `${m.key}→${k}`);
    }
  }
  const missing = Bd.BUILDING_KINDS.filter(k => Bd.BUILDINGS[k].category !== 'decor' && !seen.has(k));
  check('꾸미기 빼고 모든 건물에 단축키 (54단계: 화가 이젤 N → P)', missing.length === 0, missing.join(','));
  // 이름 첫 글자를 얼마나 썼는지 (참고)
  const firstHits = [...seen].filter(([kind, hk]) => hk.endsWith('→' + Bd.BUILDINGS[kind].name[0])).length;
  console.log(`   (건물 ${seen.size}개 · 예: 포탑 ${seen.get('arrow_turret')} · 대장간 ${seen.get('blacksmith')} · 조명탑 ${seen.get('lamp_tower')})`, firstHits >= 0 ? '' : '');

  // 게임 전체(늘 켜진) 단축키: 서로 겹치지 않고 이동키와도 안 겹침
  const always = ['Q', 'E', 'R', 'G', 'K', 'B', 'V', 'N', 'Tab', 'Space', 'Shift', 'Enter', 'Esc', 'F9', 'F2', 'F3', 'F10', 'F12', '1', '2', '3', '4'];
  const dupAlways = always.filter((k, i) => always.indexOf(k) !== i);
  check('늘 켜진 단축키끼리 겹침 없음', dupAlways.length === 0, always.join(' '));
  check('늘 켜진 단축키에 W A S D 없음', always.every(k => !H.MOVE_KEYS.includes(k)));
  // 단축키 목록 화면(KEY_LIST)의 키 하나하나 = 한 가지 일 (고급 단축키 제외)
  const listed = [];
  // 45단계: 결투 키는 결투 화면에서만 쓰이므로 (같은 키가 결투 동작) 제외
  for (const g of H.KEY_LIST) if (!g.group.startsWith("고급") && !g.group.startsWith("결투") && !g.ctx) for (const [k] of g.keys) for (const one of k.split(/\s*[·,]\s*|\s+~\s+/)) if (/^([A-Z]|F\d+|Tab|Space|Enter|Esc)$/.test(one)) listed.push(`${g.group}:${one}`);
  const plain = listed.map(s => s.split(':')[1]);
  const dupListed = plain.filter((k, i) => plain.indexOf(k) !== i && !(k === 'Esc')); // Esc 는 기본/건설 두 곳에 같은 뜻(닫기)
  check('단축키 목록: 같은 키가 두 가지 일에 안 쓰임', dupListed.length === 0, dupListed.join(','));
  check('단축키 목록: W A S D 는 움직이기에만', listed.filter(s => /:(W|A|S|D)$/.test(s) && !s.startsWith('움직이기:')).length === 0 && H.KEY_LIST[0].keys.slice(0, 4).map(([k]) => k[0]).join('') === 'WASD'); // 39단계: 방향마다 한 줄 (키 설정)
  const adv = H.KEY_LIST.find(g => g.group.startsWith('고급')).keys.map(([k]) => k);
  check('고급 단축키: 서로 안 겹치고 W A S D · Q E K X · B V N · 숫자 없음', new Set(adv).size === adv.length && adv.every(k => /^([A-Z]|`)$/.test(k) && !forbid.has(k)) /* 68단계: 이모티콘은 ` */, adv.join(''));

  // ── 2) 게임 안 ──
  await E2E.startServer(E2E.port(3377), { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${E2E.port(3377)}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'builder' }); await sleep(600);
    await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; });
    await dbg(A, { action: 'god' }); await dbg(A, { action: 'give', res: { wood: 999, stone: 999, iron: 200, gold: 100, crystal: 50 } }); await sleep(300);
    await A.click('canvas', { position: { x: 640, y: 300 } }).catch(() => {}); await sleep(200);
    await A.mouse.move(900, 200);
    // 처음 1~2초는 헤드리스 화면이 느려서 덜 움직임 → 잠깐 걸어서 몸 풀기
    await A.keyboard.down('d'); await sleep(1500); await A.keyboard.up('d'); await A.keyboard.down('a'); await sleep(1500); await A.keyboard.up('a'); await sleep(300);

    // B 메뉴를 연 채 W A S D → 움직이고, 건물은 안 잡힘
    await A.keyboard.press('b'); await sleep(250);
    let s = await st(A);
    check('B: 기본 건물 메뉴', s.build && s.menu === 'basic' && s.menuShown, s.keys);
    for (const [key, axis, sign] of [['d', 'x', 1], ['s', 'y', 1], ['a', 'x', -1], ['w', 'y', -1]]) {
      let p0, p1, moved = 0;
      /* 61단계: 나무·바위에 막혀 덜 움직였으면 다른 자리로 옮겨 다시 (메뉴는 연 채로) */
      for (let tryN = 0; tryN < 3 && moved <= 20; tryN++) {
        if (tryN > 0) { const c = await pos(A); await dbg(A, { action: 'tp', x: c.x + 160 * tryN, y: c.y - 120 * tryN }); await sleep(400); }
        p0 = await pos(A);
        await A.keyboard.down(key); await sleep(400); await A.keyboard.up(key); await sleep(120);
        p1 = await pos(A);
        moved = (p1[axis] - p0[axis]) * sign;
      }
      s = await st(A);
      check(`메뉴 연 채 ${key.toUpperCase()}: 움직임 · 건물 안 잡힘 · 메뉴 그대로`, moved > 20 && !s.hand && s.menu === 'basic' && s.menuShown, `${moved.toFixed(0)}px ${JSON.stringify(s)}`);
    }
    // V → 방어, N → 특수 (N 메뉴에서도 WASD 이동)
    await A.keyboard.press('v'); await sleep(200);
    s = await st(A); check('V: 방어 건물 메뉴', s.menu === 'advanced' && s.menuShown, s.keys);
    await A.keyboard.press('n'); await sleep(200);
    s = await st(A); check('N: 특수 건물 메뉴 (새로)', s.menu === 'special' && s.menuShown && s.keys === H.BUILD_HOTKEYS.special.filter(([, kind]) => !Bd.BUILDINGS[kind]?.classOnly).map(([k]) => k).join(''), s.keys);
    await A.screenshot({ path: OUT + 'hotkey_menu_n.png' });
    let p0 = await pos(A);
    await A.keyboard.down('d'); await sleep(350); await A.keyboard.up('d'); await sleep(100);
    let p1 = await pos(A);
    s = await st(A);
    check('N 메뉴 연 채 D: 움직임', p1.x - p0.x > 20 && !s.hand && s.menu === 'special', `${(p1.x - p0.x).toFixed(0)}px`);
    await A.keyboard.press('l'); await sleep(200);
    s = await st(A);
    check('N → L: 조명탑이 손에', s.kind === 'lamp_tower' && s.hand, JSON.stringify(s));
    // 건물을 든 채로도 WASD 이동
    p0 = await pos(A);
    await A.keyboard.down('a'); await sleep(350); await A.keyboard.up('a'); await sleep(100);
    p1 = await pos(A);
    s = await st(A);
    check('건물을 든 채 A: 움직이고 든 건물 그대로', p0.x - p1.x > 20 && s.kind === 'lamp_tower', `${(p0.x - p1.x).toFixed(0)}px`);
    await A.keyboard.press('n'); await sleep(150); await A.keyboard.press('f'); await sleep(150);
    s = await st(A); check('N → F: 대장간', s.kind === 'blacksmith', s.kind);
    await A.keyboard.press('v'); await sleep(150); await A.keyboard.press('t'); await sleep(150);
    s = await st(A); check('V → T: 화살 포탑', s.kind === 'arrow_turret', s.kind);
    await A.keyboard.press('Escape'); await sleep(150); // 건설 중 B 는 '건설 끄기' (33단계 그대로)
    await A.keyboard.press('b'); await sleep(150); await A.keyboard.press('l'); await sleep(150);
    s = await st(A); check('B → L: 나무 벽', s.kind === 'wood_wall', s.kind);
    await A.keyboard.press('Escape'); await sleep(200);
    s = await st(A); check('Esc: 건설 끝', !s.build && !s.menuShown);

    // 도움말 · 단축키 목록에 N
    const help = await A.evaluate(() => document.getElementById('guide')?.textContent || document.body.textContent);
    check('도움말: B·V·N 건설 · WASD 이동', /N\s*특수 건설/.test(help) && help.includes('WASD'), '');
    await A.evaluate(() => document.querySelector('[data-open-settings]')?.click()); await sleep(200);
    await A.click('#set-hotkeys'); await sleep(250);
    const list = await A.evaluate(() => document.getElementById('hotkey-list').textContent);
    check('단축키 목록: N 메뉴 · N → L 조명탑', list.includes('N → L') && list.includes('조명탑') && list.includes('특수 건물'), '');
    await A.screenshot({ path: OUT + 'hotkey_list.png' });
    await ctx.close();
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
