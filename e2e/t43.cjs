// 43단계: 여우신사 (안내 마스코트 + 네 번째 숨은 친구)
//   ① 데이터: 값은 데이터 파일 한곳 · 규칙 값 인코딩 · 팁 20개 (비밀 방법 없음)
//   ② 직업 선택 화면: 9칸이 스크롤 없이 한 화면 · 구석 여우신사가 카드를 가리지 않음
//   ③ 해금: 혼자 · 직업 선택 중에만 · 틀리면 안 열림 · 걸어 나오는 연출 (빨강 없음 · 번쩍임 적음 · 부드러운 화면 약하게)
//   ④ 방마다: 새 방은 다시 숨김 · 이어하기에서 유지 · 방 안 모두 고를 수 있음
//   ⑤ 안내 마스코트: 튜토리얼 말풍선 · 로딩 화면 · 도움말 "🎩 여우신사의 한마디"
//   ⑥ 능력: 128 LINEAR 그림 · 지목 👉 (+40% · 5마리, 43-2단계) · 신사의 품격 (봇 포함) · 반짝 인사 (보스 짧게 · 끝판왕 대사만) · "푸~"
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3415, OUT = E2E.outDir('s43');
const D = E2E.ROOT + '/server/dist/shared/src';
const PLAYER_SCALE = Number(/PLAYER_SCALE = ([\d.]+)/.exec(fs.readFileSync(path.join(E2E.ROOT, 'client/src/assets/sprites.ts'), 'utf8'))[1]);
const W = require(D + '/data/whisper.js');
const RULE = W.whisper4();
const { CLASSES } = require(D + '/data/classes.js');
const GF = require(D + '/data/gentfox.js');
const { MONSTERS } = require(D + '/data/difficulty.js');

function watchReveal() {
  window.__rv = { flashes: [], start: 0 };
  const op = (css) => { const m = /opacity:\s*([\d.]+)/.exec(css || ''); return m ? parseFloat(m[1]) : 0; };
  const go = () => new MutationObserver((ms) => {
    for (const m of ms) {
      const t = m.target;
      if (m.type === 'attributes' && t.classList?.contains('hr-flash')) {
        const o = Math.max(op(m.oldValue), parseFloat(t.style.opacity || '0'));
        if (o > 0.1) window.__rv.flashes.push({ at: performance.now(), o, bg: t.style.background });
      }
      for (const n of m.addedNodes || []) if (n.id === 'hidden-reveal') window.__rv.start = performance.now();
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['style', 'class'] });
  if (document.documentElement) go(); else document.addEventListener('DOMContentLoaded', go);
}

(async () => {
  // ══ ① 데이터 ══
  const F = CLASSES.gentfox;
  check('규칙 값 (데이터 파일 · 인코딩)', RULE.taps === 7 && RULE.tapMs === 3000 && RULE.steps.length === 0, JSON.stringify(RULE));
  const readme = fs.readFileSync(path.join(E2E.ROOT, 'README.md'), 'utf8');
  const src = ['client/src/ui/classPicker.ts', 'server/src/rooms/GameRoom.ts', 'shared/src/data/whisper.ts', 'shared/src/data/gentfox.ts', 'client/index.html'].map(f => fs.readFileSync(path.join(E2E.ROOT, f), 'utf8')).join('\n');
  const sec43 = readme.split('## 43단계')[1]?.split('\n## ')[0] ?? '';
  check('README 43단계에 해금 방법이 안 보임', sec43.length > 0 && !/넥타이|7\s*번|일곱|3\s*초 안|구석[^\n]{0,20}누르/.test(sec43) && !/taps:\s*7/.test(src));
  check('여우신사 데이터: 숨은 친구 · 지목 · 체력 +10 · 유니콘 능력 없음', F && F.hidden && F.secret === 'fox' && F.foxPoint && F.hpBonus === 10 && !F.aura && !F.tteok);
  check('지목: 원거리 약한 피해 · 👉 5초 · +40% · 5마리 (43-2단계)', GF.FOX_POINT.markMs === 5000 && GF.FOX_POINT.markMul === 1.4 && GF.FOX_POINT.maxMarks === 5 && GF.FOX_POINT.damage < 10 && GF.FOX_POINT.range >= 250);
  check('신사의 품격: 쿨 18초 · 8초 · 공속 +20% · 받는 피해 -20%', F.skill.id === 'gent_grace' && F.skill.cooldownMs === 18000 && F.skill.durationMs === 8000 && GF.FOX_GRACE.aspd === 0.2 && F.skill.takenMul === 0.8);
  check('반짝 인사: 쿨 22초 · 3초 · 보스 1초 · 끝판왕 "…흠?"', F.skill2.id === 'sparkle_wave' && F.skill2.cooldownMs === 22000 && F.skill2.durationMs === 3000 && F.skill2.bossMs === 1000 && GF.FOX_WAVE.finalLine === '…흠?');
  check('대사: 초대 · 인사', GF.FOX_LINES.invite === '흠~ 자네, 나와 함께 가겠나?' && GF.FOX_LINES.thanks === '흠~ 잘 부탁하네');
  const tips = GF.FOX_TIPS;
  check('팁 20개 정도 · 신사 말투 · 비밀 방법 없음', tips.length >= 18 && tips.length <= 24 && tips.every(t => /네|게나|지/.test(t)) && !tips.some(t => /넥타이|7\s*번|일곱|숨은|히든|해금|비밀|버전|구석/.test(t)), `${tips.length}개`);
  const ft = new Set(); let prev = -1; for (let i = 0; i < 200; i++) { const t = GF.foxTip(prev); if (t.i === prev) ft.add('dup'); prev = t.i; ft.add(t.i); }
  check('팁 고르기: 연달아 같은 팁 없음', !ft.has('dup') && ft.size >= 15, String(ft.size));
  check('빨강 없음 (해금 연출 · 여우 CSS)', !/#f00\b|#ff0000|0xff0000/i.test(fs.readFileSync(path.join(E2E.ROOT, 'client/src/ui/hiddenReveal.ts'), 'utf8')));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts = {}, room = '', soft = false, tut = false) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...ctxOpts });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(([soft, tut]) => {
      if (!tut) localStorage.setItem('coop-survival.tutorialDone', '1');
      localStorage.setItem('coop-survival.settings', JSON.stringify({ softScreen: soft }));
    }, [soft, tut]);
    await p.addInitScript(watchReveal);
    await p.goto(`http://localhost:${PORT}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await sleep(500);
    return p;
  };
  const dbg = (p, o) => p.evaluate((o) => window.__game.room.send('debug', o), o);
  const send = (p, t, o) => p.evaluate(([t, o]) => window.__game.room.send(t, o), [t, o]);
  const bits = (p) => p.evaluate(() => window.__game.room.state.hidden);
  const me = (p) => p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { id: r.sessionId, cls: m.cls, hp: m.hp, maxHp: m.maxHp, x: m.x, y: m.y }; });
  const pause = (p, on) => p.evaluate((on) => { const l = window.__game.game.loop; on ? l.sleep() : l.wake(); }, on);
  const tieBox = (p) => p.evaluate(() => {
    const t = document.getElementById('fox-tie'); if (!t) return null; const r = t.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    return { x, y, w: r.width, h: r.height, top: document.elementFromPoint(x, y) === t };
  });
  const tapTie = async (p, n, touch, gap = 120) => {
    const b = await tieBox(p);
    await pause(p, true);
    for (let i = 0; i < n; i++) { if (touch) await p.touchscreen.tap(b.x, b.y); else await p.mouse.click(b.x, b.y); await sleep(gap); }
    await pause(p, false);
  };
  const fox = async (p) => {
    await p.evaluate(() => { window.__fi = null; if (!window.__fiHook) { window.__fiHook = 1; window.__game.room.onMessage('foxInfo', (e) => (window.__fi = e)); } });
    await dbg(p, { action: 'foxInfo' });
    await p.waitForFunction(() => window.__fi, null, { timeout: 5000 });
    return p.evaluate(() => window.__fi);
  };
  const monIds = (p) => p.evaluate(() => [...window.__game.room.state.monsters.entries()].map(([id, m]) => ({ id, kind: m.kind, x: m.x, y: m.y, hp: m.hp })));

  try {
    // ══ ② 직업 선택 화면 (9칸 · 구석 여우신사) ══
    const DEV = [
      ['PC', { viewport: { width: 1280, height: 800 } }],
      ['아이패드', { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }],
      ['폰 세로', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
      ['작은 폰', { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
      ['폰 가로', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }],
    ];
    const layout = (p) => p.evaluate(() => {
      const card = document.querySelector('#class-modal .modal-card');
      const cs = [...document.querySelectorAll('#class-cards .class-card')];
      const vh = innerHeight, vw = innerWidth;
      const fx = document.getElementById('class-fox').getBoundingClientRect();
      const tie = document.getElementById('fox-tie').getBoundingClientRect();
      const inter = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const go = document.querySelector('#class-detail .cd-go')?.getBoundingClientRect();
      const tx = tie.x + tie.width / 2, ty = tie.y + tie.height / 2;
      return {
        n: cs.length, scroll: card.scrollHeight > card.clientHeight + 1,
        inView: cs.every(c => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= vh && r.left >= 0 && r.right <= vw && r.width > 0; }),
        // 카드 가운데를 누르면 카드가 잡힘 (여우가 가리지 않음)
        cardsTop: cs.every(c => { const r = c.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!e && c.contains(e); }),
        overCards: Math.max(0, ...cs.map(c => inter(fx, c.getBoundingClientRect()))),
        overGo: go ? inter(fx, go) : 0,
        foxIn: fx.left >= 0 && fx.top >= 0 && fx.right <= vw + 0.5 && fx.bottom <= vh + 30,
        tieTop: document.elementFromPoint(tx, ty)?.id === 'fox-tie' && ty <= vh && tx <= vw,
        cols: getComputedStyle(document.getElementById('class-cards')).gridTemplateColumns.split(' ').length,
      };
    });
    for (const [name, opt] of DEV) {
      const p = await open(opt);
      await sleep(300);
      const l8 = await layout(p);
      check(`${name}: (해금 전) 구석 여우신사 · 나비 자리가 눌림 · 카드 안 가림`, l8.tieTop && l8.cardsTop && l8.foxIn && l8.overCards < 4, JSON.stringify(l8));
      for (const k of [undefined, 'box', 'admin', 'fox']) await dbg(p, { action: 'hiddenOpen', k });
      await sleep(800);
      const fit = await layout(p);
      check(`${name}: 9칸 · 스크롤 없이 한 화면 · 여우가 카드를 안 가림`, fit.n === 9 && !fit.scroll && fit.inView && fit.cardsTop && fit.overCards < 4 && fit.overGo === 0 && fit.tieTop, JSON.stringify(fit));
      await p.screenshot({ path: `${OUT}t43_picker_${name.replace(/ /g, '')}.png` });
      if (name === '폰 세로') {
        await p.locator('#class-cards .class-card[data-cls="gentfox"]').tap(); await sleep(400);
        const t = await p.evaluate(() => document.getElementById('class-detail').innerText);
        const l2 = await layout(p);
        check('폰 세로: 여우신사 칸 누르면 설명 펼침 · "시작" 버튼 안 가림', /신사의 품격/.test(t) && /반짝 인사/.test(t) && l2.overGo === 0, JSON.stringify({ go: l2.overGo }));
        await p.screenshot({ path: `${OUT}t43_picker_detail.png` });
      }
      await p.context().close();
    }

    // 나비넥타이 만지는 애니메이션 (가끔)
    {
      const p = await open();
      const seen = await p.evaluate(async () => { const a = document.querySelector('#class-fox .cf-art'); for (let i = 0; i < 90; i++) { if (a.classList.contains('tie')) return true; await new Promise(r => setTimeout(r, 100)); } return false; });
      const bg = await p.evaluate(() => getComputedStyle(document.querySelector('#class-fox .cf-art')).backgroundImage);
      check('구석 여우신사: 가끔 나비넥타이 만지기 (걷기 그림 둘째 칸)', seen && /gentfox_walk/.test(bg), bg);
      await p.context().close();
    }

    // ══ ③ 해금 ══
    const X = await open();
    check('처음엔 여우신사 칸 없음', !(await X.evaluate(() => !!document.querySelector('.class-card[data-cls="gentfox"]'))));
    await tapTie(X, RULE.taps - 1, false);
    await sleep(800);
    check('모자라게 누름 → 안 열림', (await bits(X)) === 0);
    await sleep(RULE.tapMs + 200);
    await tapTie(X, RULE.taps, false, Math.ceil(RULE.tapMs / (RULE.taps - 1)) + 60);
    await sleep(800);
    check('너무 천천히 누름 → 안 열림', (await bits(X)) === 0);
    await X.context().close();

    // 직업을 이미 고른 뒤 (선택 창 닫힘) → 안 열림 (서버도 막음)
    const Y = await open();
    await Y.click('#class-cards .class-card[data-cls="warrior"]'); await sleep(700);
    const hid = await Y.evaluate(() => { const r = document.getElementById('class-fox').getBoundingClientRect(); return r.width === 0 || document.getElementById('class-modal').hidden; });
    await send(Y, 'secret', { s: 1, k: 'fox' }); await sleep(600);
    check('직업 선택 창이 닫혀 있으면 → 구석 여우도 없고 안 열림', hid && (await bits(Y)) === 0);
    await Y.context().close();

    // PC 혼자: 맞게 → 열림 + 연출
    const A = await open();
    const code = await A.evaluate(() => window.__game.room.roomId);
    const corner = await A.evaluate(() => { const r = document.querySelector('#class-fox .cf-art').getBoundingClientRect(); return { x: r.left, y: r.top }; });
    await tapTie(A, RULE.taps, false);
    await sleep(500);
    check('PC 혼자: 열림 (여우신사만)', (await bits(A)) === 8, String(await bits(A)));
    const r0 = await A.evaluate(() => { const w = document.querySelector('#hidden-reveal .fx-walker'); return { root: !!document.querySelector('#hidden-reveal.fox-reveal'), bubble: document.querySelector('.fx-bubble')?.textContent, show: document.querySelector('.fx-bubble')?.classList.contains('show'), x: parseFloat(w?.style.left), y: parseFloat(w?.style.top), away: document.getElementById('class-fox').classList.contains('away') }; });
    check('연출: 구석 자리에서 "흠~ 자네, 나와 함께 가겠나?"', r0.root && r0.show && r0.bubble === GF.FOX_LINES.invite && Math.abs(r0.x - corner.x) < 2 && Math.abs(r0.y - corner.y) < 2 && r0.away, JSON.stringify({ r0, corner }));
    await A.screenshot({ path: `${OUT}t43_reveal_invite.png` });
    await sleep(1900);
    const r1 = await A.evaluate(() => { const w = document.querySelector('#hidden-reveal .fx-walker'); const b = w.getBoundingClientRect(); return { walk: w.classList.contains('walk'), cx: b.x + b.width / 2, W: innerWidth }; });
    check('연출: 걸어 나와 화면 가운데로', r1.walk && r1.cx < corner.x, JSON.stringify(r1));
    await A.screenshot({ path: `${OUT}t43_reveal_walk.png` });
    await sleep(1500);
    const r2 = await A.evaluate(() => ({ big: document.querySelector('.fx-walker').classList.contains('big'), tie: document.querySelector('.fx-body').classList.contains('tie'), shine: document.querySelector('.fx-walker').classList.contains('shine') }));
    check('연출: 가운데에서 나비넥타이를 고치며 반짝', r2.big && r2.tie && r2.shine, JSON.stringify(r2));
    await A.screenshot({ path: `${OUT}t43_reveal_tie.png` });
    await sleep(1200);
    const rv = await A.evaluate(() => {
      const root = document.getElementById('hidden-reveal');
      const html = root ? root.innerHTML : '';
      return { txt: root?.innerText || '', art: root?.querySelector('.fx-art')?.getAttribute('src') || '', inn: root?.querySelector('.fx-stage')?.classList.contains('in'),
        red: /#f00\b|#ff0000|rgb\(255,\s*0,\s*0\)|\bred\b/i.test(html), flashes: window.__rv.flashes };
    });
    check('연출: 큰 그림 · "✨ 히든 캐릭터 해금! 여우신사 ✨" · "흠~ 잘 부탁하네"', rv.inn && /gentfox_reveal_x2/.test(rv.art) && rv.txt.includes('✨ 히든 캐릭터 해금! 여우신사 ✨') && rv.txt.includes('흠~ 잘 부탁하네'), JSON.stringify({ ...rv, txt: rv.txt.slice(0, 90), flashes: rv.flashes.length }));
    const fl = rv.flashes;
    const perSec = fl.length ? Math.max(...fl.map(f => fl.filter(g => g.at >= f.at && g.at < f.at + 1000).length)) : 0;
    check('연출: 빨강 없음 · 번쩍임 1초에 2번 이하', !rv.red && perSec <= 2 && fl.every(f => !/255,\s*0,\s*0|#f00/i.test(f.bg)), `번쩍임 ${fl.length}회`);
    await A.screenshot({ path: `${OUT}t43_reveal_title.png` });
    await sleep(3200);
    check('연출 뒤 직업 칸에 여우신사 · 구석 여우 다시 보임', await A.evaluate(() => !!document.querySelector('#class-cards .class-card[data-cls="gentfox"]') && !document.getElementById('hidden-reveal') && !document.getElementById('class-fox').classList.contains('away')));
    await A.screenshot({ path: `${OUT}t43_reveal_after.png` });

    // 같은 방에 들어온 다른 사람도 고를 수 있음
    const B2 = await open({}, code);
    check('같은 방 다른 사람도 여우신사 칸', await B2.evaluate(() => !!document.querySelector('#class-cards .class-card[data-cls="gentfox"]')));
    await B2.click('#class-cards .class-card[data-cls="gentfox"]'); await sleep(700);
    check('같은 방 다른 사람도 여우신사로 시작', (await me(B2)).cls === 'gentfox');
    await B2.context().close();

    // 이어하기 저장
    await dbg(A, { action: 'saveNow' }); await sleep(1500);
    const f = path.join(E2E.outDir(`saves_${PORT}`), `${code}.save.json`);
    let saved = null;
    if (fs.existsSync(f)) { const t = fs.readFileSync(f, 'utf8'); saved = JSON.parse(t.startsWith('z1:') ? zlib.inflateRawSync(Buffer.from(t.slice(3), 'base64')).toString('utf8') : t); }
    check('이어하기 저장: 여우신사 해금 기록', saved && saved.hidden4 === true && !saved.hidden3, JSON.stringify(saved && { h3: saved.hidden3, h4: saved.hidden4 }));

    // 새 방은 다시 숨김
    const N = await open();
    await N.evaluate(() => { window.__ce = []; window.__game.room.onMessage('classError', (e) => window.__ce.push(e.reason)); window.__game.room.send('chooseClass', { cls: 'gentfox' }); });
    await sleep(600);
    const nn = await N.evaluate(() => ({ h: window.__game.room.state.hidden, card: !!document.querySelector('.class-card[data-cls="gentfox"]'), err: window.__ce }));
    check('새 방: 다시 숨김 · 못 고름', nn.h === 0 && !nn.card && nn.err.length > 0 && (await me(N)).cls !== 'gentfox', JSON.stringify(nn));
    await N.context().close();

    // 이어하기: 모두 나간 뒤 같은 코드 → 유지
    await A.context().close();
    await sleep(1500);
    const R = await open({}, code);
    await sleep(500);
    check('이어하기: 같은 판이면 해금 유지', (await R.evaluate(() => window.__game.room.roomId)) === code && ((await bits(R)) & 8) !== 0 && await R.evaluate(() => !!document.querySelector('.class-card[data-cls="gentfox"]')));
    await R.context().close();

    // 폰 혼자 (손가락) · 부드러운 화면이면 약하게
    const T = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }, '', true);
    await tapTie(T, RULE.taps, true);
    await sleep(2200);
    await T.screenshot({ path: `${OUT}t43_reveal_phone_walk.png` });
    await sleep(2600);
    const tr = await T.evaluate(() => ({ h: window.__game.room.state.hidden, fl: window.__rv.flashes.map(f => f.o), soft: document.getElementById('hidden-reveal')?.classList.contains('soft') ?? null }));
    check('폰 혼자 (손가락): 열림', tr.h === 8, JSON.stringify(tr));
    check('부드러운 화면: 번쩍임 약하게', tr.soft && tr.fl.every(o => o <= 0.3), JSON.stringify(tr));
    await T.screenshot({ path: `${OUT}t43_reveal_phone.png` });
    await T.context().close();

    // ══ ⑤ 안내 마스코트 ══
    for (const [name, opt] of [['PC', {}], ['폰', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }]]) {
      const p = await open(opt, '', false, true);
      const lt = await p.evaluate(() => ({ text: document.querySelector('#overlay-tip .ft-text')?.textContent || '', head: document.querySelector('#overlay-tip .ft-head')?.textContent || '' }));
      check(`${name}: 로딩 화면에 "🎩 여우신사의 한마디"`, lt.head === '🎩 여우신사의 한마디' && tips.includes(lt.text), JSON.stringify(lt));
      if (name === 'PC') {
        // 로딩 화면 모습 (잠깐 다시 띄워서 찍기)
        await p.evaluate(() => { const o = document.getElementById('overlay'); o.hidden = false; document.getElementById('overlay-text').textContent = '서버에 접속 중…'; });
        await p.screenshot({ path: `${OUT}t43_loading_tip.png` });
        await p.evaluate(() => (document.getElementById('overlay').hidden = true));
      }
      await p.locator('#class-cards .class-card[data-cls="warrior"]').click(); await sleep(300);
      if (name !== 'PC') { await p.locator('#class-detail .cd-go').click(); }
      await sleep(1200);
      const tt = await p.evaluate(() => { const t = document.getElementById('tutorial'); const img = t.querySelector('.tut-fox'); return { hidden: t.hidden, step: document.getElementById('tutorial-step').textContent, text: document.getElementById('tutorial-text').textContent, img: img?.getAttribute('src'), loaded: img?.naturalWidth, iw: img?.getBoundingClientRect().width }; });
      check(`${name}: 튜토리얼은 여우신사 말풍선 (큰 그림 + 신사 말투)`, !tt.hidden && /gentfox_reveal_x2/.test(tt.img) && tt.loaded === 256 && tt.iw >= 40 && /1\/9/.test(tt.step) && /게나|라네|흠~/.test(tt.text) && (name === 'PC' ? /WASD/.test(tt.text) : /왼쪽 아래/.test(tt.text)), JSON.stringify(tt));
      await p.screenshot({ path: `${OUT}t43_tutorial_${name}.png` });
      if (name === 'PC') {
        await p.click('#btn-settings'); await sleep(300);
        await p.click('#set-guide'); await sleep(400);
        const gt = await p.evaluate(() => { const g = document.getElementById('guide-tip'); return { vis: !!g && !g.hidden && g.getBoundingClientRect().height > 0, head: g?.querySelector('.ft-head')?.textContent, text: g?.querySelector('.ft-text')?.textContent || '' }; });
        check('도움말(조작법)에 "🎩 여우신사의 한마디"', gt.vis && gt.head === '🎩 여우신사의 한마디' && tips.includes(gt.text), JSON.stringify(gt));
        await p.locator('#controls-guide #guide-tip').scrollIntoViewIfNeeded();
        await p.screenshot({ path: `${OUT}t43_help_tip.png` });
      }
      await p.context().close();
    }

    // ══ ⑥ 능력 ══
    const P = await open();
    const room = await P.evaluate(() => window.__game.room.roomId);
    await dbg(P, { action: 'hiddenOpen', k: 'fox' }); await sleep(800);
    await P.click('#class-cards .class-card[data-cls="gentfox"]'); await sleep(800);
    const m0 = await me(P);
    const look = await P.evaluate(() => {
      const g = window.__game.game.scene.getScene('game'); const v = g.localView;
      const gl = g.renderer.gl;
      const mag = (key) => { const src = g.textures.get(key).source[0]; const prev = gl.getParameter(gl.TEXTURE_BINDING_2D); gl.bindTexture(gl.TEXTURE_2D, src.glTexture.webGLTexture); const f = gl.getTexParameter(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER); gl.bindTexture(gl.TEXTURE_2D, prev); return f === gl.LINEAR ? 'LINEAR' : f === gl.NEAREST ? 'NEAREST' : f; };
      return { key: v.spriteKey, walk: mag('gentfox_walk'), attack: mag('gentfox_attack'), hit: mag('gentfox_hit'), fw: g.textures.get('gentfox_walk').get(0).width, frames: ['walk', 'attack', 'hit'].map(k => g.textures.get('gentfox_' + k).frameTotal - 1), sx: v.body?.scaleX ?? null };
    });
    check('여우신사로 시작 · 체력 +10', m0.cls === 'gentfox' && m0.maxHp === 110, JSON.stringify(m0));
    check('그림: 128칸 LINEAR · 0.48배 · 걷기 4 · 공격 3 · 맞음 2', look.key === 'gentfox' && look.fw === 128 && look.walk === 'LINEAR' && look.attack === 'LINEAR' && look.hit === 'LINEAR' && Math.abs(look.sx - 0.48 * PLAYER_SCALE) < 0.005 && look.frames.join() === '4,3,2', JSON.stringify(look));
    await dbg(P, { action: 'god' });
    await P.evaluate(() => { const r = window.__game.room; window.__ev = { mark: [], poo: [], say: [], shot: [], skill: [] }; r.onMessage('foxMark', e => window.__ev.mark.push(e)); r.onMessage('foxPoo', e => window.__ev.poo.push(e)); r.onMessage('moonSay', e => window.__ev.say.push(e)); r.onMessage('shot', e => window.__ev.shot.push(e)); r.onMessage('skill', e => window.__ev.skill.push(e)); });

    // 동료 (전사) 와 도우미 봇
    const Q = await open({}, room);
    await Q.click('#class-cards .class-card[data-cls="warrior"]'); await sleep(700);
    const qid = await Q.evaluate(() => window.__game.room.sessionId);
    // 43-2단계: 트롤 6마리가 동료를 쓰러뜨리지 않게 지목 확인 동안은 멀리 (품격 확인 전에 다시 옆으로)
    { const qp = await me(Q); await dbg(Q, { action: 'tp', x: qp.x + 1800, y: qp.y }); }

    // 43-2단계: 집사 봇이 트롤과 싸우면 피해 계산이 흐트러지니 봇은 잠깐 끔 (품격 확인 전에 다시 켬)
    await dbg(P, { action: 'bots', on: false }); await sleep(300);
    // 지목: 6방향 트롤 6마리 → 한 번에 5마리까지 👉 (43-2단계)
    const dirs = [0, 1, 2, 3, 4, 5].map(i => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)]);
    for (const [dx, dy] of dirs) await dbg(P, { action: 'spawn', kind: 'troll', dx: dx * 230, dy: dy * 230 });
    await sleep(300);
    // 트롤이 다가와 겹치면 다른 트롤이 화살을 대신 맞으니 잠깐 멈춰 둠
    await dbg(P, { action: 'stunAll', ms: 12000 }); await sleep(150);
    const trolls = (await monIds(P)).filter(m => m.kind === 'troll');
    const order = dirs.map(([dx, dy]) => trolls.reduce((b, t) => (t.x - m0.x) * dx + (t.y - m0.y) * dy > (b ? (b.x - m0.x) * dx + (b.y - m0.y) * dy : -1e9) ? t : b, null));
    const hp0 = order.map(t => t.hp);
    // 트롤이 다가오므로 지금 자리를 겨눔 · 표시가 5초라 빠르게 한 바퀴 (빗나간 것만 다시)
    const aimAt = (id) => P.evaluate((id) => { const r = window.__game.room; const m = r.state.monsters.get(id); const me = r.state.players.get(r.sessionId); const dx = m.x - me.x, dy = m.y - me.y, d = Math.hypot(dx, dy) || 1; return { ax: dx / d, ay: dy / d }; }, id);
    for (let k = 0; k < 3; k++) {
      for (const t of order) {
        if (await P.evaluate((id) => window.__ev.mark.some(e => e.id === id), t.id)) continue;
        await send(P, 'attack', await aimAt(t.id)); await sleep(380);
      }
      if (await P.evaluate((ids) => ids.every(id => window.__ev.mark.some(e => e.id === id)), order.map(t => t.id))) break;
      await sleep(200);
    }
    let fi = await fox(P);
    const marked = fi.mons.filter(m => m.mark > 0 && m.by === m0.id).map(m => m.id);
    const shotOk = await P.evaluate(() => window.__ev.shot.filter(s => s.kind === 'point').length);
    check('지목: 원거리 (150px) · 점선 효과 (shot "point")', shotOk >= 6, String(shotOk));
    check('지목: 한 번에 5마리까지 (가장 오래된 표시는 사라짐)', marked.length === 5 && !marked.includes(order[0].id) && fi.marks.length === 5, JSON.stringify({ marked, first: order[0].id, marks: fi.marks }));
    const hp1 = await P.evaluate((ids) => ids.map(id => window.__game.room.state.monsters.get(id)?.hp), order.map(t => t.id));
    const dmg = hp0.map((h, i) => h - hp1[i]);
    check('지목: 약한 피해 (표시 붙은 상태로 ×1.4)', dmg.every(d => Math.abs(d - Math.round(GF.FOX_POINT.damage * 1.4)) <= 1.01 || Math.abs(d - GF.FOX_POINT.damage * 1.4) < 0.6), JSON.stringify(dmg));
    const mv = await P.evaluate((ids) => { const g = window.__game.game.scene.getScene('game'); return ids.map(id => g.monsters.get(id)?.marked); }, order.map(t => t.id));
    check('화면: 표시된 적 머리 위 👉 (사라진 표시는 지워짐)', mv[0] === false && mv.slice(1).every(Boolean), JSON.stringify(mv));
    await P.screenshot({ path: `${OUT}t43_point.png` });
    // 같은 피해가 표시 붙은 적에게 ×1.4 (아군 누구든)
    const a0 = await P.evaluate((ids) => ids.map(id => window.__game.room.state.monsters.get(id)?.hp), [order[0].id, order[1].id]);
    await dbg(P, { action: 'nuke', id: order[0].id, amount: 40, by: qid });
    await dbg(P, { action: 'nuke', id: order[1].id, amount: 40, by: qid });
    await sleep(400);
    const a1 = await P.evaluate((ids) => ids.map(id => window.__game.room.state.monsters.get(id)?.hp), [order[0].id, order[1].id]);
    const plain = a0[0] - a1[0], boosted = a0[1] - a1[1];
    check('표시된 적: 동료가 주는 피해도 +40%', Math.abs(boosted / plain - 1.4) < 0.02, `표시 없음 ${plain} · 표시 ${boosted}`);
    await sleep(GF.FOX_POINT.markMs - 1500);
    fi = await fox(P);
    check('👉 표시는 5초 뒤 사라짐', fi.mons.filter(m => m.mark > 0).length === 0, JSON.stringify(fi.mons.map(m => m.mark)));
    await dbg(P, { action: 'nuke' }); await sleep(400);

    // 신사의 품격: 주변 아군 (동료 · 봇) 8초 · 받는 피해 -20% · 공격 속도 +20%
    await dbg(P, { action: 'bots', on: true });
    await dbg(P, { action: 'botsOwned', n: 4 }); await dbg(P, { action: 'botUnlock' }); await sleep(1200);
    const pp = await me(P);
    await dbg(Q, { action: 'tp', x: pp.x + 60, y: pp.y }); await dbg(Q, { action: 'safeOff' }); await sleep(300);
    for (const role of ['guard', 'archer', 'gatherer', 'builder']) await dbg(P, { action: 'botGoto', role, x: pp.x - 70, y: pp.y + 30, holdMs: 20000, tp: true });
    await sleep(700);
    const qh0 = (await me(Q)).hp;
    await dbg(Q, { action: 'hurt', amount: 20 }); await sleep(300);
    const lossPlain = qh0 - (await me(Q)).hp;
    await send(P, 'skill', { ax: 1, ay: 0 }); await sleep(500);
    fi = await fox(P);
    const nearBots = fi.bots.filter(b => b.grace > 0);
    check('신사의 품격: 나 · 동료 8초', fi.grace[m0.id] > 7000 && fi.grace[m0.id] <= 8000 && fi.grace[qid] > 7000, JSON.stringify(fi.grace));
    check('신사의 품격: 봇도 받음', nearBots.length >= 1, JSON.stringify(fi.bots));
    check('신사의 품격: 쿨타임 18초', fi.skill > 16500 && fi.skill <= 18000, String(fi.skill));
    const qh1 = (await me(Q)).hp;
    await dbg(Q, { action: 'hurt', amount: 20 }); await sleep(300);
    const lossGrace = qh1 - (await me(Q)).hp;
    check('신사의 품격: 받는 피해 -20%', lossPlain > 0 && Math.abs(lossGrace - Math.round(lossPlain * 0.8)) <= 1, `평소 ${lossPlain} · 품격 ${lossGrace}`);
    const fast = await Q.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return g.graceUntil - performance.now(); });
    const sk = await P.evaluate(() => window.__ev.skill.find(e => e.skill === 'gent_grace'));
    check('신사의 품격: 화면 반짝 · 내 공격도 빨라짐 (클라이언트 공격 간격)', fast > 6000 && sk && sk.ids.includes(qid) && sk.ids.length >= 3, JSON.stringify({ fast, ids: sk?.ids }));
    await P.screenshot({ path: `${OUT}t43_grace.png` });

    // 반짝 인사: 주변 몬스터 3초 멈춤 + 👋 · 보스 1초
    for (let i = 0; i < 3; i++) await dbg(P, { action: 'spawn', kind: 'zombie', dx: 110, dy: -60 + i * 60 });
    await dbg(P, { action: 'spawn', kind: 'golem', dx: -120, dy: 0 });
    await sleep(300);
    await send(P, 'skill2', { ax: 1, ay: 0 }); await sleep(250);
    fi = await fox(P);
    // 43-2단계: 멈춘 몬스터 중 1마리는 "팬"이 됨 (멈추지 않고 우리 편) — 나머지만 멈춤 확인
    const fanId = await P.evaluate(() => window.__ev.skill.find(e => e.skill === 'sparkle_wave')?.fan);
    // 팬은 멈춘 좀비를 때려 밀어내니 바로 치움 (팬 자체는 t43b 가 확인)
    if (fanId) await dbg(P, { action: 'allyMelt', id: fanId });
    const zs = fi.mons.filter(m => m.kind === 'zombie' && m.id !== fanId), gm = fi.mons.find(m => m.kind === 'golem');
    check('반짝 인사: 몬스터 3초 멈춤 · 보스는 1초 (1마리는 팬)', !!fanId && zs.length === 2 && zs.every(z => z.stun > 2400 && z.stun <= 3000) && gm && gm.stun > 400 && gm.stun <= 1000, JSON.stringify({ z: zs.map(z => z.stun), g: gm?.stun }));
    check('반짝 인사: 쿨타임 22초', fi.skill2 > 20500 && fi.skill2 <= 22000, String(fi.skill2));
    const z0 = (await monIds(P)).filter(m => m.kind === 'zombie' && m.id !== fanId);
    const wv = await P.evaluate((ids) => { const g = window.__game.game.scene.getScene('game'); return ids.map(id => g.monsters.get(id)?.waving); }, z0.map(z => z.id));
    await P.evaluate(() => { const m = document.getElementById('perk-modal'); if (m) m.hidden = true; });
    await P.screenshot({ path: `${OUT}t43_wave.png` });
    await sleep(1500);
    const z1 = (await monIds(P)).filter(m => m.kind === 'zombie' && m.id !== fanId);
    const moved = z0.map(m => { const n = z1.find(k => k.id === m.id); return n ? Math.hypot(n.x - m.x, n.y - m.y) : 0; });
    check('반짝 인사: 같이 손 흔들며 (👋) 안 움직임', wv.every(Boolean) && moved.every(d => d < 4), `👋 ${wv} · 이동 ${moved.map(d => d.toFixed(1))}`);
    await dbg(P, { action: 'nuke' }); await sleep(500);

    // 맞으면 가끔 "푸~" (확률은 테스트에서 고정 · 쿨타임 4초)
    await dbg(P, { action: 'god' });
    await dbg(P, { action: 'pooAlways' });
    await dbg(P, { action: 'hurt', amount: 3 }); await sleep(300);
    await dbg(P, { action: 'hurt', amount: 3 }); await sleep(300);
    let poo = await P.evaluate(() => window.__ev.poo);
    const bubble = await P.evaluate(() => { const v = window.__game.game.scene.getScene('game').localView; return v.speech?.visible ? v.speech.text : ''; });
    check('맞으면 "푸~" 말풍선 (쿨타임 동안 한 번)', poo.length === 1 && poo[0].text === '푸~' && /푸~/.test(bubble), JSON.stringify({ poo, bubble }));
    await P.screenshot({ path: `${OUT}t43_poo.png` });
    await sleep(GF.FOX_POO.cooldownMs + 200);
    await dbg(P, { action: 'hurt', amount: 3 }); await sleep(300);
    poo = await P.evaluate(() => window.__ev.poo);
    check('"푸~" 쿨타임 4초 뒤 다시', poo.length === 2, String(poo.length));
    await dbg(P, { action: 'pooAlways', on: false });
    await dbg(P, { action: 'god' });
    // 걷기 · 공격 · 맞음 모습 (스크린샷)
    await dbg(P, { action: 'spawn', kind: 'zombie', dx: 120, dy: 0 }); await sleep(200);
    await send(P, 'attack', { ax: 1, ay: 0 }); await sleep(120);
    await P.screenshot({ path: `${OUT}t43_attack.png` });
    // (끝판왕은 맨 끝에 — 쓰러뜨리면 판이 끝나므로 치우지 않음)
    // 끝판왕: 멈추지 않고 대사만 한 번 ("…흠?")
    await dbg(P, { action: 'spawn', kind: 'overlord', dx: 0, dy: 140 }); await sleep(400);
    await P.evaluate(() => { window.__toasts = []; const t = document.getElementById('toast'); new MutationObserver(() => window.__toasts.push(t.textContent)).observe(t, { childList: true, characterData: true, subtree: true }); });
    await dbg(P, { action: 'skillReset' });
    await send(P, 'skill2', { ax: 0, ay: 1 }); await sleep(500);
    fi = await fox(P);
    const ov = fi.mons.find(m => m.kind === 'overlord');
    let says = await P.evaluate(() => window.__ev.say);
    check('끝판왕: 안 멈추고 "…흠?" 대사만', ov && ov.stun === 0 && says.length === 1 && says[0].text === '…흠?' && says[0].who === 'overlord', JSON.stringify({ stun: ov?.stun, says }));
    const toast = await P.evaluate(() => window.__toasts.some(t => t.includes('천둥 먹구름 왕: "…흠?"')));
    await P.screenshot({ path: `${OUT}t43_final_line.png` });
    await dbg(P, { action: 'skillReset' });
    await send(P, 'skill2', { ax: 0, ay: 1 }); await sleep(500);
    says = await P.evaluate(() => window.__ev.say);
    check('끝판왕 대사는 한 번만 · 화면에 대사', says.length === 1 && toast, String(says.length));

    await Q.context().close();
    await P.context().close();

    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    check('예외 없이 끝남', false, e.stack);
  }
  await browser.close();
  console.log(fails ? `❌ 실패 ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
