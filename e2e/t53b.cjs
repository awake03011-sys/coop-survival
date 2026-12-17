// 53단계 2: 최종 보스 뒤 무한 생존
//   ① 데이터: 하루마다 체력·공격 +8% · 5일마다 정예 비율 · 10일마다 예전 보스 · 하루 점수
//   ② 최종 보스를 이기면 축하 화면 + "계속 살아남아 볼까요?" — 방장만 [계속하기][마을로 돌아가기], 다른 사람은 "방장이 고르는 중"
//      (방장이 아닌 사람이 보낸 선택은 무시 · 고르는 동안 "바로 시작" 없음)
//   ③ 계속하기 → 날짜가 이어지고 화면 위에 "무한 n일째" · 쓰러진 사람은 일어남 · 끝판왕은 다시 오지 않음
//   ④ 밤: 몹 수는 클리어한 날 그대로 · 체력·공격 배율은 무한 날만큼 · 5일째부터 정예 비율 ↑ · 10일째 예전 보스가 더 세게
//   ⑤ 이어하기 저장이 무한 상태를 기억 (나갔다 다시 들어와도 "무한 n일째")
//   ⑥ 모두 쓰러지면 "무한 n일 버팀" + 환생 점수 (최종 보스 점수 + 무한 하루마다) · 최고 기록(함께) 저장 · 환생 상점에 표시
//   ⑦ 혼자 판: "마을로 돌아가기" → 예전처럼 새 판 대기 · 혼자 무한 → 최고 기록(혼자)
//   빨간색 없음 (고르는 창 · 무한 표시 · 결과 제목)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = 3454, OUT = E2E.outDir('s53');
const LOG = OUT + 'server_t53b.log';
const EN = require(E2E.ROOT + '/server/dist/shared/src/data/endless.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const S = (p, k) => p.evaluate((k) => {
  const st = window.__game.room.state;
  if (k === 'endlessAsk') { let a = false; st.players.forEach((q) => (a ||= q.endlessPick)); return a; }
  if (k === 'endlessHost') { let h = ''; st.players.forEach((q, id) => { if (q.endlessPick) h = id; }); return h; }
  return st[k];
}, k);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; let n = e; while (n) { if (n.hidden) return false; n = n.parentElement; } return getComputedStyle(e).display !== 'none'; }, sel);
const txt = (p, sel) => p.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel);
const isRed = (c) => { const m = c.match(/rgba?\((\d+), (\d+), (\d+)/); if (!m) return false; const [r, g, b] = m.slice(1).map(Number); return r > 200 && g < 90 && b < 90; };
const colorOf = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).color : ''; }, sel);
const waveLines = () => fs.readFileSync(LOG, 'utf8').split('\n').filter(l => / night: \d+ monsters/.test(l));

async function open(browser, name, url, storage = {}) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => open.errors.push(`${name}: ${e.message}`));
  await p.addInitScript(([name, storage]) => {
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
  }, [name, storage]);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await send(p, 'chooseClass', { cls: 'warrior' }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  return p;
}
open.errors = [];

(async () => {
  // ① 데이터
  check('하루마다 +8% (무한 6일째 체력 ×1.48)', Math.abs(EN.endlessScale(6).hp - 1.48) < 1e-9 && Math.abs(EN.endlessScale(6).dmg - 1.48) < 1e-9);
  check('5일마다 강한 몹 비율 단계', EN.endlessScale(4).step === 0 && EN.endlessScale(5).step === 1 && EN.endlessScale(10).step === 2 && EN.endlessScale(5).elite > 0);
  check('10일마다 예전 보스 (조금 더 세게)', EN.endlessBossMul(9) === 0 && EN.endlessBossMul(10) > 1 && EN.endlessBossMul(20) > EN.endlessBossMul(10));
  check('무한 하루 점수 (난이도 배율)', EN.endlessPoints(3, 1) === 3 * EN.ENDLESS.pointsPerDay && EN.endlessPoints(3, 1.4) === Math.round(3 * EN.ENDLESS.pointsPerDay * 1.4));

  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900' }, { log: LOG });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    // ② 둘이서: 방장 A · 손님 B
    const A = await open(browser, '방장', URL);
    const code = await A.evaluate(() => window.__game.room.roomId);
    const B = await open(browser, '손님', `http://localhost:${PORT}/?debug=1&quick=1&room=${code}`);
    const aId = await A.evaluate(() => window.__game.room.sessionId);
    const bId = await B.evaluate(() => window.__game.room.sessionId);
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'setDay', day: 15 }); await sleep(300);
    await A.evaluate(() => { window.__rw = []; window.__game.room.onMessage('rebirthReward', (r) => window.__rw.push(r)); });
    await B.evaluate(() => { window.__rw = []; window.__game.room.onMessage('rebirthReward', (r) => window.__rw.push(r)); });
    await dbg(B, { action: 'suicide' }); await sleep(400); // 손님은 쓰러진 채로 클리어 → 계속하면 일어나야 함
    await dbg(A, { action: 'clearGame' }); await sleep(1200);
    check('클리어: 축하 화면 (victory)', (await S(A, 'victory')) === true && (await S(A, 'gameOver')) === true);
    check('클리어 환생 점수 받음', (await A.evaluate(() => window.__rw.length)) === 1 && (await A.evaluate(() => window.__rw[0].clearBonus)) > 0);
    check('"계속 살아남아 볼까요?" 묻는 중 · 방장 = 먼저 들어온 사람', (await S(A, 'endlessAsk')) === true && (await S(A, 'endlessHost')) === aId);
    check('방장: 계속하기 · 마을로 돌아가기 버튼', (await vis(A, '#btn-endless-go')) && (await vis(A, '#btn-endless-home')) && !(await vis(A, '#endless-wait')));
    check('방장: 물음 글자', (await txt(A, '#endless-ask .endless-q')).includes('계속 살아남아 볼까요?'));
    check('손님: "방장이 고르는 중" · 버튼 없음', (await vis(B, '#endless-wait')) && (await txt(B, '#endless-wait')).includes('방장이 고르는 중') && !(await vis(B, '#btn-endless-go')));
    check('고르는 동안 "바로 시작" 숨김', !(await vis(A, '#btn-ready')) && !(await vis(B, '#btn-ready')));
    check('남은 시간 안내', (await txt(A, '#gameover-restart')).includes('고르지 않으면 마을로'));
    const askColors = [await colorOf(A, '#endless-ask .endless-q'), await colorOf(A, '#endless-wait'), await colorOf(B, '#endless-wait')];
    check('고르는 창 빨간색 없음', askColors.every(c => !isRed(c)), askColors.join(' '));
    await A.screenshot({ path: OUT + 'endless_ask_host.png' });
    await B.screenshot({ path: OUT + 'endless_ask_guest.png' });
    // 손님이 고르면 무시
    await send(B, 'endlessChoice', { go: true }); await sleep(500);
    check('방장이 아닌 사람의 선택은 무시', (await S(A, 'endlessAsk')) === true && (await S(A, 'gameOver')) === true);

    // ③ 계속하기
    await A.click('#btn-endless-go'); await sleep(1200);
    check('계속하기 → 게임 계속 (gameOver 꺼짐)', (await S(A, 'gameOver')) === false && (await S(A, 'endlessAsk')) === false);
    check('무한 시작 날 = 15', (await S(A, 'endlessFrom')) === 15 && (await S(A, 'day')) === 15);
    check('쓰러졌던 손님이 일어남', await B.evaluate(() => { const r = window.__game.room; return !r.state.players.get(r.sessionId).dead; }));
    check('화면 위 "무한 생존 시작"', (await txt(A, '#final-days')).includes('무한') && await vis(A, '#final-days'));
    check('결과 창 닫힘', !(await vis(A, '#gameover')) && !(await vis(B, '#gameover')));
    await dbg(A, { action: 'skipPhase' }); await sleep(900); // 15일차 밤 (무한 시작 밤)
    check('무한 중 15일차 밤에도 끝판왕은 다시 오지 않음', (await S(A, 'phase')) === 'night' && (await S(A, 'finalState')) === 0);
    await dbg(A, { action: 'nuke' }); await dbg(A, { action: 'skipPhase' }); await sleep(900); // → 16일차 아침
    check('날짜가 이어짐 (16일차)', (await S(A, 'day')) === 16 && (await S(A, 'phase')) === 'day');
    /* 54단계: 옆에 쌓인 점수 " · 🦋 +n" 이 붙음 → 앞부분만 비교 */
    check('"♾️ 무한 1일째"', (await txt(A, '#final-days')).startsWith('♾️ 무한 1일째') && (await txt(B, '#final-days')).startsWith('♾️ 무한 1일째'), await txt(A, '#final-days'));
    check('무한 표시 빨간색 아님 · 깜빡임 없음', !isRed(await colorOf(A, '#final-days')) && (await A.evaluate(() => getComputedStyle(document.getElementById('final-days')).animationName)) === 'none');
    await A.screenshot({ path: OUT + 'endless_hud.png' });

    // ④ 밤 세기 (서버 기록: 몹 수 · 체력·공격 배율 · 정예 · 보스)
    const nightAt = async (n) => {
      if (n !== null) await dbg(A, { action: 'endlessDay', n });
      const before = waveLines().length;
      await dbg(A, { action: 'skipPhase' }); await sleep(900); // 낮 → 밤
      const line = waveLines()[before] ?? '';
      const m = line.match(/: (\d+) monsters .*hp x([\d.]+), dmg x([\d.]+).*elite (\d+)%\)(?: \+ boss (\w+))?/);
      await dbg(A, { action: 'nuke' }); await dbg(A, { action: 'skipPhase' }); await sleep(700); // 밤 → 아침
      return m ? { count: +m[1], hp: +m[2], dmg: +m[3], elite: +m[4], boss: m[5] ?? '', line } : { line };
    };
    const w1 = await nightAt(null); // 무한 1일째 밤
    const w6 = await nightAt(6);
    const w10 = await nightAt(10);
    console.log('   밤 기록:', JSON.stringify({ w1, w6, w10 }));
    check('몹 수는 늘지 않음 (1일째 = 6일째 = 10일째)', w1.count > 0 && w1.count === w6.count && w6.count === w10.count, `${w1.count}/${w6.count}/${w10.count}`);
    check('체력·공격 배율 = 무한 날만큼 (+8%/일)', Math.abs((w6.hp / w1.hp) - EN.endlessScale(6).hp / EN.endlessScale(1).hp) < 0.02 && Math.abs((w6.dmg / w1.dmg) - EN.endlessScale(6).dmg / EN.endlessScale(1).dmg) < 0.02, `${w1.hp}→${w6.hp}, ${w1.dmg}→${w6.dmg}`);
    check('5일째부터 정예(강한 몹) 비율 ↑', w6.elite > w1.elite && w10.elite > w6.elite, `${w1.elite}% → ${w6.elite}% → ${w10.elite}%`);
    check('평소 날엔 보스 없음 · 10일째 예전 보스', !w1.boss && !w6.boss && (w10.boss === 'golem' || w10.boss === 'lich'), w10.boss);
    check('끝판왕은 다시 오지 않음', (await S(A, 'finalState')) === 0);

    // 10일째 보스가 실제로 나와서 "돌아왔어요" 알림 (조금 더 센 체력)
    await dbg(A, { action: 'endlessDay', n: 10 });
    await A.evaluate(() => { window.__bs = []; window.__game.room.onMessage('bossSpawn', (e) => window.__bs.push(e)); });
    await dbg(A, { action: 'skipPhase' });
    await A.waitForFunction(() => window.__bs.length > 0, null, { timeout: 20000 }).catch(() => undefined);
    const bs = await A.evaluate(() => { const e = window.__bs[0]; if (!e) return null; const m = window.__game.room.state.monsters.get(e.id); return { ...e, hp: m?.hp, maxHp: m?.maxHp }; });
    check('예전 보스 등장 이벤트 (무한 표시)', !!bs?.endless, JSON.stringify(bs));
    check('알림 "예전 보스가 돌아왔어요"', (await txt(A, '#announce')).includes('돌아왔어요') || (await txt(A, '#warn-announce')).includes('돌아왔어요') || (await A.evaluate(() => document.body.textContent.includes('예전 보스가 돌아왔어요'))));
    await dbg(A, { action: 'nuke' }); await sleep(300);
    await dbg(A, { action: 'skipPhase' }); await sleep(700); // 무한 11일째 아침

    // ⑤ 이어하기 저장
    await dbg(A, { action: 'saveNow' }); await sleep(1000);
    const dayBefore = await S(A, 'day');
    const saves = await A.evaluate(async () => (await (await fetch('/api/saves?codes=' + window.__game.room.roomId)).json()).saves ?? []).catch(() => []);
    check('저장 목록에 "무한 n일째"', saves.some(m => m.endless === dayBefore - 15), JSON.stringify(saves));
    const keep = (p) => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    const storeA = await keep(A), storeB = await keep(B); // 같은 브라우저로 다시 들어옴 (플레이어 id 그대로)
    await A.context().close(); await B.context().close(); await sleep(2500);
    const A2 = await open(browser, '방장', `http://localhost:${PORT}/?debug=1&quick=1&room=${code}`, storeA);
    await sleep(800);
    check('다시 들어오면 무한 상태 그대로', (await S(A2, 'endlessFrom')) === 15 && (await S(A2, 'day')) === dayBefore, `${await S(A2, 'endlessFrom')} / ${await S(A2, 'day')}`);
    check('화면 위 "무한 n일째" 그대로', (await txt(A2, '#final-days')).startsWith(`♾️ 무한 ${dayBefore - 15}일째`), await txt(A2, '#final-days'));
    const B2 = await open(browser, '손님', `http://localhost:${PORT}/?debug=1&quick=1&room=${code}`, storeB);
    await A2.evaluate(() => { window.__rw = []; window.__game.room.onMessage('rebirthReward', (r) => window.__rw.push(r)); });

    // ⑥ 모두 쓰러짐 → "무한 n일 버팀"
    const n = dayBefore - 15;
    await dbg(B2, { action: 'suicide' }); await dbg(A2, { action: 'suicide' }); await sleep(1500);
    check('전멸 → 게임 오버', (await S(A2, 'gameOver')) === true && (await S(A2, 'victory')) === false);
    check('결과 제목 "무한 n일 버팀"', (await txt(A2, '#gameover-title')) === `♾️ 무한 ${n}일 버팀`, await txt(A2, '#gameover-title'));
    check('결과 제목 빨간색 아님', !isRed(await colorOf(A2, '#gameover-title')), await colorOf(A2, '#gameover-title'));
    const rw = await A2.evaluate(() => window.__rw[0]);
    check('환생 점수 = 무한 하루마다 (난이도 보통)', rw?.endless?.days === n && rw.total === EN.endlessPoints(n, 1) && rw.endless.clearPoints > 0, JSON.stringify(rw?.endless) + ' total ' + rw?.total);
    check('보상 창: 최종 보스 점수 + 무한 점수', (await txt(A2, '#reward')).includes('최종 보스 점수') && (await txt(A2, '#reward')).includes(`무한 ${n}일`));
    const best = await A2.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.endlessBest') ?? '{}'));
    check('최고 기록 (함께) 저장', best.team === n && !best.solo, JSON.stringify(best));
    check('환생 상점에 최고 기록 표시', (await txt(A2, '#gameover-rebirth')).includes(`함께 ${n}일`));
    await A2.screenshot({ path: OUT + 'endless_over.png' });
    await A2.context().close(); await B2.context().close();

    // ⑦ 혼자: 마을로 돌아가기 / 혼자 무한 기록
    const C = await open(browser, '혼자', URL);
    await dbg(C, { action: 'god' }); await dbg(C, { action: 'setDay', day: 15 });
    await dbg(C, { action: 'clearGame' }); await sleep(1000);
    check('혼자: 내가 방장 → 버튼', (await vis(C, '#btn-endless-go')) && !(await vis(C, '#endless-wait')));
    await C.click('#btn-endless-home'); await sleep(800);
    check('마을로 돌아가기 → 묻기 끝 · 축하 화면 그대로 · 바로 시작 다시 보임', (await S(C, 'endlessAsk')) === false && (await S(C, 'gameOver')) === true && (await S(C, 'endlessFrom')) === 0 && (await vis(C, '#btn-ready')));
    check('새 판 안내로 돌아감', (await txt(C, '#gameover-restart')).includes('새 판'));
    await C.click('#btn-ready'); await sleep(1500);
    check('바로 시작 → 새 판 (1일차)', (await S(C, 'gameOver')) === false && (await S(C, 'endlessFrom')) === 0 && (await S(C, 'day')) === 1);
    await dbg(C, { action: 'setDay', day: 15 });
    await dbg(C, { action: 'clearGame' }); await sleep(1000);
    await C.click('#btn-endless-go'); await sleep(800);
    await dbg(C, { action: 'endlessDay', n: 3 }); await sleep(300);
    await dbg(C, { action: 'suicide' }); await sleep(1500);
    const best2 = await C.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.endlessBest') ?? '{}'));
    check('혼자 기록은 따로 (혼자 3일)', best2.solo === 3, JSON.stringify(best2));
    await C.goto(`http://localhost:${PORT}/`); await sleep(1500);
    check('타이틀에 최고 기록', (await txt(C, '#title-endless-best')).includes('혼자 3일'), await txt(C, '#title-endless-best'));
    check('페이지 에러 없음', open.errors.length === 0, open.errors.join(' | '));
  } catch (e) { fails++; console.log('ERROR', e); }
  finally { await browser.close(); }
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
