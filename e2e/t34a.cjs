// 34단계 1: 생존 낮 몰이 없음 (보통 · 어려움) + 밤 웨이브 보정 + 모험 몰이·생존 저주 상자는 그대로
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3401), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s34');
const SAVES = OUT + 'saves_a';
fs.mkdirSync(OUT, { recursive: true }); fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
const D = require(E2E.ROOT + '/server/dist/shared/src/data/difficulty.js');
const F = require(E2E.ROOT + '/server/dist/shared/src/data/frenzy.js');
(async () => {
  // ── 데이터 ──
  check('SWARM.survivalDay = false', F.SWARM.survivalDay === false);
  const old = (day, p, df) => { const x = Math.max(0, day - 1); return Math.round((D.DIFFICULTY.count.base + D.DIFFICULTY.count.linear * x + D.DIFFICULTY.count.quad * x * x) * D.DIFFICULTY.players.countMul[p - 1] * D.GAME_DIFFICULTIES[df].countMul); };
  check('1일차 밤은 그대로', ['easy', 'normal', 'hard', 'nightmare'].every(df => D.waveFor(1, 1, df).count === old(1, 1, df)));
  const rows = [];
  for (const df of ['easy', 'normal', 'hard', 'nightmare']) for (const day of [2, 5, 10, 15]) { const a = old(day, 1, df), b = D.waveFor(day, 1, df).count; rows.push(`${df}${day}:${a}→${b}`); if (!(b > a && b <= Math.round(a * 1.1) + 20 + 1)) check(`보정 범위 ${df} ${day}일차`, false, `${a}→${b}`); }
  check('2일차부터 밤 몬스터 ×1.1 + 6~20 마리', true, rows.join(' '));

  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES, DAY_SECONDS: '200', NIGHT_SECONDS: '120' }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    for (const diff of ['normal', 'hard']) {
      const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
      const A = await ctx.newPage();
      A.on('pageerror', e => errors.push(e.message));
      await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
      await A.goto(BASE + `?debug=1&quick=1&diff=${diff}`); await inGame(A);
      await send(A, 'chooseClass', { cls: 'hunter' }); await sleep(400);
      await dbg(A, { action: 'god' });
      await A.evaluate(() => { window.__sw = 0; window.__ei = null; window.__game.room.onMessage('swarmWarn', () => window.__sw++); window.__game.room.onMessage('eventInfo', (m) => (window.__ei = m)); });
      const diffNow = await A.evaluate(() => window.__game.room.state.difficulty);
      // 3일차 낮 가운데쯤 (예전이면 25~45% 지점에 몰이 경고)
      for (const day of [3, 6]) {
        await dbg(A, { action: 'setDay', day }); await sleep(300);
        for (const left of [150000, 110000, 90000]) { await dbg(A, { action: 'skipPhase', ms: left }); await sleep(1500); }
      }
      await dbg(A, { action: 'eventInfo' }); await sleep(400);
      const r = await A.evaluate(() => ({ sw: window.__sw, ev: (window.__ei?.events || []).map(e => e.type), day: window.__game.room.state.day, isDay: window.__game.room.state.phase }));
      check(`생존 ${diffNow}: 낮에 몰이 경고·이벤트 없음`, r.sw === 0 && !r.ev.includes('swarm'), JSON.stringify(r));
      check(`생존 ${diffNow}: 미스터리 상자(낮 필드 이벤트)는 그대로`, r.ev.includes('mystery'), JSON.stringify(r.ev));
      // 디버그로 부른 몰이는 여전히 동작 (모험·테스트용 기능은 살아 있음)
      await dbg(A, { action: 'eventNow', type: 'swarm' }); await sleep(800);
      check(`생존 ${diffNow}: 몰이 기능 자체는 살아 있음 (디버그)`, await A.evaluate(() => window.__sw) === 1);
      await ctx.close();
    }
    // 모험: 몰이는 그대로 (들판에서 저절로)
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const B = await ctx.newPage();
    B.on('pageerror', e => errors.push(e.message));
    await B.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await B.goto(BASE + '?debug=1&quick=1&adv=1'); await inGame(B);
    await send(B, 'chooseClass', { cls: 'hunter' }); await sleep(400);
    await dbg(B, { action: 'god' });
    await B.evaluate(() => { window.__ei = null; window.__game.room.onMessage('eventInfo', (m) => (window.__ei = m)); });
    await dbg(B, { action: 'eventInfo' }); await sleep(400);
    const nx = await B.evaluate(() => window.__ei?.next?.swarm);
    check('모험: 몰이 일정은 그대로 (다음 몰이 시각 있음)', typeof nx === 'number' && nx > 0, String(nx));
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { fails++; console.log('❌ 예외', e); }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
