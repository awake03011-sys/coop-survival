// 39-2단계: 숨은 친구 해금 — 한 사람 · 한 기기로 (규칙 값은 shared/src/data/whisper.ts 에서 읽음) + 해금 연출
//   ① PC 혼자: 로고 누르기(마우스) → 방향키. 순서·시간이 틀리면 안 열림
//   ② 아이패드 혼자: 로고 탭 → 화면 스와이프
//   ③ 여럿이 있는 방: 한 사람이 열면 모두에게 연출 · 그 방(판) 전체 해금 (게임 중이던 사람은 한 번 달토끼로 바꾸기)
//   연출: 큰 글씨 · 착지 · 먼지 · 반짝이 · 빨간색 없음 · 번쩍임 1초에 3번 이하 · 부드러운 화면이면 약하게
//   39-4단계: 해금은 방(판)마다 — 새 방에서는 다시 숨김 · 중간에 들어온 사람도 고를 수 있음 · 이어하기에서 유지 · 옛 영구 기록은 안 씀
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3394, OUT = E2E.outDir('s39');
const RULE = require(E2E.ROOT + '/server/dist/shared/src/data/whisper.js').whisper();
const SWIPE_PX = require(E2E.ROOT + '/server/dist/shared/src/data/whisper.js').WHISPER_SWIPE_PX;
const ARROW = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight' };
const FLIP = { u: 'd', d: 'u', l: 'r', r: 'l' };
const HKEY = 'coop-survival.hidden.v1'; // 39단계 옛 영구 해금 기록 (39-4단계부터 안 씀 · 지움)

// 연출 관찰: 번쩍임이 켜지는 순간 · 흔들림 클래스 · 먼지
function watchReveal() {
  window.__rv = { flashes: [], shake: [], start: 0, dust: 0 };
  const op = (css) => { const m = /opacity:\s*([\d.]+)/.exec(css || ''); return m ? parseFloat(m[1]) : 0; };
  const go = () => new MutationObserver((ms) => {
    for (const m of ms) {
      const t = m.target;
      if (m.type === 'attributes' && t.classList?.contains('hr-flash')) {
        // 번쩍임은 같은 순간에 켜졌다가 바로 서서히 꺼지게 바뀌므로, 바뀌기 전 값(oldValue)에서 최고 밝기를 읽음
        const o = Math.max(op(m.oldValue), parseFloat(t.style.opacity || '0'));
        if (o > 0.1) window.__rv.flashes.push({ at: performance.now(), o, bg: t.style.background });
      }
      if (m.type === 'attributes' && t === document.body) {
        for (const c of document.body.classList) if (c.startsWith('hr-shake') && !window.__rv.shake.includes(c)) window.__rv.shake.push(c);
      }
      for (const n of m.addedNodes || []) { if (n.id === 'hidden-reveal') window.__rv.start = performance.now(); if (n.classList?.contains('hr-dust')) window.__rv.dust++; }
    }
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['style', 'class'] });
  if (document.documentElement) go(); else document.addEventListener('DOMContentLoaded', go);
}

(async () => {
  check('규칙 값은 데이터 파일 한곳 (인코딩)', RULE.taps > 1 && RULE.tapMs > 0 && RULE.nextMs > 0 && RULE.steps.length >= 4 && RULE.steps.every(s => 'udlr'.includes(s)), `${RULE.taps}회 · ${RULE.steps.length}단계`);
  const src = ['client/src/ui/classPicker.ts', 'server/src/rooms/GameRoom.ts', 'shared/src/data/whisper.ts', 'client/index.html'].map(f => fs.readFileSync(path.join(E2E.ROOT, f), 'utf8')).join('\n');
  check('코드에 순서·횟수가 그대로 안 보임', !/ArrowUp["',\s]+ArrowUp/.test(src) && !/MOON_TAPS|SECRET_CODE|↑\s*↑\s*↓/.test(src));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts, room, soft, oldKey = false, ctx0 = null) => {
    const ctx = ctx0 || await browser.newContext({ viewport: { width: 1280, height: 820 }, ...ctxOpts });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(([soft, oldKey, k]) => {
      localStorage.setItem('coop-survival.tutorialDone', '1');
      localStorage.setItem('coop-survival.settings', JSON.stringify({ softScreen: soft }));
      if (oldKey) localStorage.setItem(k, '1'); // 옛 영구 해금 기록이 남은 브라우저
    }, [soft, oldKey, HKEY]);
    await p.addInitScript(watchReveal);
    await p.goto(`http://localhost:${PORT}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    return p;
  };
  const roomOf = (p) => p.evaluate(() => window.__game.room.roomId);
  const revealed = (ps) => Promise.all(ps.map(p => p.evaluate(() => !!document.getElementById('hidden-reveal') || window.__rv.start > 0)));
  // 39-4단계: 해금 = 방 상태 (브라우저 영구 기록 아님)
  const unlocked = (ps) => Promise.all(ps.map(p => p.evaluate(() => (window.__game.room.state.hidden & 1) !== 0)));
  const hasCard = (p) => p.evaluate(() => !!document.querySelector('#class-cards .class-card[data-cls="moonbunny"]'));
  const tryBunny = async (p) => {
    await p.evaluate(() => { window.__ce = []; window.__game.room.onMessage('classError', (e) => window.__ce.push(e.reason)); window.__game.room.send('chooseClass', { cls: 'moonbunny' }); });
    await sleep(600);
    return p.evaluate(() => ({ cls: window.__game.room.state.players.get(window.__game.room.sessionId).cls, err: window.__ce }));
  };
  // 헤드리스에서 화면 여러 개가 같이 그려지면 입력 하나가 0.5초씩 걸려서, 입력하는 동안만 게임 그리기를 잠깐 멈춤 (실제 기기와 비슷한 속도)
  const pause = (ps, on) => Promise.all(ps.map(p => p.evaluate((on) => { const l = window.__game.game.loop; on ? l.sleep() : l.wake(); }, on)));
  const logoBox = async (p) => { await p.locator('#class-moon').scrollIntoViewIfNeeded(); return p.locator('#class-moon').boundingBox(); };
  // 1단계: 로고 누르기 (마우스 클릭 또는 손가락 탭)
  const press = async (p, ps, { n = RULE.taps, gap = 80, touch = false } = {}) => {
    const b = await logoBox(p); await pause(ps, true);
    const t0 = Date.now();
    for (let i = 0; i < n; i++) { const x = b.x + b.width / 2, y = b.y + b.height / 2; if (touch) await p.touchscreen.tap(x, y); else await p.mouse.click(x, y); if (gap) await sleep(gap); }
    const ms = Date.now() - t0; await pause(ps, false); return ms;
  };
  // 2단계: 방향 (PC 방향키 · 터치 기기 스와이프)
  const keys = async (p, steps) => { for (const s of steps) { await p.keyboard.press(ARROW[s]); await sleep(50); } };
  const swipes = async (p, steps) => {
    const cdp = await p.context().newCDPSession(p);
    const vp = p.viewportSize(); const cx = vp.width / 2, cy = vp.height / 2, L = SWIPE_PX * 2.5;
    for (const s of steps) {
      const [dx, dy] = { u: [0, -L], d: [0, L], l: [-L, 0], r: [L, 0] }[s];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx - dx / 2, y: cy - dy / 2 }] });
      for (let k = 1; k <= 4; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: cx - dx / 2 + dx * k / 4, y: cy - dy / 2 + dy * k / 4 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(60);
    }
    await cdp.detach();
  };
  const noReveal = async (ps, name) => { await sleep(900); const r = await revealed(ps); check(name, r.every(v => !v), JSON.stringify(r)); };
  const saveHidden = async (p) => {
    const code = await roomOf(p);
    await p.evaluate(() => window.__game.room.send('debug', { action: 'saveNow' })); await sleep(1500);
    const f = path.join(E2E.outDir(`saves_${PORT}`), `${code}.save.json`);
    if (!fs.existsSync(f)) return -1;
    const t = fs.readFileSync(f, 'utf8');
    const txt = t.startsWith('z1:') ? zlib.inflateRawSync(Buffer.from(t.slice(3), 'base64')).toString('utf8') : t;
    const j = JSON.parse(txt);
    return { room: j.hidden === true, players: j.players.filter(q => q.hidden).length };
  };

  try {
    // ════ ① PC 혼자 (마우스 + 방향키) ════
    const K = await open({}, '', false, true);
    check('옛 영구 해금 기록은 지워짐 · 안 씀', await K.evaluate((k) => localStorage.getItem(k) === null, HKEY));
    const texts = await K.evaluate(() => document.body.innerText + ' ' + document.body.innerHTML);
    check('비밀 방법은 화면에 안 씀', !/↑\s*↑\s*↓|번 탭|번 클릭|달님을.*(탭|클릭)/.test(texts));
    check('도움말: "어딘가에 숨은 친구가 있어요…" 한 줄', /어딘가에 숨은 친구가 있어요…/.test(texts));
    const cards0 = await K.evaluate(() => [...document.querySelectorAll('#class-cards .class-card')].map(c => c.dataset.cls));
    check('처음엔 아기 달토끼 칸 없음', !cards0.includes('moonbunny'), cards0.join(','));
    const lb = await logoBox(K);
    check('로고 누르는 자리가 있음', lb && lb.width > 20 && lb.height > 20, JSON.stringify(lb));

    await keys(K, RULE.steps);
    await noReveal([K], '방향만 입력: 안 열림');
    const slow = await press(K, [K], { gap: Math.ceil(RULE.tapMs / (RULE.taps - 1)) + 150 });
    await keys(K, RULE.steps);
    await noReveal([K], `너무 천천히 누름(${slow}ms) → 방향: 안 열림`);
    await press(K, [K], { n: RULE.taps - 1 });
    await keys(K, RULE.steps);
    await noReveal([K], '횟수 모자람 → 방향: 안 열림');
    await press(K, [K]);
    await keys(K, RULE.steps.map((s, i) => (i === RULE.steps.length - 1 ? FLIP[s] : s)));
    await noReveal([K], '마지막 방향이 틀림: 안 열림');
    await press(K, [K]);
    await sleep(RULE.nextMs + 1500);
    await keys(K, RULE.steps);
    await noReveal([K], '시간이 지나서 방향 입력: 안 열림');
    check('실패한 시도들: 해금 안 됨', !(await unlocked([K]))[0]);

    const okMs = await press(K, [K]);
    check(`마우스로 로고 누르기 (${okMs}ms, 제한 ${RULE.tapMs}ms)`, okMs < RULE.tapMs);
    await sleep(1500);
    await keys(K, RULE.steps);
    await sleep(400);
    check('PC 혼자: 해금 연출 시작', (await revealed([K]))[0]);
    await sleep(2800);
    await K.screenshot({ path: OUT + 'reveal_pc.png' });
    const title = await K.evaluate(() => document.querySelector('#hidden-reveal .hr-title')?.textContent || '');
    check('큰 글씨 "✨ 히든 캐릭터 해금! 아기 달토끼 ✨"', title === '✨ 히든 캐릭터 해금! 아기 달토끼 ✨', title);
    const sub = await K.evaluate(() => document.querySelector('#hidden-reveal .hr-sub')?.textContent || '');
    check('혼자: "○○ 님이 숨은 친구를 찾았어요!"', /님이 숨은 친구를 찾았어요!/.test(sub), sub);
    const art = await K.evaluate(() => { const i = document.querySelector('#hidden-reveal .hr-art'); return i ? { ok: i.complete && i.naturalWidth > 0, land: i.classList.contains('land'), render: getComputedStyle(i).imageRendering, src: i.src } : null; });
    check('달토끼 큰 그림(47단계 새 그림 moonbunny_portrait · 부드럽게)이 떨어져 착지', art && art.ok && art.land && art.render === 'auto' && /moonbunny_portrait\.png/.test(art.src), JSON.stringify(art));
    const sparks = await K.evaluate(() => document.querySelectorAll('#hidden-reveal .hr-spark').length);
    const dust = await K.evaluate(() => window.__rv.dust);
    check('착지 먼지 + 반짝이', sparks > 5 && dust > 0, `spark ${sparks} dust ${dust}`);
    const reds = await K.evaluate(() => {
      const bad = [];
      const isRed = (s) => { for (const m of String(s).matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)) { const [r, g, b] = [+m[1], +m[2], +m[3]]; if (r > 180 && g < 110 && b < 110) return true; } return false; };
      for (const e of document.querySelectorAll('#hidden-reveal, #hidden-reveal *')) {
        const cs = getComputedStyle(e);
        for (const k of ['color', 'backgroundColor', 'textShadow', 'boxShadow', 'borderColor', 'backgroundImage']) if (isRed(cs[k])) bad.push(`${e.className}:${k}`);
      }
      for (const f of window.__rv.flashes) if (/red|rgb\(2\d\d, [0-9]{1,2}, [0-9]{1,2}\)/i.test(f.bg)) bad.push('flash:' + f.bg);
      return bad;
    });
    check('빨간색 안 씀', reds.length === 0, reds.join(','));
    const rv = await K.evaluate(() => window.__rv);
    const fl = rv.flashes.filter((f, i, a) => i === 0 || f.at - a[i - 1].at > 100);
    const maxIn1s = Math.max(0, ...fl.map(f => fl.filter(g => g.at >= f.at && g.at < f.at + 1000).length));
    check('하얀색 → 금색 번쩍임, 1초에 3번 이하', fl.length >= 2 && maxIn1s <= 3 && /255, 255, 255/.test(fl[0].bg) && /255, 211, 77/.test(fl[1].bg), `${fl.length}번 · 1초 최대 ${maxIn1s}`);
    check('흔들림 1.5초 뒤 번쩍임 · 보통 화면 = 큰 흔들림', rv.shake.includes('hr-shake') && fl[0] && fl[0].at - rv.start > 1300 && fl[0].at - rv.start < 1800, `${rv.shake} ${fl[0] ? Math.round(fl[0].at - rv.start) : -1}ms`);
    await sleep(700);
    const cardsK = await K.evaluate(() => [...document.querySelectorAll('#class-cards .class-card')].map(c => c.dataset.cls));
    check('연출 뒤 선택 화면에 아기 달토끼 칸 · 이 방 해금', cardsK.includes('moonbunny') && (await unlocked([K]))[0], cardsK.join(','));
    check('브라우저에 영구 기록을 남기지 않음', await K.evaluate((k) => localStorage.getItem(k) === null, HKEY));
    await sleep(2600);
    await K.screenshot({ path: OUT + 'reveal_after.png' });
    // 중간에 들어온 사람도 그 방이면 고를 수 있음
    const kcode = await roomOf(K);
    const J = await open({}, kcode, false);
    await sleep(600);
    check('중간에 들어온 사람: 달토끼 칸 있음', await hasCard(J));
    const tj = await tryBunny(J);
    check('중간에 들어온 사람: 달토끼 고르기', tj.cls === 'moonbunny', JSON.stringify(tj));
    const tk = await tryBunny(K);
    check('해금한 사람: 달토끼 고르기', tk.cls === 'moonbunny', JSON.stringify(tk));
    const sk = await saveHidden(K);
    check('이어하기 저장: 방(판)에 해금 기록 · 플레이어별 기록 없음', sk.room && sk.players === 0, JSON.stringify(sk));
    // 같은 브라우저로 새 방을 만들면 다시 숨겨짐
    const N = await open({}, '', false, false, K.context());
    await sleep(600);
    check('새 방: 달토끼 칸 없음 (다시 숨겨짐)', !(await hasCard(N)) && !(await unlocked([N]))[0]);
    const tn = await tryBunny(N);
    check('새 방: 달토끼 못 고름', tn.cls !== 'moonbunny' && tn.err.some(r => /만나지 못한/.test(r)), JSON.stringify(tn));
    await N.close(); await J.context().close();
    // 이어하기: 모두 나간 뒤 같은 코드로 다시 열면 해금 · 고른 직업 그대로
    await K.context().close();
    await sleep(1500);
    const R = await open({}, kcode, false);
    await sleep(800);
    const rs = await R.evaluate(() => ({ code: window.__game.room.roomId, open: (window.__game.room.state.hidden & 1) !== 0 }));
    check('이어하기: 같은 판이면 해금 유지', rs.code === kcode && rs.open === true && await hasCard(R), JSON.stringify(rs));
    const tr = await tryBunny(R);
    check('이어하기: 달토끼 고르기', tr.cls === 'moonbunny', JSON.stringify(tr));
    await R.context().close();

    // ════ ② 아이패드 혼자 (탭 + 스와이프) ════
    const T = await open({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }, '', false);
    await press(T, [T], { touch: true });
    await keys(T, []);
    await swipes(T, RULE.steps.slice(0, 3));
    await press(T, [T], { touch: true, n: 1 }); // 중간에 탭은 스와이프로 안 셈
    await noReveal([T], '아이패드: 스와이프 일부만: 안 열림');
    await sleep(RULE.nextMs + 1000);
    const tapMs = await press(T, [T], { touch: true });
    await pause([T], true);
    await swipes(T, RULE.steps);
    await pause([T], false);
    await sleep(500);
    check(`아이패드 혼자: 로고 탭(${tapMs}ms) → 화면 스와이프 → 해금 연출`, (await revealed([T]))[0]);
    await sleep(2700);
    await T.screenshot({ path: OUT + 'reveal_ipad.png' });
    await sleep(800);
    check('아이패드: 이 방 해금 · 달토끼 칸', (await unlocked([T]))[0] && await hasCard(T));
    await T.context().close();

    // ════ ③ 여럿이 있는 방: 한 사람이 열면 모두 ════
    const A = await open({}, '', false);
    const code = await roomOf(A);
    const B = await open({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }, code, false);
    const O = await open({}, code, true); // 이미 게임 중 · 부드러운 화면
    await O.evaluate(() => window.__game.room.send('chooseClass', { cls: 'warrior' })); await sleep(800);
    const all = [A, B, O];
    await press(O, all).catch(() => {}); // 게임 중인 사람은 로고가 안 보임
    await keys(O, RULE.steps);
    await noReveal(all, '게임 중(직업 고른 뒤)인 사람: 안 열림');
    await press(A, all);
    await keys(B, RULE.steps);
    await noReveal(all, '누른 사람과 방향 입력한 사람이 다르면: 안 열림');
    await sleep(RULE.nextMs + 1000);
    await press(A, all);
    await sleep(800);
    await keys(A, RULE.steps);
    await sleep(500);
    const r3 = await revealed(all);
    check('여럿: 방 안 모두에게 해금 연출 (게임 중인 사람 포함)', r3.every(Boolean), JSON.stringify(r3));
    await sleep(3000);
    const sub3 = await A.evaluate(() => document.querySelector('#hidden-reveal .hr-sub')?.textContent || '');
    check('여럿: "○○ 님 덕분에 모두 숨은 친구를 만났어요!"', /님 덕분에 모두 숨은 친구를 만났어요!/.test(sub3), sub3);
    const ro = await O.evaluate(() => window.__rv);
    const ra = await A.evaluate(() => window.__rv);
    check('부드러운 화면: 흔들림·번쩍임 약하게', !ro.shake.includes('hr-shake') && ro.shake.includes('hr-shake-soft') && ro.flashes.length > 0 && Math.max(...ro.flashes.map(f => f.o)) <= 0.35 && Math.max(...ra.flashes.map(f => f.o)) > 0.6, `soft peak ${Math.max(...ro.flashes.map(f => f.o))} / 보통 ${Math.max(...ra.flashes.map(f => f.o))}`);
    await sleep(800);
    const u3 = await unlocked(all);
    check('그 방 전체 해금 (모두에게 보임)', u3.every(Boolean), JSON.stringify(u3));
    const cB = await B.evaluate(() => !!document.querySelector('#class-cards .class-card[data-cls="moonbunny"]'));
    check('다른 사람(아이패드) 선택 화면에도 달토끼 칸', cB);
    await sleep(2500);
    // 게임 중이던 사람: 직업은 판 시작 때만 바꿀 수 있어서, 해금 직후 직업 칸이 다시 열리고 달토끼만 고를 수 있음 (한 번)
    const sw = await O.evaluate(() => { const m = document.getElementById('class-modal'); const k = document.getElementById('class-keep'); return { open: !m.hidden && m.classList.contains('swap'), keep: !!k && !k.hidden, card: !!m.querySelector('.class-card[data-cls="moonbunny"]') }; });
    check('게임 중이던 사람: 해금 직후 직업 칸이 다시 열림 (달토끼 · "그대로" 버튼)', sw.open && sw.keep && sw.card, JSON.stringify(sw));
    await O.screenshot({ path: OUT + 'swap_offer.png' });
    await O.click('#class-cards .class-card[data-cls="moonbunny"]'); await sleep(700);
    const so = await O.evaluate(() => ({ cls: window.__game.room.state.players.get(window.__game.room.sessionId).cls, modal: !document.getElementById('class-modal').hidden }));
    check('게임 중이던 사람: 달토끼로 바뀌고 창이 닫힘', so.cls === 'moonbunny' && !so.modal, JSON.stringify(so));
    const again = await O.evaluate(async () => { window.__ce = []; window.__game.room.onMessage('classError', (e) => window.__ce.push(e.reason)); window.__game.room.send('chooseClass', { cls: 'warrior' }); await new Promise(r => setTimeout(r, 500)); return { cls: window.__game.room.state.players.get(window.__game.room.sessionId).cls, err: window.__ce }; });
    check('바꾼 뒤에는 다시 판 중간에 직업 못 바꿈', again.cls === 'moonbunny' && again.err.length > 0, JSON.stringify(again));
    const n3 = await saveHidden(A);
    check('서버 저장: 방(판) 해금 기록 하나', n3.room && n3.players === 0, JSON.stringify(n3));
  } catch (e) {
    fails++; console.log('❌ 예외', e.message);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
    console.log(fails ? `\n실패 ${fails}` : '\n모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
