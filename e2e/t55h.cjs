// 55단계 (13): 최종 보스 클리어 화면 정리
//   ① "계속 살아남아 볼까요?" 묻는 동안: 그 창 + 환생 포인트만 (다음 난이도·직업·환생 상점·다시 시작 버튼 숨김)
//   ② [마을로 돌아가기] 뒤에: 다음 난이도·직업·환생 상점이 나옴
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3465), OUT = E2E.outDir('t55h');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const vis = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; let n = e; while (n) { if (n.hidden) return false; n = n.parentElement; } const r = e.getBoundingClientRect(); return getComputedStyle(e).display !== 'none' && r.height > 0; }, sel);
const errors = [];

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  try {
    const A = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => { localStorage.setItem('coop-survival.tutorialDone', '1'); localStorage.setItem('coop-survival.name', '하나'); });
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(400);
    await dbg(A, { action: 'god' });
    await dbg(A, { action: 'setDay', day: 15 }); await sleep(300);
    await dbg(A, { action: 'clearGame' }); await sleep(1500);

    // ① 묻는 동안
    const ask = {
      q: await vis(A, '#endless-ask .endless-q'), go: await vis(A, '#btn-endless-go'), home: await vis(A, '#btn-endless-home'),
      reward: await vis(A, '#reward'), rewardTxt: await A.evaluate(() => document.getElementById('reward').textContent),
      diff: await vis(A, '#gameover-diff'), cls: await vis(A, '#gameover-class'), shop: await vis(A, '#gameover-rebirth'),
      again: await vis(A, '#btn-ready'), stats: await vis(A, '#clear-stats'),
    };
    check('묻는 창: 물음 · [계속하기] [마을로 돌아가기]', ask.q && ask.go && ask.home, JSON.stringify(ask));
    check('묻는 동안 환생 포인트는 보임', ask.reward && /환생 포인트/.test(ask.rewardTxt), ask.rewardTxt);
    check('묻는 동안 다음 난이도 · 직업 · 환생 상점 숨김', !ask.diff && !ask.cls && !ask.shop);
    check('묻는 동안 [다시 시작] · 처치 표 숨김', !ask.again && !ask.stats);
    await A.screenshot({ path: `${OUT}t55h_ask.png` });

    // ② 마을로 돌아가기
    await A.click('#btn-endless-home'); await sleep(1200);
    const after = {
      ask: await vis(A, '#endless-ask'), over: await vis(A, '#gameover'),
      diff: await vis(A, '#gameover-diff'), cls: await vis(A, '#gameover-class'), shop: await vis(A, '#gameover-rebirth'),
      again: await vis(A, '#btn-ready'), reward: await vis(A, '#reward'),
    };
    check('[마을로 돌아가기] 뒤: 묻는 창 닫힘 · 결과 화면은 그대로', !after.ask && after.over, JSON.stringify(after));
    check('[마을로 돌아가기] 뒤: 다음 난이도 · 직업 · 환생 상점이 나옴', after.diff && after.cls && after.shop, JSON.stringify(after));
    check('[마을로 돌아가기] 뒤: [다시 시작] · 환생 포인트', after.again && after.reward);
    await A.screenshot({ path: `${OUT}t55h_after.png` });
  } catch (e) {
    fails++;
    console.log('❌ 예외', e.stack || e);
  } finally {
    await browser.close();
  }
  check('화면 오류 없음', errors.length === 0, errors.join(' | '));
  console.log(`fails=${fails}`);
  process.exit(fails ? 1 : 0);
})();
