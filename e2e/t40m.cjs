// 40단계: 휴대폰 화면 정리 — 한 줄 정보 · 방 코드는 대기/메뉴에서만 · 오른쪽 위 아이콘 · 미니맵 22% · 부채꼴 버튼 ·
// 왼쪽 채팅/이모티콘 · 떠다니는 조이스틱(설정) · UI 크기 슬라이더 · 게임 화면 70% 이상 · PC 는 그대로
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3402), OUT = E2E.outDir('s40');
const touch = { isMobile: true, hasTouch: true, deviceScaleFactor: 1 };

// 게임 화면이 보이는 비율 (UI 가 덮는 칸: 보이는 요소 중 배경·테두리·글자·그림이 있는 것의 사각형 합, 4px 격자)
const visiblePct = (p) => p.evaluate(() => {
  const W = innerWidth, H = innerHeight, G = 4, cols = Math.ceil(W / G), rows = Math.ceil(H / G);
  const cover = new Uint8Array(cols * rows);
  for (const el of document.body.querySelectorAll('*')) {
    if (el.tagName === 'CANVAS' && !el.id) continue;
    if (el.closest('#game')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.width * r.height > W * H * 0.6) continue;
    const cs = getComputedStyle(el);
    const bg = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
    const img = cs.backgroundImage !== 'none' || el.tagName === 'IMG' || el.tagName === 'CANVAS';
    const border = parseFloat(cs.borderTopWidth) > 0 && cs.borderTopColor !== 'rgba(0, 0, 0, 0)';
    const text = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!bg && !img && !border && !text) continue;
    let a = el, hidden = false;
    while (a && a !== document.documentElement) { const c = getComputedStyle(a); if (c.display === 'none' || c.visibility === 'hidden' || parseFloat(c.opacity) < 0.05) { hidden = true; break; } a = a.parentElement; }
    if (hidden) continue;
    for (let y = Math.max(0, Math.floor(r.top / G)); y < Math.min(rows, Math.ceil(r.bottom / G)); y++)
      for (let x = Math.max(0, Math.floor(r.left / G)); x < Math.min(cols, Math.ceil(r.right / G)); x++) cover[y * cols + x] = 1;
  }
  let n = 0; for (const v of cover) n += v;
  return Math.round((1 - n / cover.length) * 1000) / 10;
});
const shown = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, sel);
const rect = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; }, sel);
const hit = (a, b) => a && b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
// 오른쪽 아래 버튼들 (보이는 것만)
const fanRects = (p) => p.evaluate(() => ['btn-action', 'btn-skill', 'btn-dash', 'btn-interact', 'btn-skill2', 'btn-build'].map(id => {
  const e = document.getElementById(id); if (!e) return null;
  const r = e.getBoundingClientRect(); if (r.width < 1 || getComputedStyle(e).display === 'none') return null;
  return { id, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height };
}).filter(Boolean));

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts) => {
    const ctx = await browser.newContext(ctxOpts);
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(700);
    return p;
  };
  const pick = async (p) => { await p.evaluate(() => window.__game.room.send('chooseClass', { cls: 'warrior' })); await sleep(1500); };
  const fanCheck = async (p, label) => {
    const fr = await fanRects(p);
    const overlaps = [];
    for (let i = 0; i < fr.length; i++) for (let j = i + 1; j < fr.length; j++) if (hit(fr[i], fr[j])) overlaps.push(`${fr[i].id}/${fr[j].id}`);
    check(`${label}: 오른쪽 아래 버튼 ${fr.length}개 서로 안 겹침`, fr.length >= 5 && overlaps.length === 0, overlaps.join(' '));
    const small = fr.filter(r => Math.min(r.w, r.h) < 44);
    check(`${label}: 버튼 모두 44px 이상`, small.length === 0, fr.map(r => `${r.id.replace('btn-', '')}=${Math.round(r.w)}`).join(' '));
    const inView = fr.every(r => r.l >= 0 && r.t >= 0 && r.r <= p.viewportSize().width + 0.5 && r.b <= p.viewportSize().height + 0.5);
    check(`${label}: 버튼이 화면 안`, inView);
    return fr;
  };

  try {
    // ── 폰 세로 390×844 ──
    const P = await open({ viewport: { width: 390, height: 844 }, ...touch });
    // 직업 선택(대기) 화면: 방 코드 · 초대 링크 · 준비 줄이 직업 창 안에
    check('직업 고르는 화면: 방 코드 줄이 직업 창 안에 보임', await P.evaluate(() => !!document.querySelector('#class-modal #room-strip')) && await shown(P, '#room-strip'));
    const code = await P.evaluate(() => document.querySelector('#room-strip .rs-code b')?.textContent);
    check('방 코드 줄에 이 방 코드', code === await P.evaluate(() => window.__game.room.roomId), code);
    check('방 코드 줄에 초대 링크 복사 버튼', await shown(P, '#room-strip .rs-copy'));
    await P.screenshot({ path: OUT + 't40m_picker_phone.png' });
    await pick(P);
    check('게임 화면: 방 코드 줄 없음', !(await P.evaluate(() => !!document.getElementById('room-strip')?.isConnected)));
    check('게임 화면: 위쪽 정보창의 방 코드 · 링크 복사 · 준비 버튼 안 보임', !(await shown(P, '#copy-link')) && !(await shown(P, '#btn-ready-night')) && !(await shown(P, '#hud')));

    // 한 줄 정보
    const mini = await rect(P, '#hud-mini');
    check('한 줄 정보 보임 (한 줄 높이)', mini && mini.h <= 32 && mini.t < 20, mini ? `h=${mini.h}` : '');
    const miniTxt = await P.evaluate(() => document.getElementById('hud-mini').textContent);
    check('한 줄 정보: 날짜·시간 · 끝판왕까지 남은 날', /일차/.test(miniTxt) && /\d+일/.test(miniTxt.replace(/\d+일차/, '')), miniTxt);
    const resIds = await P.evaluate(() => [...document.querySelectorAll('#hud-mini .hm-res')].map(e => e.dataset.res));
    check('한 줄 정보: 자원 4개 (나무 · 돌 · 식량 + 가장 부족한 것)', resIds.length === 4 && resIds.slice(0, 3).join() === 'wood,stone,food', resIds.join());
    await P.click('#hud-mini'); await sleep(300);
    check('한 줄을 누르면 전체 정보 펼침', await shown(P, '#hud') && await P.evaluate(() => document.body.classList.contains('hud-open')));
    await P.screenshot({ path: OUT + 't40m_hudopen_phone.png' });
    await P.click('#hud-mini'); await sleep(300);
    check('다시 누르면 접힘', !(await shown(P, '#hud')));
    await P.click('#hud-mini'); await sleep(2500);
    check('펼치고 2.5초: 아직 펼쳐짐', await shown(P, '#hud'));
    await sleep(900);
    check('3초 뒤 저절로 접힘', !(await shown(P, '#hud')));

    // 상태 줄 · 오른쪽 위 아이콘
    const hp = await rect(P, '#hp');
    check('상태 줄(레벨·체력·배고픔·경험치) 작은 묶음', hp && hp.h <= 44 && hp.w <= 200 && hp.t < 60, hp ? `${Math.round(hp.w)}×${Math.round(hp.h)}` : '');
    const corner = await P.evaluate(() => [...document.querySelectorAll('#corner-icons > button')].map(b => b.id));
    check('오른쪽 위 아이콘 묶음: 메뉴 · 일시정지 · 모자 · 설정', ['btn-menu', 'btn-pause', 'btn-collection', 'btn-settings'].every(id => corner.includes(id)), corner.join());
    const cr = await rect(P, '#corner-icons');
    check('아이콘 묶음은 오른쪽 위 구석', cr && cr.r >= 380 && cr.t < 60, cr ? `r=${cr.r} t=${cr.t}` : '');
    check('아이콘 묶음 · 상태 줄 · 한 줄 정보 안 겹침', !hit(cr, hp) && !hit(cr, mini) && !hit(hp, mini));

    // 미니맵
    const mm = await rect(P, '#minimap');
    check('미니맵 화면 너비의 약 22%', mm && mm.w / 390 > 0.18 && mm.w / 390 < 0.26, mm ? `${Math.round(mm.w / 390 * 100)}%` : '');
    check('미니맵이 아이콘 묶음과 안 겹침', !hit(mm, cr));
    await P.tap('#minimap'); await sleep(400);
    const mmBig = await rect(P, '#minimap');
    check('미니맵을 누르면 크게', mmBig && mmBig.w > 300, mmBig ? `${Math.round(mmBig.w)}px` : '');
    await P.tap('#minimap'); await sleep(400);
    check('다시 누르면 작게', (await rect(P, '#minimap')).w < 120);
    check('배치도 버튼은 게임 화면에 없음 (메뉴 안)', !(await shown(P, '.party-bp')) && !(await shown(P, '#party-list')));

    // 오른쪽 아래 부채꼴
    const fan = await fanCheck(P, '폰 세로');
    const act = fan.find(r => r.id === 'btn-action');
    check('공격 버튼이 가장 오른쪽 아래', act && fan.every(r => r.r <= act.r + 0.5 && r.b <= act.b + 0.5));

    // 왼쪽: 채팅 · 이모티콘 · 빠른 칸
    const chat = await rect(P, '#btn-chat'), emo = await rect(P, '#btn-emote');
    check('채팅 · 이모티콘 버튼 왼쪽 가장자리에 세로로', chat && emo && chat.l < 20 && emo.l < 20 && Math.abs(chat.l - emo.l) < 2 && !hit(chat, emo), `chat ${Math.round(chat?.w)}px`);
    check('채팅 · 이모티콘 44px 이상', chat.w >= 44 && emo.w >= 44);
    const slots = await P.evaluate(() => [...document.querySelectorAll('#quickbar .quick-slot')].map(e => Math.round(e.getBoundingClientRect().width)));
    check('빠른 칸 44px 이상', slots.length > 0 && slots.every(w => w >= 44), slots.join());
    const qb = await rect(P, '#quickbar');
    check('빠른 칸이 채팅/이모티콘 · 부채꼴 버튼과 안 겹침', !hit(qb, chat) && !hit(qb, emo) && fan.every(r => !hit(qb, r)));

    // 메뉴: 오른쪽 위 ☰ 로 열고, 안에 방 코드 줄 · 배치도 탭
    await P.tap('#btn-menu'); await sleep(600);
    check('☰ 메뉴 열림', await P.evaluate(() => !document.getElementById('menu-tabs')?.hidden));
    check('메뉴 안에 방 코드 · 초대 링크 줄', await P.evaluate(() => !!document.querySelector('#menu-tabs #room-strip')) && await shown(P, '#room-strip .rs-copy'));
    check('메뉴 안에 📐 배치도 탭', await P.evaluate(() => [...document.querySelectorAll('#menu-tabs button')].some(b => /배치도/.test(b.textContent))));
    await P.screenshot({ path: OUT + 't40m_menu_phone.png' });
    await P.tap('#menu-tabs .menu-close');
    await sleep(500);

    const pct = await visiblePct(P);
    check('폰 세로: 게임 화면 70% 이상 보임', pct >= 70, `${pct}%`);
    await P.screenshot({ path: OUT + 't40m_phone.png' });

    // 떠다니는 조이스틱 (설정)
    check('설정에 떠다니는 조이스틱 칸 (폰)', await P.evaluate(() => { const e = document.getElementById('set-floatstick'); return !!e && e.closest('label').getClientRects().length >= 0; }));
    const cdp = await P.context().newCDPSession(P);
    const drag = async (x0, y0, x1, y1) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] }); await sleep(80);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1, y: y1, id: 1 }] }); await sleep(120);
      const st = await P.evaluate(() => { const j = window.__game.game.scene.getScene('game').joystick; return { bx: j.base.x, by: j.base.y, vx: j.vector.x, vy: j.vector.y }; });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120);
      return st;
    };
    const fixed = await drag(200, 420, 250, 420);
    check('고정 조이스틱(기본): 화면 가운데를 끌어도 움직이지 않음', Math.abs(fixed.vx) < 0.01, JSON.stringify(fixed));
    const fixed2 = await drag(72, 844 - 72, 120, 844 - 72);
    check('고정 조이스틱: 왼쪽 아래를 끌면 움직임', fixed2.vx > 0.5, JSON.stringify(fixed2));
    await P.tap('#btn-settings'); await sleep(500);
    check('설정 창에 떠다니는 조이스틱 칸 보임', await shown(P, '#set-floatstick'));
    await P.tap('#set-floatstick'); await sleep(200);
    check('설정 저장', await P.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.settings') || '{}').floatStick === true));
    // UI 크기 슬라이더 (30단계): 값이 바뀌면 --ui-scale 따라감
    const before = await P.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ui-scale').trim());
    await P.evaluate(() => { const s = document.getElementById('set-uiscale'); s.value = '100'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
    await sleep(300);
    const after = await P.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ui-scale').trim());
    check('UI 크기 슬라이더: 100% 로 바꾸면 --ui-scale 1', parseFloat(after) === 1 && before !== after, `${before} → ${after}`);
    const mini100 = await rect(P, '#hud-mini');
    check('UI 크기 100% 에서도 한 줄 정보 그대로', mini100 && mini100.h <= 32);
    await P.evaluate(() => { const s = document.getElementById('set-uiscale'); s.value = '70'; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
    await P.tap('#settings-close');
    await sleep(400);
    const fl = await drag(250, 400, 300, 400);
    check('떠다니는 조이스틱: 누른 자리에 생기고 움직임', Math.abs(fl.bx - 250) < 3 && Math.abs(fl.by - 400) < 3 && fl.vx > 0.5, JSON.stringify(fl));
    await P.context().close();

    // ── 작은 폰 · 가로 · 아이패드 ──
    const DEV = [
      ['작은 폰 360×740', { viewport: { width: 360, height: 740 }, ...touch }, 'small'],
      ['폰 가로 844×390', { viewport: { width: 844, height: 390 }, ...touch }, 'land'],
      ['아이패드', { ...devices['iPad (gen 7)'], deviceScaleFactor: 1 }, 'ipad'],
    ];
    for (const [label, opts, key] of DEV) {
      const p = await open(opts);
      await pick(p);
      const fr = await fanCheck(p, label);
      const m = await rect(p, '#minimap'), c = await rect(p, '#corner-icons'), h = await rect(p, '#hp'), mi = await rect(p, '#hud-mini');
      check(`${label}: 미니맵 · 아이콘 · 상태 줄 · 한 줄 정보 서로 안 겹침`, !hit(m, c) && !hit(c, h) && !hit(c, mi) && !hit(h, mi) && !hit(m, mi), JSON.stringify({ m, c }).slice(0, 0));
      check(`${label}: 미니맵이 오른쪽 아래 버튼과 안 겹침`, fr.every(r => !hit(m, r)));
      const q = await rect(p, '#quickbar'), ch = await rect(p, '#btn-chat'), em = await rect(p, '#btn-emote');
      check(`${label}: 빠른 칸 · 채팅 · 이모티콘이 버튼들과 안 겹침`, fr.every(r => !hit(q, r) && !hit(ch, r) && !hit(em, r)) && !hit(q, ch) && !hit(q, em),
        [...fr.filter(r => hit(q, r) || hit(ch, r) || hit(em, r)).map(r => r.id), JSON.stringify({ q, ch, em })].join(' '));
      const pv = await visiblePct(p);
      check(`${label}: 게임 화면 70% 이상 보임`, pv >= 70, `${pv}%`);
      await p.screenshot({ path: OUT + `t40m_${key}.png` });
      await p.context().close();
    }

    // ── PC: 그대로 ──
    const C = await open({ viewport: { width: 1280, height: 820 } });
    await pick(C);
    check('PC: 한 줄 정보 · 아이콘 묶음 없음', !(await shown(C, '#hud-mini')) && !(await C.evaluate(() => !!document.getElementById('corner-icons'))));
    check('PC: 위쪽 정보창 · 방 코드 · 링크 복사 그대로', await shown(C, '#hud') && await shown(C, '#copy-link'));
    check('PC: 메뉴 · 설정 버튼은 원래 자리', await C.evaluate(() => ['btn-menu', 'btn-settings'].every(id => document.getElementById(id)?.parentElement?.id !== 'corner-icons')));
    check('PC: 파티 목록 보임', await shown(C, '#party-list'));
    await C.screenshot({ path: OUT + 't40m_pc.png' });
    await C.context().close();

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('예외 없이 끝남', false, e.stack);
  }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
