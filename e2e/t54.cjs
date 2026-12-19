// 54단계: 무한 생존 점수 지키기 + 점수 악용 막기
//   ① 아침마다 "쌓인 점수"를 서버 장부에 저장 · 화면 위 "♾️ 무한 n일째" 옆에 🦋 +점수
//   ② 같은 사람이 두 창으로 들어와도 하루에 한 번만 쌓임 (사람 id) — 68단계: 이제 먼저 창은 "다른 곳에서 접속" 으로 끊기고 새 창이 이어받음
//   ③ 나갔다 다른 방에 들어오면 나간 날까지의 점수를 받음 · 한 번만 (다시 접속해도 또 안 줌)
//   ④ 같은 판에 다시 들어와도 이미 받은 날은 다시 안 줌 · 손님 "여기서 마치기" → 그 뒤 몫만 받고 나감 · 그 뒤로 안 쌓임
//   ⑤ 이어하기로 예전 날 저장을 열어도 장부의 날짜로 (예전 날로 못 돌아감) · 같은 날 두 번 안 쌓임
//   ⑥ 방장 "여기서 마치기" → 모두 끝 · 아직 안 받은 몫만 · 판은 "끝남" → 다시 열 수 없음
//   ⑦ 최고 무한 일수는 서버에도 (사람 id) — 이 브라우저 기록이 없어도 타이틀에 보임
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3554), OUT = E2E.outDir('s54');
const SAVES = E2E.outDir(`saves_${PORT}`);
const EN = require(E2E.ROOT + '/server/dist/shared/src/data/endless.js');
const P = (n) => EN.endlessPoints(n, 1); // 보통 난이도
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const S = (p, k) => p.evaluate((k) => window.__game.room.state[k], k);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const keep = (p) => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
const rewards = (p) => p.evaluate(() => window.__rw.slice());
const bank = (p) => p.evaluate(() => window.__bank.at(-1) ?? null);

const ptsOf = (st) => JSON.parse(st['coop-survival.progress.v1'] ?? '{}').points ?? 0;
/** 서버 장부 파일 (서버만 씀 — 테스트는 디스크에서 읽어 확인) */
function runOf(pid) {
  const dir = path.join(SAVES, 'endless');
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter(f => f.startsWith('run-') && f.endsWith('.json')).map(f => path.join(dir, f));
  const runs = files.map(f => ({ f, t: fs.statSync(f).mtimeMs, j: JSON.parse(fs.readFileSync(f, 'utf8')) })).filter(r => r.j.people?.[pid]);
  runs.sort((a, b) => b.t - a.t);
  return runs[0]?.j ?? null;
}

async function open(browser, name, url, storage = {}, opts = {}) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => open.errors.push(`${name}: ${e.message}`));
  await p.addInitScript(([name, storage]) => {
    if (sessionStorage.getItem('__init')) return;
    sessionStorage.setItem('__init', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
  }, [name, storage]);
  await p.goto(url);
  if (opts.noJoin) return p;
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => {
    window.__rw = []; window.__bank = [];
    window.__game.room.onMessage('rebirthReward', (r) => window.__rw.push(r));
    window.__game.room.onMessage('endlessBank', (e) => window.__bank.push(e));
  });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  await dbg(p, { action: 'god' });
  return p;
}
open.errors = [];

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  const ROOM = (code) => `${URL}&room=${code}`;
  try {
    let A = await open(browser, '방장', URL);
    const code = await A.evaluate(() => window.__game.room.roomId);
    const B = await open(browser, '손님', ROOM(code));
    let storeA = await keep(A);
    const pidA = storeA['coop-survival.pid'];
    const pidB = (await keep(B))['coop-survival.pid'];
    let host = A; // 낮·밤을 넘기는 사람
    const dawn = async () => {
      await dbg(host, { action: 'skipPhase' }); await sleep(700); // 밤
      await dbg(host, { action: 'nuke' }); await dbg(host, { action: 'skipPhase' }); await sleep(1300); // 아침
      console.log('   day', await S(host, 'day'), await S(host, 'phase'), 'over', await S(host, 'gameOver'));
    };
    // 최종 보스 클리어 → 계속하기
    await dbg(A, { action: 'setDay', day: 15 }); await sleep(300);
    await dbg(A, { action: 'clearGame' }); await sleep(1200);
    await send(A, 'endlessChoice', { go: true }); await sleep(1000);
    check('무한 생존 시작', (await S(A, 'endlessFrom')) === 15 && !(await S(A, 'gameOver')));
    check('여기서 마치기 버튼: 방장 "모두 끝" · 손님 "나만"', (await txt(A, '#pause-overlay [data-endless-finish]')).includes('모두 끝') && (await txt(B, '#pause-overlay [data-endless-finish]')).includes('나만'));

    // ① 아침마다 쌓임
    await dawn(); // 무한 1일째
    let rA = runOf(pidA);
    check('① 1일째 아침: 장부에 A·B 1일씩 (서버 파일)', rA?.people[pidA]?.earned === 1 && rA?.people[pidB]?.earned === 1 && !rA.ended, JSON.stringify(rA?.people));
    const bk = await bank(A);
    check('① 화면에 쌓인 점수 (endlessBank)', bk?.days === 1 && bk?.points === P(1), JSON.stringify(bk));
    check('① "♾️ 무한 1일째" 옆에 🦋 +점수', (await txt(A, '#final-days')).includes(`♾️ 무한 1일째`) && (await txt(A, '#final-days')).includes(`🦋 +${P(1)}`), await txt(A, '#final-days'));
    await A.screenshot({ path: OUT + 'endless_bank_hud.png' });

    // ② 두 창
    const A2 = await open(browser, '방장', ROOM(code), storeA);
    await sleep(600);
    check('② 같은 사람이 또 들어오면 먼저 창은 끊김 (68단계)', /다른 곳에서 접속/.test(await txt(A, '#overlay')), await txt(A, '#overlay'));
    await A.context().close();
    A = A2; host = A2; // 새 창이 이어받음 (방장 그대로)
    await dawn(); // 2일째
    rA = runOf(pidA);
    check('② 같은 사람이 두 창 → 하루에 한 번만 (A 2일, 3 아님)', rA?.people[pidA]?.earned === 2 && rA?.people[pidB]?.earned === 2, JSON.stringify(rA?.people));

    // ③ B 나감 → 다른 방에서 받음 (한 번만)
    let storeB = await keep(B);
    await B.context().close(); await sleep(800);
    await dawn(); // 3일째 (B 없음)
    rA = runOf(pidA);
    check('③ 나간 사람은 더 안 쌓임 (B 2일 · A 3일)', rA?.people[pidB]?.earned === 2 && rA?.people[pidA]?.earned === 3, JSON.stringify(rA?.people));
    // 들어오자마자 오는 보상은 화면 쪽 듣기보다 빠를 수 있어서 — 브라우저 환생 포인트로 확인
    const pts0 = ptsOf(storeB);
    const Bx = await open(browser, '손님', URL, storeB); await sleep(2500);
    storeB = await keep(Bx);
    const pts1 = ptsOf(storeB);
    check('③ 다른 방에 들어오면 나간 날까지의 점수 (무한 2일 = +' + P(2) + ')', pts1 - pts0 === P(2), `${pts0} → ${pts1}`);
    check('③ 장부: B 이미 받은 날 2', runOf(pidB)?.people[pidB]?.paid === 2);
    await Bx.context().close();
    const Bx2 = await open(browser, '손님', URL, storeB); await sleep(2500);
    check('③ 또 접속해도 다시 안 줌', ptsOf(await keep(Bx2)) === pts1, `${pts1} → ${ptsOf(await keep(Bx2))}`);
    storeB = await keep(Bx2);
    await Bx2.context().close();

    // ④ B 가 같은 판에 다시 들어옴 → 이미 받은 날은 다시 안 줌 · 손님 여기서 마치기
    const B2 = await open(browser, '손님', ROOM(code), storeB); await sleep(1500);
    check('④ 같은 판에 다시 들어와도 지금 판 점수는 바로 안 줌', (await rewards(B2)).filter(r => r.endless).length === 0);
    await dawn(); // 4일째: A 4 · B 3 (받은 2)
    rA = runOf(pidA);
    check('④ 다시 들어온 뒤로 다시 쌓임 (B 3일 · 받은 2일)', rA?.people[pidB]?.earned === 3 && rA?.people[pidB]?.paid === 2 && rA?.people[pidA]?.earned === 4, JSON.stringify(rA?.people));
    const bkB = await bank(B2);
    check('④ B 화면: 쌓인 3일', bkB?.days === 3, JSON.stringify(bkB));
    await B2.click('#btn-pause').catch(() => undefined);
    await send(B2, 'endlessFinish'); await sleep(1500);
    const early = (await rewards(B2)).filter(r => r.endless?.how === 'early');
    check('④ 손님 여기서 마치기 → 3일째 몫만 (+' + (P(3) - P(2)) + ')', early.length === 1 && early[0].total === P(3) - P(2) && early[0].endless.paidDays === 2, JSON.stringify(early.map(r => [r.total, r.endless])));
    check('④ 방장은 그대로 계속 (판 안 끝남)', (await S(A, 'gameOver')) === false && (await S(A, 'endlessFrom')) === 15);
    await B2.waitForFunction(() => document.body.classList.contains('at-title'), null, { timeout: 8000 }).catch(() => undefined);
    check('④ 손님은 타이틀로', await B2.evaluate(() => document.body.classList.contains('at-title')));
    storeB = await keep(B2);
    const pts2 = ptsOf(storeB);
    check('④ 환생 포인트가 실제로 늘어남 (브라우저)', pts2 - pts1 === P(3) - P(2), `${pts1} → ${pts2}`);
    await B2.context().close();
    const B3 = await open(browser, '손님', ROOM(code), storeB); await sleep(800);
    await dawn(); // 5일째: A 5 · B 3 (마침)
    rA = runOf(pidA);
    check('④ 먼저 마친 사람은 같은 판에 다시 와도 안 쌓임', rA?.people[pidB]?.earned === 3 && rA?.people[pidB]?.closed === true && rA?.people[pidA]?.earned === 5, JSON.stringify(rA?.people[pidB]));
    await B3.context().close();

    // ⑤ 이어하기로 예전 날
    await dbg(A, { action: 'saveNow' }); await sleep(1200);
    const saveFile = path.join(SAVES, `${code}.save.json`), metaFile = path.join(SAVES, `${code}.meta.json`);
    const oldSave = fs.readFileSync(saveFile), oldMeta = fs.readFileSync(metaFile);
    await dawn(); // 6일째 (자동 저장)
    check('⑤ 장부 6일', runOf(pidA)?.people[pidA]?.earned === 6 && runOf(pidA)?.day === 6);
    await A.context().close(); await sleep(3500); // 방 닫힘 (저장)
    fs.writeFileSync(saveFile, oldSave); fs.writeFileSync(metaFile, oldMeta); // 예전 날(5일째) 저장으로 바꿔치기
    const A3 = await open(browser, '방장', ROOM(code), storeA); await sleep(1000);
    host = A3;
    check('⑤ 예전 날 저장을 열어도 장부의 날짜로 (무한 6일째)', (await S(A3, 'day')) === 15 + 6, `day ${await S(A3, 'day')}`);
    await dawn(); // 7일째
    rA = runOf(pidA);
    check('⑤ 같은 날 두 번 안 쌓임 (A 7일)', rA?.people[pidA]?.earned === 7 && rA?.people[pidA]?.paid === 0, JSON.stringify(rA?.people[pidA]));

    // ⑥ 방장 여기서 마치기 (두 창: 68단계부터 먼저 창은 끊기고 새 창에서 마침 · 점수는 한 번만)
    const A4 = await open(browser, '방장', ROOM(code), storeA); await sleep(800);
    check('⑥ 같은 사람 새 창 → 먼저 창 끊김', /다른 곳에서 접속/.test(await txt(A3, '#overlay')));
    host = A4;
    await A4.evaluate(() => (window.__rw = []));
    await send(A4, 'endlessFinish'); await sleep(2000);
    check('⑥ 방장 여기서 마치기 → 모두 끝', (await S(A4, 'gameOver')) === true);
    const fin = (await rewards(A4)).filter(r => r.endless?.how === 'finish');
    const fin2 = (await rewards(A3)).filter(r => r.endless);
    check('⑥ 쌓인 점수 모두 (무한 7일 = +' + P(7) + ')', fin.length === 1 && fin[0].total === P(7) && fin[0].endless.days === 7, JSON.stringify(fin.map(r => [r.total, r.endless])));
    check('⑥ 끊긴 먼저 창은 점수 없음', fin2.length === 0, JSON.stringify(fin2.map(r => r.total)));
    check('⑥ 결과 화면 "여기서 마치기"', (await txt(A4, '#reward')).includes('여기서 마치기'));
    await A4.screenshot({ path: OUT + 'endless_finish.png' });
    rA = runOf(pidA);
    check('⑥ 장부: 판 끝남 · A 받은 날 7', rA?.ended === true && rA?.people[pidA]?.paid === 7, JSON.stringify({ ended: rA?.ended, a: rA?.people[pidA] }));
    const savesNow = await A4.evaluate(async (c) => (await (await fetch('/api/saves?codes=' + c)).json()).saves ?? [], code).catch(() => []);
    check('⑥ 끝난 판은 이어하기 목록에서 빠짐', savesNow.length === 0, JSON.stringify(savesNow));
    storeA = await keep(A4); // 받은 포인트가 든 브라우저 저장
    await A3.context().close(); await A4.context().close(); await sleep(3500);
    // 끝난 판의 저장을 억지로 되살려도 열 수 없음
    fs.writeFileSync(saveFile, oldSave); fs.writeFileSync(metaFile, oldMeta);
    const A5 = await open(browser, '방장', ROOM(code), storeA, { noJoin: true });
    // 들어가지 못하면 타이틀로 돌아가 오류를 보여 줌
    await A5.waitForFunction(() => /들어갈 수 없|끝난 판/.test(document.getElementById('title-error')?.textContent ?? ''), null, { timeout: 15000 }).catch(() => undefined);
    const ovText = await txt(A5, '#title-error');
    check('⑥ 끝난 판은 다시 열 수 없음 ("이미 끝난 판")', ovText.includes('끝난 판'), ovText);
    check('⑥ 되살린 저장도 지움', !fs.existsSync(saveFile));
    await A5.context().close();
    // 끝난 판을 다시 받으려 해도 안 줌
    const A6 = await open(browser, '방장', URL, storeA); await sleep(2500);
    check('⑥ 끝난 판 점수를 다른 방에서 또 받을 수 없음', ptsOf(await keep(A6)) === ptsOf(storeA), `${ptsOf(storeA)} → ${ptsOf(await keep(A6))}`);
    await A6.context().close();

    // ⑦ 최고 기록 서버 저장
    const best = await (await fetch(`http://localhost:${PORT}/api/endless/best?pid=${pidA}`)).json();
    check('⑦ 서버 최고 기록 (함께 7일)', best.team === 7, JSON.stringify(best));
    const T = await open(browser, '다른기기', `http://localhost:${PORT}/`, { 'coop-survival.pid': pidA }, { noJoin: true });
    await T.waitForFunction(() => /함께 7일/.test(document.getElementById('title-endless-best')?.textContent ?? ''), null, { timeout: 10000 }).catch(() => undefined);
    check('⑦ 이 브라우저 기록이 없어도 타이틀에 서버 최고 기록', (await txt(T, '#title-endless-best')).includes('함께 7일'), await txt(T, '#title-endless-best'));
    await T.screenshot({ path: OUT + 'endless_title_best.png' });
    check('페이지 에러 없음', open.errors.length === 0, open.errors.join(' | '));
  } catch (e) { fails++; console.log('ERROR', e); }
  finally { await browser.close(); }
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
