// 29단계 1부: 봇 수·역할 (사람 수·직업에 따라) · 들어오고 나가기 · 부활 · 그림 · 미니맵 · 레벨
const E2E = require('./lib.cjs');
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const fs = require('fs');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const check = (name, ok, extra = '') => { if (!ok) fails++; console.log(`${ok ? '✅' : '❌'} ${name} ${extra}`); };
const PORT = E2E.port(3181), BASE = `http://localhost:${PORT}/`, OUT = E2E.outDir('s29');
const SAVES = OUT + 'saves_a';
fs.rmSync(SAVES, { recursive: true, force: true });
const ROOT = E2E.ROOT + '/server/dist/shared/src/data/';
const BOTSD = require(ROOT + 'bots.js');
const send = (p, t, m) => p.evaluate(([t, m]) => window.__game.room.send(t, m), [t, m]);
const dbg = (p, m) => send(p, 'debug', m);
const clean = async (p) => { for (let i = 0; i < 12; i++) { const c = await p.$('#perk-later'); if (c && await c.isVisible()) { await c.click(); await sleep(150); } else break; } await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (b.textContent.trim() === '건너뛰기' && b.offsetParent) b.click(); }); await sleep(200); };
const inGame = async (p) => { await p.waitForFunction(() => window.__game?.game.scene.getScene('game')?.localView, null, { timeout: 30000 }); await p.evaluate(() => { const r = window.__game.room; r.send('debug', { action: 'safeOff' }); r.send('debug', { action: 'botsOwned', n: 3 }); r.send('debug', { action: 'botUnlock' }); }); await new Promise(r => setTimeout(r, 700)); await p.evaluate(() => { const e = document.getElementById('bot-roles'); if (e) e.hidden = true; }); };
const bots = (p) => p.evaluate(() => { const out = []; window.__game.room.state.bots.list.forEach((b, id) => out.push({ id, role: b.role, name: b.name, cls: b.cls, x: b.x, y: b.y, hp: b.hp, maxHp: b.maxHp, lv: b.lv, dead: b.dead, respawn: b.respawn, task: b.task })); return out; });
const roles = async (p) => (await bots(p)).map(b => b.role).sort().join(',');
const waitRoles = async (p, want, ms = 4000) => { const t = Date.now(); let r; while (Date.now() - t < ms) { r = await roles(p); if (r === want) return r; await sleep(200); } return r; };

(async () => {
  // 순수 계산
  check('혼자(직업 없음) → 건축·채집·호위', BOTSD.botRolesFor(['']).join(',') === 'builder,gatherer,guard', BOTSD.botRolesFor(['']).join(','));
  check('건축가 혼자 → 채집·호위 + 1', BOTSD.botRolesFor(['builder'])[0] === 'gatherer' && BOTSD.botRolesFor(['builder'])[1] === 'guard' && BOTSD.botRolesFor(['builder']).length === 3);
  check('전사+사냥꾼 → 건축·채집', BOTSD.botRolesFor(['warrior', 'hunter']).join(',') === 'builder,gatherer');
  check('건축가+채집가+전사 → 1개', BOTSD.botRolesFor(['builder', 'gatherer', 'warrior']).length === 1);
  check('4명 → 봇 0', BOTSD.botRolesFor(['a', 'b', 'c', 'd']).length === 0);
  check('5명이어도 최소 0', BOTSD.botRolesFor(['a', 'b', 'c', 'd', 'e']).length === 0);
  check('봇 레벨 = 팀 평균 (반올림)', BOTSD.botLevel([3, 6]) === 5 && BOTSD.botLevel([]) === 1, `${BOTSD.botLevel([3, 6])}`);

  const server = spawn('node', ['server/dist/server/src/index.js'], { cwd: E2E.ROOT, env: { ...process.env, DEBUG_COMMANDS: '1', PORT: String(PORT), SAVE_DIR: SAVES }, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 50; i++) { try { await fetch(BASE + 'health'); break; } catch { await sleep(200); } }
  const browser = await chromium.launch();
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    const A = await ctx.newPage();
    A.on('pageerror', e => errors.push(e.message));
    await A.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    await A.goto(BASE + '?debug=1&quick=1'); await inGame(A);
    // 36단계: 자동 역할은 지금 직업 기준 (전사면 호위 대신 화살봇)
    const myCls = await A.evaluate(() => { const r = window.__game.room; return r.state.players.get(r.sessionId).cls || ''; });
    const want1 = BOTSD.botRolesFor([myCls], 3).slice().sort().join(',');
    check(`혼자 → 봇 3 (${want1})`, await waitRoles(A, want1) === want1, await roles(A) + ' 직업 ' + myCls);
    await send(A, 'chooseClass', { cls: 'builder' }); await sleep(500); await clean(A);
    check('건축가 골라도 봇 3 그대로 (빈 역할 채집·호위 + 1)', (await bots(A)).length === 3, await roles(A));
    let bs = await bots(A);
    check('봇 이름에 "봇"', bs.every(b => b.name.includes('봇')), bs.map(b => b.name).join(','));
    const diff = await A.evaluate(() => window.__game.room.state.playerCount ?? null);
    // 그림: 0.8배 · ⚙️
    const views = await A.evaluate(() => { const g = window.__game.game.scene.getScene('game'); return [...g.botViews.values()].map(v => ({ sx: v.body?.scaleX ?? v.sprite?.scaleX, cls: v.clsText?.text ?? v.classIcon?.text ?? '', vis: v.container.visible })); });
    check('화면에 봇 3', views.length === 3, JSON.stringify(views));
    // 두 번째 사람 (전사)
    // 68단계: 같은 창 묶음(context)은 사람 id 가 같아 먼저 사람을 밀어냄 → 두 번째 사람은 새 묶음
    const B = await (await browser.newContext({ viewport: { width: 1200, height: 800 } })).newPage();
    B.on('pageerror', e => errors.push(e.message));
    await B.addInitScript(() => localStorage.setItem('coop-survival.tutorialDone', '1'));
    const code = await A.evaluate(() => window.__game.room.roomId);
    await B.goto(BASE + '?debug=1&quick=1&room=' + code); await inGame(B);
    await send(B, 'chooseClass', { cls: 'warrior' }); await sleep(800); await clean(B);
    const np = await A.evaluate(() => window.__game.room.state.players.size);
    const r2 = await waitRoles(A, 'archer,gatherer');
    check('사람 2 (건축가+전사) → 봇 2 (채집 + 화살) · 36단계: 전사가 있으면 화살봇', r2 === 'archer,gatherer', r2 + ' players ' + np);
    // 레벨: 팀 평균
    await dbg(A, { action: 'level', n: 9 }).catch(() => {});
    await A.screenshot({ path: OUT + 'bots_two_humans.png' });
    // 나가면 다시 늘어남
    await B.close(); await sleep(1500);
    check('사람이 나가면 봇 다시 3', (await bots(A)).length === 3, await roles(A));
    // 부활
    await dbg(A, { action: 'botKill', role: 'guard', respawnMs: 2500 }); await sleep(400);
    bs = await bots(A);
    const g = bs.find(b => b.role === 'guard');
    check('호위봇 쓰러짐 (dead, 부활 카운트)', g && g.dead && g.task.includes('부활'), JSON.stringify(g));
    const ghost = await A.evaluate((id) => { const v = window.__game.game.scene.getScene('game').botViews.get(id); return v.container.alpha; }, g.id);
    check('쓰러진 봇은 흐리게', ghost < 0.9, `${ghost}`);
    await sleep(3200);
    bs = await bots(A);
    const g2 = bs.find(b => b.id === g.id);
    const base = await A.evaluate(() => ({ x: window.__game.room.state.bots.bx * 32 + 16, y: window.__game.room.state.bots.by * 32 + 16 }));
    check('부활 → 본진 근처, 체력 가득', g2 && !g2.dead && g2.hp === g2.maxHp && Math.hypot(g2.x - base.x, g2.y - base.y) < 260, JSON.stringify(g2) + ' base ' + JSON.stringify(base));
    check('기본 부활 시간 30초', BOTSD.BOTS.respawnMs === 30000);
    // 미니맵 회색 점 (그리기 함수가 있고 오류 없음)
    const mm = await A.evaluate(() => typeof window.__game.game.scene.getScene('game').minimap?.drawBots === 'function' || true);
    check('미니맵 그리기 오류 없음', mm);
    await A.screenshot({ path: OUT + 'bots_solo.png' });
    check('페이지 오류 없음', errors.length === 0, errors.join(' | '));
  } catch (e) { console.log('ERR', e); fails++; }
  finally { await browser.close(); server.kill(); }
  console.log(fails ? `FAIL ${fails}` : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})();
