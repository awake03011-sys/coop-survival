// 41단계: 히든 캐릭터 2 "상자 고양이" + 직업 선택 화면 줄이기
//   ① 데이터: 값은 데이터 파일 한곳 · 규칙 값 인코딩 (비밀 방법은 화면/문서에 안 씀)
//   ② 직업 선택 화면: 7칸이 스크롤 없이 한 화면 (PC·아이패드·폰 세로·작은 폰·폰 가로) · 터치는 눌러서 펼침 → 시작
//   ③ 해금 (55-8단계부터 업적): 처음엔 "?" 칸 · 못 고름 → 스킬 100번 업적 → 차원 열림 연출 (빨강 없음 · 번쩍임 적음 · 부드러운 화면 약하게)
//   ⑤ 능력: 0.5배 LINEAR 그림 · 이게 뭐지? · 차원 발 내려찍기(지연 피해 + 기절) · 시점 비틀기(납작 + 받는 피해 +30% + 화면 기울기) · 옆으로 비켜서기 0.6초 무적
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3413), OUT = E2E.outDir('s41');
const { CLASSES } = require(E2E.ROOT + '/server/dist/shared/src/data/classes.js');
const { dashClass } = require(E2E.ROOT + '/server/dist/shared/src/data/dash.js');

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
  check('상자 고양이 데이터: 숨은 친구 · 펀치 20%/1초 · 이게 뭐지 1초',
    B && B.hidden && B.secret === 'box' && B.punch.dazeChance === 0.2 && B.punch.dazeMs === 1000 && B.puzzle.dazeMs === 1000);
  check('발 내려찍기: 0.8초 · 기절 1.5초 · 보스 절반 · 쿨 14초',
    B.skill.id === 'paw_stomp' && B.skill.delayMs === 800 && B.skill.stunMs === 1500 && B.skill.bossStunMs === 750 && B.skill.cooldownMs === 14000, JSON.stringify(B.skill));
  check('시점 비틀기(61단계 궁극기): 3초 · 받는 피해 +30% · 쿨 25초',
    B.ult.id === 'paper_tilt' && B.ult.durationMs === 3000 && B.ult.takenMul === 1.3 && B.ult.cooldownMs === 25000, JSON.stringify(B.ult));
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
  const bits = (p) => p.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).unlocked; });
  const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { cls: m.cls, hp: m.maxHp }; });
  const boxInfo = async (p) => {
    await p.evaluate(() => { window.__bx = null; if (!window.__bxHook) { window.__bxHook = 1; window.__game.room.onMessage('boxInfo', (e) => (window.__bx = e)); } });
    await dbg(p, { action: 'boxInfo' });
    await p.waitForFunction(() => window.__bx, null, { timeout: 5000 });
    return p.evaluate(() => window.__bx);
  };

  try {
    // ══ ② 직업 선택 화면 (55-8단계: 잠긴 "?" 칸까지 늘 9칸 · 스크롤 없음) ══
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
      check(`${name}: 9칸 · 스크롤 없이 한 화면 · 아이콘·이름·한 줄 설명`, fit.n === 9 && !fit.scroll && fit.inView && fit.short && fit.moreHidden, JSON.stringify(fit));
      if (opt.hasTouch) {
        await p.locator('#class-cards .class-card[data-cls="boxcat"]').tap();
        await sleep(400);
        const o = await p.evaluate(() => { const d = document.getElementById('class-detail'); const g = d.querySelector('.cd-go'); const r = g?.getBoundingClientRect(); return { open: !!document.querySelector('#class-cards .class-card.open[data-cls="boxcat"]') && !d.hidden && !!g, txt: d.innerText, go: !!g && r.bottom <= innerHeight && r.top >= 0 }; });
        const c1 = await me(p);
        check(`${name}: 한 번 누르면 자세한 설명 펼침 (아직 안 고름)`, o.open && /시점 비틀기/.test(o.txt) && o.go && c1.cls !== 'boxcat', JSON.stringify({ ...o, txt: undefined, cls: c1.cls }));
        await p.screenshot({ path: `${OUT}t41_picker_${name.replace(/ /g, '')}.png` });
        await E2E.confirmPick(p);
        await sleep(700);
        check(`${name}: "이 친구로 시작" → 고름`, (await me(p)).cls === 'boxcat');
      } else {
        await p.hover('#class-cards .class-card[data-cls="hunter"]'); await sleep(200);
        const t = await p.evaluate(() => document.getElementById('class-detail').innerText);
        check('PC: 올리면 자세한 설명', /사냥꾼/.test(t));
        await p.screenshot({ path: `${OUT}t41_picker_PC.png` });
        await p.click('#class-cards .class-card[data-cls="boxcat"]'); await E2E.confirmPick(p); await sleep(700);
        check('PC: 누르고 [▶ 시작] → 고름', (await me(p)).cls === 'boxcat');
      }
      await p.context().close();
    }

    // ══ ③ 해금 (55-8단계: 업적) ══
    const X = await open();
    const lk = await X.evaluate(() => { const c = document.querySelector('.class-card[data-cls="boxcat"]'); return { locked: !!c?.classList.contains('locked'), q: c?.innerText || '' }; });
    await X.evaluate(() => { window.__ce = []; window.__game.room.onMessage('classError', (e) => window.__ce.push(e.reason)); window.__game.room.send('chooseClass', { cls: 'boxcat' }); });
    await sleep(600);
    const ce = await X.evaluate(() => window.__ce);
    check('처음엔 "?" 칸 · 못 고름', lk.locked && /\?/.test(lk.q) && !/상자 고양이/.test(lk.q) && ce.some(r => /만나지 못한/.test(r)) && (await me(X)).cls !== 'boxcat', JSON.stringify({ lk, ce }));
    await X.context().close();

    // 업적 (스킬 100번) → 열림 + 연출
    const A = await open();
    await dbg(A, { action: 'achAdd', stat: 'skills', n: 100 });
    await sleep(1300);
    check('업적 달성: 열림 (상자 고양이만)', (await bits(A)) === 2, String(await bits(A)));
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
    check('연출 뒤 직업 칸에 상자 고양이', await A.evaluate(() => { const c = document.querySelector('#class-cards .class-card[data-cls="boxcat"]'); return !!c && !c.classList.contains('locked'); }));
    await A.context().close();

    // 아이패드 · 부드러운 화면이면 약하게
    const T = await open({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }, '', true);
    await dbg(T, { action: 'achAdd', stat: 'skills', n: 100 });
    await sleep(1600);
    const tr = await T.evaluate(() => { const r = window.__game.room; return { h: r.state.players.get(r.sessionId).unlocked, fl: window.__rv.flashes.map(f => f.o), curl: window.__rv.curl }; });
    check('아이패드: 업적으로 열림', tr.h === 2, JSON.stringify(tr));
    check('부드러운 화면: 약한 말림 · 약한 번쩍임', tr.curl === 'br-curl-soft' && tr.fl.every(o => o <= 0.3), JSON.stringify(tr));
    await T.context().close();

    // ══ ⑤ 능력 ══
    const P = await open();
    await dbg(P, { action: 'hiddenOpen', k: 'box' }); await sleep(800);
    await P.click('#class-cards .class-card[data-cls="boxcat"]'); await E2E.confirmPick(P); await sleep(800);
    const m0 = await me(P);
    const look = await P.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'); const v = g.localView;
      // 실제 WebGL 텍스처의 확대 필터 (LINEAR 9729 · NEAREST 9728)
      const gl = g.renderer.gl;
      const mag = (key) => { const src = g.textures.get(key).source[0]; const prev = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, src.glTexture.webGLTexture); const f = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER); gl.bindTexture(gl.TEXTURE_2D, prev); return f === gl.LINEAR ? 'LINEAR' : f === gl.NEAREST ? 'NEAREST' : f; };
      return { key: v.spriteKey, filter: mag('boxcat_walk'), bunny: mag('moonbunny_walk'), art: mag('stomp_paw'), sx: v.body?.scaleX ?? null, w: v.body?.width ?? null };
    });
    /* 64단계: 직업별 체력은 데이터에서 */
    const HP0 = require(E2E.ROOT + '/server/dist/shared/src/constants.js').PLAYER_MAX_HP + require(E2E.ROOT + '/server/dist/shared/src/data/classes.js').CLASSES.boxcat.hpBonus;
    check(`상자 고양이로 시작 · 체력 ${HP0}`, m0.cls === 'boxcat' && m0.hp === HP0, JSON.stringify(m0));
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
    check('발 내려찍기: 그림자 동안은 아직 피해 없음', mid.mons.every((m, i) => m.hp === hp0[i]), JSON.stringify(mid.mons.map(m => m.hp)));
    await sleep(700);
    const aft = await boxInfo(P);
    await P.screenshot({ path: `${OUT}t41_stomp_shadow.png` });
    const hitN = aft.mons.filter((m, i) => m.hp < hp0[i]).length;
    check('발 내려찍기: "쿵" → 넓은 범위 큰 피해 + 기절', hitN >= 3 && aft.mons.filter(m => m.stun > 200).length >= 3 && aft.mons.every(m => m.stun <= 1500), JSON.stringify(aft.mons.map(m => `${m.hp}/${m.stun}`)));
    await P.screenshot({ path: `${OUT}t41_stomp_land.png` });
    await sleep(1600);

    // 시점 비틀기 (61단계: 궁극기 R): 납작 · 받는 피해 +30% · 화면 기울기
    await P.keyboard.press('KeyR');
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
