// 61단계 ①: 건설 시간 (스타크래프트 SCV 건설 시간의 절반 정도) + 맵 난이도 배율
//   벽·작은 건물 5~8초 · 보급/창고 10초 · 포탑 9~12초 · 생산 20~23초 · 큰 건물 30~35초
//   쉬움 ×0.8 · 보통 ×1 · 어려움 ×1.2 · 악몽 ×1.4 · 헬 ×1.6 (자리만)
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3610), OUT = E2E.outDir('t61a');
const B = require(E2E.ROOT + '/server/dist/shared/src/data/buildings.js');
const T = 32;
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const errors = [];

async function open(browser, name, url, cls) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 820 } })).newPage();
  p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.addInitScript((name) => {
    if (sessionStorage.getItem('__init')) return;
    sessionStorage.setItem('__init', '1');
    localStorage.setItem('coop-survival.tutorialDone', '1');
    localStorage.setItem('coop-survival.name', name);
  }, name);
  await p.goto(url);
  await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
  await p.evaluate(() => { window.__be = []; window.__game.room.onMessage('buildError', (e) => window.__be.push(e)); });
  await send(p, 'chooseClass', { cls }); await sleep(400);
  await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
  return p;
}

/** 나무 벽 하나를 놓고 2초 뒤 진행도 (%) */
async function wallProgress(p) {
  await dbg(p, { action: 'give', res: { wood: 50, stone: 50 } });
  const a = await p.evaluate(() => { const r = window.__game.room; const m = r.state.players.get(r.sessionId); return { x: m.x, y: m.y }; });
  for (const [dx, dy] of [[3, 0], [0, 3], [-3, 0], [0, -3], [4, 2], [-4, 2]]) {
    const tx = Math.floor(a.x / T) + dx, ty = Math.floor(a.y / T) + dy;
    const n0 = await p.evaluate(() => window.__be.length);
    await send(p, 'build', { kind: 'wood_wall', tx, ty });
    const t0 = Date.now();
    await sleep(300);
    if ((await p.evaluate(() => window.__be.length)) > n0) continue;
    await sleep(2000 - (Date.now() - t0));
    const pr = await p.evaluate(([tx, ty]) => { for (const b of window.__game.room.state.buildings.values()) if (b.tx === tx && b.ty === ty) return b.progress; return -1; }, [tx, ty]);
    return pr;
  }
  return -1;
}

(async () => {
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '1500', NIGHT_SECONDS: '900' });
  const browser = await chromium.launch();
  const URL = `http://localhost:${PORT}/?debug=1&quick=1`;
  try {
    const BT = (k) => B.BUILDINGS[k].buildTime;
    const inR = (k, lo, hi) => BT(k) >= lo && BT(k) <= hi;
    check('벽·작은 건물 5~8초', ['wood_wall', 'stone_wall', 'door', 'iron_wall', 'spike_wall', 'gold_wall'].every(k => inR(k, 5, 8)), ['wood_wall', 'stone_wall', 'iron_wall'].map(BT).join('/'));
    check('보급·창고 10초', ['storage', 'farm', 'well'].every(k => BT(k) === 10));
    check('포탑 9~12초', ['arrow_turret', 'frost_turret', 'cannon_turret'].filter(k => B.BUILDINGS[k]).every(k => inR(k, 9, 12)), ['arrow_turret', 'cannon_turret'].filter(k => B.BUILDINGS[k]).map(BT).join('/'));
    check('생산 건물 20~23초', ['workbench', 'furnace', 'blacksmith'].every(k => inR(k, 20, 23)));
    check('큰 건물 30~35초', ['shop', 'pet_house'].every(k => inR(k, 30, 35)));
    const M = B.BUILD_TIME_MUL;
    check('난이도 배율 쉬움 0.8 · 보통 1 · 어려움 1.2 · 악몽 1.4 · 헬 1.6', M.easy === 0.8 && M.normal === 1 && M.hard === 1.2 && M.nightmare === 1.4 && M.hell === 1.6);
    check('buildTimeOf: 악몽 나무 벽 = 5 × 1.4', Math.abs(B.buildTimeOf('wood_wall', 'nightmare') - BT('wood_wall') * 1.4) < 1e-9 && B.buildTimeOf('wood_wall') === BT('wood_wall'));

    const exp = (diff) => Math.min(100, 100 * 2 / B.buildTimeOf('wood_wall', diff));
    for (const diff of ['normal', 'easy', 'nightmare']) {
      const P = await open(browser, '목수' + diff, `${URL}&diff=${diff}`, 'warrior');
      const d = await P.evaluate(() => window.__game.room.state.difficulty);
      const pr = await wallProgress(P);
      check(`서버: ${diff} 나무 벽 2초 뒤 진행도 ≈ ${exp(diff).toFixed(0)}%`, d === diff && Math.abs(pr - exp(diff)) <= 9, `${d} · ${pr}%`);
      if (diff === 'nightmare') {
        const txt = await P.evaluate(() => document.getElementById('build-info')?.textContent || '');
        check('건설 정보에 걸리는 시간 (악몽 배율 포함)', /⏱ \d+(\.\d)?초/.test(txt) && txt.includes(`⏱ ${(BT('wood_wall') * 1.4).toFixed(1).replace(/\.0$/, '')}초`), txt.slice(0, 80));
      }
      await P.context().close();
    }
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e);
  } finally {
    await browser.close();
  }
  console.log(fails ? `❌ ${fails}개 실패` : '✅ 모두 통과');
  process.exit(fails ? 1 : 0);
})();
