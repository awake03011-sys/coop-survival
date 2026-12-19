// 23단계: 타이틀로 나가기 시간 (ROOT 로 옛/새 버전 비교) + 생존 악몽 꼬마용 마을 실제 날짜로 부활 · HUD · 경고
const E2E = require('./lib.cjs');
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const ROOT = process.env.ROOT || E2E.ROOT;
const ONLY = process.env.ONLY || 'exit,revive';
const PORT = (Number(process.env.PORT) || E2E.port(3162)), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s26');
const SAVES = OUT + 'saves_a_' + PORT;
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(SAVES, { recursive: true, force: true });
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = (p) => p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 });

(async () => {
  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', DAY_SECONDS: '900', NIGHT_SECONDS: '600', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  const open = async (url, ctxOpt) => {
    const ctx = await browser.newContext(ctxOpt ?? { viewport: { width: 1200, height: 800 } });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await p.goto(BASE + url); await inGame(p);
    return { ctx, p };
  };
  try {
    if (ONLY.includes('exit')) {
      for (const [name, opt] of [['pc', undefined], ['phone', { ...devices['iPhone 13'] }]]) {
        for (const mode of ['surv', 'adv']) {
          const times = [];
          for (let k = 0; k < 3; k++) {
            const { ctx, p } = await open(`?debug=1&quick=1${mode === 'adv' ? '&adv=1' : ''}`, opt);
            await sleep(2500); await clean(p);
            const btn = p.locator('#set-exit');
            if (process.env.LAT) { const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: Number(process.env.LAT), downloadThroughput: 1_500_000 / 8, uploadThroughput: 750_000 / 8 }); }
            await p.evaluate(() => document.querySelector('#set-exit').click());
            await sleep(300);
            const t0 = Date.now();
            await p.evaluate(() => document.querySelector('#set-exit').click());
            await p.waitForSelector('#title:not([hidden])', { timeout: 30000 });
            const t1 = Date.now();
            await p.waitForFunction(() => document.querySelector('#title')?.offsetParent !== null || getComputedStyle(document.querySelector('#title')).display !== 'none', null, { timeout: 30000 });
            times.push(Date.now() - t0);
            if (k === 0 && name === 'pc' && mode === 'surv') await p.screenshot({ path: OUT + `exit_title_${process.env.LABEL || 'x'}.png` });
            if (k === 0 && !process.env.LAT && !ROOT.includes('old26')) {
              // 타이틀에서 고르면 그 선택으로 바로 시작 (타이틀이 한 번 더 나오지 않음)
              const gameHidden = await p.evaluate(() => !document.querySelector('#game canvas') || getComputedStyle(document.getElementById('hud')).display === 'none');
              await p.click('#title-create');
              // 40단계부터 폰은 #hud 대신 상태 줄을 써서 (#hud 는 늘 숨김) — 타이틀·접속 화면이 닫히고 방에 들어갔는지로
              const ok = await p.waitForFunction(() => { const h = document.getElementById('hud'); const hudOk = document.body.classList.contains('touch') || (h && !h.hidden && getComputedStyle(h).display !== 'none'); return hudOk && document.getElementById('title').hidden && document.getElementById('overlay').hidden; }, null, { timeout: 20000 }).then(() => true).catch(() => false);
              const why = await p.evaluate(() => { const h = document.getElementById('hud'); return { hud: h && { hidden: h.hidden, d: getComputedStyle(h).display }, title: document.getElementById('title').hidden, ov: document.getElementById('overlay')?.hidden, ovt: document.getElementById('overlay-text')?.textContent, body: document.body.className }; });
              check(`${name} ${mode}: 나간 뒤 게임 화면 치움 · 타이틀에서 방 만들기 → 바로 새 게임`, gameHidden && ok, JSON.stringify({ gameHidden, ...why }));
            }
            await ctx.close();
          }
          console.log(`EXIT ${JSON.stringify({ label: process.env.LABEL || '', screen: name, mode, ms: times, avg: Math.round(times.reduce((a, b) => a + b, 0) / times.length) })}`);
        }
      }
      // 나간 뒤 서버에 빈 방이 남지 않음
      await sleep(1500);
    }

    if (ONLY.includes('revive')) {
      const { ctx, p: A } = await open('?debug=1&quick=1&diff=nightmare');
      await A.evaluate(() => { const r = window.__game.room; window.__ev = { sur: [], rev: [] }; r.onMessage('rivalSurrender', (e) => window.__ev.sur.push(e)); r.onMessage('rivalRevive', (e) => window.__ev.rev.push(e)); });
      await send(A, 'chooseClass', { cls: 'warrior' }); await sleep(500);
      await dbg(A, { action: 'god' }); await clean(A);
      const hudText = () => A.evaluate(() => { const el = document.getElementById('rival-revive'); return el && !el.hidden && el.offsetParent !== null ? el.textContent : ''; });
      check('처음엔 부활 표시 없음', (await hudText()) === '');
      const day0 = await A.evaluate(() => window.__game.room.state.day);
      const team = () => A.evaluate(() => { const out = []; window.__game.room.state.monsters.forEach((m, id) => { if (m.team > 0) out.push({ id, kind: m.kind }); }); return out; });
      await sleep(1500);
      const hall = (await team()).find(m => m.kind === 'rv_hall');
      await dbg(A, { action: 'nuke', amount: 99999999, id: hall.id }); await sleep(1200); await clean(A);
      const ev = await A.evaluate(() => window.__ev);
      const site = await A.evaluate(() => { const r = window.__game.room.state.rivals.get('dragon'); return { s: r.surrendered, rd: r.reviveDay }; });
      check('촌장 집 부숨 → 조용 · 부활 날 = 오늘+2', ev.sur.length === 1 && site.s && site.rd === day0 + 2, `${day0} → ${JSON.stringify(site)}`);
      let t = await hudText();
      check('화면 위: 🤖 AI 팀 부활까지 2일', t === '🤖 AI 팀 부활까지 2일', t);
      await A.screenshot({ path: OUT + 'revive_hud_2days.png' });
      // 실제 날짜 흐름: 낮 → 밤 → 낮
      const cycle = async () => { await dbg(A, { action: 'skipPhase' }); await sleep(900); await dbg(A, { action: 'skipPhase' }); await sleep(1500); await clean(A); };
      await cycle();
      const d1 = await A.evaluate(() => window.__game.room.state.day);
      t = await hudText();
      check('다음 날 (실제로 밤을 지남): 아직 조용 · 1일', d1 === day0 + 1 && (await A.evaluate(() => window.__game.room.state.rivals.get('dragon').surrendered)) && t === '🤖 AI 팀 부활까지 1일', `day ${d1} · ${t}`);
      await A.screenshot({ path: OUT + 'revive_hud_1day.png' });
      await cycle();
      await sleep(600);
      const d2 = await A.evaluate(() => window.__game.room.state.day);
      const ev2 = await A.evaluate(() => window.__ev);
      const tm = await team();
      const st = await A.evaluate(() => { const r = window.__game.room.state.rivals.get('dragon'); return { s: r.surrendered, rd: r.reviveDay }; });
      check('이틀 뒤 (실제 날짜) 다시 살아남', d2 === day0 + 2 && !st.s && st.rd === 0 && tm.some(m => m.kind === 'rv_hall'), `day ${d2} · ${JSON.stringify(st)} · ${tm.length}`);
      check('부활 경고 알림 (rivalRevive)', ev2.rev.length === 1 && ev2.rev[0].key === 'dragon' && ev2.rev[0].day === day0 + 2, JSON.stringify(ev2.rev));
      const ann = await A.waitForFunction(() => ['announce', 'soft-notice'].some((id) => { const el = document.getElementById(id); return el && !el.hidden && el.textContent.includes('AI 팀 다시 시작!'); }), null, { timeout: 6000 }).then(() => true).catch(() => false);
      check('화면에 경고 (AI 팀 다시 시작!) — 34단계: 부드러운 화면이면 연노랑 알림', ann);
      await A.screenshot({ path: OUT + 'revive_warning.png' });
      check('부활 뒤 표시 사라짐', (await hudText()) === '');
      // 모험 모드에서는 안 보임
      await ctx.close();
      const { ctx: c2, p: B } = await open('?debug=1&quick=1&adv=1');
      await sleep(1500);
      check('모험 모드: 부활 표시 없음', await B.evaluate(() => document.getElementById('rival-revive').hidden));
      await c2.close();
    }
    check('페이지 오류 없음', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fails++; console.log('❌ 예외', e);
  } finally {
    await browser.close();
    server.kill();
    console.log(fails === 0 ? 'ALL PASS' : `FAILS: ${fails}`);
    process.exit(fails ? 1 : 0);
  }
})();
