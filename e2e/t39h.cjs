// 39단계 5·6: 히든 해금 (터치 기기 + 키보드 기기 합동 비밀) + 해금 연출
//   터치 기기가 로고의 달님을 3초 안에 7번 탭 → 10초 안에 키보드 기기가 ↑↑↓↓←→←→
//   혼자서는 안 열림 · 마우스 클릭은 안 셈 · 늦으면 안 열림
//   성공하면 방 안 모두에게 연출 · 두 사람만 영구 해금(브라우저 + 서버 저장) · 빨간색 없음 · 번쩍임 1초에 3번 이하
const E2E = require('./lib.cjs');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3394, OUT = E2E.outDir('s39');
const CODE = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight'];
const HKEY = 'coop-survival.hidden.v1';

// 연출 관찰: 번쩍임이 켜지는 순간 · 흔들림 클래스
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
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  const open = async (ctxOpts, room, soft) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, ...ctxOpts });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript((soft) => {
      localStorage.setItem('coop-survival.tutorialDone', '1');
      localStorage.setItem('coop-survival.settings', JSON.stringify({ softScreen: soft }));
    }, soft);
    await p.addInitScript(watchReveal);
    await p.goto(`http://localhost:${PORT}/?${room ? `room=${room}&` : ''}debug=1&quick=1`);
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await p.evaluate(() => { window.__sent = []; const r = window.__game.room; const s = r.send.bind(r); r.send = (t, m) => { if (t === 'secret') window.__sent.push(m.s); return s(t, m); }; });
    return p;
  };
  try {
    // 키보드 기기(PC) · 터치 기기(아이패드) · 구경꾼(이미 게임 중, 부드러운 화면 켬)
    const K = await open({}, '', false);
    const room = await K.evaluate(() => window.__game.room.roomId);
    const T = await open({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }, room, false);
    const O = await open({}, room, true);
    await O.evaluate(() => window.__game.room.send('chooseClass', { cls: 'warrior' }));
    await sleep(800);
    const all = [K, T, O];

    // 화면 어디에도 비밀 방법이 없음 · 도움말 한 줄
    const texts = await K.evaluate(() => document.body.innerText + ' ' + document.body.innerHTML);
    check('비밀 방법은 화면에 안 씀 (↑↑↓↓ · 7번 같은 글 없음)', !/↑\s*↑\s*↓|7번 탭|달님을.*탭/.test(texts));
    check('도움말: "어딘가에 숨은 친구가 있어요…" 한 줄', /어딘가에 숨은 친구가 있어요…/.test(texts));
    const cards0 = await K.evaluate(() => [...document.querySelectorAll('#class-cards .class-card')].map(c => c.dataset.cls));
    check('처음엔 아기 달토끼 칸 없음', !cards0.includes('moonbunny'), cards0.join(','));

    const moonBox = async () => { await T.locator('#class-moon').scrollIntoViewIfNeeded(); return T.locator('#class-moon').boundingBox(); };
    // 헤드리스에서 화면 3개가 같이 그려지면 탭 하나가 0.5초씩 걸려서, 탭하는 동안만 게임 그리기를 잠깐 멈춤 (실제 기기와 비슷한 속도)
    const pause = (on) => Promise.all(all.map(p => p.evaluate((on) => { const l = window.__game.game.loop; on ? l.sleep() : l.wake(); }, on)));
    const tapMoon = async (n, gap = 120) => { const b = await moonBox(); await pause(true); const t0 = Date.now(); for (let i = 0; i < n; i++) { await T.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); if (gap) await sleep(gap); } const ms = Date.now() - t0; await pause(false); return ms; };
    const typeCode = async (p) => { for (const k of CODE) { await p.keyboard.press(k); await sleep(60); } };
    const revealed = () => Promise.all(all.map(p => p.evaluate(() => !!document.getElementById('hidden-reveal') || window.__rv.start > 0)));
    const noReveal = async (name) => { await sleep(900); const r = await revealed(); check(name, r.every(v => !v), JSON.stringify(r)); };

    const mb = await moonBox();
    check('로고 달님 터치 칸이 있음', mb && mb.width > 20 && mb.height > 20, JSON.stringify(mb));

    // ── 혼자서는 안 열림 ──
    await typeCode(K);
    await noReveal('PC 비밀 입력만: 안 열림');
    const b = await moonBox();
    for (let i = 0; i < 7; i++) { await T.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await sleep(100); }
    await typeCode(K);
    await noReveal('달님을 마우스로 7번 클릭 + PC 입력: 안 열림 (손가락만 셈)');
    const slow = await tapMoon(7, 600);
    await typeCode(K);
    await noReveal(`3초 넘게 천천히 7번 탭(${slow}ms) + PC 입력: 안 열림`);
    const fastMs = await tapMoon(7);
    await typeCode(T);
    const tSent = await T.evaluate(() => window.__sent.slice());
    check(`터치 기기: 3초 안에 7번 탭(${fastMs}ms) → 달님 신호 보냄`, fastMs < 3000 && tSent.includes('moon'), JSON.stringify(tSent));
    await noReveal('같은 기기가 탭 + 키 입력: 안 열림 (혼자서는 안 됨)');
    await sleep(10500);
    await typeCode(K);
    await noReveal('탭하고 10초 지나서 PC 입력: 안 열림');
    await tapMoon(7);
    await typeCode(O);
    await noReveal('직업을 이미 고른(게임 중) 사람의 입력: 안 열림');
    const lsMid = await Promise.all(all.map(p => p.evaluate((k) => localStorage.getItem(k), HKEY)));
    check('실패한 시도들: 아무도 해금 안 됨', lsMid.every(v => !v), JSON.stringify(lsMid));

    // ── 성공: 탭 7번(3초 안) → 10초 안에 PC 입력 ──
    const okMs = await tapMoon(7);
    console.log('성공 탭', okMs, 'ms');
    await sleep(2500);
    await typeCode(K);
    await sleep(400);
    const r1 = await revealed();
    if (!r1[0]) console.log('보낸 비밀 신호', JSON.stringify(await Promise.all(all.map(p => p.evaluate(() => [window.__sent, !document.getElementById('class-modal')?.hidden, (() => { const r = window.__game.room; return r.state.players.get(r.sessionId).picking; })()])))));
    check('합동 비밀 성공 → 방 안 모두에게 해금 연출 (구경꾼 포함)', r1.every(Boolean), JSON.stringify(r1));
    await sleep(2800);
    await K.screenshot({ path: OUT + 'reveal_pc.png' });
    await T.screenshot({ path: OUT + 'reveal_ipad.png' });
    const title = await K.evaluate(() => document.querySelector('#hidden-reveal .hr-title')?.textContent || '');
    check('큰 글씨 "✨ 히든 캐릭터 해금! 아기 달토끼 ✨"', title === '✨ 히든 캐릭터 해금! 아기 달토끼 ✨', title);
    const art = await K.evaluate(() => { const i = document.querySelector('#hidden-reveal .hr-art'); return i ? { ok: i.complete && i.naturalWidth > 0, land: i.classList.contains('land'), render: getComputedStyle(i).imageRendering } : null; });
    check('달토끼 큰 그림이 떨어져 착지 (NEAREST 픽셀)', art && art.ok && art.land && /pixelated|crisp/.test(art.render), JSON.stringify(art));
    const sparks = await K.evaluate(() => document.querySelectorAll('#hidden-reveal .hr-spark').length);
    const dust = await K.evaluate(() => window.__rv.dust);
    check('착지 먼지 + 반짝이', sparks > 5 && dust > 0, `spark ${sparks} dust ${dust}`);
    // 빨간색 없음 (연출 안 모든 요소의 색)
    const reds = await K.evaluate(() => {
      const bad = [];
      const isRed = (s) => { for (const m of String(s).matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)) { const [r, g, b] = [+m[1], +m[2], +m[3]]; if (r > 180 && g < 110 && b < 110) return true; } return false; };
      for (const e of document.querySelectorAll('#hidden-reveal, #hidden-reveal *')) {
        const cs = getComputedStyle(e);
        for (const k of ['color', 'backgroundColor', 'textShadow', 'boxShadow', 'borderColor', 'backgroundImage']) if (isRed(cs[k])) bad.push(`${e.className}:${k}`);
      }
      for (const f of window.__rv.flashes) if (/#f[0-9a-f]0000|red|rgb\(2\d\d, [0-9]{1,2}, [0-9]{1,2}\)/i.test(f.bg)) bad.push('flash:' + f.bg);
      return bad;
    });
    check('빨간색 안 씀', reds.length === 0, reds.join(','));
    const rv = await K.evaluate(() => window.__rv);
    const fl = rv.flashes.filter((f, i, a) => i === 0 || f.at - a[i - 1].at > 100);
    const maxIn1s = Math.max(0, ...fl.map(f => fl.filter(g => g.at >= f.at && g.at < f.at + 1000).length));
    check('하얀색 → 금색 번쩍임, 1초에 3번 이하', fl.length >= 2 && maxIn1s <= 3 && /255, 255, 255|#ffffff/i.test(fl[0].bg) && /255, 211, 77|#ffd34d/i.test(fl[1].bg), `${fl.length}번 · 1초 최대 ${maxIn1s} · ${fl.map(f => f.bg).join(' → ')}`);
    check('흔들림 (보통 화면 = 큰 흔들림)', rv.shake.includes('hr-shake'), rv.shake.join(','));
    const flStart = fl[0] ? fl[0].at - rv.start : -1;
    check('흔들림 1.5초 뒤 번쩍임', flStart > 1300 && flStart < 1800, `${Math.round(flStart)}ms`);
    const ro = await O.evaluate(() => window.__rv);
    check('부드러운 화면: 흔들림·번쩍임 약하게', !ro.shake.includes('hr-shake') && ro.shake.includes('hr-shake-soft') && ro.flashes.length > 0 && Math.max(...ro.flashes.map(f => f.o)) <= 0.35 && Math.max(...rv.flashes.map(f => f.o)) > 0.6, `soft ${ro.shake} peak ${Math.max(...ro.flashes.map(f => f.o))} / 보통 ${Math.max(...rv.flashes.map(f => f.o))}`);

    // 선택 화면에 달토끼 칸
    await sleep(600);
    const cardsK = await K.evaluate(() => [...document.querySelectorAll('#class-cards .class-card')].map(c => c.dataset.cls));
    const cardsT = await T.evaluate(() => [...document.querySelectorAll('#class-cards .class-card')].map(c => c.dataset.cls));
    check('연출 뒤 두 사람 선택 화면에 아기 달토끼 칸', cardsK.includes('moonbunny') && cardsT.includes('moonbunny'), `${cardsK} / ${cardsT}`);
    const ls = await Promise.all(all.map(p => p.evaluate((k) => localStorage.getItem(k), HKEY)));
    check('두 사람 영구 해금(브라우저 저장) · 구경꾼은 아님', ls[0] === '1' && ls[1] === '1' && !ls[2], JSON.stringify(ls));
    await sleep(3200);
    const gone = await Promise.all(all.map(p => p.evaluate(() => !document.getElementById('hidden-reveal'))));
    check('연출 끝나면 사라짐', gone.every(Boolean), JSON.stringify(gone));
    await K.screenshot({ path: OUT + 'reveal_after.png' });

    // 서버 저장에도 기록
    await K.click('#class-cards .class-card[data-cls="moonbunny"]'); await sleep(600);
    const clsK = await K.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).cls; });
    check('해금한 사람은 아기 달토끼로 시작 가능', clsK === 'moonbunny', clsK);
    await O.evaluate(() => window.__game.room.send('chooseClass', { cls: 'moonbunny' })); await sleep(400);
    const clsO = await O.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).cls; });
    check('구경꾼은 여전히 못 고름', clsO !== 'moonbunny', clsO);
    await K.evaluate(() => window.__game.room.send('debug', { action: 'saveNow' })); await sleep(1500);
    const dir = E2E.outDir(`saves_${PORT}`);
    const files = [];
    const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else files.push(p); } };
    walk(dir);
    const txt = files.map(f => { try { const t = fs.readFileSync(f, 'utf8'); return t.startsWith('z1:') ? zlib.inflateRawSync(Buffer.from(t.slice(3), 'base64')).toString('utf8') : t; } catch { return ''; } }).join('\n');
    const nHidden = (txt.match(/"hidden":true/g) || []).length;
    check('서버 저장에도 해금 기록 (두 사람)', nHidden >= 2, `${files.length}개 파일 · hidden:true ${nHidden}개`);
  } catch (e) {
    fails++; console.log('❌ 예외', e.message);
  } finally {
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
    await browser.close();
    console.log(fails ? `\n실패 ${fails}` : '\n모두 통과');
    process.exit(fails ? 1 : 0);
  }
})();
