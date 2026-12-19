// 37단계 2: 환생 상점에서 봇 3개를 샀는데 2개만 나오던 버그
//   원인: 봇 수는 방에 들어갈 때 한 번만 서버로 보냈음 → 게임 중(게임 오버 화면 포함)에 산 봇은 같은 방(다음 판 포함)에 안 나옴
//   ① 새 게임 (혼자, 산 봇 3) → 봇 3
//   ② 봇 2개로 시작해 저장 → 산 봇 3 으로 이어하기 → 봇 3 (저장에 예전 봇 수가 남지 않음)
//   ③ 게임 안 환생 상점에서 3호를 사면 → 바로 봇 3
//   (유니콘 개인 봇은 38단계 t38u 가 검사)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3373), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s37');
const KEY = 'coop-survival.progress.v1';
const progress = (bots, points = 0) => JSON.stringify({ version: 1, points, levels: {}, totalEarned: points, claimed: [], cosmetics: [], nameColor: '', petDeco: '', bots });
const bots = (p) => p.evaluate(() => { const o = []; window.__game.room.state.bots.list.forEach((b) => o.push(b.role)); return o; });
const waitBots = async (p, n, ms = 6000) => { const t0 = Date.now(); let b = []; while (Date.now() - t0 < ms) { b = await bots(p); if (b.length === n) return b; await sleep(250); } return b; };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1' });
  const browser = await chromium.launch();
  const errors = [];
  const page = async (prog) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 } });
    const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(([k, v]) => { localStorage.setItem('coop-survival.tutorialDone', '1'); if (!sessionStorage.getItem('__set')) { localStorage.setItem(k, v); sessionStorage.setItem('__set', '1'); } }, [KEY, prog]);
    return { ctx, p };
  };
  try {
    // ① 새 게임
    {
      const { ctx, p } = await page(progress(3));
      await p.goto(BASE + '?debug=1&quick=1');
      await inGame(p);
      const b = await waitBots(p, 3);
      check('새 게임 (혼자, 산 봇 3) → 봇 3', b.length === 3, b.join(','));
      const t = await p.evaluate(() => ({ owned: window.__game.room.state.bots.owned, humans: window.__game.room.state.players.size }));
      check('서버가 받은 산 봇 수 3 · 사람 1', t.owned === 3 && t.humans === 1, JSON.stringify(t));
      await ctx.close();
    }
    // ② 봇 2 로 저장 → 봇 3 으로 이어하기
    {
      const { ctx, p } = await page(progress(2));
      await p.goto(BASE + '?debug=1&quick=1');
      await inGame(p);
      const b0 = await waitBots(p, 2);
      check('봇 2 로 시작', b0.length === 2, b0.join(','));
      await p.evaluate(() => window.__game.room.send('debug', { action: 'saveNow' }));
      await sleep(800);
      const code = await p.evaluate(() => window.__game.room.roomId);
      const pid = await p.evaluate(() => localStorage.getItem('coop-survival.playerId'));
      await ctx.close();
      await sleep(1500);
      const { ctx: c2, p: p2 } = await page(progress(3));
      if (pid) await p2.addInitScript((id) => localStorage.setItem('coop-survival.playerId', id), pid);
      await p2.goto(BASE + `?debug=1&quick=1&room=${code}`);
      await inGame(p2);
      const resumed = await p2.evaluate(() => window.__game.room.roomId);
      const b1 = await waitBots(p2, 3);
      check('이어하기 (산 봇 3) → 봇 3 (저장된 예전 봇 수 2 가 남지 않음)', b1.length === 3, `${b1.join(',')} 방 ${resumed}=${code}`);
      await c2.close();
    }
    // ③ 게임 안에서 3호 사기
    {
      const { ctx, p } = await page(progress(2, 500));
      await p.goto(BASE + '?debug=1&quick=1');
      await inGame(p);
      await waitBots(p, 2);
      await p.evaluate(() => window.__game.room.send('chooseClass', { cls: 'warrior' })); await sleep(600);
      await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
      await p.click('#btn-rebirth'); await sleep(300);
      await p.click('#modal-rebirth [data-cat="bots"]'); await sleep(200);
      await p.screenshot({ path: OUT + 'bot_shop.png' });
      await p.click('#modal-rebirth .bot-row[data-bot="3"] .stat-buy'); await sleep(300);
      const owned = await p.evaluate((k) => JSON.parse(localStorage.getItem(k)).bots, KEY);
      check('상점에서 3호 구입 (브라우저 저장 3)', owned === 3, String(owned));
      const b = await waitBots(p, 3);
      check('게임 중에 산 봇이 바로 나옴 → 봇 3', b.length === 3, b.join(','));
      const toast = await p.evaluate(() => document.body.innerText.includes('지금 바로 함께해요'));
      check('구입 알림 "지금 바로 함께해요"', toast);
      await ctx.close();
    }
  } catch (e) {
    console.log('ERROR', e); fails++;
  } finally {
    await browser.close();
  }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
