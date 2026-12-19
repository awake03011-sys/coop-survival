// 38단계 2: 렉 측정 도구 (F3 성능 표시 · 📋 성능 기록 복사) + 웨이브 시작 때 한 프레임에 생기는 몬스터 최대 3마리
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3383), OUT = E2E.outDir('s38');
const D = require(E2E.ROOT + '/server/dist/shared/src/data/difficulty.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);

(async () => {
  check('한 틱에 새로 나오는 밤 웨이브·습격 몬스터 최대 3 (데이터)', D.DIFFICULTY.maxSpawnPerTick === 3);
  await E2E.startServer(PORT, { DEBUG_COMMANDS: '1', NO_NESTS: '1', DAY_SECONDS: '600', NIGHT_SECONDS: '600' });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(`http://localhost:${PORT}/?debug=1&quick=1&diff=nightmare`);
    await A.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await A.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); });
    await dbg(A, { action: 'god' });
    await A.click('canvas', { position: { x: 640, y: 300 } }).catch(() => {});

    // ── F3 ──
    check('처음엔 꺼져 있음', await A.evaluate(() => document.getElementById('perf-hud').hidden));
    await A.keyboard.press('F3'); await sleep(2600);
    const hud = await A.evaluate(() => { const e = document.getElementById('perf-hud'); return { shown: !e.hidden, text: e.innerText }; });
    check('F3: 성능 표시가 켜짐', hud.shown, hud.text.replace(/\n/g, ' / '));
    const num = (re) => Number((hud.text.match(re) || [])[1]);
    check('FPS · 가장 긴 프레임 · 그리기 호출 · 몬스터 · 핑 · 서버 틱 모두 보임',
      num(/FPS (\d+)/) > 0 && !Number.isNaN(num(/가장 긴 프레임 (\d+)ms/)) && num(/그리기 (\d+)회/) > 0 && /몬스터 화면 \d+ \/ 전체 \d+/.test(hud.text) && num(/핑 (\d+)ms/) >= 0 && /서버 틱 [\d.]+ms/.test(hud.text));
    const setOn = await A.evaluate(() => JSON.parse(localStorage.getItem('coop-survival.settings') || '{}').perfHud);
    check('F3 은 설정(📊 성능 표시)과 같은 스위치', setOn === true);

    // ── 밤 시작 · 습격: 한 프레임에 새로 생기는 몬스터 ──
    await dbg(A, { action: 'setDay', day: 7 });
    await A.evaluate(() => {
      const r = window.__game.room; const g = window.__game.game.scene.getScene('game');
      g.monsterAddPeak = 0;
      window.__adds = []; let last = r.state.monsters.size;
      r.onStateChange(() => { const n = r.state.monsters.size; if (n > last) window.__adds.push(n - last); last = n; });
    });
    await dbg(A, { action: 'skipPhase' });
    await sleep(6000);
    let m = await A.evaluate(() => ({ peak: window.__game.game.scene.getScene('game').monsterAddPeak, patchMax: Math.max(0, ...window.__adds), total: window.__adds.reduce((a, b) => a + b, 0) }));
    check('밤 시작: 서버가 한 번(패치)에 보내는 새 몬스터 최대 3', m.patchMax <= 3 && m.total > 0, JSON.stringify(m));
    check('밤 시작: 화면이 한 프레임에 새로 만드는 몬스터 최대 3', m.peak <= 3 && m.peak > 0, `최대 ${m.peak}`);
    await A.evaluate(() => { window.__adds.length = 0; window.__game.game.scene.getScene('game').monsterAddPeak = 0; window.__raidT = []; const r = window.__game.room; let last = r.state.monsters.size; r.onStateChange(() => { const n = r.state.monsters.size; if (n > last) window.__raidT.push(performance.now()); last = n; }); });
    const before = await A.evaluate(() => window.__game.room.state.monsters.size);
    await dbg(A, { action: 'raid' });
    await sleep(14000);
    m = await A.evaluate(() => ({ peak: window.__game.game.scene.getScene('game').monsterAddPeak, patchMax: Math.max(0, ...window.__adds), total: window.__adds.reduce((a, b) => a + b, 0), spanMs: window.__raidT.length ? Math.round(window.__raidT[window.__raidT.length - 1] - window.__raidT[0]) : 0 }));
    check('습격: 서버가 한 번에 보내는 새 몬스터 최대 3 (37단계 나눠 내보내기 적용 확인)', m.patchMax <= 3 && m.total >= 20, JSON.stringify(m));
    check('습격: 몇 초에 걸쳐 나옴', m.spanMs >= 2500, `${m.spanMs}ms 동안`);
    check('습격: 화면이 한 프레임에 새로 만드는 몬스터 최대 3', m.peak <= 3, `최대 ${m.peak}`);
    await A.screenshot({ path: OUT + 'perf_hud.png' });

    // ── 📋 성능 기록 복사 ──
    await A.click('#perf-copy'); await sleep(400);
    const rep = await A.evaluate(async () => ({ clip: await navigator.clipboard.readText().catch(() => ''), saved: window.__perfReport || '', btn: document.getElementById('perf-copy').textContent }));
    const lines = rep.clip.split('\n');
    check('📋 복사: 클립보드에 최근 10초 기록', rep.clip.startsWith('[굿나잇 크리터즈 성능 기록]') && lines.filter(l => /^-?\d+\.\d\d \|/.test(l)).length >= 30, `${lines.length}줄 · ${rep.btn}`);
    check('기록에 판 정보 · 핑 · 서버 틱 · 50ms 넘은 프레임', /생존 · nightmare · 7일차 밤/.test(rep.clip) && /핑 \d+ms/.test(rep.clip) && /서버 틱 평균/.test(rep.clip) && /50ms 넘은 프레임 \d+개/.test(rep.clip), lines.slice(1, 5).join(' / '));
    require('fs').writeFileSync(OUT + 'perf_report.txt', rep.clip);
    await A.keyboard.press('F3'); await sleep(300);
    check('F3 한 번 더: 꺼짐', await A.evaluate(() => document.getElementById('perf-hud').hidden));
    await ctx.close();

    // ── 폰: 설정에서 켜기 ──
    const pctx = await browser.newContext({ ...devices['iPhone 13'] });
    const P = await pctx.newPage();
    P.on('pageerror', e => errors.push('phone: ' + e.message));
    await P.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await P.goto(`http://localhost:${PORT}/?debug=1&quick=1`);
    await P.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });
    await send(P, 'chooseClass', { cls: 'warrior' }); await sleep(500);
    await P.evaluate(() => { const b = document.getElementById('set-perf'); b.checked = true; b.dispatchEvent(new Event('change')); });
    await sleep(1500);
    const ph = await P.evaluate(() => { const e = document.getElementById('perf-hud'); const r = e.getBoundingClientRect(); return { shown: !e.hidden, r: { l: r.left, t: r.top, w: r.width, h: r.height }, vw: innerWidth, vh: innerHeight }; });
    check('폰: 설정 → 📊 성능 표시 켜면 보임 (화면 안)', ph.shown && ph.r.l >= 0 && ph.r.l + ph.r.w <= ph.vw && ph.r.t + ph.r.h <= ph.vh, JSON.stringify(ph));
    await P.screenshot({ path: OUT + 'perf_hud_phone.png' });
    await pctx.close();
  } catch (e) { console.log('ERROR', e); fails++; }
  finally { await browser.close(); }
  check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  console.log(fails ? `FAIL ${fails}` : '모두 통과');
  process.exit(fails ? 1 : 0);
})();
