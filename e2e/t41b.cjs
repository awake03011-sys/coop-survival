// 41단계: 히든 캐릭터 2 "상자 고양이" + 직업 선택 화면 줄이기
//   ① 데이터: 값은 데이터 파일 한곳 · 규칙 값 인코딩 (비밀 방법은 화면/문서에 안 씀)
//   ② 직업 선택 화면: 7칸이 스크롤 없이 한 화면 (PC·아이패드·폰 세로·작은 폰·폰 가로) · 터치는 눌러서 펼침 → 시작
//   ③ 해금: 혼자 · 기기 하나로 · 틀리면 안 열림 · 달토끼 비밀과 섞이지 않음 · 차원 열림 연출 (빨강 없음 · 번쩍임 적음 · 부드러운 화면 약하게)
//   ④ 방마다: 새 방은 다시 숨김 · 이어하기에서 유지
//   ⑤ 능력: 0.5배 LINEAR 그림 · 이게 뭐지? · 차원 발 내려찍기(지연 피해 + 기절) · 시점 비틀기(납작 + 받는 피해 +30% + 화면 기울기) · 옆으로 비켜서기 0.6초 무적
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3413, OUT = E2E.outDir('s41');
const W = require(E2E.ROOT + '/server/dist/shared/src/data/whisper.js');
const RULE = W.whisper2(), MOON = W.whisper();
const { CLASSES } = require(E2E.ROOT + '/server/dist/shared/src/data/classes.js');
const { dashClass } = require(E2E.ROOT + '/server/dist/shared/src/data/dash.js');
const WASD = { u: 'KeyW', d: 'KeyS', l: 'KeyA', r: 'KeyD' };
const ARROW = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' };
const FLIP = { u: 'd', d: 'u', l: 'r', r: 'l' };

function watchReveal() {
  window.__rv = { flashes: [], start: 0, curl: '' };
  const op = (css) => { const m = /opacity:\s*([\d.]+)/.exec(css || ''); return m ? parseFloat(m[1]) : 0; };
  const go = () => new MutationObserver((ms) => {
    for (const m of ms) {
      const t = m.target;
      if (m.type === 'attributes' && t.classList?.contains('hr-flash')) {
        const o = Math.max(op(m.oldValue), parseFloat(t.style.opacity || '0'));
        if (o > 0.1) window.__rv.flashes.push({ at: performance.now(), o, bg: t.style.background });
      }
      if (m.type === 'attributes' && t === document.body) for (const c of document.body.classList) if (c.startsWith('br-curl')) window.__rv.curl = c;
      for (const n of m.addedNodes || []) if (n.id === 'hidden-reveal') window.__rv.start = performance.now();
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['style', 'class'] });
  if (document.documentElement) go(); else document.addEventListener('DOMContentLoaded', go);
}

(async () => {
  // ══ ① 데이터 ══
  const B = CLASSES.boxcat;
  check('규칙 값 (데이터 파일 · 인코딩)', RULE.taps > 1 && RULE.tapMs > 0 && RULE.nextMs > 0 && RULE.steps.length >= 4 && RULE.steps.every(s => 'udlr'.includes(s)) && RULE.steps.join('') !== MOON.steps.join(''));
  const src = ['client/src/ui/classPicker.ts', 'server/src/rooms/GameRoom.ts', 'shared/src/data/whisper.ts', 'client/index.html', 'README.md'].map(f => fs.readFileSync(path.join(E2E.ROOT, f), 'utf8')).join('\n');
  check('코드·README 에 순서가 그대로 안 보임', !/urdlurdl|→\s*↓\s*←\s*↑|ArrowUp["',\s]+ArrowRight["',\s]+ArrowDown/.test(src));
  check('상자 고양이 데이터: 숨은 친구 · 펀치 20%/1초 · 이게 뭐지 1초',
    B && B.hidden && B.secret === 'box' && B.punch.dazeChance === 0.2 && B.punch.dazeMs === 1000 && B.puzzle.dazeMs === 1000);
  check('발 내려찍기: 0.8초 · 기절 1.5초 · 보스 절반 · 쿨 14초',
    B.skill.id === 'paw_stomp' && B.skill.delayMs === 800 && B.skill.stunMs === 1500 && B.skill.bossStunMs === 750 && B.skill.cooldownMs === 14000, JSON.stringify(B.skill));
  check('시점 비틀기: 3초 · 받는 피해 +30% · 쿨 25초',
    B.skill2.id === 'paper_tilt' && B.skill2.durationMs === 3000 && B.skill2.takenMul === 1.3 && B.skill2.cooldownMs === 25000, JSON.stringify(B.skill2));
  check('옆으로 비켜서기: 0.6초 무적', dashClass('boxcat').invulnMs === 600 && dashClass('boxcat').sidestep === true);
  check('달님 놀람 대사 (한 번)', /saidBox/.test(fs.readFileSync(path.join(E2E.ROOT, 'server/src/adventure/MoonBoss.ts'), 'utf8')));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts = {}, room = '', soft = false) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...ctxOpts });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((soft) => {
      localStorage.setItem('coop-survival.tutorialDone', '1');
      localStorage.setItem('coop-survival.settings', JSON.stringify({ softScreen: soft }));
    }, soft);
    await p.addInitScript(watchReveal);
    await p.goto(`http://localhost:${PORT}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(500);
    return p;
  };
  const dbg = (p, o) => p.evaluate((o) => window.__game.room.send('debug', o), o);
  const bits = (p) => p.evaluate(() => window.__game.room.state.hidden);
  const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { cls: m.cls, hp: m.maxHp }; });
  const pause = (p, on) => p.evaluate((on) => { const l = window.__game.game.loop; on ? l.sleep() : l.wake(); }, on);
  const tapSpot = async (p, sel, n, touch) => {
    await p.locator(sel).scrollIntoViewIfNeeded();
    const b = await p.locator(sel).boundingBox();
    await pause(p, true);
    for (let i = 0; i < n; i++) { const x = b.x + b.width / 2, y = b.y + b.height / 2; if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); await sleep(80); }
    await pause(p, false);
  };
  const keys = async (p, steps, map) => { for (const s of steps) { await p.keyboard.press(map[s]); await sleep(50); } };
  const swipes = async (p, steps) => {
    const cdp = await p.context().newCDPSession(p);
    const vp = p.viewportSize(); const cx = vp.width / 2, cy = vp.height / 2, L = W.WHISPER_SWIPE_PX * 2.5;
    for (const s of steps) {
      const [dx, dy] = { u: [0, -L], d: [0, L], l: [-L, 0], r: [L, 0] }[s];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - dx / 2, y: cy - dy / 2 }] });
      for (let k = 1; k <= 4; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - dx / 2 + dx * k / 4, y: cy - dy / 2 + dy * k / 4 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(60);
    }
    await cdp.detach();
  };
  const boxInfo = async (p) => {
    await p.evaluate(() => { window.__bx = null; if (!window.__bxHook) { window.__bxHook = 1; window.__game.room.onMessage('boxInfo', (e) => (window.__bx = e)); } });
    await dbg(p, { action: 'boxInfo' });
    await p.waitForFunction(() => window.__bx, null, { timeout: 5000 });
    return p.evaluate(() => window.__bx);
  };

  try {
    // ══ ② 직업 선택 화면 (7칸 · 스크롤 없음) ══
    const DEV = [
      ['PC', { viewport: { width: 1280, height: 800 } }],
      ['아이패드', { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }],
      ['폰 세로', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
      ['작은 폰', { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
      ['폰 가로', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
    ];
    for (const [name, opt] of DEV) {
      const p = await open(opt);
      await dbg(p, { action: 'hiddenOpen' }); await dbg(p, { action: 'hiddenOpen', k: 'box' });
      await sleep(700);
      const fit = await p.evaluate(() => {
        const card = document.querySelector('#class-modal .modal-card');
        const cs = [...document.querySelectorAll('#class-cards .class-card')];
        const vh = innerHeight;
        return { n: cs.length, scroll: card.scrollHeight > card.clientHeight + 1, inView: cs.every(c => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= vh && r.width > 0; }),
          short: cs.every(c => c.querySelector('.c-name') && c.querySelector('.c-short')), moreHidden: cs.every(c => !c.querySelector('.c-more') || getComputedStyle(c.querySelector('.c-more')).display === 'none') };
      });
      check(`${name}: 7칸 · 스크롤 없이 한 화면 · 아이콘·이름·한 줄 설명`, fit.n === 7 && !fit.scroll && fit.inView && fit.short && fit.moreHidden, JSON.stringify(fit));
      if (opt.hasTouch) {
        await p.locator('#class-cards .class-card[data-cls="boxcat"]').tap();
        await sleep(400);
        const o = await p.evaluate(() => { const d = document.getElementById('class-detail'); const g = d.querySelector('.cd-go'); const r = g?.getBoundingClientRect(); return { open: !!document.querySelector('#class-cards .class-card.open[data-cls="boxcat"]') && !d.hidden && !!g, txt: d.innerText, go: !!g && r.bottom <= innerHeight && r.top >= 0 }; });
        const c1 = await me(p);
        check(`${name}: 한 번 누르면 자세한 설명 펼침 (아직 안 고름)`, o.open && /시점 비틀기/.test(o.txt) && o.go && c1.cls !== 'boxcat', JSON.stringify({ ...o, txt: undefined, cls: c1.cls }));
        await p.screenshot({ path: `${OUT}t41_picker_${name.replace(/ /g, '')}.png` });
        await p.locator('#class-detail .cd-go').tap();
        await sleep(700);
        check(`${name}: "이 친구로 시작" → 고름`, (await me(p)).cls === 'boxcat');
      } else {
        await p.hover('#class-cards .class-card[data-cls="hunter"]'); await sleep(200);
        const t = await p.evaluate(() => document.getElementById('class-detail').innerText);
        check('PC: 올리면 자세한 설명', /사냥꾼/.test(t));
        await p.screenshot({ path: `${OUT}t41_picker_PC.png` });
        await p.click('#class-cards .class-card[data-cls="boxcat"]'); await sleep(700);
        check('PC: 누르면 바로 고름', (await me(p)).cls === 'boxcat');
      }
      await p.context().close();
    }

    // ══ ③ 해금 ══
    // PC: 틀린 순서 · 달토끼 순서 · 달토끼 자리 → 안 열림
    const X = await open();
    check('처음엔 상자 고양이 칸 없음', !(await X.evaluate(() => !!document.querySelector('.class-card[data-cls="boxcat"]'))));
    await tapSpot(X, '#class-critters', RULE.taps, false);
    await keys(X, RULE.steps.map((s, i) => i === RULE.steps.length - 1 ? FLIP[s] : s), WASD);
    await sleep(900);
    check('틀린 방향 → 안 열림', (await bits(X)) === 0);
    await sleep(RULE.nextMs / 1000 > 0 ? 300 : 0);
    await tapSpot(X, '#class-critters', RULE.taps, false);
    await keys(X, MOON.steps, ARROW);
    await sleep(900);
    check('다른 친구 순서 → 안 열림', (await bits(X)) === 0, String(await bits(X)));
    await tapSpot(X, '#class-moon', MOON.taps, false);
    await keys(X, RULE.steps, ARROW);
    await sleep(900);
    check('다른 자리 + 이 순서 → 안 열림', (await bits(X)) === 0, String(await bits(X)));
    await tapSpot(X, '#class-critters', Math.max(1, RULE.taps - 2), false);
    await keys(X, RULE.steps, ARROW);
    await sleep(900);
    check('누른 횟수 모자람 → 안 열림', (await bits(X)) === 0);
    await X.context().close();

    // PC 혼자: 맞게 (WASD) → 열림 + 연출
    const A = await open();
    const code = await A.evaluate(() => window.__game.room.roomId);
    await tapSpot(A, '#class-critters', RULE.taps, false);
    await keys(A, RULE.steps, WASD);
    await sleep(1300);
    check('PC 혼자: 열림 (상자 고양이만)', (await bits(A)) === 2, String(await bits(A)));
    await A.screenshot({ path: `${OUT}t41_reveal_fall.png` });
    await sleep(1800);
    const rv = await A.evaluate(() => {
      const root = document.getElementById('hidden-reveal');
      const html = root ? root.innerHTML : '';
      return { root: !!root, box: root?.classList.contains('box-reveal'), txt: root?.innerText || '', art: !!root?.querySelector('.br-art'), huh: !!root?.querySelector('.br-huh.show'),
        landed: !!root?.querySelector('.br-stage.landed'), red: /#f00\b|#ff0000|rgb\(255,\s*0,\s*0\)|\bred\b/i.test(html), flashes: window.__rv.flashes, curl: window.__rv.curl };
    });
    check('연출: 차원 열림 · 착지 · "?" · 큰 글씨 · 작은 글씨', rv.root && rv.box && rv.art && rv.huh && rv.landed && /히든 캐릭터 해금! 상자 고양이/.test(rv.txt) && /어\? 여기 왜 다 납작해\?/.test(rv.txt), JSON.stringify({ ...rv, txt: rv.txt.slice(0, 60) }));
    check('연출: 종이처럼 말림', rv.curl === 'br-curl');
    const fl = rv.flashes;
    const perSec = fl.length ? Math.max(...fl.map(f => fl.filter(g => g.at >= f.at && g.at < f.at + 1000).length)) : 0;
    check('연출: 빨강 없음 · 번쩍임 1초에 2번 이하', !rv.red && perSec <= 2 && fl.every(f => !/255,\s*0,\s*0|#f00/i.test(f.bg)), `번쩍임 ${fl.length}회`);
    await A.screenshot({ path: `${OUT}t41_reveal_title.png` });
    await sleep(3500);
    check('연출 뒤 직업 칸에 상자 고양이', await A.evaluate(() => !!document.querySelector('#class-cards .class-card[data-cls="boxcat"]')));

    // 이어하기 저장
    await dbg(A, { action: 'saveNow' }); await sleep(1500);
    const f = path.join(E2E.outDir(`saves_${PORT}`), `${code}.save.json`);
    let saved = null;
    if (fs.existsSync(f)) { const t = fs.readFileSync(f, 'utf8'); saved = JSON.parse(t.startsWith('z1:') ? zlib.inflateRawSync(Buffer.from(t.slice(3), 'base64')).toString('utf8') : t); }
    check('이어하기 저장: 상자 고양이 해금 기록', saved && saved.hidden2 === true && !saved.hidden, JSON.stringify(saved && { h: saved.hidden, h2: saved.hidden2 }));

    // 새 방은 다시 숨김
    const N = await open();
    await N.evaluate(() => { window.__ce = []; window.__game.room.onMessage('classError', (e) => window.__ce.push(e.reason)); window.__game.room.send('chooseClass', { cls: 'boxcat' }); });
    await sleep(600);
    const nn = await N.evaluate(() => ({ h: window.__game.room.state.hidden, card: !!document.querySelector('.class-card[data-cls="boxcat"]'), err: window.__ce }));
    check('새 방: 다시 숨김 · 못 고름', nn.h === 0 && !nn.card && nn.err.some(r => /만나지 못한/.test(r)) && (await me(N)).cls !== 'boxcat', JSON.stringify(nn));
    await N.context().close();

    // 이어하기: 모두 나간 뒤 같은 코드 → 유지
    await A.context().close();
    await sleep(1500);
    const R = await open({}, code);
    await sleep(500);
    check('이어하기: 같은 판이면 해금 유지', (await R.evaluate(() => window.__game.room.roomId)) === code && ((await bits(R)) & 2) !== 0 && await R.evaluate(() => !!document.querySelector('.class-card[data-cls="boxcat"]')));
    await R.context().close();

    // 아이패드 혼자 (탭 + 스와이프) · 부드러운 화면이면 약하게
    const T = await open({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }, '', true);
    await tapSpot(T, '#class-critters', RULE.taps, true);
    await pause(T, true); await swipes(T, RULE.steps); await pause(T, false);
    await sleep(1600);
    const tr = await T.evaluate(() => ({ h: window.__game.room.state.hidden, fl: window.__rv.flashes.map(f => f.o), curl: window.__rv.curl }));
    check('아이패드 혼자 (탭 + 스와이프): 열림', tr.h === 2, JSON.stringify(tr));
    check('부드러운 화면: 약한 말림 · 약한 번쩍임', tr.curl === 'br-curl-soft' && tr.fl.every(o => o <= 0.3), JSON.stringify(tr));
    await T.context().close();

    // ══ ⑤ 능력 ══
    const P = await open();
    await dbg(P, { action: 'hiddenOpen', k: 'box' }); await sleep(800);
    await P.click('#class-cards .class-card[data-cls="boxcat"]'); await sleep(800);
    const m0 = await me(P);
    const look = await P.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'); const v = g.localView;
      // 실제 WebGL 텍스처의 확대 필터 (LINEAR 9729 · NEAREST 9728)
      const gl = g.renderer.gl;
      const mag = (key) => { const src = g.textures.get(key).source[0]; const prev = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, src.glTexture.webGLTexture); const f = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER); gl.bindTexture(gl.TEXTURE_2D, prev); return f === gl.LINEAR ? 'LINEAR' : f === gl.NEAREST ? 'NEAREST' : f; };
      return { key: v.spriteKey, filter: mag('boxcat_walk'), bunny: mag('moonbunny_walk'), art: mag('stomp_paw'), sx: v.body?.scaleX ?? null, w: v.body?.width ?? null };
    });
    check('상자 고양이로 시작 · 체력 +30', m0.cls === 'boxcat' && m0.hp === 130, JSON.stringify(m0));
    check('그림: 3D 그림은 LINEAR (47단계부터 달토끼 새 그림도 LINEAR) · 0.5배', look.key === 'boxcat' && look.filter === 'LINEAR' && look.art === 'LINEAR' && look.bunny === 'LINEAR' && (look.w == null || look.w === 112), JSON.stringify(look));
    await P.evaluate(() => { window.__huh = []; window.__game.room.onMessage('huh', (e) => window.__huh.push(e)); });
    await dbg(P, { action: 'god' });
    for (let i = 0; i < 5; i++) await dbg(P, { action: 'spawn', kind: 'zombie', dx: 150 + (i % 3) * 30, dy: -30 + Math.floor(i / 3) * 60 });
    await sleep(1500);
    const bi1 = await boxInfo(P);
    const huh = await P.evaluate(() => window.__huh);
    check('이게 뭐지?: 다가온 적 머리 위 "?" · 1초 멍해짐', huh.some(e => e.first && e.ids.length > 0) && bi1.mons.some(m => m.puzzled), JSON.stringify({ huh: huh.length, puzzled: bi1.mons.filter(m => m.puzzled).length }));
    await sleep(1200);
    await dbg(P, { action: 'spawn', kind: 'zombie', dx: 160, dy: 0 }); // 한 번만: 이미 본 적은 다시 안 멍해짐
    await sleep(700);
    const bi1b = await boxInfo(P);
    check('이게 뭐지?: 적마다 한 번만', bi1.mons.filter(m => m.puzzled).every(m => (bi1b.mons.find(n => n.id === m.id)?.stun ?? 0) === 0), JSON.stringify(bi1b.mons.map(m => m.stun)));

    // 발 내려찍기: 그림자 0.8초 → 피해 + 기절 1.5초
    // 적이 몰려 있는 가운데를 마우스로 겨눔 (사거리 안)
    const c = await P.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'); const cam = g.cameras.main; const me = g.localView.container;
      let sx = 0, sy = 0, n = 0; window.__game.room.state.monsters.forEach(m => { sx += m.x; sy += m.y; n++; });
      const wx = n ? sx / n : me.x + 150, wy = n ? sy / n : me.y;
      return { x: (wx - cam.worldView.x) * cam.zoom, y: (wy - cam.worldView.y) * cam.zoom };
    });
    await P.mouse.move(c.x, c.y); await sleep(150);
    const hp0 = (await boxInfo(P)).mons.map(m => m.hp);
    await P.keyboard.press('KeyQ');
    await sleep(350);
    const mid = await boxInfo(P);
    await P.screenshot({ path: `${OUT}t41_stomp_shadow.png` });
    check('발 내려찍기: 그림자 동안은 아직 피해 없음', mid.mons.every((m, i) => m.hp === hp0[i]), JSON.stringify(mid.mons.map(m => m.hp)));
    await sleep(700);
    const aft = await boxInfo(P);
    const hitN = aft.mons.filter((m, i) => m.hp < hp0[i]).length;
    check('발 내려찍기: "쿵" → 넓은 범위 큰 피해 + 기절', hitN >= 3 && aft.mons.filter(m => m.stun > 200).length >= 3 && aft.mons.every(m => m.stun <= 1500), JSON.stringify(aft.mons.map(m => `${m.hp}/${m.stun}`)));
    await P.screenshot({ path: `${OUT}t41_stomp_land.png` });
    await sleep(1600);

    // 시점 비틀기: 납작 · 받는 피해 +30% · 화면 기울기
    await P.keyboard.press('KeyX');
    await sleep(500);
    const tl = await boxInfo(P);
    const tilt = await P.evaluate(() => ({ on: document.body.classList.contains('paper-tilt'), t: getComputedStyle(document.querySelector('#game canvas')).transform }));
    check('시점 비틀기: 주변 적 납작 · 받는 피해 ×1.3 · 못 움직임', tl.mons.filter(m => m.paper > 2000 && m.mul === 1.3 && m.stun > 2000).length >= 3, JSON.stringify(tl.mons.map(m => `${m.paper}/${m.mul}`)));
    check('시점 비틀기: 화면이 3D 로 기울어짐', tilt.on && tilt.t !== 'none', tilt.t);
    await P.screenshot({ path: `${OUT}t41_tilt.png` });
    await sleep(3300);
    check('시점 비틀기: 3초 뒤 원래대로', !(await P.evaluate(() => document.body.classList.contains('paper-tilt'))));

    // 옆으로 비켜서기: 0.6초 무적
    await P.keyboard.press('Space'); await sleep(60);
    const dv = await boxInfo(P);
    check('옆으로 비켜서기: 0.6초 무적', dv.dashInvuln > 300 && dv.dashInvuln <= 600, String(dv.dashInvuln));
    await P.context().close();

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('예외 없이 끝남', false, e.stack);
  }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
