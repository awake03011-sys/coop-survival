// 38단계 3: 스타크래프트식 단축키 (PC)
//   단축키 겹침 검사 (WASD · 늘 켜진 키 · 고른 것별 명령 버튼판) · 3×5 명령 버튼판 (내 캐릭터 / 건물 / 봇)
//   노란 단축키 글자 · F2 · Space(알림 위치) · F10 · F12 · Ctrl+숫자 / 숫자 / 숫자 두 번 · Tab(같은 건물) · R 수리 · Esc · 도움말 단축키 표
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3384, OUT = E2E.outDir('s38');
const H = require(E2E.ROOT + '/server/dist/shared/src/data/hotkeys.js');
const KEY = 'coop-survival.progress.v1';
const progress = (bots) => JSON.stringify({ version: 1, points: 0, levels: {}, totalEarned: 0, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const T = 32;

(async () => {
  // ── ① 데이터: 겹침 검사 ──
  const MOVE = new Set(['W', 'A', 'S', 'D']);
  const glob = H.GLOBAL_KEYS.map(([k]) => k);
  check('늘 켜진 단축키끼리 안 겹침', new Set(glob).size === glob.length, glob.join(' '));
  check('늘 켜진 단축키에 W A S D 없음', glob.every(k => !MOVE.has(k)));
  // 고른 것(건물·봇)일 때도 그대로 쓰는 키 — 명령 버튼판 글자가 이 키를 다른 뜻으로 가로채면 안 됨
  const keep = new Map(H.COMMAND_CARD.self.filter(Boolean).filter(c => !['Q', 'X', 'E', 'K', 'Tab'].includes(c.key)).map(c => [c.key, c.id]));
  for (const ctx of ['self', 'building', 'bot']) {
    const card = H.COMMAND_CARD[ctx];
    const keys = card.filter(Boolean).map(c => c.key);
    check(`${ctx}: 3×5 = 15칸`, card.length === 15);
    check(`${ctx}: 버튼판 안에서 키 안 겹침`, new Set(keys).size === keys.length, keys.join(' '));
    check(`${ctx}: W A S D 없음`, keys.every(k => !MOVE.has(k)));
    if (ctx !== 'self') {
      const bad = card.filter(Boolean).filter(c => keep.has(c.key) && keep.get(c.key) !== c.id).map(c => c.key);
      check(`${ctx}: 늘 켜진 키(F2·Space·B·V·N·Q·E·Enter·Shift…)를 다른 뜻으로 안 씀`, bad.length === 0 && !keys.some(k => ['B', 'V', 'N', 'Q', 'E', 'Enter', 'Shift'].includes(k)), bad.join(','));
    }
  }
  const bld = H.COMMAND_CARD.building.filter(Boolean).map(c => `${c.key}:${c.id}`).join(' ');
  check('건물 버튼판: U 업그레이드 · R 수리 · M 옮기기 · G 합치기 · X 철거', ['U:upgrade', 'R:repair', 'M:move', 'G:merge', 'X:demolish'].every(s => bld.includes(s)), bld);
  check('F10 = 게임 메뉴 · F12 = 사진 저장 · F2 · Space', glob.includes('F10') && glob.includes('F12') && glob.includes('F2') && glob.includes('Space') && /메뉴/.test(H.GLOBAL_KEYS.find(([k]) => k === 'F10')[1]) && /PNG/.test(H.GLOBAL_KEYS.find(([k]) => k === 'F12')[1]));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '600' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, acceptDownloads: true });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(([k, v]) => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem(k, v); }, [KEY, progress(1)]);
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(600);
    await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'give', res: { wood: 300, stone: 300 } });
    await sleep(300);
    const scene = () => A.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'); const card = document.getElementById('cmd-card');
      const cam = g.cameras.main; const me = g.localView.container;
      return {
        ctx: g.selection(), cardCtx: card?.dataset.ctx, shown: !!card && !card.hidden && getComputedStyle(card).display !== 'none',
        cells: card ? card.querySelectorAll('.cmd-grid > *').length : 0, title: card?.querySelector('.cmd-title')?.textContent,
        camFree: g.camFree, camX: cam.midPoint.x, camY: cam.midPoint.y, meX: me.x, meY: me.y,
        build: g.buildMode, tile: g.upgradeTile ? `${g.upgradeTile.tx},${g.upgradeTile.ty}` : '', bot: g.selBot
      };
    });
    // 벽 두 개
    const me0 = await A.evaluate(() => { const r = window.__game.room; const p = r.state.players.get(r.sessionId); return { x: p.x, y: p.y }; });
    const walls = [];
    for (const [dx, dy] of [[3, 0], [3, 2], [-3, 0], [0, 3], [0, -3], [-3, 2], [4, -2]]) {
      if (walls.length >= 2) break;
      const tx = Math.floor(me0.x / T) + dx, ty = Math.floor(me0.y / T) + dy;
      const n0 = await A.evaluate(() => window.__game.room.state.buildings.size);
      await send(A, 'build', { kind: 'wood_wall', tx, ty }); await sleep(350);
      if ((await A.evaluate(() => window.__game.room.state.buildings.size)) > n0) walls.push({ tx, ty });
    }
    check('벽 두 개 지음', walls.length === 2, JSON.stringify(walls));
    // 다 지어질 때까지
    await A.waitForFunction(() => { let ok = true; window.__game.room.state.buildings.forEach(b => { if (b.kind === 'wood_wall' && b.progress < 100) ok = false; }); return ok; }, null, { timeout: 15000 }).catch(() => {});

    // ── ② 명령 버튼판: 내 캐릭터 ──
    let s = await scene();
    check('오른쪽 아래 명령 버튼판 (3×5) · 내 캐릭터', s.shown && s.ctx === 'self' && s.cardCtx === 'self' && s.cells === 15, JSON.stringify({ ctx: s.ctx, cells: s.cells, title: s.title }));
    const box = await A.evaluate(() => { const r = document.getElementById('cmd-card').getBoundingClientRect(); return { r: innerWidth - r.right, b: innerHeight - r.bottom, w: r.width, h: r.height }; });
    check('버튼판 자리: 화면 오른쪽 아래', box.r < 20 && box.b < 20 && box.w > 200, JSON.stringify(box));
    const yellow = await A.evaluate(() => { const els = [...document.querySelectorAll('#cmd-card .hk-l')]; return { n: els.length, col: els[0] && getComputedStyle(els[0]).color, txt: els.slice(0, 6).map(e => e.textContent).join('') }; });
    check('한글 이름 옆 [글자] · 글자는 노란색', yellow.n >= 10 && yellow.col === 'rgb(255, 216, 74)', JSON.stringify(yellow));
    await A.screenshot({ path: OUT + 'cmd_self.png' });

    // ── ③ 건물 클릭 = 고르기 → 건물 버튼판 ──
    const clickWorld = async (wx, wy) => {
      const pt = await A.evaluate(([wx, wy]) => { const cam = window.__game.game.scene.getScene('game').cameras.main; const c = document.querySelector('#game canvas').getBoundingClientRect(); return { x: c.left + (wx - cam.worldView.x) * cam.zoom, y: c.top + (wy - cam.worldView.y) * cam.zoom }; }, [wx, wy]);
      await A.mouse.move(pt.x, pt.y); await A.mouse.down(); await A.mouse.up(); await sleep(250);
    };
    const w0 = walls[0], w1 = walls[1];
    await clickWorld((w0.tx + 0.5) * T, (w0.ty + 0.5) * T);
    s = await scene();
    check('건물 클릭 → 건물 버튼판 (U·R·M·G·X)', s.ctx === 'building' && s.cardCtx === 'building' && s.tile === `${w0.tx},${w0.ty}`, JSON.stringify({ ctx: s.ctx, tile: s.tile, title: s.title }));
    const bbtn = await A.evaluate(() => [...document.querySelectorAll('#cmd-card .cmd-btn')].map(b => `${b.dataset.key}${b.disabled ? '(꺼짐)' : ''}`).join(' '));
    check('건물 버튼: U R M G X T Tab Esc', ['U', 'R', 'M', 'G', 'X', 'Tab', 'Esc'].every(k => bbtn.includes(k)), bbtn);
    const panelHk = await A.evaluate(() => [...document.querySelectorAll('#upgrade-panel .hk-l')].map(e => e.textContent).join(''));
    check('건물 창 버튼에도 [U] [M] [X] 노란 글자', /U/.test(panelHk) && /X/.test(panelHk), panelHk);
    await A.screenshot({ path: OUT + 'cmd_building.png' });

    // R 수리: 체력 깎고 R
    await dbg(A, { action: 'hurtBld', tx: w0.tx, ty: w0.ty, hp: 20 }); await sleep(400);
    const hp0 = await A.evaluate(([tx, ty]) => { let h = -1; window.__game.room.state.buildings.forEach(b => { if (b.tx === tx && b.ty === ty) h = b.hp; }); return h; }, [w0.tx, w0.ty]);
    const wood0 = await A.evaluate(() => window.__game.room.state.wood);
    await A.evaluate(() => { window.__sent = []; const r = window.__game.room; const o = r.send.bind(r); r.send = (t, m) => { window.__sent.push([t, m]); return o(t, m); }; });
    await A.keyboard.press('r'); await sleep(500);
    const hp1 = await A.evaluate(([tx, ty]) => { let h = -1; window.__game.room.state.buildings.forEach(b => { if (b.tx === tx && b.ty === ty) { h = b.hp; window.__mx = b.maxHp; } }); return h; }, [w0.tx, w0.ty]);
    const wood1 = await A.evaluate(() => window.__game.room.state.wood);
    const sentR = await A.evaluate(([tx, ty]) => window.__sent.some(([t, m]) => t === 'repairBld' && m.tx === tx && m.ty === ty), [w0.tx, w0.ty]);
    check('R: 고른 건물 수리 (목재로, 건축봇이 먼저 조금 고쳤을 수 있음)', sentR && hp0 < 100 && hp1 > hp0 && wood1 < wood0, `체력 ${hp0}→${hp1} · 목재 ${wood0}→${wood1}`);
    // 건물이 맞았으니 알림이 기록됨 (hurtBld 도 체력이 깎인 것)
    const alerts = await A.evaluate(() => window.__game.game.scene.getScene('game').alerts.map(a => a.label));
    check('건물 체력이 깎이면 알림 위치로 기록', alerts.some(l => l.includes('공격받는 중')), alerts.join(' / '));

    // Tab: 같은 종류 건물 다음
    await A.keyboard.press('Tab'); await sleep(450);
    s = await scene();
    check('Tab: 같은 종류(나무 벽) 다음 건물을 고름 + 카메라 이동', s.ctx === 'building' && s.tile === `${w1.tx},${w1.ty}` && s.camFree, JSON.stringify({ tile: s.tile, camFree: s.camFree }));
    await A.keyboard.press('Tab'); await sleep(450);
    s = await scene();
    check('Tab 한 번 더: 처음 건물로 돌아옴', s.tile === `${w0.tx},${w0.ty}`, s.tile);

    // Ctrl+1 부대 지정 → Esc → 1 다시 고르기 → 1 두 번 카메라
    await A.keyboard.press('Control+1'); await sleep(200);
    const g1 = await A.evaluate(() => JSON.stringify([...window.__game.game.scene.getScene('game').groups]));
    check('Ctrl+1: 고른 건물을 부대 1로', g1.includes(`"tx":${w0.tx}`), g1);
    await A.keyboard.press('F2'); await sleep(300);
    s = await scene();
    check('F2: 카메라가 내 캐릭터로', !s.camFree && Math.hypot(s.camX - s.meX, s.camY - s.meY) < 40, `차이 ${Math.round(Math.hypot(s.camX - s.meX, s.camY - s.meY))}px`);
    await A.keyboard.press('Escape'); await sleep(200);
    s = await scene();
    check('Esc: 고르기 취소 → 내 캐릭터 버튼판', s.ctx === 'self' && s.cardCtx === 'self', s.ctx);
    const quick0 = await A.evaluate(() => window.__game.room.state.players.get(window.__game.room.sessionId).hp);
    await A.keyboard.press('1'); await sleep(250);
    s = await scene();
    check('1: 부대 1 다시 고르기 (빠른 칸 대신)', s.ctx === 'building' && s.tile === `${w0.tx},${w0.ty}`, JSON.stringify({ ctx: s.ctx, tile: s.tile }));
    // 멀리 가서 1 두 번 → 카메라가 건물로
    await dbg(A, { action: 'tp', x: me0.x + 700, y: me0.y + 300 }); await sleep(700);
    await A.keyboard.press('Escape'); await sleep(150);
    await A.keyboard.press('1'); await sleep(80); await A.keyboard.press('1'); await sleep(500);
    s = await scene();
    const wcx = (w0.tx + 0.5) * T, wcy = (w0.ty + 0.5) * T;
    check('1 두 번: 카메라가 부대 1 위치로 (멀리 있어도 고른 채)', s.camFree && Math.hypot(s.camX - wcx, s.camY - wcy) < 60 && s.tile === `${w0.tx},${w0.ty}`, `카메라-건물 ${Math.round(Math.hypot(s.camX - wcx, s.camY - wcy))}px · 나-건물 ${Math.round(Math.hypot(s.meX - wcx, s.meY - wcy))}px`);
    // 움직이면 카메라가 다시 따라옴
    await A.keyboard.down('d'); await sleep(450); await A.keyboard.up('d'); await sleep(600);
    s = await scene();
    check('WASD 로 움직이면 카메라가 내 캐릭터로 돌아옴 (이동은 그대로)', !s.camFree && Math.hypot(s.camX - s.meX, s.camY - s.meY) < 60, `차이 ${Math.round(Math.hypot(s.camX - s.meX, s.camY - s.meY))}px`);
    await A.keyboard.press('Escape'); await sleep(300);
    s = await scene();
    check('Esc 한 번: 건물 고르기만 풀림 (일시정지 아님)', s.ctx === 'self' && await A.evaluate(() => document.getElementById('pause-overlay')?.hidden !== false), s.ctx);

    // ── ④ Space: 마지막 알림 위치 ──
    await A.keyboard.press('Space'); await sleep(450);
    s = await scene();
    const toast = await A.evaluate(() => document.getElementById('toast')?.textContent || '');
    check('Space: 마지막 알림 위치(맞은 벽)로 카메라', s.camFree && Math.hypot(s.camX - wcx, s.camY - wcy) < 80, `카메라-벽 ${Math.round(Math.hypot(s.camX - wcx, s.camY - wcy))}px · ${toast}`);
    await A.screenshot({ path: OUT + 'space_alert.png' });
    await A.keyboard.press('F2'); await sleep(250);
    const dash0 = await A.evaluate(() => window.__game.room.state.players.get(window.__game.room.sessionId).dashCharges);
    await A.keyboard.press('Shift'); await sleep(350);
    const dash1 = await A.evaluate(() => window.__game.room.state.players.get(window.__game.room.sessionId).dashCharges);
    check('대시는 Shift', dash1 < dash0, `${dash0}→${dash1}`);

    // ── ⑤ 봇 클릭 → 봇 버튼판 · C · Ctrl+2 ──
    await A.waitForFunction(() => window.__game.room.state.bots.list.size >= 1, null, { timeout: 10000 }).catch(() => {});
    let botOk = false;
    for (let i = 0; i < 5 && !botOk; i++) {
      const b = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const [id, v] = [...g.botViews][0] || []; return v ? { id, x: v.container.x, y: v.container.y } : null; });
      if (!b) break;
      await dbg(A, { action: 'tp', x: b.x - 90, y: b.y }); await sleep(500);
      const b2 = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const [id, v] = [...g.botViews][0]; return { id, x: v.container.x, y: v.container.y }; });
      await clickWorld(b2.x, b2.y);
      s = await scene();
      botOk = s.ctx === 'bot';
    }
    check('봇 클릭 → 봇 버튼판', botOk && s.cardCtx === 'bot', JSON.stringify({ ctx: s.ctx, title: s.title }));
    await A.screenshot({ path: OUT + 'cmd_bot.png' });
    await A.keyboard.press('Control+2'); await sleep(150);
    const g2 = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); const x = g.groups.get('2'); return x && x.type; });
    check('Ctrl+2: 고른 봇을 부대 2로', g2 === 'bot', String(g2));
    await A.keyboard.press('c'); await sleep(400);
    s = await scene();
    check('봇을 골랐을 때 C: 봇 보기 (카메라)', s.camFree, '');
    await A.keyboard.press('Escape'); await sleep(150);
    s = await scene();
    check('Esc: 봇 고르기 취소', s.ctx === 'self', s.ctx);

    // ── ⑥ F10 게임 메뉴 · F12 사진 ──
    await A.keyboard.press('F10'); await sleep(300);
    const menu = await A.evaluate(() => { const m = document.getElementById('menu-tabs'); return m ? !m.hidden : null; });
    check('F10: 게임 메뉴 열림', menu === true, String(menu));
    await A.keyboard.press('Escape'); await sleep(200);
    const [dl] = await Promise.all([A.waitForEvent('download', { timeout: 8000 }).catch(() => null), A.keyboard.press('F12')]);
    check('F12: 화면 PNG 저장 (F10 에서 옮김)', !!dl && /^goodnight-critters-.*\.png$/.test(dl.suggestedFilename()), dl ? dl.suggestedFilename() : '없음');

    // ── ⑦ 도움말: 전체 단축키 표 ──
    const guide = await A.evaluate(() => { const g = document.getElementById('controls-guide'); g.hidden = false; const t = g.querySelector('.guide-keys')?.innerText || ''; return t; });
    check('도움말(조작법)에 전체 단축키 표', ['F2', 'Space', 'Ctrl + 숫자', 'F10', 'F12', '건물을 골랐을 때', 'B → '].every(k => guide.includes(k)), guide.slice(0, 120).replace(/\n/g, ' '));
    await A.screenshot({ path: OUT + 'help_keys.png' });
    await A.evaluate(() => (document.getElementById('controls-guide').hidden = true));

    // ── ⑧ 폰: 명령 버튼판 없음 (그대로) ──
    const pctx = await browser.newContext({ ...require('playwright').devices['iPhone 13'] });
    const P = await pctx.newPage();
    await P.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await P.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await P.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    const phone = await P.evaluate(() => { const c = document.getElementById('cmd-card'); return !c || getComputedStyle(c).display === 'none'; });
    check('폰: 명령 버튼판 안 보임 (폰 조작은 그대로)', phone);
    await pctx.close();
  } catch (e) {
    fails++; console.log('❌ 예외', e);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
  }
  console.log(fails ? `\n❌ 실패 ${fails}` : '\n✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
