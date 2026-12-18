// 55단계 (6·7): 끝난 뒤 고르기 · 방장 강퇴
//   ⑥ 전멸 뒤 30초 자동 새 판 없음 → 방장만 [다시 시작] [타이틀로], 다른 사람은 "방장이 고르는 중"
//      방장이 아닌 사람이 보낸 선택은 무시 · 방장이 나가면 다음 사람이 방장 · [타이틀로] 면 모두 타이틀
//   ⑦ 방장은 언제든 강퇴 (플레이어 목록 버튼 + 확인 창) · 강퇴된 사람은 그 판에 다시 못 들어옴 · 방장이 아닌 사람은 강퇴 못 함
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3458), OUT = E2E.outDir('t55d');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; let n = e; while (n) { if (n.hidden) return false; n = n.parentElement; } return getComputedStyle(e).display !== 'none'; }, sel);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const S = (p, k) => p.evaluate((k) => { const st = window.__game.room.state; return k.startsWith('run.') ? st.run[k.slice(4)] : st[k]; }, k);
const waitFor = async (fn, ms = 10000, step = 200) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(step); } return v; };
const errors = [];

async function open(browser, name, url) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript((name) => {
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
  }, name);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  return p;
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1200', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    const A = await open(browser, '방장', URL);
    const code = await A.evaluate(() => window.__game.room.roomId);
    const B = await open(browser, '둘째', `${URL}&room=${code}`);
    const C = await open(browser, '셋째', `${URL}&room=${code}`);
    const aId = await A.evaluate(() => window.__game.room.sessionId);
    const bId = await B.evaluate(() => window.__game.room.sessionId);
    const cId = await C.evaluate(() => window.__game.room.sessionId);
    check('방장 = 먼저 들어온 사람 (모두에게 같게)', (await S(A, 'run.host')) === aId && (await S(B, 'run.host')) === aId && (await S(C, 'run.host')) === aId);
    for (const p of [A, B, C]) await dbg(p, { action: 'bots', on: false });

    // ══ ⑥ 끝난 뒤 고르기 ══
    for (const p of [A, B, C]) await dbg(p, { action: 'suicide' });
    await waitFor(() => S(A, 'gameOver'), 5000);
    check('전멸 → 끝 화면', (await S(A, 'gameOver')) === true && await vis(A, '#gameover'));
    check('방장: [다시 시작] [타이틀로]', (await vis(A, '#btn-ready')) && (await vis(A, '#btn-over-title')) && !(await vis(A, '#over-wait')), `${await txt(A, '#btn-ready')} / ${await txt(A, '#btn-over-title')}`);
    check('다른 사람: "방장이 고르는 중" · 버튼 없음', (await vis(B, '#over-wait')) && (await txt(B, '#over-wait')).includes('방장이 고르는 중') && !(await vis(B, '#btn-ready')) && !(await vis(C, '#btn-over-title')));
    await A.screenshot({ path: `${OUT}/over_host.png` });
    await B.screenshot({ path: `${OUT}/over_guest.png` });
    // 방장이 아닌 사람의 선택 무시
    await send(B, 'overChoice', { go: 'restart' }); await send(C, 'ready');
    await sleep(3500);
    check('3초 넘게 지나도 자동 새 판 없음 · 손님 선택 무시', (await S(A, 'gameOver')) === true && (await S(A, 'run.restartIn')) === 0);
    // 방장이 나감 → 다음 사람 (둘째)
    await A.context().close();
    const newHost = await waitFor(async () => ((await S(B, 'run.host')) === bId ? bId : null), 5000);
    check('방장이 나가면 다음 사람이 방장', newHost === bId);
    await sleep(300);
    check('새 방장 화면에 버튼 · 셋째는 기다림', (await vis(B, '#btn-ready')) && (await vis(C, '#over-wait')));
    await B.click('#btn-ready');
    await waitFor(async () => (await S(C, 'gameOver')) === false, 5000);
    check('[다시 시작] → 바로 새 판 (1일차)', (await S(C, 'gameOver')) === false && (await S(C, 'day')) === 1);

    // [타이틀로] → 모두 타이틀
    for (const p of [B, C]) await dbg(p, { action: 'suicide' });
    await waitFor(() => S(B, 'gameOver'), 5000);
    await sleep(300);
    await B.click('#btn-over-title');
    const atTitle = await waitFor(async () => (await C.evaluate(() => document.body.classList.contains('at-title'))) && (await B.evaluate(() => document.body.classList.contains('at-title'))), 6000);
    check('[타이틀로] → 모두 타이틀', !!atTitle);

    // ══ ⑦ 강퇴 ══
    const H = await open(browser, '왕관', URL);
    const code2 = await H.evaluate(() => window.__game.room.roomId);
    const gCtx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    await gCtx.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '손님'); localStorage.setItem('coop-survival.pid', 'kickme_12345'); });
    const G = await gCtx.newPage();
    G.on('pageerror', e => errors.push(`G: ${e.message}`));
    await G.goto(`${URL}&room=${code2}`);
    await G.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(G, 'chooseClass', { cls: 'warrior' }); await sleep(300);
    const J = await open(browser, '셋', `${URL}&room=${code2}`);
    const gId = await G.evaluate(() => window.__game.room.sessionId);
    const jId = await J.evaluate(() => window.__game.room.sessionId);
    await sleep(600);
    const hk = await H.evaluate(() => [...document.querySelectorAll('#party-list .pr-kick')].map((b) => b.dataset.kick));
    const gk = await G.evaluate(() => document.querySelectorAll('#party-list .pr-kick').length);
    check('방장 목록에만 [내보내기] (나 빼고)', hk.length === 2 && hk.includes(gId) && hk.includes(jId) && gk === 0, JSON.stringify({ hk, gk }));
    // 방장이 아닌 사람은 강퇴 못 함 (서버가 다시 확인)
    await send(G, 'kick', { id: jId }); await sleep(800);
    check('방장이 아닌 사람의 강퇴는 무시', await H.evaluate((id) => window.__game.room.state.players.has(id), jId));
    await H.click(`#party-list .pr-kick[data-kick="${gId}"]`); await sleep(300);
    check('확인 창: 이름 · "다시 들어올 수 없어요"', (await vis(H, '#kick-confirm')) && (await txt(H, '#kick-confirm .kick-q')).includes('손님') && (await txt(H, '#kick-confirm')).includes('다시 들어올 수 없어요'));
    await H.screenshot({ path: `${OUT}/kick_confirm.png` });
    await H.click('#kick-confirm .kick-no'); await sleep(300);
    check('취소하면 그대로', !(await vis(H, '#kick-confirm')) && await H.evaluate((id) => window.__game.room.state.players.has(id), gId));
    await H.click(`#party-list .pr-kick[data-kick="${gId}"]`); await sleep(200);
    await H.click('#kick-confirm .kick-yes');
    const gone = await waitFor(() => H.evaluate((id) => !window.__game.room.state.players.has(id), gId), 5000);
    const gTitle = await waitFor(() => G.evaluate(() => document.body.classList.contains('at-title')), 5000);
    check('내보내기 → 방에서 빠지고 그 사람은 타이틀로', !!gone && !!gTitle);
    // 다시 들어오기 → 막힘
    const G2 = await gCtx.newPage();
    G2.on('pageerror', e => errors.push(`G2: ${e.message}`));
    await G2.goto(`${URL}&room=${code2}`);
    const blocked = await waitFor(() => G2.evaluate(() => /강퇴/.test(document.body.innerText)), 10000);
    const rejoined = await H.evaluate(() => { let n = 0; window.__game.room.state.players.forEach((p) => p.name === '손님' && n++); return n; });
    check('강퇴된 사람은 그 판에 다시 못 들어옴 (이유 안내)', !!blocked && rejoined === 0);
    await G2.screenshot({ path: `${OUT}/kick_blocked.png` });
    // 방장이 나가면 다음 사람이 강퇴 권한
    await H.context().close();
    await waitFor(() => J.evaluate((id) => window.__game.room.state.run.host === id, jId), 5000);
    check('방장이 나가면 다음 사람이 방장', await J.evaluate((id) => window.__game.room.state.run.host === id, jId));

    check('오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e.stack);
  } finally {
    await browser.close();
    console.log(`fails=${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
