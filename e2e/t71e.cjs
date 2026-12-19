// 71단계: 기록 이름 색 칭호 — 헬 15일(노랑) · 무한 들어가기(하늘) · 무한 10일(보라) · 100일(반짝이) · 200일(무지개)
//  서버에 사람 id 로 영구 저장 · 가장 높은 것 하나 · 상점 이름표 색보다 위 · 빨강 없음 · 부드러운 화면이면 멈춘 색 · 운영자 미리 보기
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const KEY = 'k' + require('crypto').randomBytes(12).toString('hex');
const PORT = E2E.port(3715), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('t71e');
const NR = require(E2E.ROOT + '/server/dist/shared/src/data/nameRank.js');
const PID = 'rankpid00001';
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const rank = (p) => p.evaluate(() => window.__game.room.state.players.get(window.__game.room.sessionId)?.nameRank);
const shown = (p) => p.evaluate(() => { const s = window.__game.game.scene.getScene('game'); return s.localView?.nameShown; });
const toast = (p) => p.evaluate(() => document.getElementById('soft-notice')?.textContent ?? '');
async function morning(p) {
  await dbg(p, { action: 'skipPhase' }); await sleep(500); // 밤
  await dbg(p, { action: 'nuke' });
  await dbg(p, { action: 'skipPhase' }); await sleep(900); // 아침
}
async function open(browser, q, soft = true) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  await p.addInitScript(([PID, soft]) => {
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.pid', PID);
    localStorage.setItem('coop-survival.name', '기록왕');
    const s = JSON.parse(localStorage.getItem('coop-survival.settings') || '{}');
    s.softScreen = soft;
    localStorage.setItem('coop-survival.settings', JSON.stringify(s));
  }, [PID, soft]);
  await p.goto(BASE + q);
  return p;
}
async function inGame(p) {
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(600);
  await dbg(p, { action: 'safeOff' });
  await dbg(p, { action: 'god', on: true });
}

(async () => {
  const server = await E2E.startServer(PORT, { ADMIN_KEY: KEY, DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '900' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    // ── 공용 데이터
    check('칭호 5단계 · 빨강 계열 없음', NR.NAME_RANKS.length === 6 && NR.NAME_RANKS.slice(1).every(r => { const n = parseInt(r.color.slice(1), 16); const R = n >> 16, G = (n >> 8) & 255, B = n & 255; return !(R > 200 && G < 150 && B < 150); }) && NR.NAME_RAINBOW.colors.every(c => { const n = parseInt(c.slice(1), 16); return !((n >> 16) > 200 && ((n >> 8) & 255) < 150); }));
    check('무한 n일 → 칭호', NR.endlessRankFor(9) === 0 && NR.endlessRankFor(10) === 3 && NR.endlessRankFor(99) === 3 && NR.endlessRankFor(100) === 4 && NR.endlessRankFor(200) === 5);
    check('반짝이·무지개는 느림 (1초에 2번 이하)', NR.NAME_SHIMMER.periodMs >= 500 && NR.NAME_RAINBOW.periodMs >= 500);
    check('칭호가 상점 이름표보다 위', NR.nameColorWith(2, '#ff9ad0') === '#8fd8ff' && NR.nameColorWith(0, '#ff9ad0') === '#ff9ad0');

    // ── 헬 15일 버티기 → 노랑
    const A = await open(browser, '?debug=1&quick=1&diff=hell');
    await inGame(A);
    check('처음엔 칭호 없음', (await rank(A)) === 0 && (await shown(A)) === '#ffffff', `${await rank(A)} ${await shown(A)}`);
    await send(A, 'setLook', { nameColor: 'name_pink', petDeco: '' }); await sleep(300);
    check('상점 이름표 색 (칭호 없을 때)', (await shown(A)) === '#ff9ad0', await shown(A));
    await dbg(A, { action: 'setDay', day: 14 });
    await morning(A);
    check('헬 14번째 밤 넘김 → 아직 없음', (await rank(A)) === 0, String(await rank(A)));
    await morning(A);
    check('헬 15번째 밤 넘김 → 노란 이름 (상점 색보다 위)', (await rank(A)) === 1 && (await shown(A)) === '#ffe14d', `${await rank(A)} ${await shown(A)}`);
    check('알림: 새 이름 색', (await toast(A)).includes('노란 이름'), await toast(A));
    // ── 무한 들어가기 → 하늘
    await dbg(A, { action: 'clearGame' }); await sleep(1200);
    await send(A, 'endlessChoice', { go: true }); await sleep(1000);
    check('무한 모드 들어가기 → 하늘색', (await rank(A)) === 2 && (await shown(A)) === '#8fd8ff', `${await rank(A)} ${await shown(A)}`);
    await dbg(A, { action: 'endlessDay', n: 9 }); await sleep(300);
    await morning(A);
    check('무한 10일 넘기기 → 보라', (await rank(A)) === 3 && (await shown(A)) === '#c49bff', `${await rank(A)} ${await shown(A)}`);
    await dbg(A, { action: 'endlessDay', n: 99 }); await sleep(300);
    await morning(A);
    check('무한 100일 넘기기 → 반짝이 (부드러운 화면: 멈춘 색)', (await rank(A)) === 4 && (await shown(A)) === NR.NAME_SHIMMER.from, `${await rank(A)} ${await shown(A)}`);
    await dbg(A, { action: 'endlessDay', n: 199 }); await sleep(300);
    await morning(A);
    check('무한 200일 넘기기 → 무지개빛', (await rank(A)) === 5 && (await shown(A)) === 'rainbow', `${await rank(A)} ${await shown(A)}`);
    await A.screenshot({ path: OUT + 'rainbow_soft.png' });
    const stored = await (await fetch(`http://localhost:${PORT}/api/endless/best?pid=${PID}`)).json();
    check('서버에 저장 (rank 5)', stored.rank === 5, JSON.stringify(stored));
    errors.push(...A.errors);
    await A.context().close();

    // ── 다른 판(부드러운 화면 끔): 들어오자마자 무지개 · 낮은 기록은 덮어쓰지 않음 · 타이틀에 보임
    const B = await open(browser, '', false);
    await B.waitForSelector('#title:not([hidden])', { timeout: 20000 });
    await sleep(800);
    const best = await B.textContent('#title-endless-best');
    check('타이틀: 🏷️ 내 이름 색 무지개빛', best.includes('무지개빛 이름'), best);
    await B.goto(BASE + '?debug=1&quick=1&diff=hell');
    await inGame(B);
    await sleep(500);
    check('새 판에 들어오면 무지개 칭호 그대로', (await rank(B)) === 5, String(await rank(B)));
    await dbg(B, { action: 'setDay', day: 15 });
    await morning(B);
    const st2 = await (await fetch(`http://localhost:${PORT}/api/endless/best?pid=${PID}`)).json();
    check('헬 15일 또 버텨도 더 낮은 칭호로 안 바뀜', (await rank(B)) === 5 && st2.rank === 5, `${await rank(B)} / ${st2.rank}`);
    await B.screenshot({ path: OUT + 'rainbow.png' });

    // ── 운영자: 미리 보기 (이 판만 · 기록은 그대로)
    await B.evaluate(() => { window.__ar = null; window.__game.room.onMessage('adminResult', (e) => (window.__ar = e)); });
    await send(B, 'adminLogin', { key: KEY }); await sleep(400);
    for (const n of [4, 1]) {
      await B.evaluate(() => (window.__ar = null));
      await send(B, 'admin', { op: 'nameRank', n });
      await B.waitForFunction(() => window.__ar, null, { timeout: 4000 });
      await sleep(300);
    }
    check('운영자 이름 색 미리 보기 → 노랑 (이 판만)', (await rank(B)) === 1 && (await shown(B)) === '#ffe14d', `${await rank(B)} ${await shown(B)}`);
    await B.evaluate(() => (window.__ar = null));
    await send(B, 'admin', { op: 'nameRankInfo' });
    await B.waitForFunction(() => window.__ar, null, { timeout: 4000 });
    const info = await B.evaluate(() => window.__ar);
    check('운영자 [저장된 이름 색 보기]: 서버 기록은 무지개 그대로', info.ok && info.rank === 5 && info.text.includes('무지개빛'), info.text);
    // 반짝이: 부드러운 화면 끔 → 색이 천천히 바뀜
    await B.evaluate(() => (window.__ar = null));
    await send(B, 'admin', { op: 'nameRank', n: 4 }); await sleep(300);
    const seq = [];
    for (let i = 0; i < 6; i++) { seq.push(await shown(B)); await sleep(250); }
    check('반짝이: 부드러운 화면 끄면 색이 천천히 바뀜', new Set(seq).size >= 3, seq.join(' '));
    check('운영자 창에 이름 색 버튼', await B.evaluate(() => document.querySelectorAll('[data-op="nameRank"]').length === 6 && !!document.querySelector('[data-op="nameRankInfo"]')));
    errors.push(...B.errors);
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
