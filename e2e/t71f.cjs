// 71단계: 플레이 시간 — 화면 왼쪽 위 체력 칸 안에 작게(1:23:45) · 실제 시간(게임 속도 ×3 이어도) · 멈춤 동안 안 셈 · 설정 켜기/끄기 · 저장에 이어짐 · 결과 화면 · 운영자 +60분
const E2E = require('./lib.cjs');
const fs = require('fs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3716), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t71f');
const PT = require(E2E.ROOT + '/server/dist/shared/src/data/playTime.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const sec = (p) => p.evaluate(() => window.__game.room.state.run.playSec);
const label = (p) => p.evaluate(() => { const e = document.getElementById('play-time'); return e && !e.hidden ? e.textContent : ''; });

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    check('모양: 1:23:45 · 0:00:07 · 10:00:00', PT.formatPlayTime(5025) === '1:23:45' && PT.formatPlayTime(7) === '0:00:07' && PT.formatPlayTime(36000) === '10:00:00' && PT.formatPlayTime(-3) === '0:00:00');
    const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); });
    await p.goto(BASE + '?debug=1&quick=1');
    await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(p, 'chooseClass', { cls: 'hunter' }); await sleep(600);
    await dbg(p, { action: 'safeOff' }); await dbg(p, { action: 'god', on: true });
    await sleep(2500);
    const s1 = await sec(p), l1 = await label(p);
    check('왼쪽 위 구석에 ⏱️ h:mm:ss (기본 켜짐)', /^⏱️ 0:00:0\d$/.test(l1) && s1 >= 2, `${l1} (${s1}초)`);
    const box = await p.$eval('#play-time', e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, fs: parseFloat(getComputedStyle(e).fontSize) }; });
    const hp = await p.$eval('#hp', e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom }; });
    check('작게 · 왼쪽 위 구석 (체력 칸 안 · 체력 숫자 아래)', box.x >= hp.x && box.x + box.w <= hp.r + 1 && box.y >= hp.y && box.y + box.h <= hp.b + 1 && hp.x < 40 && box.fs <= 11, JSON.stringify({ box, hp }));
    // 게임 속도 ×3 이어도 실제 시간
    await send(p, 'gameSpeed', { x: 3 }); await sleep(300);
    const a = await sec(p); const t0 = Date.now();
    await sleep(3000);
    const b = await sec(p); const real = (Date.now() - t0) / 1000;
    check('게임 속도 ×3 이어도 실제 시간대로 (3초 → 약 3초)', Math.abs((b - a) - real) <= 1.2, `${b - a}초 / 실제 ${real.toFixed(1)}초`);
    await send(p, 'gameSpeed', { x: 1 }); await sleep(300);
    // 멈춤 동안은 안 셈
    await send(p, 'pause', { on: true }); await sleep(300);
    const c = await sec(p); await sleep(2200); const d = await sec(p);
    check('멈춤 동안은 안 셈', d === c, `${c} → ${d}`);
    await send(p, 'pause', { on: false }); await sleep(1500);
    check('멈춤 풀면 다시 셈', (await sec(p)) > d);
    // 설정 끄기/켜기
    const hasBox = await p.evaluate(() => !!document.getElementById('set-playtime'));
    await p.evaluate(() => { const b = document.getElementById('set-playtime'); b.checked = false; b.dispatchEvent(new Event('change')); });
    await sleep(300);
    check('설정 [⏱️ 플레이 시간] 끄면 숨김', hasBox && (await label(p)) === '', await label(p));
    await p.evaluate(() => { const b = document.getElementById('set-playtime'); b.checked = true; b.dispatchEvent(new Event('change')); });
    await sleep(1200);
    check('다시 켜면 보임', /^⏱️ 0:00:\d\d$/.test(await label(p)), await label(p));
    // 저장에 들어감
    await dbg(p, { action: 'saveNow' }); await sleep(800);
    const dir = E2E.outDir(`saves_${PORT}`);
    const code = await p.evaluate(() => window.__game.room.roomId);
    const file = fs.readdirSync(dir).find(f => f.startsWith(code) && !f.includes('meta'));
    const raw = file ? fs.readFileSync(dir + file, 'utf8') : '';
    const save = raw ? JSON.parse(raw.startsWith('z1:') ? require('zlib').inflateRawSync(Buffer.from(raw.slice(3), 'base64')).toString() : raw) : null;
    check('저장에 플레이 시간 (playMs)', save && save.playMs >= (await sec(p) - 2) * 1000, file + ' ' + save?.playMs);
    // 운영자 +60분 → 1:0x:xx
    await p.evaluate(() => { window.__ar = null; window.__game.room.onMessage('adminResult', (e) => (window.__ar = e)); });
    await send(p, 'adminLogin', { key: KEY }); await sleep(300);
    await send(p, 'admin', { op: 'playTime', min: 60 });
    await p.waitForFunction(() => window.__ar?.op === 'playTime', null, { timeout: 4000 });
    await sleep(400);
    const l2 = await label(p);
    check('운영자 [⏱️ +60분] → 1:00:xx', /^⏱️ 1:00:\d\d$/.test(l2), l2);
    await p.screenshot({ path: OUT + 'corner.png' });
    // 결과 화면
    await dbg(p, { action: 'god', on: false });
    await dbg(p, { action: 'suicide' });
    await p.waitForSelector('#gameover:not([hidden])', { timeout: 15000 });
    await sleep(500);
    const over = await p.textContent('#gameover-playtime');
    check('결과 화면에 ⏱️ 플레이 시간 1:00:xx', /플레이 시간 1:00:\d\d/.test(over), over);
    const e1 = await sec(p); await sleep(2100); const e2 = await sec(p);
    check('끝난 뒤에는 안 셈', e1 === e2, `${e1} → ${e2}`);
    await p.screenshot({ path: OUT + 'gameover.png' });
    check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++;
    console.log('❌ 예외', e);
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(fails ? `\n실패 ${fails}` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
